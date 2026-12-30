use reqwest::Method;
use serde_json::{Value, json};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use uranus_client::{Client, Error, StudentClient, TokenStore};
use wiremock::matchers::{body_partial_json, body_string_contains, header, method, path};
use wiremock::{Mock, MockServer, ResponseTemplate};

#[derive(Clone, Default)]
struct MemoryStore(Arc<Mutex<Option<String>>>);

impl MemoryStore {
    fn with(token: &str) -> Self {
        Self(Arc::new(Mutex::new(Some(token.to_owned()))))
    }
}

impl TokenStore for MemoryStore {
    fn load(&self) -> Option<String> {
        self.0.lock().unwrap().clone()
    }
    fn save(&self, refresh_token: &str) {
        *self.0.lock().unwrap() = Some(refresh_token.to_owned());
    }
    fn clear(&self) {
        *self.0.lock().unwrap() = None;
    }
}

fn tokens(access: &str, refresh: &str, expires_in: u64) -> ResponseTemplate {
    ResponseTemplate::new(200).set_body_json(json!({
        "accessToken": access, "refreshToken": refresh,
        "expiresIn": expires_in, "mustChangePassword": false,
    }))
}

fn problem(status: u16, code: &str) -> ResponseTemplate {
    ResponseTemplate::new(status).set_body_json(json!({ "code": code, "detail": "안내" }))
}

/// `refresh`를 보냈을 때만 다음 토큰을 준다. 정해진 횟수를 넘으면 테스트가 실패한다.
async fn expect_refresh(server: &MockServer, refresh: &str, response: ResponseTemplate) {
    Mock::given(method("POST"))
        .and(path("/api/v1/auth/refresh"))
        .and(body_partial_json(json!({ "refreshToken": refresh })))
        .respond_with(response)
        .expect(1)
        .mount(server)
        .await;
}

async fn accept(server: &MockServer, access: &str) {
    Mock::given(method("GET"))
        .and(path("/api/v1/admin/school"))
        .and(header("authorization", format!("Bearer {access}").as_str()))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({ "name": "학교" })))
        .mount(server)
        .await;
}

async fn login(
    server: &MockServer,
    response: ResponseTemplate,
) -> (Client<MemoryStore>, MemoryStore) {
    Mock::given(path("/api/v1/auth/login"))
        .respond_with(response)
        .mount(server)
        .await;
    let store = MemoryStore::default();
    let client = Client::new(&server.uri(), store.clone()).unwrap();
    client.login("CODE", "teacher", "password").await.unwrap();
    (client, store)
}

async fn school(client: &Client<MemoryStore>) -> Result<Value, Error> {
    client.request(Method::GET, "/admin/school", None).await
}

#[tokio::test]
async fn keeps_login_after_restart() {
    let server = MockServer::start().await;
    expect_refresh(&server, "saved", tokens("a2", "r2", 900)).await;
    accept(&server, "a2").await;
    let store = MemoryStore::with("saved");
    let client = Client::new(&server.uri(), store.clone()).unwrap();

    assert!(client.restore().await.unwrap().is_some());

    assert_eq!(
        store.load().as_deref(),
        Some("r2"),
        "한 번 쓴 토큰은 새 토큰으로 바꾼다"
    );
    assert_eq!(school(&client).await.unwrap()["name"], "학교");
}

#[tokio::test]
async fn forgets_expired_login_but_keeps_it_when_offline() {
    let server = MockServer::start().await;
    expect_refresh(&server, "old", problem(401, "SESSION_EXPIRED")).await;
    let store = MemoryStore::with("old");
    let client = Client::new(&server.uri(), store.clone()).unwrap();
    assert!(client.restore().await.unwrap().is_none());
    assert_eq!(store.load(), None);

    let store = MemoryStore::with("saved");
    let client = Client::new("http://127.0.0.1:1", store.clone()).unwrap();
    assert!(matches!(client.restore().await, Err(Error::Network)));
    assert_eq!(store.load().as_deref(), Some("saved"));
}

#[tokio::test]
async fn simultaneous_requests_refresh_only_once() {
    let server = MockServer::start().await;
    let slow = tokens("a2", "r2", 900).set_delay(Duration::from_millis(100));
    expect_refresh(&server, "r1", slow).await;
    accept(&server, "a2").await;
    // 만료가 임박한 토큰이라 첫 요청부터 갱신이 필요하다.
    let (client, store) = login(&server, tokens("a1", "r1", 5)).await;

    let results = tokio::join!(school(&client), school(&client), school(&client));

    assert!(results.0.is_ok() && results.1.is_ok() && results.2.is_ok());
    assert_eq!(store.load().as_deref(), Some("r2"));
}

#[tokio::test]
async fn retries_once_when_server_rejects_the_access_token() {
    let server = MockServer::start().await;
    expect_refresh(&server, "r1", tokens("a2", "r2", 900)).await;
    accept(&server, "a2").await;
    Mock::given(path("/api/v1/admin/school"))
        .and(header("authorization", "Bearer a1"))
        .respond_with(problem(401, "UNAUTHENTICATED"))
        .mount(&server)
        .await;
    let (client, _) = login(&server, tokens("a1", "r1", 900)).await;

    let results = tokio::join!(school(&client), school(&client));

    assert!(results.0.is_ok() && results.1.is_ok());
}

