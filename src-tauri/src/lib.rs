use std::net::{SocketAddr, TcpStream};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use tauri::{Manager, RunEvent};
use tauri_plugin_shell::process::{CommandChild, CommandEvent};
use tauri_plugin_shell::ShellExt;

/// Default port of the bundled bible-api. Keep in sync with scripts/config.mjs.
const DEFAULT_API_PORT: u16 = 31001;

/// Port of the bundled bible-api. A dev session may move it with FOURFOLD_API_PORT
/// (set by scripts/dev.mjs, which builds the UI for the same port). A release build
/// ignores the variable, because its UI is compiled for the default port.
fn api_port() -> u16 {
    if cfg!(debug_assertions) {
        if let Some(port) = std::env::var("FOURFOLD_API_PORT").ok().and_then(|p| p.parse().ok()) {
            return port;
        }
    }
    DEFAULT_API_PORT
}

/// The running bible-api process, killed when the app exits.
struct Backend(Mutex<Option<CommandChild>>);

fn start_backend(app: &tauri::App) -> Result<CommandChild, Box<dyn std::error::Error>> {
    let api_dir = app.path().resource_dir()?.join("bible-api");
    let data_dir = app.path().app_data_dir()?;
    std::fs::create_dir_all(&data_dir)?;

    let (mut events, child) = app
        .shell()
        .sidecar("node")?
        .arg(api_dir.join("desktop.js"))
        .current_dir(&api_dir)
        .env("PORT", api_port().to_string())
        .env("HOST", "127.0.0.1")
        .env("DATA_DIR", &data_dir)
        .env("NODE_ENV", "production")
        .spawn()?;

    tauri::async_runtime::spawn(async move {
        while let Some(event) = events.recv().await {
            match event {
                CommandEvent::Stdout(line) => print!("[bible-api] {}", String::from_utf8_lossy(&line)),
                CommandEvent::Stderr(line) => eprint!("[bible-api] {}", String::from_utf8_lossy(&line)),
                CommandEvent::Terminated(status) => {
                    eprintln!("[bible-api] exited with {:?}", status.code)
                }
                _ => {}
            }
        }
    });

    Ok(child)
}

/// Shows the main window once the API accepts connections (or after a timeout),
/// so the login screen never talks to a backend that is still starting.
fn show_when_backend_ready(app: &tauri::App) {
    let Some(window) = app.get_webview_window("main") else { return };
    std::thread::spawn(move || {
        let addr = SocketAddr::from(([127, 0, 0, 1], api_port()));
        let deadline = Instant::now() + Duration::from_secs(20);
        while Instant::now() < deadline
            && TcpStream::connect_timeout(&addr, Duration::from_millis(200)).is_err()
        {
            std::thread::sleep(Duration::from_millis(150));
        }
        let _ = window.show();
        let _ = window.set_focus();
    });
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .setup(|app| {
            let child = start_backend(app)?;
            app.manage(Backend(Mutex::new(Some(child))));
            show_when_backend_ready(app);
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building the Tauri application")
        .run(|app, event| {
            if let RunEvent::Exit = event {
                if let Some(child) = app.state::<Backend>().0.lock().unwrap().take() {
                    let _ = child.kill();
                }
            }
        });
}
