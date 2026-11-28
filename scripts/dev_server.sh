#!/usr/bin/env bash
# Runs the web server on a copy of the development database, with a config and admins file of its own in dev-data/server.
set -euo pipefail

cd "$(dirname "$0")/.."

folder="$PWD/dev-data/server"
mkdir -p "$folder"
[[ -e "$folder/tasks.db" ]] || cp "$X_TASKS_USER_DATA/tasks.db" "$folder/tasks.db"
printf '{ "database": "%s", "backups_folder": "%s" }\n' "$folder/tasks.db" "$folder/backups" > "$folder/config.json"
[[ -e "$folder/admins" ]] || { echo "Make an admin first: npm run hash-password -- admin $folder/admins" >&2; exit 1; }

export X_TASKS_CONFIG="$folder/config.json"
export X_TASKS_PASSWORD_HASH_FILE="$folder/admins"
exec node --watch src/server/main.ts
