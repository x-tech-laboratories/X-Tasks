---
title: Getting started
sidebar:
  order: 1
---

X-Tasks runs on the **desktop** (Linux), in any **web browser** through an X-Tasks server, and on **Android**. Each
desktop and Android install keeps its own database, so it works offline, and can [sync](/user/sync-and-backups/) with a
server so all your devices show the same tasks.

## Desktop

Download the [AppImage](https://github.com/x-tech-laboratories/X-Tasks/releases/latest/download/x-tasks-x86_64.AppImage)
or the [Flatpak](https://github.com/x-tech-laboratories/X-Tasks/releases/latest/download/x-tasks-x86_64.flatpak) from the
latest release:

```sh
chmod +x x-tasks-x86_64.AppImage && ./x-tasks-x86_64.AppImage
flatpak install --user x-tasks-x86_64.flatpak
```

On Nix, run it from the flake instead, or add the flake's package to your system:

```sh
nix run github:x-tech-laboratories/X-Tasks
```

The Flatpak and the Nix package register `x-tasks://` links (see [Task links](/user/tasks/#task-links)). Every desktop
build keeps its tasks in `~/.config/x-tasks`, so you can move between them.

Your tasks are kept in `~/.config/x-tasks/tasks.db`, together with your settings. The Settings page shows the exact
path under **Storage**.

## Web browser

If you or someone you trust runs an X-Tasks server (see [Web server](/developer/web-server/)), open its address
in a browser and sign in with its owner's password. Every page open on the server updates by itself when anything
changes, from another browser, the desktop app or a phone.

In a browser the app follows your system's light or dark theme.

![Upcoming in the dark theme](/assets/screenshots/dark.png)

You can open a particular view straight from the address by adding `?view=`:

| Address ending                | Opens                                  |
| :---------------------------- | :------------------------------------- |
| `?view=my_day`                | My Day                                 |
| `?view=upcoming`              | Upcoming                               |
| `?view=all`, `active`, `completed` | All tasks, Active, Completed      |
| `?view=reports`               | Reports                                |
| `?view=Work,Home`             | The tasks tagged Work and Home         |

`?checklist` opens a page with nothing but a search bar and My Day as checkboxes, made for a narrow strip such as the
Linux sidebar. Typing searches every open task, each with its open subtasks under a chevron, and the sun on a row puts
it into today's list or takes it out. **Enter** puts the first task found into My Day, or adds what you typed there
as a new task when nothing matches.

The heading picks the list the page shows: My Day, Upcoming, Active, All tasks, or the tasks of any one tag. The page
remembers the pick, and `?checklist&view=Work` opens it on the Work tag.

The rows edit like a checklist in a note. Click a title to type into it; it saves when you leave the row. Drag a row by
the grip on its left onto another: the top or bottom edge puts it above or below, the middle makes it a subtask.

| Key               | In a row                                                                  |
| ----------------- | ------------------------------------------------------------------------- |
| **Enter**         | Adds an empty task below, beside the row; on an empty subtask, unnests it |
| **Tab**           | Makes the task a subtask of the row above                                 |
| **Shift+Tab**     | Moves a subtask out to sit after its parent, into My Day at the top level |
| **Backspace**     | On an empty row, deletes the task, with Undo if it had a title            |
| **Up** / **Down** | Moves to the row above or below                                           |

A new row left empty is dropped.

## Glass view

`?glass` opens X-Tasks for a head-worn display such as Google Glass: one task at a time on a black 16:9 card, which
the display's prism shows as clear. It fits any window, so it can be tried on a desktop with the keys below, or with a
mouse or touchscreen by dragging.

The first card is the home card: the clock, the task being timed or the one due next, and how many are due today or
overdue. Each card after it is one open task of the list, dated tasks soonest first, with its date, subtasks done and
its tag. A tap opens the task's actions: **Done**, **Start timer** or **Stop timer**, **Tomorrow**, **Subtasks** and
**Notes**. Done waits three seconds with a bar running down, and a tap in that time takes it back. A running timer or
Pomodoro shows along the bottom of every card, and a reminder that falls due puts its task's card in front.

| Gesture                | Key                       | Does                                                        |
| ---------------------- | ------------------------- | ----------------------------------------------------------- |
| Swipe forward or back  | **Right** / **Left**      | The next or previous card, action, subtask or page of notes |
| Tap                    | **Enter** / **Space**     | Opens the actions, or runs the one shown                    |
| Swipe down             | **Down** / **Escape**     | Back one step; from a task card, to the home card          |
| Two-finger swipe       | **Page Down** / **Page Up** | The next or previous list: My Day, Upcoming, Active       |
| Look up                | **Home** / **Up**         | Back to the home card                                      |

After a minute without input the view goes back to the home card, so a display that wakes opens on it.

## Android

Download the [latest APK](https://github.com/x-tech-laboratories/X-Tasks/releases/latest/download/x-tasks.apk) and
install it, or
[add X-Tasks to Obtainium](https://apps.obtainium.imranr.dev/redirect?r=obtainium://add/https://github.com/x-tech-laboratories/X-Tasks)
to install it and receive every new build as an update.

On a phone, the sidebar becomes a drawer behind the menu button, and a task's details fill the screen. Long-press a
task for its menu.

| Sidebar drawer | Task details |
| :-: | :-: |
| ![The sidebar as a drawer](/assets/screenshots/phone-drawer.png) | ![A task's details on a phone](/assets/screenshots/phone-details.png) |

## Your first few minutes

1. **Add a task.** Type in the bar at the top. An **Add task** row appears under it; press it (or Down then Enter). Enter in the bar adds it too when
   no task matches, and otherwise opens the first match.
2. **Add a subtask.** Right-click the task (long-press on a phone) and pick **Add subtask**, or drag one task onto
   another to put it inside.
3. **Make a filter group.** In Settings › Tags, add a filter group such as *Area*, then add tags to it in the sidebar,
   such as *Work* and *Home*.
4. **Tag your tasks.** Open a task's details and pick a tag, or drag the task onto a tag in the sidebar.
5. **Click a tag** in the sidebar to see only its tasks. Click tags in several groups to narrow it further.
6. **Look at the Filters group.** It comes with two rule tags, *Actionable* and *Untagged*, that apply themselves. Read
   [Rule tags](/user/tags-and-filters/#rule-tags) to make your own.
