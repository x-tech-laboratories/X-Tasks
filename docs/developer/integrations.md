---
title: Integrations
sidebar:
  order: 7
---

## MCP server

The desktop daemon serves the tools in `src/shared/task_tools.ts` as a Streamable HTTP MCP endpoint through X-App's
`local_mcp`, by default `http://127.0.0.1:3917/mcp`, once **MCP server** is turned on in Settings. It listens on loopback
only, and can require a token. The web server offers the same tools at `/api/mcp`.

| Tool           | Does                                                                                  |
| :------------- | :------------------------------------------------------------------------------------ |
| `list_tasks`   | Tasks with notes (Markdown), dates, recurrence, My Day day, parent and tags           |
| `list_tags`    | Tag groups, each with its tags; rule tags are marked and cannot be given by hand      |
| `add_task`     | Adds a task, or a subtask when `parent_id` is given                                   |
| `update_task`  | Changes a task; fields left out stay as they are                                      |
| `move_task`    | Moves a task and its subtasks before, after or inside another, or to the top level    |
| `complete_task`| Completes a task and its subtasks; a repeating task moves to its next occurrence     |
| `reopen_task`  | Marks a completed task not done                                                       |
| `tag_task`     | Gives a tag; in a one-tag-per-task group it replaces the old one                      |
| `untag_task`   | Takes a tag off                                                                       |
| `link_tasks`   | Links two tasks by a relationship                                                     |
| `unlink_tasks` | Removes the link between two tasks                                                    |
| `remove_task`  | Deletes a task and all its subtasks                                                   |
| `add_tag_group`, `update_tag_group`, `remove_tag_group`, `add_tag`, `update_tag`, `remove_tag` | Tag groups and plain tags |
| `list_timers`, `start_timer`, `stop_timer` | The running timers                                                      |
| `list_item_kinds`, `search_items`, `get_items`, `list_item_changes`, `get_item_texts` | The read-only [item calls](/developer/web-server/#items-for-other-apps) every X-app answers |

Changes made through MCP are announced to the page, so it updates at once.

## Task links

The desktop app handles `x-tasks://task/<id>` links, the id percent-encoded as X-App's `item_link` makes it: **Copy link** in a task's menu makes one, and opening it brings
the app forward with that task's details open, or starts it. The Nix package's desktop entry registers the scheme, and
X-App's desktop app opens the link's page, `#/task/<id>`, which opens the task over the tasks.

## Importing from Trilium

`scripts/import_trilium_note.mjs` copies Trilium task notes in through the MCP endpoint and Trilium's own MCP server.
Each note becomes a task with its content and attributes in the notes, its type, priority and area as tags, its dates
and repeat rule, and its checklist and child notes as subtasks.

```sh
TRILIUM_ETAPI_TOKEN=... node scripts/import_trilium_note.mjs             # paste note ids one at a time
TRILIUM_ETAPI_TOKEN=... node scripts/import_trilium_note.mjs --dry-run ID # show the tasks without adding them
```

A note whose title is already on the list is skipped, unless the existing task is empty, which is filled in instead.
`TRILIUM_MCP_URL` and `X_TASKS_MCP_URL` change the endpoints.

## Linux sidebar

The [linux-sidebar](https://github.com/BeatLink/linux-sidebar) `web` plugin can show the app in a docked strip: set its
address to the server with `?checklist` for the checklist page (`src/web/ChecklistPage.tsx`), a search bar over My Day
or another view picked in its heading as checkboxes, or with `?view=my_day` for the whole app. The page then takes the sidebar's colours and font from the
`--sidebar-*` CSS variables the plugin provides, and below 700 pixels it uses the phone layout.

## Quick-add and search syntaxes

Each syntax in `src/web/syntax/` turns typed text into a new task's title, tags, dates and repeat, and a search into
one query that every syntax matches the same way (`matching.ts`). They share one reader for dates (`dates.ts`) and
repeats (`repeats.ts`). To add a syntax, implement the interface in `types.ts`, register it in `index.ts`, add its id
to `SyntaxId` in `src/shared/settings.ts`, and give it help examples, which the Syntax help dialog and Settings show.

## Head-worn displays

The Glass view at `?glass` (`src/web/GlassView.tsx`, with its rules in `src/web/glass_deck.ts`) takes all of its input
as keys, or as pointer drags where there is a touchscreen, so a device needs no code in X-Tasks to drive it. On Google
Glass running NixOS the page runs in the desktop app on X-WebView or Electron, and the system has to supply the parts
below.

| Needs                     | From the hardware                                               | Given to the page as                                    |
| :------------------------ | :-------------------------------------------------------------- | :------------------------------------------------------ |
| Touchpad gestures         | The touchpad's evdev device, read by a gesture mapper that writes keys through `/dev/uinput` | Right and Left for a swipe forward and back, Enter for a tap, Down for a swipe down, Page Down and Page Up for a two-finger swipe |
| Looking up                | The IMU through IIO, read for a head tilt past a set angle      | Home, after waking the display                         |
| Display on and off        | The panel's backlight and DRM power, through the compositor     | Nothing: the page goes back to the home card after a minute idle, so a woken display opens on it |
| Waking for a reminder     | The daemon's notification for a due task, which turns the display on | The page puts the task's card in front by itself, once the display is on |
| Opening on the Glass view | A kiosk launch of the desktop app, full screen at 640×360       | The page at `?glass`, which X-App's desktop window has no option for yet |
| Camera button (optional)  | Its GPIO key                                                   | Enter, as a second tap                                  |

Later, a microphone would let a task be added by voice, and a speaker would chime with a reminder; the view has no
need of either yet. Pure black, which the prism draws as clear, is the view's own `--glass-ground`, since Halon's
darkest surface is not quite black.

