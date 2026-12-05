//! Local AI engine management: model files, downloads and the llama-server
//! sidecar. The web UI talks to these commands via `invoke` (see
//! src/services/local-ai/desktop.ts) and to llama-server over
//! http://127.0.0.1:<port>.

use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use futures_util::StreamExt;
use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_shell::process::{CommandChild, CommandEvent};
use tauri_plugin_shell::ShellExt;
use tokio::io::AsyncWriteExt;

/// Models may only be downloaded from here.
const ALLOWED_DOWNLOAD_PREFIX: &str = "https://huggingface.co/";
const CONTEXT_SIZE: &str = "8192";
const STARTUP_TIMEOUT: Duration = Duration::from_secs(180);

struct RunningServer {
    child: CommandChild,
    port: u16,
    model_file: String,
}

#[derive(Default)]
pub struct LlmState {
    server: Mutex<Option<RunningServer>>,
    cancel_download: AtomicBool,
    downloading: AtomicBool,
}

#[derive(Serialize)]
pub struct SystemInfo {
    total_memory_gb: f64,
    os: String,
    arch: String,
}

#[derive(Serialize)]
pub struct ModelFileStatus {
    installed: bool,
    path: String,
    size_bytes: u64,
}

#[derive(Serialize, Clone)]
pub struct ServerStatus {
    running: bool,
    port: Option<u16>,
    model_file: Option<String>,
}

#[derive(Serialize, Clone)]
struct DownloadProgress {
    file: String,
    downloaded: u64,
    total: Option<u64>,
}

type CmdResult<T> = Result<T, String>;

fn pid_file(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_local_data_dir().ok().map(|d| d.join("llama-server.pid"))
}

/// Kill a llama-server left behind by a previous run (crash, forced quit).
/// Only kills the recorded PID, and only if it really is llama-server.
pub fn cleanup_stale(app: &AppHandle) {
    let Some(path) = pid_file(app) else { return };
    let Ok(text) = std::fs::read_to_string(&path) else { return };
    if let Ok(pid) = text.trim().parse::<u32>() {
        if let Ok(mut sys) = sysinfo::System::new() {
            let pid = sysinfo::Pid::from_u32(pid);
            sys.refresh_processes(sysinfo::ProcessesToUpdate::Some(&[pid]), true);
            if let Some(proc_) = sys.process(pid) {
                if proc_.name().to_string_lossy().contains("llama-server") {
                    proc_.kill();
                }
            }
        }
    }
    let _ = std::fs::remove_file(path);
}

fn models_dir(app: &AppHandle) -> CmdResult<PathBuf> {
    let dir = app
        .path()
        .app_local_data_dir()
        .map_err(|e| format!("No app data directory: {e}"))?
        .join("models");
    std::fs::create_dir_all(&dir).map_err(|e| format!("Can't create {}: {e}", dir.display()))?;
    Ok(dir)
}

/// Only plain `*.gguf` file names: no paths, no traversal.
fn validate_file_name(file: &str) -> CmdResult<()> {
    let ok = file.ends_with(".gguf")
        && !file.contains('/')
        && !file.contains('\\')
        && !file.contains("..")
        && file.len() < 200;
    if ok {
        Ok(())
    } else {
        Err(format!("Invalid model file name: {file}"))
    }
}

fn model_path(app: &AppHandle, file: &str) -> CmdResult<PathBuf> {
    validate_file_name(file)?;
    Ok(models_dir(app)?.join(file))
}

#[tauri::command]
pub fn system_info() -> SystemInfo {
    // 0 means "unknown" (the UI then recommends the default model)
    let total = sysinfo::System::new()
        .map(|mut sys| {
            sys.refresh_memory();
            sys.total_memory()
        })
        .unwrap_or(0);
    SystemInfo {
        total_memory_gb: (total as f64 / 1_073_741_824.0 * 10.0).round() / 10.0,
        os: std::env::consts::OS.to_string(),
        arch: std::env::consts::ARCH.to_string(),
    }
}

#[tauri::command]
pub fn model_status(app: AppHandle, file: String) -> CmdResult<ModelFileStatus> {
    let path = model_path(&app, &file)?;
    let size = std::fs::metadata(&path).map(|m| m.len()).unwrap_or(0);
    Ok(ModelFileStatus {
        installed: size > 0,
        path: path.display().to_string(),
        size_bytes: size,
    })
}

/// Download a model to the app data dir. Resumes a previous partial download.
#[tauri::command]
pub async fn download_model(
    app: AppHandle,
    state: State<'_, LlmState>,
    url: String,
    file: String,
) -> CmdResult<()> {
    if !url.starts_with(ALLOWED_DOWNLOAD_PREFIX) {
        return Err("Models can only be downloaded from huggingface.co".into());
    }
    let dest = model_path(&app, &file)?;
    if state.downloading.swap(true, Ordering::SeqCst) {
        return Err("A download is already in progress".into());
    }
    state.cancel_download.store(false, Ordering::SeqCst);
    let result = download_inner(&app, &state, &url, &file, &dest).await;
    state.downloading.store(false, Ordering::SeqCst);
    result
}

