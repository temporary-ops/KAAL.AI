//! KAAL desktop shell.
//!
//! Runs the web UI in a native window, manages the bundled llama.cpp engine,
//! and keeps KAAL alive in the system tray so nudges keep working when the
//! window is closed.

mod llm;
#[cfg(windows)]
mod win_job;

use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Manager, RunEvent, WindowEvent,
};

fn show_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        // A second launch focuses the running instance instead
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| show_main_window(app)))
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_dialog::init())
        // "Start KAAL when I log in" (Settings); launched minimized to the tray
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            Some(vec!["--minimized"]),
        ))
        .manage(llm::LlmState::default())
        .invoke_handler(tauri::generate_handler![
            llm::system_info,
            llm::model_status,
            llm::download_model,
            llm::cancel_download,
            llm::delete_model,
            llm::start_llm_server,
            llm::stop_llm_server,
            llm::llm_server_status,
            llm::reset_gpu_probe,
            llm::export_backup,
        ])
        .setup(|app| {
            // A previous run may have been killed before it could stop the engine
            llm::cleanup_stale(app.handle());

            // Started at login: stay in the tray instead of opening a window
            if std::env::args().any(|a| a == "--minimized") {
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.hide();
                }
            }

            // Stop the engine on logout / kill / Ctrl-C too, not only on Quit
            #[cfg(unix)]
            {
                let handle = app.handle().clone();
                tauri::async_runtime::spawn(async move {
                    use tokio::signal::unix::{signal, SignalKind};
                    let (Ok(mut term), Ok(mut int), Ok(mut hup)) = (
                        signal(SignalKind::terminate()),
                        signal(SignalKind::interrupt()),
                        signal(SignalKind::hangup()),
                    ) else {
                        return;
                    };
                    tokio::select! {
                        _ = term.recv() => {}
                        _ = int.recv() => {}
                        _ = hup.recv() => {}
                    }
                    llm::shutdown(&handle);
                    handle.exit(0);
                });
            }

            let open = MenuItem::with_id(app, "open", "Open KAAL", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Quit KAAL", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&open, &quit])?;
            TrayIconBuilder::with_id("kaal-tray")
                .icon(app.default_window_icon().cloned().expect("app icon"))
                .tooltip("KAAL")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "open" => show_main_window(app),
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
                        show_main_window(tray.app_handle());
                    }
                })
                .build(app)?;
            Ok(())
        })
        .on_window_event(|window, event| {
            // Closing the window keeps KAAL running in the tray
            if let WindowEvent::CloseRequested { api, .. } = event {
                if window.label() == "main" {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .build(tauri::generate_context!())
        .expect("error while building KAAL");

    app.run(|app, event| {
        if let RunEvent::Exit = event {
            llm::shutdown(app);
        }
    });
}
