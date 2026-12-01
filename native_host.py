#!/usr/bin/python3
import io
import json
import os
import selectors
import struct
import subprocess
import sys
import time

PACTL = "/usr/bin/pactl"
ENV = dict(os.environ, LC_ALL="C")
SOURCE = "@DEFAULT_SOURCE@"
HEADER = struct.Struct("=I")
BROWSER = io.open(sys.stdin.fileno(), "rb", buffering=0, closefd=False)


def pactl(*arguments):
    return subprocess.run(
        [PACTL, *arguments], capture_output=True, check=True, text=True, env=ENV, timeout=1
    ).stdout.strip()


def read_mute():
    try:
        value = pactl("get-source-mute", SOURCE)
    except (OSError, subprocess.SubprocessError):
        return None
    return {"Mute: yes": True, "Mute: no": False}.get(value)


def set_mute(muted):
    try:
        pactl("set-source-mute", SOURCE, "1" if muted else "0")
    except (OSError, subprocess.SubprocessError) as error:
        print(f"Could not change system microphone: {error}", file=sys.stderr)


def send(muted, request_id=None):
    data = json.dumps({"muted": muted, "requestId": request_id}).encode()
    sys.stdout.buffer.write(HEADER.pack(len(data)) + data)
    sys.stdout.buffer.flush()


def read_exact(size):
    data = bytearray()
    while len(data) < size:
        chunk = BROWSER.read(size - len(data))
        if not chunk:
            break
        data.extend(chunk)
    return data


def receive():
    header = read_exact(HEADER.size)
    if len(header) != HEADER.size:
        return None
    size, = HEADER.unpack(header)
    if not 0 < size <= 4096:
        return None
    data = read_exact(size)
    if len(data) != size:
        return None
    try:
        return json.loads(data)
    except (UnicodeError, ValueError):
        return None


def watch():
    # Keep a fallback refresh for a lost subscription or a disconnected audio server.
    with selectors.DefaultSelector() as selector:
        selector.register(sys.stdin, selectors.EVENT_READ, "browser")
        subscription = None
        next_subscribe = 0
        next_refresh = 0
        previous = object()
        try:
            while True:
                now = time.monotonic()
                if subscription is None and now >= next_subscribe:
                    next_subscribe = now + 3
                    try:
                        subscription = subprocess.Popen(
                            [PACTL, "subscribe"], stdout=subprocess.PIPE,
                            stderr=subprocess.DEVNULL, env=ENV
                        )
                    except OSError:
                        pass
                    else:
                        selector.register(subscription.stdout, selectors.EVENT_READ, "audio")
                if now >= next_refresh:
                    muted = read_mute()
                    if muted != previous:
                        send(muted)
                        previous = muted
                    next_refresh = time.monotonic() + 2
                for key, _ in selector.select(max(0, next_refresh - time.monotonic())):
                    if key.data == "audio":
                        if not os.read(key.fd, 8192):
                            selector.unregister(key.fileobj)
                            subscription.stdout.close()
                            subscription.wait()
                            subscription = None
                        next_refresh = min(next_refresh, time.monotonic() + 0.05)
                        continue

                    request = receive()
                    if request is None:
                        return
                    if (isinstance(request, dict) and type(request.get("setMuted")) is bool
                            and type(request.get("requestId")) is int):
                        requested = request["setMuted"]
                        muted = read_mute()
                        if muted != requested:
                            set_mute(requested)
                            muted = read_mute()
                        previous = muted
                        send(previous, request["requestId"])
        finally:
            if subscription is not None:
                subscription.terminate()
                subscription.wait()
                subscription.stdout.close()


if __name__ == "__main__":
    try:
        watch()
    except BrokenPipeError:
        pass