async fn download_inner(
    app: &AppHandle,
    state: &State<'_, LlmState>,
    url: &str,
    file: &str,
    dest: &PathBuf,
) -> CmdResult<()> {
    let part = dest.with_extension("gguf.part");
    let already = tokio::fs::metadata(&part).await.map(|m| m.len()).unwrap_or(0);

    let client = reqwest::Client::builder()
        .user_agent("KAAL-desktop")
        .connect_timeout(Duration::from_secs(20))
        .build()
        .map_err(|e| e.to_string())?;
    let mut req = client.get(url);
    if already > 0 {
        req = req.header(reqwest::header::RANGE, format!("bytes={already}-"));
    }
    let resp = req.send().await.map_err(|e| format!("Download failed: {e}"))?;
    let status = resp.status();
    if !status.is_success() {
        return Err(format!("Download failed: HTTP {status}"));
    }
    let resuming = status == reqwest::StatusCode::PARTIAL_CONTENT;
    let mut downloaded = if resuming { already } else { 0 };
    let total = resp.content_length().map(|len| len + downloaded);

    let mut out = tokio::fs::OpenOptions::new()
        .create(true)
        .write(true)
        .append(resuming)
        .truncate(!resuming)
        .open(&part)
        .await
        .map_err(|e| format!("Can't write {}: {e}", part.display()))?;

    let mut stream = resp.bytes_stream();
    let mut last_emit = Instant::now() - Duration::from_secs(1);
    while let Some(chunk) = stream.next().await {
        if state.cancel_download.load(Ordering::SeqCst) {
            out.flush().await.ok();
            return Err("Download cancelled".into());
        }
        let chunk = chunk.map_err(|e| format!("Download interrupted: {e}. Try again to resume."))?;
        out.write_all(&chunk).await.map_err(|e| format!("Disk write failed: {e}"))?;
        downloaded += chunk.len() as u64;
        if last_emit.elapsed() > Duration::from_millis(250) {
            last_emit = Instant::now();
            let _ = app.emit(
                "model-download-progress",
                DownloadProgress { file: file.to_string(), downloaded, total },
            );
        }
    }
    out.flush().await.map_err(|e| e.to_string())?;
    drop(out);

    if let Some(t) = total {
        if downloaded < t {
            return Err("Download ended early. Try again to resume.".into());
        }
    }
    tokio::fs::rename(&part, dest).await.map_err(|e| e.to_string())?;
    let _ = app.emit(
        "model-download-progress",
        DownloadProgress { file: file.to_string(), downloaded, total },
    );
    Ok(())
}

#[tauri::command]
pub fn cancel_download(state: State<'_, LlmState>) {
    state.cancel_download.store(true, Ordering::SeqCst);
}

#[tauri::command]
pub fn delete_model(app: AppHandle, state: State<'_, LlmState>, file: String) -> CmdResult<()> {
    let path = model_path(&app, &file)?;
    stop_server(&state);
    for p in [path.clone(), path.with_extension("gguf.part")] {
        if p.exists() {
            remove_with_retry(&p)?;
        }
    }
    Ok(())
}

/// Windows keeps a file locked until the process that had it open has fully
/// exited, which can take a moment after kill(). Retry for up to ~3 s.
fn remove_with_retry(p: &std::path::Path) -> CmdResult<()> {
    let mut last = None;
    for _ in 0..15 {
        match std::fs::remove_file(p) {
            Ok(()) => return Ok(()),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(()),
            Err(e) => last = Some(e),
        }
        std::thread::sleep(Duration::from_millis(200));
    }
    Err(format!("Can't delete {}: {}", p.display(), last.map(|e| e.to_string()).unwrap_or_default()))
}

fn free_port() -> CmdResult<u16> {
    std::net::TcpListener::bind(("127.0.0.1", 0))
        .and_then(|l| l.local_addr())
        .map(|a| a.port())
        .map_err(|e| format!("No free port: {e}"))
}

fn stop_server(state: &State<'_, LlmState>) {
    if let Some(server) = state.server.lock().unwrap().take() {
        let _ = server.child.kill();
    }
}

fn clear_pid_file(app: &AppHandle) {
    if let Some(p) = pid_file(app) {
        let _ = std::fs::remove_file(p);
    }
}

