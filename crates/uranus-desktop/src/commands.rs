//! 화면에서 부르는 명령.

use crate::{State, WINDOW, show};
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_opener::OpenerExt;
use uranus_client::{Error, web_address};

/// 글에 있는 주소를 기본 브라우저로 연다.
#[tauri::command]
pub fn open_link(app: AppHandle, url: String) -> Result<(), Error> {
    app.opener()
        .open_url(web_address(&url)?, None::<&str>)
        .map_err(|_| Error::InvalidAddress)
}

/// 창을 닫아도 트레이에 남을지 정한다. 알림을 받을 수 있는 동안에만 남는다.
#[tauri::command]
pub fn set_resident(app: AppHandle, resident: bool) {
    app.state::<State>().0.lock().unwrap().resident = resident;
}

/// 저장하지 않은 내용이 있으면 끝내기 전에 `quit-requested`로 화면에 묻는다.
#[tauri::command]
pub fn set_unsaved(app: AppHandle, unsaved: bool) {
    app.state::<State>().0.lock().unwrap().unsaved = unsaved;
}

#[tauri::command]
pub fn quit(app: AppHandle) {
    app.exit(0);
}

/// 운영체제 알림을 보여준다. 누르면 창을 열고 `target`을 `notification-opened`로 화면에 돌려준다.
/// `only_hidden`이면 창이 보이지 않을 때만 알린다.
#[tauri::command]
pub fn notify(app: AppHandle, title: String, body: String, target: String, only_hidden: bool) {
    let visible = app
        .get_webview_window(WINDOW)
        .is_some_and(|window| window.is_visible().unwrap_or(false));
    if !(only_hidden && visible) {
        toast(app, &title, &body, target);
    }
}

#[cfg(windows)]
fn toast(app: AppHandle, title: &str, body: &str, target: String) {
    use tauri_winrt_notification::Toast;

    // 설치한 앱만 자기 이름으로 알릴 수 있다. 개발할 때는 PowerShell의 이름을 빌린다.
    let identifier = if cfg!(debug_assertions) {
        Toast::POWERSHELL_APP_ID.to_owned()
    } else {
        app.config().identifier.clone()
    };
    // 알림을 꺼 둔 컴퓨터에서는 실패한다. 화면에는 그대로 보이므로 넘어간다.
    let _ = Toast::new(&identifier)
        .title(title)
        .text1(body)
        .on_activated(move |_| {
            show(&app);
            let _ = app.emit("notification-opened", &target);
            Ok(())
        })
        .show();
}

#[cfg(not(windows))]
fn toast(_app: AppHandle, _title: &str, _body: &str, _target: String) {}

/// 컴퓨터를 켤 때 저절로 시작할지 확인하거나 바꾼다. `enabled`가 없으면 확인만 한다.
#[tauri::command]
pub fn autostart(app: AppHandle, enabled: Option<bool>) -> Result<bool, Error> {
    // 개발하는 컴퓨터에 개발용 앱이 등록되지 않게 한다.
    #[cfg(debug_assertions)]
    {
        let state = app.state::<State>();
        let mut status = state.0.lock().unwrap();
        status.autostart = enabled.unwrap_or(status.autostart);
        Ok(status.autostart)
    }
    #[cfg(not(debug_assertions))]
    {
        use tauri_plugin_autostart::ManagerExt;

        let launcher = app.autolaunch();
        match enabled {
            Some(true) => launcher.enable(),
            Some(false) if launcher.is_enabled().unwrap_or(false) => launcher.disable(),
            _ => Ok(()),
        }
        .and_then(|()| launcher.is_enabled())
        .map_err(|_| Error::System)
    }
}
