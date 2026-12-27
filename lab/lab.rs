use std::{path::PathBuf, sync::Arc, time::Duration};
use bridgething_companion::api::WebappSlot;
use bridgething_desktop::{commands, shell::Shell};
use support::{Channel, DRIVE_DEADLINE, mock_app, shell_config};
use tauri::Manager;
use tokio::sync::mpsc;
#[path = "support/mod.rs"]
#[allow(dead_code)]
mod support;
const APP: &str = "01a2b99c-2b13-777d-bfea-fb582af6949c";
const OTHER: &str = "01a0f0c0-0000-7000-8000-0000000000aa";

#[tokio::test(flavor = "multi_thread")]
async fn lab() {
  let _ = tracing_subscriber::fmt().with_env_filter("bridgething_desktop=debug,warn").with_writer(std::io::stderr).try_init();
  let spool = tempfile::tempdir().unwrap();
  let home = spool.path().join("state/runtime").join(format!("deno-{}", bridgething_desktop::extensions::runtime::DENO_VERSION));
  std::fs::create_dir_all(&home).unwrap();
  std::os::unix::fs::symlink("/usr/local/bin/deno", home.join("deno")).unwrap();
  let (tx, _rx) = mpsc::unbounded_channel();
  let url = "ws://127.0.0.1:8892/".to_owned();
  let shell = Shell::create(shell_config(url.clone(), spool.path()), Arc::new(Channel { tx })).unwrap();
  shell.extensions().spawn(bridgething_desktop::extensions::Deps {
    http: shell.http().clone(),
    authorize: Arc::new(bridgething_desktop::settings::Authorize::default()),
    open_url: Arc::new(|_| Ok(())),
    hints: Arc::new(Channel { tx: mpsc::unbounded_channel().0 }),
  });
  shell.start().await;
  let app = mock_app(shell);
  commands::connect(app.state(), Some(url)).await.expect("connect");
  tokio::time::sleep(Duration::from_secs(2)).await;
  for (zip, ok) in [("/tmp/zips/other.zip", None), ("/tmp/zips/app.zip", Some(vec!["all".to_owned()]))] {
    let r = tokio::time::timeout(DRIVE_DEADLINE, commands::ota_install_webapp(app.state(), app.state(), PathBuf::from(zip), None, ok)).await.unwrap().expect("install");
    eprintln!("LAB installed {zip}: {r:?}");
  }
  let slots = commands::set_webapp_slot(app.state(), WebappSlot::Overlay, Some(APP.into())).await.expect("slot");
  eprintln!("LAB slots {slots:?}");
  commands::switch_webapp(app.state(), OTHER.into()).await.expect("switch");
  eprintln!("LAB ready, extensions {:?}", commands::extensions(app.state()).iter().map(|e| format!("{:?}", e.status)).collect::<Vec<_>>());
  let _ = app.state::<Arc<Shell>>();
  loop {
    tokio::time::sleep(Duration::from_millis(200)).await;
    if let Ok(id) = std::fs::read_to_string("/tmp/switch") {
      std::fs::remove_file("/tmp/switch").unwrap();
      let id = if id.trim() == "app" { APP } else { OTHER };
      eprintln!("LAB switch {:?}", commands::switch_webapp(app.state(), id.into()).await.is_ok());
    }
  }
}
