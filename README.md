# Discord Notifications for BridgeThing

Pops up Discord messages from your Windows PC on a Spotify Car Thing running [BridgeThing](https://bridgething.com).

**Not ready to install.** It works in a test lab, but hasn't run on a real Car Thing yet. [PLAN.md](PLAN.md) has the details. If you use DeskThing, there is a [finished version for it](https://github.com/zakparks/CarThingDiscordNotifications).

## Development

Needs Windows, the Discord desktop app and [Bun](https://bun.sh). No Car Thing is needed.

```sh
bun install
cd apps/discord-notifications
bun run typecheck
bun run build
bun run test       # tests the built extension, so build first
bun run pc-test    # connects to Discord and reports each message that arrives
bun run lab        # tests the screens with BridgeThing's real software, see PLAN.md
```

The first `pc-test` makes a blank `%LOCALAPPDATA%\bridgething-discord-notifications\discord.env`, or copies the one from the DeskThing version. Fill it in with your own Discord app's details, run it again, and approve the prompt in Discord.

| Folder in `apps/discord-notifications` | What it is |
| --- | --- |
| `extension/` | Runs on the PC: Discord, Windows notifications, the message list and pop-up queue |
| `shared/` | Message types and the connection, used by both ends |
| `overlay/` | Pop-ups over every app, plus BridgeThing's own volume, call and pairing displays |
| `src/` | The message list |
| `ui/` | What the pop-ups and the list share |

## License

MIT. The volume, call, pairing, connection and voice displays come from [BridgeThing](https://github.com/JoeyEamigh/bridgething), also MIT.
