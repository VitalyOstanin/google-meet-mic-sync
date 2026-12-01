# Google Meet Mic Sync

English | [Русский](README.ru.md)

A Chromium-based browser extension for Linux that keeps the Google Meet microphone button in sync with the system mute state of the default audio input.

## Contents

- [Usage](#usage)
- [Installation](#installation)
- [Permissions and privacy](#permissions-and-privacy)
- [Development](#development)
- [License](#license)

## Usage

Use the default system input in [Google Meet](https://meet.google.com/). System mute is applied when you join a call. During the call, changing mute in Linux updates the Meet button, and clicking the Meet button updates Linux. The extension hides the “Microphone is muted by your system” warning and handles its dismissal when Meet requires it to apply mute.

Use one joined Meet tab for automatic unmute. The extension recognizes English and Russian Meet controls.

## Installation

Tested as an installed extension in [Brave](https://brave.com/) on Linux. Google Chrome, Chromium, and Microsoft Edge on Linux provide the required extension APIs and have registration options below. A full test of the installed extension in those browsers is pending. These instructions use the standard browser configuration directories.

You need Python 3, `pactl`, `jq`, and `rg`.

1. Clone the repository with `git clone https://github.com/VitalyOstanin/google-meet-mic-sync.git`.
2. Open your browser’s extensions page (`brave://extensions`, `chrome://extensions` in Chrome or Chromium, or `edge://extensions`), enable *Developer mode*, and choose *Load unpacked*.
3. Select the directory containing [manifest.json](manifest.json). Copy the extension ID shown by your browser.
4. Run `./register.sh <extension-id> <browser>` from the directory. Use `brave`, `chrome`, `chromium`, or `edge`. You can omit the browser argument for Brave. Then reload any open Meet page.

To update, run `git pull` and reload the extension in your browser. If you move the directory or the extension ID changes, run the registration script again.

## Permissions and privacy

The extension runs on `meet.google.com` and uses [Native Messaging](https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging) to send mute commands and read the default input's mute state. The local component uses `pactl`. It does not record audio or send microphone state to an external server.

## Development

There is no build step. To verify the extension in one call, join with system mute already enabled. Toggle mute in Linux, then use the Meet microphone button in both directions. Check the system state with `pactl get-source-mute @DEFAULT_SOURCE@`.

[tools/package.sh](tools/package.sh) builds a ZIP from the committed version. It requires `git` and `jq`.

## License

[MIT](LICENSE)
