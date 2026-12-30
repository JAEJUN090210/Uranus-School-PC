#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde_json::Value;
use tauri::{Manager, State};
use uranus_client::{Client, CredentialStore, Error, Session};

const IDENTIFIER: &str = "com.uranus.school.teacher";

type Api = Client<CredentialStore>;

#[tauri::command]
async fn login(
    api: State<'_, Api>,
    school_code: String,
    login_id: String,
    password: String,
) -> Result<Session, Error> {
    api.login(&school_code, &login_id, &password).await
}

#[tauri::command]
async fn restore(api: State<'_, Api>) -> Result<Option<Session>, Error> {
    api.restore().await
}

#[tauri::command]
async fn change_password(
    api: State<'_, Api>,
    current_password: String,
    new_password: String,
) -> Result<Session, Error> {
    api.change_password(&current_password, &new_password).await
}

#[tauri::command]
async fn logout(api: State<'_, Api>) -> Result<(), Error> {
    api.logout().await;
    Ok(())
}

#[tauri::command]
async fn request(
    api: State<'_, Api>,
    method: String,
    path: String,
    body: Option<Value>,
) -> Result<Value, Error> {
    let method = method.parse().map_err(|_| Error::InvalidAddress)?;
    api.request(method, &path, body.as_ref()).await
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
        // 앱을 두 개 켜면 하나뿐인 갱신 토큰을 서로 써 버려 로그인이 끊긴다.
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .setup(|app| {
            app.manage(Client::new(&api_url(), CredentialStore::new(IDENTIFIER)?)?);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            login,
            restore,
            change_password,
            logout,
            request
        ])
        .run(tauri::generate_context!())
        .expect("앱을 시작하지 못했습니다");
}
