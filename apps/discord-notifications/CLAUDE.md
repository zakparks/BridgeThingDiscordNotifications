# This project is a system overlay

`manifest.json` declares `"overlay": "overlay.js"`. While this bundle holds the
device's overlay slot, the daemon injects that file into every webapp's document
as it loads. The page in `src/` renders when someone launches this bundle from
the hub.

`bun run push` claims the overlay slot and reloads the kiosk, so the overlay
appears over the webapp that is showing. `bun run push --release` hands the slot
back to the built-in overlay, the recovery path when a build misbehaves.

### The contract

The daemon prepends one global before your bundle:

```js
window.__bridgethingOverlay = {
  origin: 'http://127.0.0.1:8891',
  url: 'ws://127.0.0.1:8891/?scope=overlay',
  surfaces: {...},
};
```

`surfaces` is the active webapp's declared profile, a boolean each for
`notifications`, `call`, `pairing`, `connection`, `volume`, and `voice`. Render
only the surfaces set to true; an app that draws its own volume indicator
declares `volume: false`. When every surface is false the daemon injects nothing.

`url` is the socket to hand `@bridgething/client`. Always use it rather than
building one from `location`, because the kiosk can be showing a dev server or
an external page whose host is not the daemon. That socket is scoped to your
bundle, so `client.config` and `client.doc` read your own settings and storage
rather than the foreground webapp's, and `client.config.onChanged` fires when a
companion changes one of your settings.

`origin` is the kiosk origin, for telling a kiosk page apart from a dev server.

### Output constraints

`overlay.js` must be one self-contained file under 512 KiB. The daemon injects it
as a script string into an isolated world over another app's document, so it
shares the DOM with that app but none of its javascript, and it carries its own
code and styles. `vite.overlay.config.ts` builds a single inlined iife; keep that
shape.

Styles are plain CSS, imported with vite's `?inline` and mounted into the shadow root by
`overlay/dom.ts`. `overlay/system.ts` and `system.css` are BridgeThing's own overlay; keep them close
to the original so they are easy to update.

### Keep these four from the starter

1. The socket url from the prelude, never one built from `location`.
2. The `__bridgethingOverlayMounted` guard, so a second injection is a no-op.
3. The closed shadow root, which keeps your styles and the host app's apart.
4. Key handling on the capture phase only while something is showing: Enter and Escape for
   pop-ups (`ui/keys.ts`), Escape for the rest.

You run inside every webapp's page. A crash, a fullscreen paint, or a broad key
handler takes down all of them.

## This project ships a native extension

`manifest.json` declares an `extension` block, so this bundle has two halves.

- `src/` is the webapp, running in the device's chromium kiosk.
- `extension/` is a Deno process on the desktop. The bridgething desktop app
  spawns it while the app is installed and enabled, with or without a Car Thing
  connected.

The two halves talk over a WebSocket on the PC that the device reaches through
`client.net` (`shared/link.ts`, `extension/hub.ts`), because the daemon drops forwards to an
app that is not on screen. `docs/development.md` lists the rules learned.

Host access belongs in the extension, an ordinary Deno program with `npm:`,
`jsr:`, and `node:` available. Keep `src/` a view over what it sends. The webapp
also runs with nothing attached, and then says how to connect.

The extension needs `"permissions": ["all"]`: Deno allows Windows named pipes, which Discord
uses, only with full access.

The `ctx` contract, the permission grammar, the dev loop, and the gotchas:
`.claude/skills/bridgething/reference/extension.md`.
