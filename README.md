# X-Tasks

<a href="https://liberapay.com/BeatLink/donate"><img alt="Donate using Liberapay" src="https://liberapay.com/assets/widgets/donate.svg"></a> <a href="https://ko-fi.com/I4V52ANK6N"><img alt="Support me on Ko-fi" src="https://ko-fi.com/img/githubbutton_sm.svg"></a>

[![Latest release](https://img.shields.io/github/v/release/x-tech-laboratories/X-Tasks?style=for-the-badge&logo=github&label=Release)](https://github.com/x-tech-laboratories/X-Tasks/releases/latest)
[![Download AppImage](https://img.shields.io/badge/Linux-AppImage-blue?style=for-the-badge&logo=appimage&logoColor=white)](https://github.com/x-tech-laboratories/X-Tasks/releases/latest/download/x-tasks-x86_64.AppImage)
[![Download Flatpak](https://img.shields.io/badge/Linux-Flatpak-4A90D9?style=for-the-badge&logo=flatpak&logoColor=white)](https://github.com/x-tech-laboratories/X-Tasks/releases/latest/download/x-tasks-x86_64.flatpak)
[![Download Android APK](https://img.shields.io/badge/Android-APK-3DDC84?style=for-the-badge&logo=android&logoColor=white)](https://github.com/x-tech-laboratories/X-Tasks/releases/latest/download/x-tasks.apk)
[![Nix Flake](https://img.shields.io/badge/Nix-Flake-5277C3?style=for-the-badge&logo=nixos&logoColor=white)](nix/flake.nix)

<a href="https://apps.obtainium.imranr.dev/redirect?r=obtainium://add/https://github.com/x-tech-laboratories/X-Tasks"><img alt="Get it on Obtainium" src="https://x-tech-laboratories.github.io/obtainium.png" height="48"></a>

A todo manager built with Electron, React and TypeScript, run by [X-App](https://github.com/x-tech-laboratories/X-App)'s base app and styled with Halon.

Documentation for users and developers: <https://x-tech-laboratories.github.io/projects/x-tasks/>. Its source is [`docs/`](docs/), which the [X-Tech Laboratories site](https://github.com/x-tech-laboratories/x-tech-laboratories.github.io) reads from this repository when it builds.

What's planned is in [ROADMAP.md](ROADMAP.md) and the [issues](https://github.com/x-tech-laboratories/X-Tasks/issues); what has shipped is in the [release notes](https://github.com/x-tech-laboratories/X-Tasks/releases).

![All tasks in one list, with projects as nested tasks and plain and rule tags on every row](docs/public/assets/screenshots/all-tasks.png)

| Rule tags | Task history |
| :-: | :-: |
| ![Editing a rule tag's conditions](docs/public/assets/screenshots/rule-editor.png) | ![A task's history with a word-level diff](docs/public/assets/screenshots/task-history.png) |
| **Board** | **Gantt** |
| ![The board layout grouped by priority](docs/public/assets/screenshots/board.png) | ![The Gantt layout](docs/public/assets/screenshots/gantt.png) |
| **Reports** | **Dark theme** |
| ![Routine streaks and ticks per day and week](docs/public/assets/screenshots/reports.png) | ![Upcoming in the dark theme](docs/public/assets/screenshots/dark.png) |

The screenshots show the example data from `npm run seed`.

## Development

```sh
nix develop ./nix   # node, and an Electron that runs on NixOS
npm install
npm run dev         # hot-reloading dev build of the desktop app
npm run app         # build once and launch
npm run build       # typecheck and build the web page
npm run build:desktop
npm run build:android   # the phone's page, and android/ made by x-app-android
nix build ./nix#desktop # the packaged desktop app, in ./result/bin/x-tasks-desktop
nix build ./nix         # the packaged web server, in ./result/bin/x-tasks
nix build ./nix#wpe-node # the desktop app on WPE-Node, the system WebKit, for Linux phones such as the PinePhone
npm run dist        # an AppImage and a Flatpak bundle, in dist/
```

X-Tasks runs on X-App's base app: `src/app.ts` is its `define_app`, with the tasks feature (`src/shared/tasks_feature.ts`),
the tools assistants reach over MCP (`src/shared/task_tools.ts`) and the move of a database an older version laid out.
The server, daemon, window and preload are one call each into X-App, and the page (`src/web/pages.tsx`) draws the tasks
through the base's `use_chrome`. Configs sit in `config/` on X-App's presets and the flake in `nix/` on X-App's Nix lib.

Tasks are stored in an SQLite database at `~/.config/x-tasks/tasks.db` on Linux, using Electron's
built-in `node:sqlite`, together with the choices made on the Settings page. Set `X_TASKS_USER_DATA` to use
another profile folder, which holds its own `tasks.db`.

### Window and daemon

The desktop app runs as two processes, as the [Application Standard](https://x-tech-laboratories.github.io/standards/application/#desktop-apps-a-window-and-a-daemon)
sets out. The daemon (`src/daemon`, X-App's `run_daemon`) owns the database, sync, backups, history, the MCP endpoint,
due-task reminders, break reminders and the Pomodoro, which run as its services (`src/daemon/notices.ts`). The window
(`src/main`, X-App's `run_desktop`) passes the page's calls to it over `$XDG_RUNTIME_DIR/x-tasks/daemon.sock`, the same
calls the web server answers, and keeps only what needs the screen: the window, the tray with the running timers, the
Save dialog and the idle time.

- Opening the app starts the daemon when none is running, or replaces one another build left running; its output goes
  to `~/.local/state/x-tasks/daemon.log`. A run with `X_TASKS_USER_DATA` set gets a socket and log of its own.
- Closing the window leaves the daemon running, so reminders, timers and the Pomodoro carry on. **Keep running in the
  background**, under Settings → Desktop app and on by default, turns that off, and the daemon then stops 30 seconds
  after the last window.
- **Start at login**, on by default, writes `~/.config/autostart/x-tasks-daemon.desktop`, which runs the app with `--daemon`.
- **Quit completely**, in Settings and the tray, stops the daemon too.
- The daemon's notifications go through `notify-send`, and a click opens the task's `x-tasks://` link with `xdg-open`.
  The Nix package puts both on the daemon's path; an AppImage or Flatpak uses the system's, and shows no notifications
  without `notify-send`.

### AppImage and Flatpak

`npm run dist` builds both with electron-builder, from `config/electron-builder.mjs` on X-App's preset. The Flatpak
needs `flatpak` and `flatpak-builder` on the build machine and the Flathub remote added, from which it installs
the Freedesktop runtime and the Electron base app. CI builds both on every push to `main` with X-App's `app-linux`
action and attaches them to that push's release, beside the Android APK.

```sh
flatpak install --user dist/x-tasks-x86_64.flatpak
dist/x-tasks-x86_64.AppImage
```

Both keep their data in `~/.config/x-tasks`, like the Nix package; the Flatpak is given access to that
folder instead of its own sandboxed one, so moving between them keeps the tasks.

### Development database

`npm run dev` and `npm run app` open the profile `dev-data/desktop` instead, whose `tasks.db` holds example tasks,
projects, habits with a few weeks of history, and filters, dated around the day it was made. It is made the first
time either command runs, by `src/dev/seed_database.ts` on X-App's seeder, and is not kept in git.

```sh
npm run seed                                       # remake it from scratch, with fresh dates
X_TASKS_USER_DATA=/path/to/profile npm run app     # open another profile instead
npm run dev:server                                 # serve a copy of it from the web server, in dev-data/server
```

The seeder refuses to write to `~/.config/x-tasks/tasks.db`. Add new example data to the lists in
the seeder so every checkout gets it.

## MCP server

Turn on **MCP server** under Settings → This device to let AI assistants on this computer read and change tasks. It listens on
`http://127.0.0.1:3917/mcp` by default, as a Streamable HTTP endpoint; the port is set in Settings too.

```sh
claude mcp add --transport http x-tasks http://127.0.0.1:3917/mcp
```

The web server offers the same tools at `/api/mcp` to a signed-in token, as [the server guide](docs/developer/web-server.md) shows.

It offers tools to list tasks and tags, add, update, move, complete, reopen, tag, untag and remove tasks, to add,
update and remove tag groups and plain tags, and to list, start and stop timers. The read-only item calls every
X-app answers, `list_item_kinds`, `search_items`, `get_items` and `list_item_changes`, and `get_item_texts`, which
gives a task's whole notes as Markdown, are tools there too, and calls
on the server's API that a read-only token may make.

An assistant sees three tools rather than one per call, so their schemas stay out of every conversation:
`search_tools` finds the calls above by what they do and gives each one's arguments, `run_read_tool` runs one that
only reads, and `run_tool` runs any of them.

### Importing Trilium notes

`scripts/import_trilium_note.mjs` copies Trilium task notes in through this endpoint and Trilium's own
MCP server. Each note becomes a task with its content and every attribute in the notes, its type,
priority and area as tags, its dates and repeat rule, and its checklist and child notes as subtasks.

```sh
TRILIUM_ETAPI_TOKEN=... node scripts/import_trilium_note.mjs             # paste note ids one at a time
TRILIUM_ETAPI_TOKEN=... node scripts/import_trilium_note.mjs --dry-run ID # show the tasks without adding them
```

A note whose title is already on the list is skipped, unless the existing task is empty, which is
filled in instead. `TRILIUM_MCP_URL` and `X_TASKS_MCP_URL` change the endpoints.

## Web server

X-App's `run_server` serves the same app to a browser, from a database of its own, so it can run on a
server and be used from any device. Pages that are open update by themselves when another one
changes something.

```sh
npm run build                                   # the web page, in out/web
npm run hash-password -- owner.hash            # the owner's password
printf '{ "database": "server/tasks.db", "backups_folder": "server/backups" }' > server.json
X_TASKS_CONFIG=server.json X_TASKS_PASSWORD_HASH_FILE=owner.hash npm start
nix build ./nix                                 # the packaged server, in ./result/bin/x-tasks
```

An install has one owner and no other users. Browsers sign in with the owner's password alone, from the file
`X_TASKS_PASSWORD_HASH_FILE` names, and an older accounts file with several lines signs in with the first. Unless
"Keep me signed in" is ticked, a session ends when the browser closes; ticked, it lasts until it is signed out from
Your account (`#/account`), where the owner also changes the password, turns on a second factor, sees where they are
signed in and makes tokens, which start `xtk_`.

Sync needs no account: the server is one more device that links with the others, as [Sync](#sync) sets out, on port
23928 (TCP and UDP), or `X_TASKS_PEER_PORT`. Other programs send a
token made on Your account as an `Authorization: Bearer` header and call `POST /api/call/<call>` with the
arguments as a JSON array or by name as a JSON object; `/api/openapi.json` describes every call.

On NixOS, import the flake's module (`github:x-tech-laboratories/X-Tasks?dir=nix`) and put a TLS reverse proxy in front of it:

```nix
imports = [ x-tasks.nixosModules.default ];
services.x-tasks = {
  enable = true;
  adminsFile = "/run/secrets/x-tasks-owner";
  openFirewall = true;   # the web UI's port, and syncPort (23928) on TCP and UDP
};
```

It keeps its database and backups in `/var/lib/x-tasks-server`, where the server kept them before it ran on X-App,
and the older `services.x-tasks-server` options, `passwordHashFile` among them, still set it. `syncPort` moves the
sync port.

A `view` in the address opens that view instead of the launch view, without changing the saved
one: a built-in view such as `?view=my_day`, `upcoming`, `all`, `active`, `completed`, `reports`,
`worklog` or `history`, or tags by name such as `?view=Work,Home`.

### In the Linux sidebar

The [linux-sidebar](https://github.com/BeatLink/linux-sidebar) `web` plugin shows the app in a
docked strip. Set its address to the server with `?checklist` for a page holding only a search bar and My Day as
checkboxes, subtasks under chevrons: typing searches every open task, the sun on a row puts it into My Day or takes it
out, and **Enter** puts the first one found there, or adds the typed task to My Day when nothing matches.
Its rows edit like a checklist in a note: titles are typed into in place, **Enter** adds a row below, **Tab** and
**Shift+Tab** nest and unnest, **Backspace** on an empty row deletes it, and the grip on a row drags it above, below or
into another. The heading picks the list shown in place of My Day: Upcoming, Active, All tasks or any tag, kept for next
time; `?checklist&view=Work` opens it on a tag.
`?view=my_day` shows the whole app instead.
Either way the page takes the sidebar's colours and font from the `--sidebar-*` CSS variables the plugin hands it,
and the whole app below 700 pixels uses the phone layout, where each task's date and tags wrap under its title.

## Sync

Every copy of the tasks, on the desktop, a phone or a server, works offline and syncs with the
devices it is linked with, over [js-libp2p](https://libp2p.io) through X-App. Press **Link a device**
under **Sync** in Settings, pick the other device from those found on the network (or type its
address), and check that both show the same code. The two copies merge, and the devices each knew are
introduced to each other. A computer or server syncs on port **23928**, TCP for computers and UDP for phones,
which a firewall must let in; it was 3928 before X-App 0.188. Devices paired before stay linked.

Each value a task, tag or setting holds is synced on its own, and the latest edit of it wins, so
editing a task's title on one device and its notes on another keeps both. A subtask added under a
task deleted elsewhere goes too. Window layout, the MCP endpoint and backup settings stay with each
device. The device's keys and linked devices are kept in `sync-peers.json`, and its libp2p key in
`sync-peer-key`, beside the database.

Restoring a backup, on a device or the server, makes every linked device match the restored copy,
each backing itself up first.

## Android

The Android app is the same page inside a Capacitor WebView. It keeps its own database on the
phone, SQLite compiled to WebAssembly and saved in the app's storage after each change, and syncs
with its linked devices under **Sync** in Settings, as the desktop app does. On a narrow screen the
sidebar becomes a drawer behind the menu button, and a task's details fill the screen.

A phone has no daemon, so the app hands Android its notices ahead of time through Capacitor's local notifications
(`src/web/android/phone_notices.ts`): the next two weeks of due-task reminders, up to 64, and the end of the running
Pomodoro phase. They are set again whenever tasks or settings change, sync brings changes, or the app comes back, and
Android shows them with the app closed. Tapping one opens its task. The app asks for permission to notify when it opens
with reminders on, and when they are turned on.

```sh
nix develop ./nix#android   # node, a JDK and the Android SDK, whose license this shell accepts
npm install
npm run build:android       # builds the page, makes android/ with X-App's x-app-android and syncs the page in
cd android && ./gradlew assembleDebug   # android/app/build/outputs/apk/debug/app-debug.apk
```

`android/` is not kept in git: `x-app-android` makes the Capacitor project from its template when it is missing, with
X-App's version and signing settings, its network rule and the icons from `resources/icon.svg`.

To try the app without a phone, use the emulator shell, which adds an Android 36 emulator:

```sh
nix develop ./nix#android-emulator
x-tasks-emulator &          # starts the emulator; its virtual device lives in ~/.local/share/x-tasks/avd
x-tasks-emulator-install    # builds the app, then installs and opens it on the emulator only
```

`adb -s emulator-5554 reverse tcp:3918 tcp:3918` lets the emulator sync with a local server.

Install it with `adb install --user 0 -r app/build/outputs/apk/debug/app-debug.apk`. Without
`--user 0`, a Samsung phone also installs it into its Dual Apps profile and shows two icons.

Every push to `main` builds the APK with X-App's `app-android` action, signed with the `ANDROID_KEYSTORE_BASE64`,
`ANDROID_KEYSTORE_PASSWORD` and `ANDROID_KEY_ALIAS` secrets, and X-App's `app-release` publishes it as the
[latest release](https://github.com/x-tech-laboratories/X-Tasks/releases/latest), `v<version>.<run>`, with the
AppImage and Flatpak beside it. A push without the key publishes nothing.
[Add it to Obtainium](https://apps.obtainium.imranr.dev/redirect?r=obtainium://add/https://github.com/x-tech-laboratories/X-Tasks)
to install it and get each build as an update. The release key is made once, inside
`nix develop ./nix#android`, with X-App's `npx x-app-android-key`. It saves the key and its password
in `~/.local/share/x-tasks/signing` and uploads them as repository secrets. Back that folder up:
Android installs an update only if it carries the same key. A debug build carries a different key,
so it must be uninstalled before a release build will install.

Sync reaches daemons over WebRTC-Direct and needs no certificate. A daemon's web UI is https only:
plain http works only to `localhost`, for testing through `adb reverse tcp:3918 tcp:3918`, and the
app asks to trust a daemon's self-signed certificate the first time it connects, by the fingerprint
that daemon's Daemon settings show. The phone keeps no backups of its
own; before another device's restore replaces its tasks it saves its old ones in the app's storage.

## Selecting several tasks

Ctrl+click rows to select them, Shift+click to select a range, or Ctrl+A for every row on screen. On a phone,
long-press a row and choose **Select**, then tap more rows. Selected rows turn blue with a bar down their left edge;
the checkbox still only completes a task. A bar at the foot of the window marks them done or not done, reschedules
them, adds them to My Day, tags them or deletes them all at once, and the same actions show on a selected row's
right-click menu. Dragging any selected row moves them all together, keeping their order, onto or beside
another task or onto a sidebar tag. Escape or the ✕ ends the selection.

## Quick add and search syntax

The bar at the top searches as you type. An **Add task** row appears under it, and pressing it, or Down then Enter, adds
what you typed as a task. Enter in the bar opens the first task found, or adds the typed task when nothing matches. The button beside it picks how it reads each, apart:
**Plain** takes the text as typed, **Todoist** (which Planify follows) reads `#tag`, `@label`, `p1`, dates such as
`tomorrow at 5pm` and filters such as `today | overdue`, **GTG** reads `tags:`, `due:`, `start:`, `every:` and
`!today !or !tomorrow`, and **Trilium** reads `#area=Career`, `#dueDate=TODAY+7` and `NOT(#recurrence)`. Each syntax lives
in `src/web/syntax/`, sharing one reader for dates and repeats, and turns a search into one query that every syntax
matches the same way. **Syntax help** in that menu, and the Syntax section of Settings, show examples of each.

## Board, calendar and Gantt

The switch at the top of a view shows its tasks as a list, a table, a board, a calendar or a Gantt chart. The board
puts its columns by the view's grouping, or To do and Done without one, and dragging a card between columns, or Alt
and an arrow key, changes its tag, date or done state; it is X-App's `Board`. The calendar uses [FullCalendar](https://fullcalendar.io) and the Gantt chart
[Frappe Gantt](https://github.com/frappe/gantt); in both, dragging a task moves its dates and pulling an edge changes
how long it runs. Each view keeps its own layout, or every view shares one, as Settings › Layout chooses.

## Relationships

Add relationship… in a task's details picks a relationship and another task side by side, and the other task shows
the inverse, so "A waits on B" reads "B blocks A" from B. Settings › Relationships names each relationship from both
ends, such as Depends on and Needed by, and says which task depends on the other; that task shows how many open
tasks it waits on and the Gantt chart draws an arrow to it. Filters can test a task's relationships, such as waiting
on an open task, having none, or being linked to one task in particular.

## Task links

**Copy link** in a task's right-click menu copies a link such as `x-tasks://task/<id>`. Opening it from another
program brings the desktop app forward with that task's details open, or starts the app if it is not running. The
Nix package's desktop entry registers the `x-tasks` scheme, and the link opens the page at `#/task/<id>`.

## Layout

- `src/app.ts` — X-Tasks's `define_app`: its name, ports, token prefix, link scheme and MCP port, the tasks feature,
  the MCP tools, and the move of a database an older version laid out
- `src/shared/tasks_feature.ts` — the page's calls with their `api_spec`, on `task_database.ts`, run unchanged by the
  daemon, the server and the phone; `task_tools.ts` — the tools assistants reach over MCP; `task_sync.ts` — the tables
  that sync
- `src/server`, `src/daemon`, `src/main`, `src/preload` — one call each into X-App; the daemon adds its notices
  (`src/daemon/notices.ts`) and the window its tray rows (`src/main/tray_menu.ts`)
- `src/web` — the React interface: `pages.tsx` hands the base app the tasks page, its sidebar, header and details pane
  (`App.tsx`'s `use_tasks_chrome`) and X-Tasks's Settings categories; `src/web/android` holds the phone's notices
- `src/dev/seed_database.ts` — the development database, on X-App's seeder
- `config/` — the Vite, electron-vite, Vitest and TypeScript configs on X-App's presets
- `nix/` — the flake, on X-App's Nix lib

## Import and export

Settings' Import and export section takes the tasks, with their tags, links, completions and time, out as JSON or CSV
and back in, as every X-app does. They also export as **iCalendar** (`.ics`): each task a to-do with its start and due
dates, repeat rule, parent, done state and tags, which calendars, CalDAV servers and other task apps read. It is a
built-in export plugin (`src/shared/transfer/icalendar.ts`), and programs reach it as `export_catalogue("tasks",
"icalendar")`.

## License

GPL-3.0-or-later
