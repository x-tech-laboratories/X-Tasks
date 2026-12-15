# Changelog

What has shipped, newest first. Work still to do is in [ROADMAP.md](ROADMAP.md). The Android app,
AppImage and Flatpak are released together on every push to `main`, as `v<version>.<build>` such as `v1.1.0.<build>`;
releases before 1.1.0 were `v1.0.<build>`, up to `v1.0.167`.

## 1.1.0 — Unreleased

### Added

- A Level condition for rule tags: a task at the top level, at level *N*, at *N* or deeper, at *N* or higher, a
  leaf with no subtasks, or one with subtasks, counting the top level as 1
- A Show levels select beside Collapse all and Expand all in the list, table and Gantt layouts, once tasks nest three or
  more deep: it opens the tree to the top level, the first few levels or all of them, folding every task below
- The task details' Parent field is searchable: typing narrows the tasks under their parents, arrows and Enter pick
  one, and None stays the first row
- Saved views: each view and tag selection keeps any number of named sets of the table's sort and filters and the
  grouping, picked from a list at the top of the view, with Save view, Save as new, Rename, Revert and Delete
- Tags drag between filter groups of the same type in the sidebar, plain to plain and rules to rules, taking their
  sub-tags along; the `move_tag` call takes the group to move into
- A Glass view at `?glass` for a head-worn display such as Google Glass: one task per black card, worked by swipes and
  taps that arrive as keys, with an action carousel, subtasks and notes as cards of their own, Done with a three-second
  undo, the running timer along the bottom and a reminder's card put in front
- A level picker beside Group by for a group with nested tags: at the top level a task under Work › Clients › Acme
  shows under Work, each deeper level splits the headings and board columns further, and the deepest gives every tag
  its own heading; the Settings groupings list each level too
- The four read-only item calls every X-app answers, `list_item_kinds`, `search_items`, `get_items` and
  `list_item_changes`, on the server's API, the daemon and the MCP endpoint, so another program can search tasks,
  read them and follow every change, deletions included; a read-only token may make them and the other read calls
- MCP tools to add, rename and remove tag groups and tags, so AI assistants can set up a group such as Phase
  and its tags; rule groups and rule tags are still set up in the app
- A checklist page at `?checklist` for the Linux sidebar: My Day as checkboxes under one bar that searches every open
  task to put into My Day, or adds a new task to it
- Checklist rows that edit like a note: titles typed into in place, Enter for a new row below, Tab and Shift+Tab to
  nest and unnest, Backspace to delete an empty row, and the arrow keys to move between rows
- Checklist rows dragged by a grip above, below or into another row, and a heading that switches the checklist from My
  Day to Upcoming, Active, All tasks or a tag, remembered for next time
- Reminders at times of a task's own, any number of them, set in its details or by AI assistants, moving with a repeat
- Phone notifications for due tasks and the end of each Pomodoro phase, handed to Android ahead of time so they come
  with the app closed, opening the task when tapped
- The desktop app runs as a window and a daemon: reminders, timers, the Pomodoro, sync, backups and the MCP endpoint
  carry on with the window closed, the daemon starts at login, and Settings and the tray can quit it completely
- A Pomodoro outlasts reloading or closing the window, and its round stops the task's timer when it ends
- A timer on each task, started from its row, menu or details and shown beside the search bar, keeping the time
  spent on each day, with the entries listed and removable in the task's details and offered to AI assistants
- Several timers running at once, as a setting off by default
- Desktop and browser notifications when an open task's date and time arrive, or a set number of minutes ahead,
  opening the task when clicked, with the desktop catching up on ones missed while closed
- A tray icon listing the running timers with their times, opening their tasks and stopping them, as a desktop setting
- Focus mode showing one task alone with a large clock, its open subtasks and notes, and a Pomodoro of rounds and
  breaks that times the task and reminds at each change
- Reminders to take a break after a set stretch of timed work in a row, as a toast that stops every timer and a
  notification while the window is out of sight
