# Sonosphere for Spicetify

<p align="center">
  <img src="sonia.webp" alt="Sonia, the Sonosphere mascot" width="180">
</p>

This extension sends your Spotify desktop listens to [Sonosphere](https://sonosphere.fm) using its ListenBrainz-compatible API.

## Install

With [Spicetify](https://spicetify.app/) already set up, run these commands from this repository:

```sh
cp dist/index.js "$(spicetify path -e root)/index.js"
spicetify config extensions index.js
spicetify -n apply
```

On Windows, run these commands in PowerShell to download and install the extension:

```powershell
$extensionDir = spicetify path -e root
Invoke-WebRequest `
  -Uri "https://raw.githubusercontent.com/sonosphere-fm/spicetify-plugin/main/dist/index.js" `
  -OutFile (Join-Path $extensionDir "index.js")
spicetify config extensions index.js
spicetify apply
```

Reload Spotify to load the extension. Create a ListenBrainz token in [Sonosphere's application settings](https://sonosphere.fm/settings/applications), then open Spotify Settings and paste it into the Sonosphere section. Select **Save token**. Spotify stores the token locally; **Disconnect** removes it.

## When a listen counts

Sonosphere shows the track under Now Playing when playback starts. The extension saves the listen when the track ends or you skip, as long as you've listened to at least half the track or four minutes, whichever is shorter. An eight-second track can count after four seconds.

The extension sends the title, artist credits, album, Spotify link, and playback duration when available. See the [Sonosphere API docs](https://sonosphere.fm/developers.md) for the submission format.

## Build from source

Run `bun run build` to bundle `index.ts` into `dist/index.js`. To update an existing installation without restarting Spotify:

```sh
cp dist/index.js "$(spicetify path -e root)/index.js"
spicetify -n -e refresh
```

Reload the Spotify window to pick up the new bundle.
