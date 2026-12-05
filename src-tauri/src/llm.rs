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
    api_key: String,
    model_file: String,
    engine: Engine,
    accelerator: Option<String>,
}

/// Which bundled llama-server build is running.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
enum Engine {
    Cpu,
    Vulkan,
}

impl Engine {
    fn sidecar(self) -> &'static str {
        match self {
            Engine::Cpu => "kaal-llama-server",
            Engine::Vulkan => "kaal-llama-server-vulkan",
        }
    }
    fn label(self) -> &'static str {
        match self {
            Engine::Cpu => "cpu",
            Engine::Vulkan => "vulkan",
        }
    }
}

/// Result of probing the Vulkan engine once per session.
#[derive(Clone)]
enum GpuProbe {
    /// GPU name, e.g. "NVIDIA GeForce RTX 3060"
    Gpu(String),
    /// Why the GPU engine can't be used
    Unavailable(String),
}

#[derive(Default)]
pub struct LlmState {
    server: Mutex<Option<RunningServer>>,
    cancel_download: AtomicBool,
    downloading: AtomicBool,
    gpu_probe: Mutex<Option<GpuProbe>>,
    /// Serialises engine starts so concurrent calls can't spawn two engines
    start_lock: tokio::sync::Mutex<()>,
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
    /// Shipped inside the app (can't be removed)
    bundled: bool,
    path: String,
    size_bytes: u64,
}

