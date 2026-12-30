use serde::Serialize;
use serde_json::Value;

/// 화면에 그대로 전달하는 오류. 화면은 `kind`와 `code`로 구분해 안내한다.
#[derive(Debug, thiserror::Error, Serialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Error {
    #[error("서버에 연결할 수 없습니다")]
    Network,
    #[error("로그인이 끝났습니다")]
    SessionExpired,
    /// 서버가 요청을 거절했다. `details`에는 입력 칸별 오류 같은 응답 전체가 들어 있다.
    #[error("서버가 요청을 거절했습니다 ({status} {code})")]
    Api {
        status: u16,
        code: String,
        message: String,
        details: Value,
    },
    #[error("서버의 응답을 이해할 수 없습니다")]
    UnexpectedResponse,
    /// 이 컴퓨터의 파일을 읽거나 저장하지 못했다.
    #[error("파일을 읽거나 저장할 수 없습니다")]
    File,
    /// 운영체제의 설정을 바꾸지 못했다.
    #[error("설정을 바꿀 수 없습니다")]
    System,
    #[error("허용하지 않는 주소입니다")]
    InvalidAddress,
}

impl From<reqwest::Error> for Error {
    fn from(_: reqwest::Error) -> Self {
        Self::Network
    }
}
