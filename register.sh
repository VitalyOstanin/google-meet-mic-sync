#!/bin/sh
set -eu

if [ "$#" -ne 1 ] || ! printf '%s\n' "$1" | rg -q '^[a-p]{32}$'; then
    printf 'Использование: %s <идентификатор расширения Brave>\n' "$0" >&2
    exit 2
fi

project_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd -P)
host_dir="${XDG_CONFIG_HOME:-$HOME/.config}/BraveSoftware/Brave-Browser/NativeMessagingHosts"
host_name=local.meet_system_microphone
mkdir -p "$host_dir"
tmp_manifest=$(mktemp "$host_dir/.$host_name.XXXXXX")
trap 'rm -f -- "$tmp_manifest"' EXIT
jq -n --arg name "$host_name" --arg path "$project_dir/native_host.py" \
    --arg origin "chrome-extension://$1/" \
    '{name:$name, description:"Google Meet Mic Sync", path:$path, type:"stdio", allowed_origins:[$origin]}' \
    > "$tmp_manifest"
mv -- "$tmp_manifest" "$host_dir/$host_name.json"
printf '%s\n' "$host_dir/$host_name.json"
