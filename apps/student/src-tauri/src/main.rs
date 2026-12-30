#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde_json::Value;
use tauri::{AppHandle, Manager, State};
use tauri_plugin_opener::OpenerExt;
use uranus_client::{Error, StudentClient, web_address};

/// 학교 코드로 조회한다. 학생은 로그인하지 않으므로 보내는 정보는 이것뿐이다.
#[tauri::command]
async fn request(
    api: State<'_, StudentClient>,
    code: String,
    path: String,
) -> Result<Value, Error> {
    api.get(&code, &path).await
}

/// 글에 있는 주소를 기본 브라우저로 연다.
#[tauri::command]
fn open_link(app: AppHandle, url: String) -> Result<(), Error> {
    app.opener()
        .open_url(web_address(&url)?, None::<&str>)
        .map_err(|_| Error::InvalidAddress)
}

/// 배포용은 빌드할 때 `URANUS_API_URL`을 반드시 정해야 한다. 개발할 때는 이 컴퓨터의 서버를 쓴다.
fn api_url() -> String {
    #[cfg(not(debug_assertions))]
    return env!("URANUS_API_URL", "서버 주소를 URANUS_API_URL로 정해 주세요").to_owned();
    #[cfg(debug_assertions)]
    std::env::var("URANUS_API_URL").unwrap_or_else(|_| "http://localhost:8080".to_owned())
}

fn main() {
    tauri::Builder::default()
        // 이미 켜져 있으면 그 창을 앞으로 가져온다.
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            app.manage(StudentClient::new(&api_url())?);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![request, open_link])
        .run(tauri::generate_context!())
        .expect("앱을 시작하지 못했습니다");
}
