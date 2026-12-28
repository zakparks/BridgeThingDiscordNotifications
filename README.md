# Discord Notifications for BridgeThing

Pops up Discord DMs, mentions and messages on a Spotify Car Thing running [BridgeThing](https://bridgething.com), over whatever app is on the screen, with pictures, custom emoji and avatars.

**[Install](#install)** · [Latest release](https://github.com/zakparks/BridgeThingDiscordNotifications/releases/latest)

| | |
|---|---|
| ![Pop-up of a message with a custom emoji and a picture](apps/discord-notifications/screenshots/01-picture.png) | ![Pop-up of a text message](apps/discord-notifications/screenshots/02-popup.png) |
| ![List of recent messages](apps/discord-notifications/screenshots/03-list.png) | ![A picture filling the screen](apps/discord-notifications/screenshots/04-fullscreen.png) |

<sub>The app's own screens at the Car Thing's 800x480 resolution, with made-up messages.</sub>

Still using DeskThing? There is [a version for it](https://github.com/zakparks/CarThingDiscordNotifications).

## What you need

- A Windows PC. Tested on Windows 11 only.
- A Car Thing running BridgeThing 0.17 or later, connected to the PC by USB. If yours isn't set up yet, start with [BridgeThing's installer](https://bridgething.com/install).
- BridgeThing's desktop app, running on the PC.
- The Discord desktop app, with desktop notifications turned on in Discord's settings.

## Install

1. In BridgeThing on the PC, open the store, scroll down and expand **sources**. Under **add by url**, paste this address and select **browse**:
   ```
   https://zakparks.github.io/BridgeThingDiscordNotifications/catalog.v1.json
   ```
2. Open Discord Notifications and select **install**. BridgeThing warns that the app wants full access to your PC. [Here is why](#why-it-needs-full-access).
3. On the apps screen, find **roles > system overlay** and choose **Discord Notifications**. Without this, messages are listed but nothing pops up.
4. Open Discord Notifications on the Car Thing and tap **Send a test**.

You now have text-only notifications, read from Windows. For pictures, custom emoji and avatars, continue below.

### Updating

When there is a new version, BridgeThing shows **update** next to the app. Select it to install. Your settings and Discord sign-in are kept.

This works once you have installed the app from the address above. If you installed from a zip, follow step 1 and select **add source**.

### Installing from a zip

Download `Discord-Notifications-<version>.zip` from the [latest release](https://github.com/zakparks/BridgeThingDiscordNotifications/releases/latest) and don't unzip it. In BridgeThing's store, scroll down, expand **install from a file** and choose the zip. Then continue from step 3 above.

## Turn on pictures, emoji and avatars

This connects to the Discord app on your PC. Discord only allows it for a Discord app's owner and testers, so you need to create your own. It's free and needs no bot.

If you used the DeskThing version on this PC, your details are copied over. You only need to approve the prompt in Discord.

1. In the [Discord Developer Portal](https://discord.com/developers/applications), select **New Application** and give it any name.
2. On its **OAuth2** page, add the redirect `http://localhost` and save. No port is needed.
3. On the same page, copy the **Client ID**, then reset and copy the **Client Secret**.
4. Press <kbd>Win</kbd>+<kbd>R</kbd> and run:
   ```
   notepad %LOCALAPPDATA%\bridgething-discord-notifications\discord.env
   ```
   The app creates this file, with blanks to fill in, the first time it runs.
5. Paste your values straight after the equals signs, then save:
   ```
   CLIENT_ID=your client ID
   CLIENT_SECRET=your client secret
   ```
6. In BridgeThing, open Discord Notifications on the apps screen. Under **native extension**, turn the switch off and on again. Then approve the prompt that appears in Discord.

Treat the client secret like a password. The app keeps it, and your Discord sign-in (`token.json`), in that folder on your PC. They aren't BridgeThing settings because BridgeThing stores app settings on the Car Thing.

## On the Car Thing

- Tap a pop-up, press the dial, or press the back button to dismiss it. The app underneath isn't affected.
- Tap a picture in a pop-up to fill the screen. It stays until you close it.
- Open the app for a list of recent messages. Turn the dial to scroll, and tap a message to open it.

The app's settings, in BridgeThing on the PC, let you turn pop-ups off, change how long they stay, hide message text, and choose which Windows apps to show.

## Troubleshooting

| Problem | Try this |
|---|---|
| Messages are listed, but nothing pops up | Set **roles > system overlay** to **Discord Notifications** on BridgeThing's apps screen. |
| No messages at all | Check that Discord shows its own desktop notification. It doesn't for muted chats, on Do Not Disturb, or for the chat you're looking at. |
| The app stays on "Connecting…" | Make sure BridgeThing is running on the PC, the Car Thing is connected by USB, and **native extension** is on for this app. |
| The app says Windows is blocking access | Open Windows **Settings > Privacy & security > Notifications** and allow desktop apps. |
| Messages are text only | Check `discord.env` and make sure Discord is running, then turn **native extension** off and on. |
| You declined or missed the Discord prompt | Turn **native extension** off and on to be asked again. |
| An overlay problem affects other apps | Set **system overlay** back to the built-in one. |

### Good to know

- BridgeThing allows one overlay at a time. This one also includes BridgeThing's own volume, call, pairing, connection and voice displays, so you don't lose those.
- It has only been tested with the PC connected by USB. If a phone is connected to the Car Thing at the same time, pop-ups may not arrive.

## Privacy

Messages are kept in memory and never written to disk by this app. It contacts only Discord, and pictures load only from Discord's own servers, through your PC. **Hide message text** in the settings shows who a message is from without what it says.

### Why it needs full access

BridgeThing runs the PC side of an app in Deno, which can limit what the app may do. Talking to the Discord app on Windows uses a named pipe, and Deno allows those only with full access. The code that runs on your PC is in [`extension/`](apps/discord-notifications/extension).

## Development

See [docs/development.md](docs/development.md) for how it works, the commands and the test lab.

Not affiliated with Discord, Spotify or BridgeThing.

## License

[MIT](LICENSE). The volume, call, pairing, connection and voice displays come from [BridgeThing](https://github.com/JoeyEamigh/bridgething), also MIT.
