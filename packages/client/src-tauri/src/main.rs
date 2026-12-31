// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod ai;
mod ai_credentials;
mod ai_stream;
mod implement;
mod updater;
mod utils;

use std::sync::Mutex;
use tauri::Manager;
use utils::file_open::{
    detect_launch_file, handle_opened_event, take_launch_file_path, LaunchFilePath,
};

/// Return the file path that the OS asked us to open on launch
/// (double-click / "Open with" / command-line argument), if any.
/// The value is consumed on first read to avoid re-opening the same
/// file on subsequent frontend reloads.
#[tauri::command]
fn get_launch_file_path(state: tauri::State<'_, LaunchFilePath>) -> Option<String> {
    take_launch_file_path(state)
}

fn main() {
    tauri::Builder::default()
        .enable_macos_default_menu(false)
        .manage(updater::Pending::default())
        .manage(ai::Requests::default())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        // Persist window size / position / maximized state across launches.
        // The plugin auto-attaches listeners to every window and stores state
        // in `$APPCONFIG/.window-state.json`.
        .plugin(tauri_plugin_window_state::Builder::new().build())
        .setup(|app| {
            if updater::enabled(app.handle()) {
                app.handle()
                    .plugin(tauri_plugin_updater::Builder::new().build())?;
            }
            // Capture the file (if any) that the OS launched us with.
            let launch_file = detect_launch_file();
            app.manage(LaunchFilePath(Mutex::new(launch_file)));

            #[cfg(target_os = "macos")]
            implement::edit_shortcuts::install();
            let _ = implement::system_tray::install(app);

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_launch_file_path,
            updater::update_mode,
            updater::check_update,
            updater::download_update,
            updater::install_update,
            updater::discard_update,
            updater::cancel_update,
            ai::generate_ai,
            ai::list_ai_models,
            ai::cancel_ai,
            ai_credentials::ai_key_saved,
            ai_credentials::update_ai_key,
            utils::fs_attrs::check_hidden_attrs,
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|app, event| {
            // macOS Cmd+Q can bypass a window close request. Let the WebView flush
            // pending edits first. Once the main window is gone, allow the exit.
            if let tauri::RunEvent::ExitRequested {
                api, code: None, ..
            } = &event
            {
                if let Some(window) = app.get_webview_window("main") {
                    api.prevent_exit();
                    utils::base::restore_and_focus_window(app, "main");
                    let _ = window.close();
                    return;
                }
            }
            handle_opened_event(app, event);
        });
}
