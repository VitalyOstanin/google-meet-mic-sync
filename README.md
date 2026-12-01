# Google Meet Mic Sync

English | [Русский](README.ru.md)

Keeps Google Meet and Linux microphone mute in sync in both directions and hides the system mute warning.

## Contents

- [Installation](#installation)
- [Usage](#usage)
- [Privacy and license](#privacy-and-license)

## Installation

Requires Linux, Python 3, `pactl`, `jq`, and `rg`. Tested in [Brave](https://brave.com/). Chrome, Chromium, and Edge have registration options. Full extension testing in those browsers is pending.

1. Download `google-meet-mic-sync-<version>.zip` from the [latest release](https://github.com/VitalyOstanin/google-meet-mic-sync/releases/latest) and unpack it.
2. Open `brave://extensions` (`chrome://extensions` in Chrome or Chromium, `edge://extensions` in Edge). Turn on *Developer mode*, select *Load unpacked*, and choose the extracted `google-meet-mic-sync` folder. Copy the extension ID shown on its card.
3. In the extracted folder, run `./register.sh <extension-id> brave`. For another browser, replace `brave` with `chrome`, `chromium`, or `edge`. Reload any open Meet page.

The registration command lets the browser find the local script that reads and changes system mute through `pactl`.

To update, unpack the new ZIP over the same folder and reload the extension and the Meet page. If you move the folder or the extension ID changes, run the registration command again.

## Usage

Use the default system microphone in [Google Meet](https://meet.google.com/). The extension applies system mute when you join a call. Automatic unmute requires a single tab with an active call. The extension supports the English and Russian Meet interfaces.

## Privacy and license

Microphone state stays on your computer. The extension does not record audio. [MIT license](LICENSE).
