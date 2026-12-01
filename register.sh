#!/bin/sh
set -eu

usage() {
    printf 'Usage: %s <extension-id> [brave|chrome|chromium|edge]\n' "$0" >&2
    exit 2
}

if [ "$#" -lt 1 ] || [ "$#" -gt 2 ] || ! printf '%s\n' "$1" | rg -q '^[a-p]{32}$'; then
    usage
fi

case "${2-brave}" in
    brave) browser_dir=BraveSoftware/Brave-Browser ;;
    chrome) browser_dir=google-chrome ;;
    chromium) browser_dir=chromium ;;
    edge) browser_dir=microsoft-edge ;;
    *) usage ;;
esac

project_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd -P)
host_dir="${XDG_CONFIG_HOME:-$HOME/.config}/$browser_dir/NativeMessagingHosts"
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
