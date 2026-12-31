#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde_json::Value;
use tauri::{Manager, State};
use uranus_client::{Error, StudentClient};
use uranus_desktop::{commands, update};

/// 학교 코드로 조회한다. 학생은 로그인하지 않으므로 보내는 정보는 이것뿐이다.
#[tauri::command]
async fn request(
    api: State<'_, StudentClient>,
    code: String,
    path: String,
) -> Result<Value, Error> {
    api.get(&code, &path).await
}

/// 배포용은 빌드할 때 `URANUS_API_URL`을 반드시 정해야 한다. 개발할 때는 이 컴퓨터의 서버를 쓴다.
fn api_url() -> String {
    #[cfg(not(debug_assertions))]
    return env!("URANUS_API_URL", "서버 주소를 URANUS_API_URL로 정해 주세요").to_owned();
    #[cfg(debug_assertions)]
    std::env::var("URANUS_API_URL").unwrap_or_else(|_| "http://localhost:8080".to_owned())
}

fn main() {
    uranus_desktop::builder()
        .setup(|app| {
            app.manage(StudentClient::new(&api_url())?);
            uranus_desktop::setup(app)?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            request,
            commands::open_link,
            commands::set_resident,
            commands::set_unsaved,
            commands::quit,
            commands::notify,
            commands::autostart,
            update::check_update,
            update::install_update
        ])
        .run(tauri::generate_context!())
        .expect("앱을 시작하지 못했습니다");
}
