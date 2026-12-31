//! 두 앱이 함께 쓰는 창, 트레이, 알림, 자동 실행, 업데이트.
//!
//! 알림을 받을 수 있는 동안에는 창을 닫아도 트레이에 남는다. 로그인 화면처럼 알림이 없는 동안 닫으면 끝난다.

pub mod commands;
pub mod update;

use std::sync::Mutex;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{App, AppHandle, Builder, Emitter, Manager, Window, WindowEvent, Wry};
use tauri_plugin_autostart::MacosLauncher;

const WINDOW: &str = "main";

/// 컴퓨터를 켤 때 저절로 시작하면 창을 띄우지 않고 트레이에만 둔다.
const HIDDEN: &str = "--hidden";

/// 화면이 알려준 상태.
#[derive(Default)]
struct State(Mutex<Status>);

#[derive(Default, Clone, Copy)]
struct Status {
    /// 창을 닫아도 트레이에 남아 알린다.
    resident: bool,
    /// 저장하지 않은 내용이 있어 끝내기 전에 물어야 한다.
    unsaved: bool,
    /// 개발할 때 자동 실행을 켠 것으로 보여준다. 실제로 등록하지는 않는다.
    #[cfg(debug_assertions)]
    autostart: bool,
}

/// 공통 기능을 더한다. 앱을 하나만 켜는 플러그인이 맨 먼저여야 하므로 다른 플러그인보다 먼저 부른다.
pub fn builder() -> Builder<Wry> {
    Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| show(app)))
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            Some(vec![HIDDEN]),
        ))
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(State::default())
        .manage(update::Found::default())
        .on_window_event(on_window_event)
}

/// 트레이를 만들고 창을 보여준다.
pub fn setup(app: &App) -> tauri::Result<()> {
    let open = MenuItem::with_id(app, "open", "열기", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "끝내기", true, None::<&str>)?;
    let mut tray = TrayIconBuilder::new()
        .tooltip(&app.package_info().name)
        .menu(&Menu::with_items(app, &[&open, &quit])?)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "open" => show(app),
            "quit" => request_quit(app),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;
    if !std::env::args().any(|argument| argument == HIDDEN) {
        show(app.handle());
    }
    Ok(())
}

pub(crate) fn show(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(WINDOW) {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

fn status(app: &AppHandle) -> Status {
    *app.state::<State>().0.lock().unwrap()
}

/// 저장하지 않은 내용이 있으면 화면이 먼저 묻는다.
fn request_quit(app: &AppHandle) {
    if status(app).unsaved {
        show(app);
        let _ = app.emit("quit-requested", ());
    } else {
        app.exit(0);
    }
}

fn on_window_event(window: &Window, event: &WindowEvent) {
    if let WindowEvent::CloseRequested { api, .. } = event
        && status(window.app_handle()).resident
    {
        // 창만 숨기므로 입력하던 내용은 그대로 남는다.
        api.prevent_close();
        let _ = window.hide();
        let _ = window.emit("window-hidden", ());
    }
}
