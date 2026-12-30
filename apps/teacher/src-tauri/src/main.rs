#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde_json::Value;
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::{AppHandle, Manager, State, Wry};
use tauri_plugin_dialog::{DialogExt, FileDialogBuilder};
use tauri_plugin_opener::OpenerExt;
use uranus_client::{Client, CredentialStore, Error, Session, web_address};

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
async fn logout(api: State<'_, Api>, received: State<'_, ReceivedFile>) -> Result<(), Error> {
    received.0.lock().unwrap().take();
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

/// 글에 있는 주소를 기본 브라우저로 연다.
#[tauri::command]
fn open_link(app: AppHandle, url: String) -> Result<(), Error> {
    app.opener()
        .open_url(web_address(&url)?, None::<&str>)
        .map_err(|_| Error::InvalidAddress)
}

/// 받은 파일을 사용자가 고른 곳에 저장한다. 저장하지 않기로 하면 false이다.
#[tauri::command]
async fn save_file(
    app: AppHandle,
    api: State<'_, Api>,
    path: String,
    name: String,
) -> Result<bool, Error> {
    let content = api.download(&path).await?;
    write_picked(app, name, &content).await
}

/// 고른 엑셀 파일을 올린다. `again`이면 마지막에 고른 파일을 다시 올린다. 고르지 않으면 `None`이다.
#[tauri::command]
async fn upload_file(
    app: AppHandle,
    api: State<'_, Api>,
    last: State<'_, LastFile>,
    path: String,
    again: bool,
) -> Result<Option<Value>, Error> {
    match read_picked(app, &last, again).await? {
        Some(content) => api.upload(&path, content).await.map(Some),
        None => Ok(None),
    }
}

/// 엑셀 파일을 올리고 결과 파일을 받아 둔다. 고르지 않으면 false이다.
/// 임시 비밀번호처럼 다시 받을 수 없는 내용이라, 화면에 넘기지 않고 `save_received`로 저장할 때까지 여기에서만 들고 있는다.
#[tauri::command]
async fn exchange_file(
    app: AppHandle,
    api: State<'_, Api>,
    last: State<'_, LastFile>,
    received: State<'_, ReceivedFile>,
    path: String,
    again: bool,
) -> Result<bool, Error> {
    let Some(content) = read_picked(app, &last, again).await? else {
        return Ok(false);
    };
    let result = api.exchange(&path, content).await?;
    *received.0.lock().unwrap() = Some(result);
    Ok(true)
}

/// 받아 둔 파일을 저장하고 지운다. 저장하지 않기로 하거나 실패하면 그대로 들고 있어 다시 저장할 수 있다.
#[tauri::command]
async fn save_received(
    app: AppHandle,
    received: State<'_, ReceivedFile>,
    name: String,
) -> Result<bool, Error> {
    let content = received.0.lock().unwrap().clone().ok_or(Error::File)?;
    let saved = write_picked(app, name, &content).await?;
    if saved {
        received.0.lock().unwrap().take();
    }
    Ok(saved)
}

async fn write_picked(app: AppHandle, name: String, content: &[u8]) -> Result<bool, Error> {
    let target =
        blocking(move || excel_dialog(&app).set_file_name(name).blocking_save_file()).await?;
    let Some(target) = target else {
        return Ok(false);
    };
    let target = target.into_path().map_err(|_| Error::File)?;
    std::fs::write(target, content).map_err(|_| Error::File)?;
    Ok(true)
}

/// 화면이 파일 경로를 정하지 못하게 하려고 마지막에 고른 경로는 여기에서만 기억한다.
async fn read_picked(
    app: AppHandle,
    last: &LastFile,
    again: bool,
) -> Result<Option<Vec<u8>>, Error> {
    let previous = last.0.lock().unwrap().clone().filter(|_| again);
    let file = match previous {
        Some(file) => file,
        None => match blocking(move || excel_dialog(&app).blocking_pick_file()).await? {
            Some(file) => file.into_path().map_err(|_| Error::File)?,
            None => return Ok(None),
        },
    };
    let content = std::fs::read(&file).map_err(|_| Error::File)?;
    *last.0.lock().unwrap() = Some(file);
    Ok(Some(content))
}

/// 저장하기 전의 결과 파일.
#[derive(Default)]
struct ReceivedFile(Mutex<Option<Vec<u8>>>);

#[derive(Default)]
struct LastFile(Mutex<Option<PathBuf>>);

fn excel_dialog(app: &AppHandle) -> FileDialogBuilder<Wry> {
    let dialog = app.dialog().file().add_filter("엑셀", &["xlsx"]);
    match app.get_webview_window("main") {
        Some(window) => dialog.set_parent(&window),
        None => dialog,
    }
}

/// 파일을 고르는 동안 다른 요청이 멈추지 않게 한다.
async fn blocking<T: Send + 'static>(
    work: impl FnOnce() -> T + Send + 'static,
) -> Result<T, Error> {
    tauri::async_runtime::spawn_blocking(work)
        .await
        .map_err(|_| Error::File)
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
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .manage(LastFile::default())
        .manage(ReceivedFile::default())
        .setup(|app| {
            app.manage(Client::new(&api_url(), CredentialStore::new(IDENTIFIER)?)?);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            login,
            restore,
            change_password,
            logout,
            request,
            save_file,
            upload_file,
            exchange_file,
            save_received,
            open_link
        ])
        .run(tauri::generate_context!())
        .expect("앱을 시작하지 못했습니다");
}
