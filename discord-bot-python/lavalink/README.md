# Lavalink 4 for Risk

Risk's music works with Lavalink 4 (it also still connects to 3.7, but prints a warning). `!scmd lavalink` shows which version the bot is connected to.

## Move your own server to Lavalink 4

1. Install Java 17 or newer.
2. Download `Lavalink.jar` (any 4.x release) from https://github.com/lavalink-devs/Lavalink/releases and replace your old jar. Delete the old `plugins/` folder: v3 plugins do not work on v4.
3. Put `application.yml` from this folder next to the jar. Change `password`, and add your Spotify keys if you use Spotify links.
4. For echo and reverb, download the LavaDSPX `.jar` from https://github.com/esmBot/lava-dspx-plugin/releases into `plugins/`.
5. Start it (`java -jar Lavalink.jar`). The first start downloads the plugins.
6. In Risk's settings keep `LAVALINK_HOST`, `LAVALINK_PORT` and `LAVALINK_PASSWORD` as they are (the port and password in the file must match), then restart the bot.

## What changed from v3

- YouTube is no longer built in: it comes from the `youtube-plugin` listed in the config. Without it YouTube links and searches fail.
- Plugin versions in the file are examples. Check each plugin's Releases page and update the numbers.
- Risk uses the `/v4/` API automatically. Nothing needs to be changed in the bot besides `pip install -U pomice` (version 2.11 or newer).

## Hosted Lavalink on bot-hosting.net

If you use their Lavalink egg, pick the Lavalink 4 version in the server's startup or version settings, then paste the plugin lines from `application.yml` into the egg's config.