- Ask on coming back to the computer whether to keep, discard, or discard and stop the time spent away while a timer
  ran, after a set number of minutes idle or asleep
- A Worklog page of the time spent on each task per day of a week, with daily and weekly totals, exported or copied
  as a CSV timesheet
- Time estimates on tasks, shown against the time spent in a task's details and on its row, totalled in a view's
  heading with My Day's time spent today, and as Estimate and Time spent columns in the table
- Condition groups in rule tags, each matching all or any of its own conditions, nested to any depth
- History of every change to a task, with word-level diffs, on a History page and from a task's
  details, and restoring any version as a new one
- Sync history between devices, and delete history older than a set number of days, as a setting
  off by default
- Rich text notes, with a full-window notes dialog
- Task map report card showing subtasks and linked tasks
- Pick a task to link from a searchable tree in the relationship and filter dialogs
- Dependency arrows in the Gantt chart to tasks outside the current view
- Keep a task's start and due dates moving together, with Duration set to Unset to unlink them
- My Day, notes, repeats and history columns in the task table, filterable and headed by icons
- Scroll the task table sideways instead of shrinking its columns, as a setting
- Show, hide and reorder the task details sections in settings
- Outline beside the settings page, with its sections regrouped by topic
- Back up an older database before upgrading its schema, on desktop and Android
- Pick a tag's icon from a searchable emoji picker instead of typing it
- AppImage and Flatpak builds of the desktop app, attached to each release
- Date ranges set in settings, such as Earlier today, This week or Next week, for the headings of
  Upcoming and date-grouped views and the table's date filters; Upcoming keeps to tasks overdue or
  inside a range, and Overdue no longer holds today's tasks whose time has passed

### Changed

- **Breaking:** devices sync over libp2p on port 23928 (TCP and UDP), not 3928. Update every device at once,
  then open 23928 in the firewall (NixOS: `syncPort`, opened by `openFirewall`). Linked devices find each other again.
- **Breaking:** an install has one owner, signed in with a password only; there are no other users.
- Sync settings: link a device by comparing codes on both, give a device a list of addresses, and the old
  Connections are folded into Daemon settings (X-App 0.188).

- The MCP endpoints list three tools, `search_tools`, `run_read_tool` and `run_tool`, in place of one per call, as
  X-App now does by default; an assistant finds a call with `search_tools` and runs it through the other two
- A search shows every subtask of each task it finds, at every depth, so finding a project shows its whole outline
- The database file shrinks on disk too: on X-App 0.120.0 it is vacuumed when it opens, after a restore and
  once a day whenever a tenth of it is empty space
- The database is much smaller: on X-App 0.119.0 each task version keeps one sync record rather than one per field,
  and a duplicate index on the history goes, so a list of 1,500 tasks takes 47,000 sync records instead of 84,000
- A change made in another program or on another device fetches again only the lists it touched, such as the time
  entries, rather than every task, tag and list
- Views and search filter faster: a task's parents are found through an index rather than by scanning every task,
  and a view's tasks are worked out again only when the tasks, the view or its settings change
- The calendar and the Gantt chart load their libraries only when one is first shown, so the app starts sooner
- The task details pane is X-Libs' Shell side pane: it looks and resizes as before, with its width still a synced
  setting; on phones its checkbox and title sit at the top of the pane rather than in the top bar, and closing it
  puts focus back where it was
- Draw the board with X-Libs' shared board: arrow keys walk the cards, Enter opens one, Alt and an arrow moves it,
  a tinted row setting tints the cards too, and phones list the columns one under another, cards still moving between them
- Draw the shared look from Halon 0.30 and X-Libs 0.68
- Date ranges are rules picked from lists: before, after or between points such as now, start of today,
  start of tomorrow or end of this week, with a choice of which ends count
- Word a relationship's waiting choice as which task depends on the other
- Enter in the bar opens the first task found, or adds the typed task when the search finds nothing
- Draw the shared look from Halon 0.10 and X-Libs 0.19
- Put the app's name and icon in the top bar, the task detail header in the top bar, and the theme
  button above Settings

