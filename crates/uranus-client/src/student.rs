use crate::{Error, connect, fetch, parse};
use reqwest::Url;
use reqwest::header::HeaderValue;
use serde_json::Value;

const PREFIX: &str = "/api/v1/student/";

/// 로그인하지 않은 학생의 연결. 요청마다 학교 코드를 헤더로 보낸다.
pub struct StudentClient {
    http: reqwest::Client,
    base: Url,
}

impl StudentClient {
    pub fn new(base_url: &str) -> Result<Self, Error> {
        let (http, base) = connect(base_url)?;
        Ok(Self { http, base })
    }

    /// `path`는 `/api/v1/student` 다음 부분이다.
    pub async fn get(&self, school_code: &str, path: &str) -> Result<Value, Error> {
        let code = HeaderValue::from_str(school_code).map_err(|_| Error::InvalidAddress)?;
        let url = self
            .base
            .join(&format!("/api/v1/student{path}"))
            .map_err(|_| Error::InvalidAddress)?;
        if url.origin() != self.base.origin() || !url.path().starts_with(PREFIX) {
            return Err(Error::InvalidAddress);
        }
        parse(&fetch(self.http.get(url).header("x-school-code", code)).await?)
    }
}