/// Start llama-server with the given model (or reuse it if already running).
#[tauri::command]
pub async fn start_llm_server(
    app: AppHandle,
    state: State<'_, LlmState>,
    file: String,
) -> CmdResult<ServerStatus> {
    {
        let guard = state.server.lock().unwrap();
        if let Some(s) = guard.as_ref() {
            if s.model_file == file {
                return Ok(ServerStatus { running: true, port: Some(s.port), model_file: Some(file) });
            }
        }
    }
    stop_server(&state);

    let path = model_path(&app, &file)?;
    if !path.exists() {
        return Err(format!("{file} is not downloaded yet"));
    }
    let port = free_port()?;
    let threads = std::thread::available_parallelism().map(|n| n.get()).unwrap_or(4).clamp(2, 8);

    let (mut rx, child) = app
        .shell()
        .sidecar("kaal-llama-server")
        .map_err(|e| format!("Bundled AI engine missing: {e}"))?
        .args([
            "--model",
            &path.display().to_string(),
            "--host",
            "127.0.0.1",
            "--port",
            &port.to_string(),
            "--ctx-size",
            CONTEXT_SIZE,
            "--threads",
            &threads.to_string(),
            "--n-gpu-layers",
            "99",
            "--jinja",
            "--no-webui",
        ])
        .spawn()
        .map_err(|e| format!("Couldn't start the AI engine: {e}"))?;

    // Keep the last lines of output for error messages
    let log = std::sync::Arc::new(Mutex::new(Vec::<String>::new()));
    let log_writer = log.clone();
    tauri::async_runtime::spawn(async move {
        while let Some(event) = rx.recv().await {
            let line = match event {
                CommandEvent::Stdout(b) | CommandEvent::Stderr(b) => String::from_utf8_lossy(&b).trim().to_string(),
                CommandEvent::Terminated(t) => format!("llama-server exited ({:?})", t.code),
                _ => continue,
            };
            if line.is_empty() {
                continue;
            }
            #[cfg(debug_assertions)]
            println!("[llama-server] {line}");
            let mut l = log_writer.lock().unwrap();
            l.push(line);
            if l.len() > 40 {
                l.remove(0);
            }
        }
    });

    if let Some(p) = pid_file(&app) {
        let _ = std::fs::write(p, child.pid().to_string());
    }
    #[cfg(windows)]
    crate::win_job::adopt(child.pid());
    *state.server.lock().unwrap() = Some(RunningServer { child, port, model_file: file.clone() });

    // Wait for the model to load
    let client = reqwest::Client::new();
    let started = Instant::now();
    loop {
        if let Ok(r) = client
            .get(format!("http://127.0.0.1:{port}/health"))
            .timeout(Duration::from_secs(2))
            .send()
            .await
        {
            if r.status().is_success() {
                return Ok(ServerStatus { running: true, port: Some(port), model_file: Some(file) });
            }
        }
        let exited = log.lock().unwrap().iter().any(|l| l.starts_with("llama-server exited"));
        if exited || started.elapsed() > STARTUP_TIMEOUT {
            stop_server(&state);
            let tail = log.lock().unwrap().iter().rev().take(4).cloned().collect::<Vec<_>>();
            let detail = tail.into_iter().rev().collect::<Vec<_>>().join(" | ");
            return Err(if exited {
                format!("The AI engine stopped while loading the model. {detail}")
            } else {
                "The AI engine took too long to load the model.".into()
            });
        }
        tokio::time::sleep(Duration::from_millis(400)).await;
    }
}

#[tauri::command]
pub fn stop_llm_server(app: AppHandle, state: State<'_, LlmState>) {
    stop_server(&state);
    clear_pid_file(&app);
}

#[tauri::command]
pub fn llm_server_status(state: State<'_, LlmState>) -> ServerStatus {
    match state.server.lock().unwrap().as_ref() {
        Some(s) => ServerStatus { running: true, port: Some(s.port), model_file: Some(s.model_file.clone()) },
        None => ServerStatus { running: false, port: None, model_file: None },
    }
}

/// Called on app exit so llama-server never outlives KAAL.
pub fn shutdown(app: &AppHandle) {
    if let Some(state) = app.try_state::<LlmState>() {
        if let Some(server) = state.server.lock().unwrap().take() {
            let _ = server.child.kill();
        }
    }
    clear_pid_file(app);
}

/// Save a backup through the native "Save as" dialog. Returns the saved path,
/// or None if the user cancelled.
#[tauri::command]
pub async fn export_backup(app: AppHandle, contents: String, suggested_name: String) -> CmdResult<Option<String>> {
    use tauri_plugin_dialog::DialogExt;
    let picked = app
        .dialog()
        .file()
        .set_title("Save KAAL backup")
        .set_file_name(&suggested_name)
        .add_filter("KAAL backup", &["json"])
        .blocking_save_file();
    let Some(path) = picked else { return Ok(None) };
    let path = path.into_path().map_err(|e| e.to_string())?;
    std::fs::write(&path, contents).map_err(|e| format!("Couldn't save the backup: {e}"))?;
    Ok(Some(path.display().to_string()))
}