### Fixed

- The server refuses an API call without a session even when its path is percent-encoded, such as `/%61pi/...`,
  with X-Libs 0.90.0
- After an upgrade the app no longer keeps using the old build's daemon: opening the app replaces a daemon of
  another build, and a window stopped from outside, as by an upgrade, quits instead of starting the old daemon again
- Later repeats of a timed task in the calendar keep its start time instead of showing one hour
- A timed task repeating within the day, such as every 3 hours, keeps its length on each repeat
  instead of stretching back to the first start
- Keep right-click menus open on Linux
- Column resizing in the task table
- Tables and task views fit the pane; the phone sidebar runs from the top bar to the bottom of the
  screen
- Stop tracking a `node_modules` symlink
- A timer started with a task open stays beside the search bar instead of landing after the task details header

## 0.2.0 — 2026-11-07

### Tasks

- Edit a task's title in place
- Tag a task from its detail panel or by dragging it onto a tag
- Notes on a task
- Start and due dates
- Repeating tasks, with a Next recurrence choice when rescheduling, and moving overdue repeats to
  today or their next date each day as a setting
- My Day, which can clear itself each day and take in due tasks by itself
- Streaks on repeating tasks, and a Reports page of cards for streaks and ticks
- Upcoming view, grouped by day with the later dates of repeating tasks, and date headings for any
  view
- Priorities, as plain tag groups with MoSCoW and Standard presets
- Subtasks, collapsing a completed task once all its subtasks are done as a setting
- Reorder tasks by dragging
- Clear all completed tasks in a view
- Undo after removing a task
- Select several tasks and complete, reschedule, tag, drag or delete them all at once
- Board, calendar and Gantt layouts, kept per view or shared, as a setting
- Tasks that wait on other tasks, set in a task's details and drawn as arrows in the Gantt chart
- Relationships named from both ends in Settings, set from a dialog in a task's details and tested
  by filters

### Tags

- Rename a tag
- Nest and reorder tags by dragging
- Pick a tag in several groups at once to see tasks matching all of them, such as Area and Priority
- Rename filter groups, make each one hold plain tags or rule tags, and reorder them by dragging
- Rule tags that apply themselves to every task matching user-set conditions
- Colours and emoji icons on tags
- Tint task rows with their tag's colour, as a setting
- Hide tags no task has from the sidebar, as a setting
- Leave a tag off task rows, as an option in its dialog
- Add the typed task from an Add task row under the bar instead of on Enter
- Give new subtasks their parent's tags, as a setting
- Preset Actionable and Untagged filters, with rule conditions for open subtasks, having no tags,
  and a start date that has passed or is not set

### Finding things

- Search across all tasks, or only the view on screen, from the bar at the top
- Filter the task table by title, date and tag, and sort it by several columns at once
- Show, hide, reorder and resize the task table's columns, including start, due, done and duration
- Read tags, dates and repeats when adding, and search with operators, in a Plain, Todoist, GTG or
  Trilium syntax
- Remember the grouping picked in each view

### App

- Settings page
- Remember the selected view between launches
- Dark theme that follows the system, or a fixed light or dark choice, in the desktop app and in a
  browser
- Back up the database, and list, restore and delete backups in settings, on desktop and Android
- Package the desktop app and the web server with the Nix flake
- MCP server for AI assistants, turned on and given a port in settings
- Open a task in the desktop app from an `x-tasks://task/<id>` link, copied from its row menu
- Web server that serves the app to browsers, with a sign-in token, live updates and a NixOS module
- Sync the desktop app with the web server, offline first
- Fit the layout to phone screens, with the sidebar as a drawer
- Android app, built with Capacitor from the same page, signed and published for Obtainium

### Quality

- Tests for the task table, schedule, trees, add/search syntaxes, view helpers, reports and web
  server
- CI that typechecks, builds, tests and lints on pushes and pull requests
