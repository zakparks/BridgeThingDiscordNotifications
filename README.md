# Discord Notifications for BridgeThing

Pops up Discord messages from your Windows PC on a Spotify Car Thing running [BridgeThing](https://bridgething.com).

**Not ready to install.** The PC side works. The screens on the Car Thing are still BridgeThing's starter templates. [PLAN.md](PLAN.md) has the details. If you use DeskThing, there is a [finished version for it](https://github.com/zakparks/CarThingDiscordNotifications).

## Development

Needs Windows, the Discord desktop app and [Bun](https://bun.sh). No Car Thing is needed.

```sh
bun install
cd apps/discord-notifications
bun run typecheck
bun run build
bun run test       # tests the built extension, so build first
bun run pc-test    # connects to Discord and reports each message that arrives
```

The first `pc-test` makes a blank `%LOCALAPPDATA%\bridgething-discord-notifications\discord.env`, or copies the one from the DeskThing version. Fill it in with your own Discord app's details, run it again, and approve the prompt in Discord.

| Folder in `apps/discord-notifications` | What it is |
| --- | --- |
| `extension/` | Runs on the PC: Discord, Windows notifications, the message list and pop-up queue |
| `shared/` | Message types and the connection, used by both ends |
| `overlay/`, `src/` | The Car Thing's screens (still templates) |

## License

MIT
