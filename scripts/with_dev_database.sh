#!/usr/bin/env bash
# Runs a command against the development profile and database, seeding the database first if it is missing.
set -euo pipefail

cd "$(dirname "$0")/.."

# The desktop app keeps its database, daemon and settings in this profile, so a dev run never touches ~/.config/x-tasks.
export X_TASKS_USER_DATA="${X_TASKS_USER_DATA:-$PWD/dev-data/desktop}"

if [[ ! -e "$X_TASKS_USER_DATA/tasks.db" ]]; then
  node src/dev/seed_database.ts "$X_TASKS_USER_DATA/tasks.db"
fi

echo "Using profile $X_TASKS_USER_DATA" >&2
exec "$@"
