//! Uranus School 서버와 통신하고 로그인을 유지한다.
//!
//! 갱신 토큰은 한 번만 쓸 수 있고, 다시 쓰면 서버가 로그인을 끊는다. 그래서 토큰은 이 크레이트 안에서만 다루고
//! 화면에는 넘기지 않으며, 갱신은 한 번에 하나만 실행한다.

mod error;
mod link;
mod store;
mod student;

pub use error::Error;
pub use link::web_address;
#[cfg(windows)]
pub use store::CredentialStore;
pub use store::TokenStore;
pub use student::StudentClient;

use reqwest::multipart::{Form, Part};
use reqwest::{Method, RequestBuilder, StatusCode, Url};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::time::{Duration, Instant};
use tokio::sync::Mutex;

/// 액세스 토큰이 이만큼 남았으면 미리 갱신한다.
const REFRESH_MARGIN: Duration = Duration::from_secs(30);

/// 토큰을 뺀 로그인 상태.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Session {
    /// 임시 비밀번호를 바꾸기 전에는 다른 기능을 쓸 수 없다.
    pub must_change_password: bool,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct TokenResponse {
    access_token: String,
    expires_in: u64,
    refresh_token: String,
    must_change_password: bool,
}

struct Tokens {
    access: String,
    refresh: String,
    expires_at: Instant,
}

pub struct Client<S> {
    http: reqwest::Client,
    base: Url,
    store: S,
    tokens: Mutex<Option<Tokens>>,
}

impl<S: TokenStore> Client<S> {
    /// `base_url`은 `https://`여야 한다. 개발할 때 쓰는 이 컴퓨터의 주소만 `http://`를 허용한다.
    pub fn new(base_url: &str, store: S) -> Result<Self, Error> {
        let (http, base) = connect(base_url)?;
        Ok(Self {
            http,
            base,
            store,
            tokens: Mutex::new(None),
        })
    }

    pub async fn login(
        &self,
        school_code: &str,
        login_id: &str,
        password: &str,
    ) -> Result<Session, Error> {
        let body = json!({ "schoolCode": school_code, "loginId": login_id, "password": password });
        let mut tokens = self.tokens.lock().await;
        let response = self.post_auth("login", None, &body).await?;
        Ok(self.keep(&mut tokens, response))
    }

    /// 앱을 다시 켰을 때 저장해 둔 토큰으로 로그인을 이어 간다. 저장된 로그인이 없거나 끝났으면 `None`이다.
    pub async fn restore(&self) -> Result<Option<Session>, Error> {
        let mut tokens = self.tokens.lock().await;
        let refresh = match tokens.as_ref() {
            Some(current) => current.refresh.clone(),
            None => match self.store.load() {
                Some(saved) => saved,
                None => return Ok(None),
            },
        };
        match self.refresh(&mut tokens, &refresh).await {
            Ok(session) => Ok(Some(session)),
            Err(Error::SessionExpired) => Ok(None),
            Err(error) => Err(error),
        }
    }

    pub async fn change_password(&self, current: &str, new: &str) -> Result<Session, Error> {
        let access = self.access_token().await?;
        let body = json!({ "currentPassword": current, "newPassword": new });
        let mut tokens = self.tokens.lock().await;
        let response = self.post_auth("password", Some(&access), &body).await?;
        Ok(self.keep(&mut tokens, response))
    }

    /// 서버에 연결할 수 없어도 이 컴퓨터에서는 로그아웃한다.
    pub async fn logout(&self) {
        let tokens = self.tokens.lock().await.take();
        let refresh = tokens.map(|t| t.refresh).or_else(|| self.store.load());
        self.store.clear();
        if let Some(refresh) = refresh {
            let url = self.auth_url("logout");
            let body = json!({ "refreshToken": refresh });
            let _ = self.http.post(url).json(&body).send().await;
        }
    }

    /// 로그인한 상태로 API를 호출한다. `path`는 `/api/v1` 다음 부분이다.
    pub async fn request(
        &self,
        method: Method,
        path: &str,
        body: Option<&Value>,
    ) -> Result<Value, Error> {
        let bytes = self
            .send(path, |url| {
                let request = self.http.request(method.clone(), url);
                match body {
                    Some(body) => request.json(body),
                    None => request,
                }
            })
            .await?;
        parse(&bytes)
    }

    /// 엑셀 같은 파일을 받는다.
    pub async fn download(&self, path: &str) -> Result<Vec<u8>, Error> {
        self.send(path, |url| self.http.get(url)).await
    }

    /// 엑셀 파일을 올린다.
    pub async fn upload(&self, path: &str, file: Vec<u8>) -> Result<Value, Error> {
        parse(&self.exchange(path, file).await?)
    }

    /// 엑셀 파일을 올리고 결과도 파일로 받는다.
    pub async fn exchange(&self, path: &str, file: Vec<u8>) -> Result<Vec<u8>, Error> {
        self.send(path, |url| {
            let part = Part::bytes(file.clone()).file_name("upload.xlsx");
            self.http
                .post(url)
                .multipart(Form::new().part("file", part))
        })
        .await
    }

    /// 액세스 토큰을 붙여 보낸다. 서버가 토큰을 먼저 만료시켰을 수 있으므로 한 번만 갱신해서 다시 보낸다.
    async fn send(
        &self,
        path: &str,
        build: impl Fn(Url) -> RequestBuilder,
    ) -> Result<Vec<u8>, Error> {
        let url = self.api_url(path)?;
        let access = self.access_token().await?;
        match fetch(build(url.clone()).bearer_auth(&access)).await {
            Err(Error::Api { status: 401, .. }) => {
                let access = self.renew(&access).await?;
                fetch(build(url).bearer_auth(&access)).await
            }
            result => result,
        }
    }

