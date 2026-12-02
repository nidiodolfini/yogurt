//! Window titles from KWin, for a KDE Wayland desktop: X11 (linux.rs) sees no window of a native Wayland app, and
//! KWin lists its windows only to its own scripts. So a script is loaded, runs once and sends them back over D-Bus.
//! Read-only: the script reads each window's process, its title and whether it is the active one.

use std::sync::mpsc::{channel, Sender};
use std::time::Duration;

use zbus::blocking::{connection::Builder, Connection};

use crate::parse;

const KWIN: &str = "org.kde.KWin";
const SCRIPTING: &str = "org.kde.kwin.Scripting";
/// where the script sends the windows: this process, under its own name on the session bus
const PATH: &str = "/so/yogurt/Windows";
/// one name for the script: a run that died before unloading it is replaced by the next
const PLUGIN: &str = "yogurt-windows";
/// how long KWin may take over each step
const TIMEOUT: Duration = Duration::from_millis(1000);

struct Sink(Sender<String>);

#[zbus::interface(name = "so.yogurt.Windows")]
impl Sink {
    fn list(&self, json: &str) {
        let _ = self.0.send(json.to_owned());
    }
}

// shortcut: Plasma 6's script API only (stackingOrder, activeWindow, /Scripting/ScriptN), Plasma 5 gets no title as
// before; add its names (clientList, activeClient, /N) if Plasma 5 on Wayland ever matters
fn script(to: &str) -> String {
    format!(
        "callDBus({}, \"{PATH}\", \"so.yogurt.Windows\", \"List\", JSON.stringify(workspace.stackingOrder.map(function (w) {{ return [w.pid, String(w.caption || \"\"), w === workspace.activeWindow] }})));\n",
        serde_json::json!(to)
    )
}

fn unload(conn: &Connection) -> zbus::Result<zbus::Message> {
    conn.call_method(Some(KWIN), "/Scripting", Some(SCRIPTING), "unloadScript", &(PLUGIN,))
}

fn run(conn: &Connection, file: &str) -> Option<()> {
    let id: i32 = conn.call_method(Some(KWIN), "/Scripting", Some(SCRIPTING), "loadScript", &(file, PLUGIN)).ok()?.body().deserialize().ok()?;
    conn.call_method(Some(KWIN), format!("/Scripting/Script{id}").as_str(), Some("org.kde.kwin.Script"), "run", &()).ok()?;
    Some(())
}

/// Every window as (pid, title, active), top first. None without KWin (another desktop), or when it does not answer.
pub fn windows() -> Option<Vec<(u32, String, bool)>> {
    let (tx, rx) = channel();
    let conn = Builder::session().ok()?.method_timeout(TIMEOUT).serve_at(PATH, Sink(tx)).ok()?.build().ok()?;
    // no KWin on the bus ends here, before anything is written
    unload(&conn).ok()?;
    // the person's own runtime folder: nobody else can swap a script KWin is about to run
    let file = std::path::Path::new(&std::env::var_os("XDG_RUNTIME_DIR")?).join(format!("yogurt-windows-{}.js", std::process::id()));
    std::fs::write(&file, script(conn.unique_name()?.as_str())).ok()?;
    let json = run(&conn, &file.to_string_lossy()).and_then(|()| rx.recv_timeout(TIMEOUT).ok());
    let _ = unload(&conn);
    let _ = std::fs::remove_file(&file);
    Some(parse::kwin_windows(&json?))
}
