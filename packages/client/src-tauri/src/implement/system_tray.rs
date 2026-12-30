use tauri::{
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    App, Manager,
};

use crate::utils::base::restore_and_focus_window;

pub fn install(app: &mut App) -> Result<(), tauri::Error> {
    let system_tray = TrayIconBuilder::with_id("tray")
        .icon(app.default_window_icon().unwrap().clone())
        .build(app)?;

    system_tray.on_tray_icon_event(|tray, event| {
        if let TrayIconEvent::Click {
            button: MouseButton::Left,
            button_state: MouseButtonState::Up,
            ..
        } = event
        {
            if let Some(window) = tray.app_handle().get_webview_window("main") {
                let is_minimized = window.is_minimized().unwrap_or(false);
                let is_visible = window.is_visible().unwrap_or(true);

                if is_minimized || !is_visible {
                    restore_and_focus_window(tray.app_handle(), "main");
                } else {
                    let _ = window.hide();
                }
            }
        }
    });

    Ok(())
}