#[tokio::test]
async fn reports_why_the_server_refused() {
    let server = MockServer::start().await;
    let (client, _) = login(&server, tokens("a1", "r1", 900)).await;
    Mock::given(path("/api/v1/admin/subjects"))
        .respond_with(problem(409, "DUPLICATE"))
        .mount(&server)
        .await;

    let body = json!({ "name": "수학" });
    let error = client
        .request(Method::POST, "/admin/subjects", Some(&body))
        .await
        .unwrap_err();

    let sent = serde_json::to_value(&error).unwrap();
    assert_eq!(sent["kind"], "api");
    assert_eq!(sent["code"], "DUPLICATE");
}

#[tokio::test]
async fn sends_files_again_after_refreshing_the_token() {
    let server = MockServer::start().await;
    expect_refresh(&server, "r1", tokens("a2", "r2", 900)).await;
    let url = || path("/api/v1/admin/terms/1/excel");
    Mock::given(url())
        .and(header("authorization", "Bearer a1"))
        .respond_with(problem(401, "UNAUTHENTICATED"))
        .mount(&server)
        .await;
    Mock::given(method("POST"))
        .and(url())
        .and(header("authorization", "Bearer a2"))
        .and(body_string_contains("name=\"file\""))
        .and(body_string_contains("엑셀 내용"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({ "lessons": 1 })))
        .mount(&server)
        .await;
    Mock::given(method("GET"))
        .and(url())
        .respond_with(ResponseTemplate::new(200).set_body_bytes([80, 75, 0, 255]))
        .mount(&server)
        .await;
    let (client, _) = login(&server, tokens("a1", "r1", 900)).await;

    let file = "엑셀 내용".as_bytes().to_vec();
    let uploaded = client.upload("/admin/terms/1/excel", file).await.unwrap();

    assert_eq!(uploaded["lessons"], 1);
    let downloaded = client.download("/admin/terms/1/excel").await.unwrap();
    assert_eq!(downloaded, [80, 75, 0, 255]);
}

#[tokio::test]
async fn receives_a_file_for_an_uploaded_file() {
    let server = MockServer::start().await;
    Mock::given(method("POST"))
        .and(path("/api/v1/admin/accounts/excel"))
        .and(body_string_contains("아이디 목록"))
        .respond_with(ResponseTemplate::new(200).set_body_bytes([80, 75, 1, 2]))
        .mount(&server)
        .await;
    let (client, _) = login(&server, tokens("a1", "r1", 900)).await;

    let file = "아이디 목록".as_bytes().to_vec();
    let received = client.exchange("/admin/accounts/excel", file).await;

    assert_eq!(received.unwrap(), [80, 75, 1, 2]);
}

#[tokio::test]
async fn logout_forgets_the_token_even_when_offline() {
    let store = MemoryStore::with("saved");
    let client = Client::new("http://127.0.0.1:1", store.clone()).unwrap();

    client.logout().await;

    assert_eq!(store.load(), None);
    assert!(matches!(school(&client).await, Err(Error::SessionExpired)));
}

#[tokio::test]
async fn never_sends_or_exposes_tokens_through_unsafe_addresses() {
    let server = MockServer::start().await;
    let (client, _) = login(&server, tokens("a1", "r1", 900)).await;
    for path in [
        "/auth/refresh",
        "/auth/password",
        "/admin/../auth/login",
        "/../../actuator",
        "admin/school",
        "@evil.example/",
        "//evil.example/",
        "/%2e%2e/auth/refresh",
    ] {
        let result = client.request(Method::POST, path, None).await;
        assert!(
            matches!(
                result,
                Err(Error::InvalidAddress | Error::Api { status: 404, .. })
            ),
            "{path}: {result:?}"
        );
    }
    for request in server.received_requests().await.unwrap() {
        assert!(!["/api/v1/auth/refresh", "/api/v1/auth/password"].contains(&request.url.path()));
    }
    for address in ["http://school.example", "ftp://localhost", "school"] {
        assert!(
            Client::new(address, MemoryStore::default()).is_err(),
            "{address}"
        );
    }
}

/// 실제 자격 증명 관리자에 저장하고 지운다.
#[cfg(windows)]
#[test]
fn stores_the_token_in_windows_credential_manager() {
    let service = format!("uranus-client-test-{}", std::process::id());
    let store = uranus_client::CredentialStore::new(&service).unwrap();
    store.save("비밀");
    let reopened = uranus_client::CredentialStore::new(&service).unwrap();
    assert_eq!(reopened.load().as_deref(), Some("비밀"));
    reopened.clear();
    assert_eq!(store.load(), None);
}

#[tokio::test]
async fn students_send_the_school_code_with_every_request() {
    let server = MockServer::start().await;
    Mock::given(method("GET"))
        .and(path("/api/v1/student/school"))
        .and(header("x-school-code", "K7M2QX4P"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({ "name": "학교" })))
        .mount(&server)
        .await;
    let client = StudentClient::new(&server.uri()).unwrap();

    let school = client.get("K7M2QX4P", "/school").await.unwrap();

    assert_eq!(school["name"], "학교");
    for path in ["/../admin/school", "x", "@evil.example/", "/../../auth/me"] {
        let result = client.get("K7M2QX4P", path).await;
        assert!(matches!(result, Err(Error::InvalidAddress)), "{path}");
    }
    let broken = client.get("한글\n코드", "/school").await;
    assert!(matches!(broken, Err(Error::InvalidAddress)));
}