    async fn access_token(&self) -> Result<String, Error> {
        let mut tokens = self.tokens.lock().await;
        let current = tokens.as_ref().ok_or(Error::SessionExpired)?;
        if current.expires_at > Instant::now() + REFRESH_MARGIN {
            return Ok(current.access.clone());
        }
        let refresh = current.refresh.clone();
        self.refresh(&mut tokens, &refresh).await?;
        Ok(tokens.as_ref().ok_or(Error::SessionExpired)?.access.clone())
    }

    /// 거절된 토큰을 새 토큰으로 바꾼다. 그사이 다른 요청이 이미 갱신했으면 그 토큰을 쓴다.
    async fn renew(&self, rejected: &str) -> Result<String, Error> {
        let mut tokens = self.tokens.lock().await;
        let current = tokens.as_ref().ok_or(Error::SessionExpired)?;
        if current.access == rejected {
            let refresh = current.refresh.clone();
            self.refresh(&mut tokens, &refresh).await?;
        }
        Ok(tokens.as_ref().ok_or(Error::SessionExpired)?.access.clone())
    }

    async fn refresh(&self, tokens: &mut Option<Tokens>, refresh: &str) -> Result<Session, Error> {
        let body = json!({ "refreshToken": refresh });
        match self.post_auth("refresh", None, &body).await {
            Ok(response) => Ok(self.keep(tokens, response)),
            Err(Error::Api { status: 401, .. }) => {
                *tokens = None;
                self.store.clear();
                Err(Error::SessionExpired)
            }
            Err(error) => Err(error),
        }
    }

    fn keep(&self, tokens: &mut Option<Tokens>, response: TokenResponse) -> Session {
        self.store.save(&response.refresh_token);
        *tokens = Some(Tokens {
            access: response.access_token,
            refresh: response.refresh_token,
            expires_at: Instant::now() + Duration::from_secs(response.expires_in),
        });
        Session {
            must_change_password: response.must_change_password,
        }
    }

    async fn post_auth(
        &self,
        action: &str,
        access: Option<&str>,
        body: &Value,
    ) -> Result<TokenResponse, Error> {
        let mut request = self.http.post(self.auth_url(action)).json(body);
        if let Some(access) = access {
            request = request.bearer_auth(access);
        }
        let response = checked(request.send().await?).await?;
        response.json().await.map_err(|_| Error::UnexpectedResponse)
    }

    fn auth_url(&self, action: &str) -> Url {
        let mut url = self.base.clone();
        url.set_path(&format!("/api/v1/auth/{action}"));
        url
    }

    /// 다른 서버로 토큰을 보내거나, 토큰이 담긴 응답을 화면에 넘기는 주소를 막는다.
    fn api_url(&self, path: &str) -> Result<Url, Error> {
        let url = self
            .base
            .join(&format!("/api/v1{path}"))
            .map_err(|_| Error::InvalidAddress)?;
        let returns_tokens =
            url.path().starts_with("/api/v1/auth") && url.path() != "/api/v1/auth/me";
        if !path.starts_with('/')
            || url.origin() != self.base.origin()
            || !url.path().starts_with("/api/v1/")
            || returns_tokens
        {
            return Err(Error::InvalidAddress);
        }
        Ok(url)
    }
}

/// 서버에 연결할 준비를 한다. 주소는 `https://`여야 하고, 개발할 때 쓰는 이 컴퓨터만 `http://`를 허용한다.
pub(crate) fn connect(base_url: &str) -> Result<(reqwest::Client, Url), Error> {
    let base = Url::parse(base_url).map_err(|_| Error::InvalidAddress)?;
    let local = matches!(base.host_str(), Some("localhost" | "127.0.0.1"));
    if base.scheme() != "https" && !(base.scheme() == "http" && local) {
        return Err(Error::InvalidAddress);
    }
    let http = reqwest::Client::builder()
        .user_agent(concat!("UranusSchool/", env!("CARGO_PKG_VERSION")))
        .connect_timeout(Duration::from_secs(10))
        .timeout(Duration::from_secs(60))
        .build()?;
    Ok((http, base))
}

pub(crate) async fn fetch(request: RequestBuilder) -> Result<Vec<u8>, Error> {
    let response = checked(request.send().await?).await?;
    Ok(response.bytes().await?.to_vec())
}

pub(crate) fn parse(bytes: &[u8]) -> Result<Value, Error> {
    if bytes.is_empty() {
        return Ok(Value::Null);
    }
    serde_json::from_slice(bytes).map_err(|_| Error::UnexpectedResponse)
}

async fn checked(response: reqwest::Response) -> Result<reqwest::Response, Error> {
    let status = response.status();
    if status.is_success() {
        return Ok(response);
    }
    Err(api_error(
        status,
        response.json().await.unwrap_or(Value::Null),
    ))
}

fn api_error(status: StatusCode, mut body: Value) -> Error {
    let text = |key: &str| body.get(key).and_then(Value::as_str).map(str::to_owned);
    Error::Api {
        status: status.as_u16(),
        code: text("code").unwrap_or_else(|| "SERVER_ERROR".to_owned()),
        message: text("detail").unwrap_or_default(),
        details: body.take(),
    }
}