#[derive(Serialize, Clone)]
pub struct ServerStatus {
    running: bool,
    port: Option<u16>,
    /// Per-launch key the engine requires, so other local programs and web
    /// pages can't use it
    api_key: Option<String>,
    model_file: Option<String>,
    /// "vulkan" or "cpu" (macOS: "cpu" build that uses Metal)
    engine: Option<String>,
    /// GPU in use, if any
    accelerator: Option<String>,
    /// Whether this build ships the Vulkan GPU engine
    gpu_engine_available: bool,
    /// Why the GPU isn't being used (when GPU acceleration is on)
    gpu_error: Option<String>,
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

/// Where a downloaded model lives (or will be downloaded to).
fn model_path(app: &AppHandle, file: &str) -> CmdResult<PathBuf> {
    validate_file_name(file)?;
    Ok(models_dir(app)?.join(file))
}

/// A model shipped inside the app bundle (resources/models/), if present.
fn bundled_model_path(app: &AppHandle, file: &str) -> Option<PathBuf> {
    validate_file_name(file).ok()?;
    let p = app.path().resource_dir().ok()?.join("models").join(file);
    p.is_file().then_some(p)
}

/// The model file to load: a downloaded copy wins, else the bundled one.
fn resolve_model(app: &AppHandle, file: &str) -> CmdResult<Option<PathBuf>> {
    let downloaded = model_path(app, file)?;
    if std::fs::metadata(&downloaded).map(|m| m.len() > 0).unwrap_or(false) {
        return Ok(Some(downloaded));
    }
    Ok(bundled_model_path(app, file))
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
    let bundled = bundled_model_path(&app, &file).is_some();
    let path = resolve_model(&app, &file)?;
    let size = path.as_ref().and_then(|p| std::fs::metadata(p).ok()).map(|m| m.len()).unwrap_or(0);
    Ok(ModelFileStatus {
        installed: size > 0,
        bundled,
        path: path.map(|p| p.display().to_string()).unwrap_or_default(),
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
    if !path.exists() && bundled_model_path(&app, &file).is_some() {
        return Err("This model is included with KAAL and can't be removed.".into());
    }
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

/// 128-bit random key, hex encoded.
fn random_key() -> CmdResult<String> {
    let mut bytes = [0u8; 16];
    getrandom::fill(&mut bytes).map_err(|e| format!("No secure random source: {e}"))?;
    Ok(bytes.iter().map(|b| format!("{b:02x}")).collect())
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

/// Path of a bundled sidecar (Tauri places them next to the main executable).
fn sidecar_path(name: &str) -> Option<PathBuf> {
    let dir = std::env::current_exe().ok()?.parent()?.to_path_buf();
    let p = dir.join(format!("{name}{}", std::env::consts::EXE_SUFFIX));
    p.exists().then_some(p)
}

fn gpu_engine_available() -> bool {
    sidecar_path(Engine::Vulkan.sidecar()).is_some()
}

/// Parse `llama-server --list-devices` output: "  Vulkan0: NAME (8192 MiB, 7000 MiB free)".
fn parse_devices(output: &str) -> Vec<String> {
    output
        .lines()
        .filter_map(|l| {
            let l = l.trim();
            let (id, rest) = l.split_once(':')?;
            if !id.starts_with("Vulkan") {
                return None;
            }
            let name = rest.trim();
            let name = name.rsplit_once(" (").map(|(n, _)| n).unwrap_or(name).trim();
            (!name.is_empty()).then(|| name.to_string())
        })
        .collect()
}

/// Ask the Vulkan engine which GPUs it can use. Cached for the session.
async fn probe_gpu(app: &AppHandle, state: &State<'_, LlmState>) -> GpuProbe {
    if let Some(p) = state.gpu_probe.lock().unwrap().clone() {
        return p;
    }
    let probe = match app.shell().sidecar(Engine::Vulkan.sidecar()) {
        Err(e) => GpuProbe::Unavailable(format!("GPU engine missing: {e}")),
        Ok(cmd) => match tokio::time::timeout(Duration::from_secs(20), cmd.args(["--list-devices"]).output()).await {
            Err(_) => GpuProbe::Unavailable("The GPU driver didn't respond.".into()),
            Ok(Err(e)) => GpuProbe::Unavailable(format!("The GPU engine couldn't start: {e}")),
            Ok(Ok(out)) => {
                let text = format!("{}\n{}", String::from_utf8_lossy(&out.stdout), String::from_utf8_lossy(&out.stderr));
                let devices = parse_devices(&text);
                if !out.status.success() {
                    // Typically a missing Vulkan driver (vulkan-1.dll / libvulkan.so.1)
                    GpuProbe::Unavailable("Vulkan isn't available on this computer. Updating your graphics driver may enable it.".into())
                } else if let Some(first) = devices.into_iter().next() {
                    GpuProbe::Gpu(first)
                } else {
                    GpuProbe::Unavailable("No Vulkan-capable graphics card was found.".into())
                }
            }
        },
    };
    *state.gpu_probe.lock().unwrap() = Some(probe.clone());
    probe
}

fn status_of(s: &RunningServer, gpu_error: Option<String>) -> ServerStatus {
    ServerStatus {
        running: true,
        port: Some(s.port),
        api_key: Some(s.api_key.clone()),
        model_file: Some(s.model_file.clone()),
        engine: Some(s.engine.label().into()),
        accelerator: s.accelerator.clone(),
        gpu_engine_available: gpu_engine_available(),
        gpu_error,
    }
}

/// Start llama-server with the given model (or reuse it if already running).
/// With GPU acceleration on, the Vulkan engine is tried first; if it can't
/// start, KAAL falls back to the CPU engine and reports why.
#[tauri::command]
pub async fn start_llm_server(
    app: AppHandle,
    state: State<'_, LlmState>,
    file: String,
    use_gpu: Option<bool>,
) -> CmdResult<ServerStatus> {
    let use_gpu = use_gpu.unwrap_or(true);
    let _starting = state.start_lock.lock().await;

    // Decide which engine we want before touching the running one
    let mut gpu_error: Option<String> = None;
    let mut want = Engine::Cpu;
    let mut accelerator: Option<String> = None;
    if use_gpu && gpu_engine_available() {
        match probe_gpu(&app, &state).await {
            GpuProbe::Gpu(name) => {
                want = Engine::Vulkan;
                accelerator = Some(name);
            }
            GpuProbe::Unavailable(why) => gpu_error = Some(why),
        }
    }

    {
        let guard = state.server.lock().unwrap();
        if let Some(s) = guard.as_ref() {
            if s.model_file == file && s.engine == want {
                return Ok(status_of(s, gpu_error));
            }
        }
    }
    stop_server(&state);

    let Some(path) = resolve_model(&app, &file)? else {
        return Err(format!("{file} is not downloaded yet"));
    };

    // macOS: the standard engine includes Metal
    if cfg!(target_os = "macos") && use_gpu {
        accelerator = Some("Apple GPU (Metal)".into());
    }

    if want == Engine::Vulkan {
        match spawn_engine(&app, &state, &file, &path, Engine::Vulkan, accelerator.clone(), true).await {
            Ok(()) => {
                let guard = state.server.lock().unwrap();
                return Ok(status_of(guard.as_ref().expect("engine just started"), None));
            }
            Err(e) => {
                // Remember for this session so we don't retry a failing GPU every time
                let why = format!("The GPU engine failed to load the model, so KAAL is using the CPU. ({e})");
                *state.gpu_probe.lock().unwrap() = Some(GpuProbe::Unavailable(why.clone()));
                gpu_error = Some(why);
            }
        }
    }

    let cpu_accel = if cfg!(target_os = "macos") { accelerator } else { None };
    spawn_engine(&app, &state, &file, &path, Engine::Cpu, cpu_accel, use_gpu).await?;
    let guard = state.server.lock().unwrap();
    Ok(status_of(guard.as_ref().expect("engine just started"), gpu_error))
}

/// Spawn one engine and wait until the model is loaded.
async fn spawn_engine(
    app: &AppHandle,
    state: &State<'_, LlmState>,
    file: &str,
    path: &std::path::Path,
    engine: Engine,
    accelerator: Option<String>,
    use_gpu: bool,
) -> CmdResult<()> {
    let port = free_port()?;
    let api_key = random_key()?;
    let threads = std::thread::available_parallelism().map(|n| n.get()).unwrap_or(4).clamp(2, 8);
    let mut args: Vec<String> = [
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
        "--jinja",
        "--no-webui",
        "--api-key",
        &api_key,
    ]
    .iter()
    .map(|a| a.to_string())
    .collect();
    if !use_gpu {
        // GPU acceleration off (matters on macOS, where this engine has Metal)
        args.extend(["--n-gpu-layers".into(), "0".into()]);
    }

    // GPU layers are left at llama.cpp's default ("auto" with --fit), which
    // offloads as much of the model as fits in VRAM and keeps the rest on CPU.
    let (mut rx, child) = app
        .shell()
        .sidecar(engine.sidecar())
        .map_err(|e| format!("Bundled AI engine missing: {e}"))?
        .args(args)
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

    if let Some(p) = pid_file(app) {
        let _ = std::fs::write(p, child.pid().to_string());
    }
    #[cfg(windows)]
    crate::win_job::adopt(child.pid());
    *state.server.lock().unwrap() = Some(RunningServer {
        child,
        port,
        api_key: api_key.clone(),
        model_file: file.to_string(),
        engine,
        accelerator,
    });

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
                return Ok(());
            }
        }
        let exited = log.lock().unwrap().iter().any(|l| l.starts_with("llama-server exited"));
        if exited || started.elapsed() > STARTUP_TIMEOUT {
            stop_server(state);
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
    let gpu_error = match state.gpu_probe.lock().unwrap().clone() {
        Some(GpuProbe::Unavailable(why)) => Some(why),
        _ => None,
    };
    match state.server.lock().unwrap().as_ref() {
        Some(s) => status_of(s, if s.engine == Engine::Vulkan { None } else { gpu_error }),
        None => ServerStatus {
            running: false,
            port: None,
            api_key: None,
            model_file: None,
            engine: None,
            accelerator: None,
            gpu_engine_available: gpu_engine_available(),
            gpu_error,
        },
    }
}

/// Forget a GPU failure so the next start tries the GPU engine again
/// (e.g. after a driver update).
#[tauri::command]
pub fn reset_gpu_probe(state: State<'_, LlmState>) {
    *state.gpu_probe.lock().unwrap() = None;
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

#[cfg(test)]
mod tests {
    use super::parse_devices;

    #[test]
    fn parses_vulkan_device_list() {
        let out = "Available devices:\n  Vulkan0: NVIDIA GeForce RTX 3060 (12288 MiB, 11234 MiB free)\n  Vulkan1: Intel(R) UHD Graphics 770 (8000 MiB, 7000 MiB free)\n";
        assert_eq!(parse_devices(out), vec!["NVIDIA GeForce RTX 3060", "Intel(R) UHD Graphics 770"]);
    }

    #[test]
    fn no_devices() {
        assert!(parse_devices("Available devices:\nggml_vulkan: No devices found.\n").is_empty());
    }
}
