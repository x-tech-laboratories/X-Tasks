---
title: Development setup
sidebar:
  order: 1
---

## Requirements

Node 24 or newer. On NixOS, the flake's shell provides Node and an Electron that runs there:

```sh
nix develop ./nix
npm install
```

## Commands

| Command                   | Does                                                                          |
| :------------------------ | :---------------------------------------------------------------------------- |
| `npm run dev`             | Hot-reloading development build of the desktop app                            |
| `npm run app`             | Builds once and launches the desktop app                                      |
| `npm run build`           | Typechecks and builds the web page                                            |
| `npm run build:desktop`   | Typechecks and builds the desktop app                                         |
| `npm run typecheck`       | Typechecks the main process, the page and the tests                           |
| `npm test`                | Runs the Vitest suite                                                         |
| `npm run lint`            | Runs oxlint                                                                   |
| `npm start`               | Runs the web server from its `.ts` files, from `X_TASKS_CONFIG`               |
| `npm run dev:server`      | Runs the web server on a copy of the development database                     |
| `npm run build:android`   | Builds the page for Android and makes `android/` with X-App's `x-app-android` |
| `npm run seed`            | Remakes the development database with fresh dates                             |
| `nix build ./nix#desktop` | The packaged desktop app, in `./result/bin/x-tasks-desktop`                   |
| `nix build ./nix`         | The packaged server, in `./result/bin/x-tasks`                                |

The configs live in `config/`, each one of X-App's presets, and the npm scripts pass them with `-c`.

## Databases

> [!WARNING]
> `~/.config/x-tasks/tasks.db` is the live task list of whoever uses the app on that machine. Never point tests,
> demos or experiments at it.

The desktop app stores tasks and settings in an SQLite file, by default `~/.config/x-tasks/tasks.db` on Linux.
`X_TASKS_USER_DATA` chooses another profile folder, which holds its own `tasks.db`, daemon socket and settings.

`npm run dev` and `npm run app` open the profile **`dev-data/desktop`** instead: its database holds example tasks,
projects, habits with a few weeks of history, and filters, dated around the day it was made. It is created on first run
by `src/dev/seed_database.ts`, on X-App's seeder, and is not kept in git, so these runs never touch `~/.config/x-tasks`.

```sh
npm run seed                                       # remake it from scratch, with fresh dates
X_TASKS_USER_DATA=/path/to/profile npm run app     # open another profile instead
npm run dev:server                                 # serve a copy of it from the web server
```

The seeder refuses to write to `~/.config/x-tasks/tasks.db`. Add new example data to the lists in the seeder so every
checkout gets it.

Opening a database applies any pending [migrations](/developer/database/) to it, so opening an older file with a newer build
upgrades it.
