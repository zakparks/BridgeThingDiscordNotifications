# Development

Needs Windows, the Discord desktop app and [Bun](https://bun.sh).

```sh
bun install
cd apps/discord-notifications
bun run build
```

| Command, in `apps/discord-notifications` | What it does |
|---|---|
| `bun run typecheck` | TypeScript checks |
| `bun run test` | Unit tests, and a run of the built extension (build first) |
| `bun run pc-test` | Runs the built extension with a pretend Car Thing, and reports each real Discord message without names or text |
| `bun run lab` | Tests the screens against BridgeThing's real software in Docker (build first, see below) |
| `bun run webhook` | Posts a custom emoji and a picture to your own server. Needs `WEBHOOK_URL` and `EMOJI` in `discord.env` |
| `bun run toast` | Shows a Windows notification as "Windows PowerShell". Add that name to **Windows apps to show** to see it |
| `bun run screenshots` | Renders the pictures in the README with Chrome |
| `bun run share` | Makes an installable zip from `dist/` |

## How it works

```
Discord app ──pipe──┐
                    ├─ extension (Deno, on the PC) ── 127.0.0.1 WebSocket
Windows toasts ─────┘                                      │
                                     BridgeThing desktop app (tunnel, USB)
                                                           │
                              overlay.js (pop-ups, over every app)
                              index.html (message list)
```

| Folder | What it is |
|---|---|
| `extension/` | Runs on the PC: Discord, Windows notifications, picture downloads, the message list and pop-up queue |
| `overlay/` | Pop-ups. `system.ts` and `system.css` are BridgeThing's own overlay, copied because only one overlay can be active |
| `src/` | The message list |
| `ui/`, `shared/` | What the two screens share, and the connection between them and the PC |

- **Discord** (main): the desktop app sends each notification over a local pipe. See `discordRpc.ts` and `discordMessage.ts`.
- **Windows notifications** (backup): `toast-listener.ps1` reads Discord's toasts whenever the main connection isn't set up or is down.
- **Pictures:** the device asks for each one by address. The PC only fetches addresses found in current messages, and only from Discord's servers.

## Findings that may help other BridgeThing developers

- **`forward` messages don't reach an overlay.** They are dropped unless the app itself is on screen. The overlay here opens a WebSocket to the extension with `client.net.wsOpen` instead, which works over any app.
- **Keep messages under 1 MiB.** A larger one drops the device's whole connection. `pieces.ts` splits everything into 64 KB pieces.
- **Expect messages out of order.** The daemon handles each in its own task. In testing, about 1 in 25 quick bursts ended on an old state, so updates are numbered and older ones ignored.
- **The overlay is rebuilt whenever the app on screen changes.** The extension sends the full state on every new connection, so a pop-up survives that.
- **Refuse connections with an `Origin` header.** Browsers always send one and BridgeThing doesn't, which keeps websites away from the local port.
- **Named pipes on Windows need the `all` permission** in Deno.
- **Never write to standard output in an extension.** BridgeThing uses it for its own messages.

## The lab

`lab/` runs the built app against BridgeThing's real daemon and desktop core, with Chromium as the screen and a pretend Discord. The container image is about 29 GB and takes a while to build. Remove it with `docker rmi bt-lab`.

```sh
docker build -t bt-lab lab      # once
cd apps/discord-notifications
bun run build && bun run lab
```

Pictures of the screen and logs end up in `captures/lab`. To test a newer BridgeThing, change the commit in `lab/Dockerfile` and build the image again.

## Releasing

1. In the main folder, run `bun run bump discord-notifications <version>` and describe the change in `apps/discord-notifications/CHANGELOG.md`.
2. Push to `main`. GitHub builds the app and updates the catalog on the `gh-pages` branch, which is what BridgeThing checks for updates.
3. Attach the zip from the catalog to a GitHub release, for people who install by hand.

A published version can't be changed, only replaced by a newer one.

`bun run check` validates the catalog before you push. It needs a `zip` program, which Windows doesn't have, but GitHub runs it on every push.
