---
title: Architecture
sidebar:
  order: 2
---

## Source layout

X-Tasks runs on [X-App](https://github.com/x-tech-laboratories/X-App)'s base app, which runs the server, the desktop
daemon and window, the phone and the page's frame from one `define_app`. X-Tasks keeps its features and one line per
entry point.

| Path                          | Holds                                                                                   |
| :---------------------------- | :-------------------------------------------------------------------------------------- |
| `src/app.ts`                  | X-Tasks's `define_app`: names, ports, token prefix, link scheme, MCP port, features, and the move of an older database |
| `src/shared/tasks_feature.ts` | The page's calls with their `api_spec`, the tables that sync and the task history       |
| `src/shared/task_tools.ts`    | The tools assistants reach over MCP, in place of the page's calls                      |
| `src/shared/task_database.ts` | Schema migrations and every task, tag and group query, each given its database          |
| `src/shared/task_versions.ts` | Task history on X-App's `history`: snapshots and restoring                              |
| `src/server`, `src/daemon`, `src/main`, `src/preload` | One call each into X-App; the daemon adds its notices, the window its tray rows |
| `src/web/pages.tsx`           | What the base app's page is given: the tasks page, its chrome and the Settings categories |
| `src/web/App.tsx`             | `use_tasks_chrome`: the sidebar, header, details pane and the tasks themselves          |
| `src/web/android`             | The phone's notices, handed to Android ahead of time                                    |
| `src/web/syntax`              | The Plain, Todoist, GTG and Trilium quick-add and search syntaxes                       |
| `src/dev`                     | The development database seeder, on X-App's                                             |
| `config`                      | The Vite, electron-vite, Vitest and TypeScript configs on X-App's presets               |
| `nix`                         | The flake on X-App's Nix lib, with the server's older option names                      |

## One page, three hosts

The React page never touches a database directly. It calls `calls()` from `src/web/api.ts`, X-App's `page_hooks`
typed with X-Tasks's calls, and the base app answers them on whichever host the page runs:

- **Desktop:** the preload hands each call over Electron IPC to the main process, which posts it to the daemon over a
  Unix socket, the same way a browser posts to the server; the daemon runs it against `node:sqlite`. The daemon keeps
  running with the window closed, for reminders, timers, the Pomodoro, sync and backups.
- **Browser:** each call goes to the server's `api/call/<call>`, and the page follows `api/events` for changes made
  elsewhere.
- **Android:** the page runs the same calls against SQLite compiled to WebAssembly, saved to the app's storage after
  each change.

Adding a call means writing it in `task_database.ts` and adding it, with its `api_spec`, to `tasks_feature.ts`; every
host picks it up from there. A tool for assistants goes in `task_tools.ts`.

## Data model

The types in `src/shared/tasks.ts` describe it:

- **Task** — title, notes (Markdown), done state and time, start and due dates (local times, `YYYY-MM-DD` or
  `YYYY-MM-DDTHH:MM`), an RFC 5545 recurrence rule, the My Day day, a `parent_id`, a position among its siblings, its
  tag ids, and its links to other tasks.
- **TagGroup** — a named sidebar section, either plain or rule (`is_rule`), optionally single-choice.
- **Tag** — belongs to a group, may have a `parent_id` for nesting, a colour, an icon, and, in a rule group, a
  `TagRule`.
- **TagRule** — `match: 'all' | 'any'` and a list of `RuleCondition`s. A `nested` condition is itself a `TagRule`,
  so groups of all and any conditions nest to any depth. A stored rule can still hold condition kinds of an older version;
  `list_tags` reads it through `stored_rule` in `src/shared/saved_rules.ts`, which gives them as today's.
- **Completion** — one tick of a task, kept for streaks and reports.

### One list, nested

There is a single `tasks` table. Nesting is a `parent_id` on each row with no depth limit, and ordering is a
`position` among siblings. The page builds the tree with X-App's tree helpers.

### Views are filters

A view never changes data; `task_is_in_view` in `src/web/views.ts` decides, for each task, whether it shows. Two rules
make nesting feel natural:

- A task's effective tags are its own **plus those of every ancestor** (`chain_tag_ids_of`).
- My Day and Upcoming include a task when **it or an ancestor** qualifies.

### Rule tags

A rule tag's membership is never stored. `rule_matches` and `condition_holds` in `src/web/rules.ts` evaluate the rule
against each task whenever it is needed, so a rule tag is always current. Conditions can only refer to plain tags and
plain groups, so rules never depend on other rules. Rule tags cannot be given by hand, from the page or through the
MCP server.

New databases get a `filters` rule group with `filter_actionable` and `filter_untagged`, created by a migration with
fixed ids so every device shares them.

## Settings

`src/shared/settings.ts` lists every setting with its type and default, as X-App's settings store keeps them. Most
are stored in the database and synced; per-device ones, such as the window layout and the Pomodoro, are not. The
backup schedule and how long history reaches back are the base app's own settings, and the desktop app's switches and
its MCP endpoint are kept in `desktop.json` and `mcp.json` beside the database; an older database's values move there
once.
