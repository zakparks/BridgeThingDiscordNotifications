# Discord notifications for BridgeThing: implementation plan

Port of [CarThingDiscordNotifications](https://github.com/zakparks/CarThingDiscordNotifications) (DeskThing, v0.3.4) to [BridgeThing](https://bridgething.com). Written 2026-12-27 against BridgeThing commit of 2026-12-16 (daemon 0.17.1, desktop 0.17.2, Deno 2.9.6).

**Decision: go ahead, in a new repo.** BridgeThing apps have their own repo layout, build and publishing catalog. The DeskThing repo stays as it is, as a working version to go back to.

## What was tested

No Car Thing was involved. The Discord tests ran on the real PC under BridgeThing's exact Deno version. The overlay tests ran BridgeThing's real daemon and desktop core with Chromium in a Linux container (`lab/`).

| Question | Result |
|---|---|
| Does our Discord connection run under Deno? | Yes, unchanged. Connected in 0.3 s with the saved sign-in |
| Custom emoji, pictures, avatars? | Yes, from a real Discord message |
| Windows notification backup? | Yes, unchanged |
| Can it run with limited permissions? | **No.** Deno allows Windows named pipes only with full access, so the app must declare `"all"` |
| Can the PC push to an overlay with BridgeThing's normal `forward` messages? | **No.** They are dropped unless our app is on screen |
| Can it push through a WebSocket tunnel instead? | **Yes.** A pop-up drew over another app in about 20 ms |
| Large pictures? | A message over 1 MiB **disconnects the whole device**. Split into 64 KB pieces, ten 1 MB pictures in a row arrived with no drops |
| Do the dial press, back button and tap dismiss a pop-up without reaching the app behind it? | Dial press and tap: yes. Back uses the same code, but its result wasn't checked separately |
| Do buttons still reach the app when no pop-up is showing? | Yes |
| Does it recover when the app on screen changes? | Yes, the overlay reconnects by itself |
| Can a website in the PC's browser connect to our local port? | No. Browsers always send an `Origin` header and BridgeThing doesn't, so we refuse any connection that has one |

### Not tested, needs the device

- Speed and smoothness on the Car Thing itself, and over its USB connection.
- The Windows build of BridgeThing's desktop app. The container ran the Linux build of the same code.
- Pop-ups over the Spotify screen and over external web pages.
- Flashing this particular Car Thing.

## Design

```
Discord app ──pipe──┐
                    ├─ extension (Deno, on the PC) ── 127.0.0.1 WebSocket
Windows toasts ─────┘                                      │
                                     BridgeThing desktop app (tunnel, USB)
                                                           │
                              overlay.js (pop-ups, over every app)
                              index.html (message list)
```

One bundle has three parts:

- **Extension:** owns the Discord connection, the message list and the pop-up queue. It downloads pictures and sends the bytes, so the device never needs the internet.
- **Overlay:** draws pop-ups. It must also draw volume, calls, pairing, connection and voice, because only one overlay can be active. Start from BridgeThing's own overlay in `packages/overlay` (MIT), which has all of these. The starter template has no voice indicator.
- **List page:** the message list, opened like any other app.

The overlay and page both use the tunnel, through one shared module. It is `shared/link.ts`.

### Rules learned from testing

1. Never send a message over 1 MiB. Split everything into 64 KB pieces.
2. Send the full current state on every new connection. The overlay is rebuilt whenever the app on screen changes, so a pop-up showing at that moment must be redrawn.
3. Refuse connections with an `Origin` header and listen only on 127.0.0.1. Serve nothing but the WebSocket.
4. Catch keys only while a pop-up is showing.
5. Expect messages out of order.
6. Never write to stdout in the extension. BridgeThing uses it for its own messages.

## What carries over

| File in the DeskThing repo | Plan |
|---|---|
| `server/discordRpc.ts` | Keep. Change the folder and the wording that mentions DeskThing |
| `server/discordMessage.ts` | Keep |
| `server/toastSource.ts`, `toast-listener.ps1` | Keep. Ship the script under `extension/`, the only folder BridgeThing unpacks on the PC |
| `test/discord.test.ts` | Keep |
| `server/session.ts` | Rewrite, much smaller: a list and a queue. All view switching goes away |
| `server/index.ts` | Rewrite as `extension/main.ts` |
| `src/App.tsx` | Split into the overlay and the list page. Keep the look and tap behavior |
| `src/buttons.ts` | Drop. BridgeThing sends plain key events, and the dial is a horizontal `wheel` event |

### Settings

Non-secret settings go in `manifest.json`, edited in BridgeThing's desktop app: pop-up duration, hide message text, and which apps the Windows backup watches. "After a pop-up, go to" is no longer needed.

The client secret stays in a file on the PC, because BridgeThing stores app settings on the device. Use `%LOCALAPPDATA%\bridgething-discord-notifications\discord.env`. On first run, copy an existing `discord.env` from the DeskThing app's folder. Don't share `token.json` between the two apps: refreshing it in one could sign out the other. Expect one new approval prompt in Discord.

## Phases

### 1. PC side, no device needed
- [x] Install [Bun](https://bun.sh), which BridgeThing's tools need.
- [x] Scaffold with `bun create bridgething`, using `--overlay --extension`, and set up git with the GitHub no-reply address.
- [x] Move over the kept files and tests.
- [x] Write the extension: state, queue, picture downloads, split messages.

**Done when:** a real Discord message arrives in a test client on the PC, with pictures. **Done 2026-12-27:** a webhook message arrived with its avatar, custom emoji and picture within 0.2 s, and the Windows backup worked.

How it works, for phase 2:
- `shared/link.ts` is the device's end. It says `hello` as `overlay` or `page` and gets the state back. Only the page gets the message list.
- Pictures are requested by address and arrive separately. The PC only fetches addresses found in current messages.
- `dismiss` and `engage` carry the pop-up's id, so a repeated press can't close the next one.
- After `engage`, the PC stops showing that pop-up. The overlay must keep its own copy while the user reads it.
- `bun run check` needs a `zip` program, which Windows doesn't have. It passes on Linux, where GitHub runs it.

### 2. Overlay and list page, no device needed
- [x] Add pop-ups to BridgeThing's own overlay code, with the current look.
- [x] Build the list page: dial scrolling, tap to open, full-screen pictures, clear, send a test.
- [x] Turn `lab/drive.mjs` into an automated test, including switching apps during a pop-up.

**Done when:** the lab test passes and screenshots look right at 800x480. **Done 2026-12-27:** the lab passes from a pretend Discord to the screen, including 450 quick bursts.

What the lab found:
- **BridgeThing can deliver messages out of order.** Its daemon handles each one in its own task. About 1 in 25 quick bursts left an old state on screen. Every message now has a number, and a state older than the one on screen is ignored.
- The overlay must catch buttons before the app under it does, including our own list page.
- Closing a pop-up takes effect on the device at once, so it works even if the PC has gone to sleep.

### 3. Flash the Car Thing
Everything up to here leaves DeskThing working. See the next section.

**Done when:** BridgeThing's own launcher works and its desktop app stays connected over USB.

### 4. Test on the device
- [ ] Install, choose the app as the overlay, and confirm the full-access prompt.
- [ ] Test pop-ups over the launcher, Spotify and another app: text, emoji, pictures, several at once.
- [ ] Unplug and replug, restart the PC, restart Discord, let the PC sleep.
- [ ] Check volume, connection and pairing displays still work.
- [ ] Check that text looks right and standard emoji show. The device's own fonts are unknown.
- [ ] Check whether BridgeThing's Windows media controls replace Local Audio.

**Done when:** it has been used for a few days without a restart.

### 5. Publish
- [ ] README, MIT license, blank `discord.env`, screenshots.
- [ ] Scan for secrets, serial number and personal details before the first push.
- [ ] Publish the catalog with GitHub Pages. Submitting to the BridgeThing store is optional.
- [ ] Point the DeskThing README to the new repo.

## Flashing

**This erases the DeskThing setup on the Car Thing.** Nothing on the PC is removed, including the Discord credentials.

1. Quit DeskThing on the PC fully.
2. Unplug the Car Thing. Hold preset buttons 1 and 4, plug it back in, and let go after a few seconds. The screen should stay dark.
3. In Chrome or Edge, open <https://bridgething.com/install>, start the installer and pick the device.
4. If it isn't listed, install the USB driver with the command on the [Car Thing wiki](https://carthing.wiki/first-steps/flashing/). It needs an administrator PowerShell, so read it first.
5. Install the Windows desktop app from the same page and connect over USB. A phone isn't needed.

If a flash fails, try again with another cable or USB port. BridgeThing's developer says failures come from the device's flaky USB, and recommends the `--fastboot` option of [flashthing](https://github.com/JoeyEamigh/flashthing) for stubborn ones. They also say the device can't be bricked, because the button combination always works.

**Going back:** flash the 8.9.2 image that the Car Thing wiki uses for DeskThing, set the device up in DeskThing again, and reinstall v0.3.4 from GitHub.

## Risks

| Risk | What to do |
|---|---|
| **A phone connected at the same time.** The tunnel goes to one companion only, and could pick the phone, where our port doesn't exist | Support USB to the PC only at first. Ask BridgeThing to deliver `forward` messages to overlays, which would remove the tunnel |
| **BridgeThing changes.** The tunnel is a public feature, but this use of it isn't documented | Keep the lab test and run it against new versions |
| **One main developer, who has no Windows PC** | It's MIT licensed, so it can be forked. DeskThing v0.3.4 stays available |
| **An overlay bug affects every app** | Clear the overlay slot in the desktop app to get the built-in one back |
| **Full access looks alarming at install** | Explain why in the README |

## The lab

`lab/` runs the built app against BridgeThing's real daemon and desktop core, with Chromium as the screen and a pretend Discord. It checks pop-ups, pictures, buttons, taps, switching apps, the list page and quick bursts. The container image is about 29 GB. Remove it with `docker rmi bt-lab`.

```sh
docker build -t bt-lab lab      # once
cd apps/discord-notifications
bun run build && bun run lab
```

Pictures of the screen and logs end up in `captures/lab`. To test a newer BridgeThing, change the commit in `lab/Dockerfile` and build the image again.
