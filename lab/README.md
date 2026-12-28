# Test lab

Runs a built BridgeThing app without a Car Thing: BridgeThing's real daemon and desktop core, Chromium as the 800x480 screen, and a pretend Discord. A script sends messages, presses buttons, taps, and checks what is on the screen.

It is not a service. It starts, runs the test in a few minutes and removes itself. It opens no ports.

**Use it** before a release that changes the overlay, the list page or the connection to the PC, and to check the app against a new BridgeThing version.

**It can't tell you** about real USB speed, the device's fonts, the Windows build of BridgeThing, or pop-ups over Spotify's screen.

## Start it

Needs Docker, about 60 GB of free disk space while building, and an internet connection. Building compiles BridgeThing from source, so it takes a while, but only once. The image is about 29 GB.

From the main folder:

```sh
docker build -t bt-lab lab
cd apps/discord-notifications
bun install
bun run build
bun run lab
```

The last line prints `ALL PASSED`, or `FAIL` next to each check that went wrong. Pictures of the screen and logs are in `captures/lab`: `desktop.log` has the app's own log lines, and `daemon.log` is the device's side.

## Remove it

```sh
docker rmi bt-lab
docker builder prune
```

The second line matters: Docker keeps the build steps separately, and they hold most of the space. It clears that cache for every project, which only makes their next build slower.

## Test a newer BridgeThing

1. In `Dockerfile`, change the commit after `git checkout` to the one you want.
2. Check which Deno version it uses (`DENO_VERSION` in `desktop/src-tauri/src/extensions/runtime.rs`). If it changed, update the download address and its checksum in `Dockerfile`.
3. If the build says the Rust version is too old, raise the one on the first line.
4. Build and run as above. If `lab.rs` no longer compiles, BridgeThing's internal functions changed. The tests in its `desktop/src-tauri/tests` folder show the current way to call them.

## Test another BridgeThing app

Copy this folder into the other app's repo, then change:

| File | What to change |
|---|---|
| `start.mjs` | The path to the app's `dist` folder |
| `lab.rs` | `APP`: the `id` from the app's `manifest.json`. If it isn't an overlay, remove the `set_webapp_slot` lines and switch to `APP` instead of `OTHER`. If it has no extension, replace `Some(vec!["all".to_owned()])` with `None` |
| `drive.mjs` | The checks. Keep the helpers at the top (`page`, `overlay`, `shot`, `key`, `tap`, `until`, `expect`) and replace everything from "First-time setup" on |
| `run.sh`, `fake-discord.mjs` | Only for Discord. Remove the pretend Discord, or replace it with a stand-in for whatever your app connects to |

The container needs no changes for this, so one `bt-lab` image works for any app.

## How it fits together

1. `start.mjs` starts the container with this folder and the built app, both read-only.
2. `run.sh` zips the app, starts the pretend Discord, Chromium and the daemon, and then `lab.rs`.
3. `lab.rs` is compiled as one of BridgeThing's own tests. It connects the desktop core to the daemon, installs the app and a small second app (`other/`), makes ours the overlay, and switches apps when asked.
4. `drive.mjs` controls Chromium and does the checks. The overlay is in a closed part of the page, which only the browser's debugging connection can look into.
