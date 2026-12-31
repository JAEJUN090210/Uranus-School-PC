//! 새 버전의 확인과 설치. 서명이 우리 키와 맞는 설치 파일만 설치된다.

use std::sync::Mutex;
use tauri::{AppHandle, Manager};
use tauri_plugin_updater::{Update, UpdaterExt};
use uranus_client::Error;

/// 마지막으로 찾은 새 버전.
#[derive(Default)]
pub(crate) struct Found(Mutex<Option<Update>>);

/// 새 버전이 있으면 그 버전이다. 개발하는 중에는 확인하지 않는다.
#[tauri::command]
pub async fn check_update(app: AppHandle) -> Result<Option<String>, Error> {
    if cfg!(debug_assertions) {
        return Ok(None);
    }
    let updater = app.updater().map_err(|_| Error::System)?;
    let update = updater.check().await.map_err(|_| Error::System)?;
    let version = update.as_ref().map(|update| update.version.clone());
    *app.state::<Found>().0.lock().unwrap() = update;
    Ok(version)
}

/// 찾은 새 버전을 받아 설치한다. 성공하면 앱이 끝나고 설치가 끝난 뒤 다시 켜진다.
#[tauri::command]
pub async fn install_update(app: AppHandle) -> Result<(), Error> {
    let update = app.state::<Found>().0.lock().unwrap().clone();
    update
        .ok_or(Error::System)?
        .download_and_install(|_, _| {}, || {})
        .await
        .map_err(|_| Error::System)?;
    app.restart()
}
