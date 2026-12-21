---
title: Settings reference
sidebar:
  order: 9
---

Every setting, in the order the Settings page shows them. Defaults are in **bold**.


## General

| Setting                       | What it does                                                                                 |
| :---------------------------- | :------------------------------------------------------------------------------------------- |
| Theme                         | **System**, light or dark. Browsers always follow the system.                                 |
| Tint task rows by tag         | Shades each row with its first coloured tag. **Off**.                                        |
| Streak dots on task rows      | Shows routines' last week of done and missed occurrences beside the title.                    |
| Open on launch | The view shown when the app starts: **the last one shown**, or a fixed view. |

## Tasks

| Setting                                   | What it does                                                                     |
| :---------------------------------------- | :------------------------------------------------------------------------------- |
| Syntax | How Enter reads tags, dates and repeats out of what you typed; the rest becomes the title. **Todoist**. |
| Subtasks start with their parent's tags | A new subtask is given its parent's tags when added. Either way it already shows wherever its parent does. **Off**. |
| Collapse completed branches | Completing a task folds its subtasks away once they are all done too. Other tasks stay as they are. **Off**. |
| Ask before clearing completed tasks | Undo can still bring them back for a few seconds either way. **On**. |
| Clear My Day each day | My Day starts empty every morning. When off, tasks stay until you take them out. **On**. |
| Add due tasks to My Day | Open tasks whose task date is today or earlier go into My Day each morning, and when given such a date. **Off**. |
| Remove completed tasks from My Day | Completing a top-level task takes it out of My Day. Subtasks stay with their parent. **On**. |
| Remove rescheduled tasks from My Day | Moving a task's task date past today takes it out of My Day. **On**. |
| Keep running in the background           | Desktop only: reminders, timers, the Pomodoro, sync and backups carry on with the window closed. **On**. |
| Start at login                            | Desktop only: starts X-Tasks in the background when you log in, without its window. **On**. |
| Quit completely                           | Desktop only: closes the window and stops X-Tasks in the background until it is opened again. |
| Notify when tasks come due | A notification when an open task's date and time arrive, for tasks dated with a time; clicking it opens the task. Reminders a task has of its own come either way. The desktop app shows it with its window closed too, while it runs in the background, and catches up on ones missed while it was not running; a browser shows it while the page is open; the phone app hands the next two weeks of reminders to Android, which shows them with the app closed. **On**. |
| Notify ahead | How many minutes before a task's time its reminder comes. Zero notifies at the time itself. **0**. |
| Show tray icon                            | A tray icon with the running timers, on the desktop only. **On**.                |
| Allow several timers at once | Starting a timer leaves the others running, each stopped on its own. Time that overlaps counts towards every task it was spent on. **Off**. |
| Ask about time away | Minutes without keyboard or mouse input, or asleep, while a timer runs before coming back asks whether to keep that time. A browser notices only sleep, and a phone never asks. Zero never asks. **5**. |
| Remind to take a break | Minutes of timed work in a row before a reminder to take a break, and again after as many more. The reminder's button stops every timer. Zero never reminds. **0**. |
| Break length | How many minutes without a timer running count as a break, which starts the count of work in a row again. **5**. |
| Pomodoro round, break, long break | How many minutes a round of work lasts in focus mode before a break, how many minutes a break between rounds lasts, and how many minutes the longer break lasts. **25**, **5** and **15**. |
| Rounds before a long break | How many rounds of work come before the longer break. **4**. |
| Task details                              | Reorder or hide the sections of a task's details.                                |
| Relationships                             | Name each relationship both ways and choose which task depends on the other.     |

## Dates

| Setting                  | What it does                                                                               |
| :----------------------- | :----------------------------------------------------------------------------------------- |
| Task date | The date shown beside each task, and used to sort, filter, reschedule and fill My Day: **due** or start. |
| Overdue repeating tasks | Each day, open repeating tasks whose task date has passed are left overdue (**default**), move to today, or skip ahead to their first repeat date from today on. |
| Repeats in Upcoming | How many days ahead Upcoming lists the later dates of repeating tasks. Zero lists none. **7**. |
| Date ranges | The headings of Upcoming and of views grouped by date, and the choices of the date filters. Each row shows a range's name and a one-line summary; Edit opens its fields in a dialog. A range is before, after or between points counted from now; a range between two points says which ends it holds: both ends, start only, end only or neither end. |
| Reschedule               | The quick dates offered by Reschedule: a number of days, or the next date of a repeat rule. |
| Durations                | The lengths offered by the Duration list in a task's details.                              |

## Views

| Setting                    | What it does                                                                             |
| :------------------------- | :--------------------------------------------------------------------------------------- |
| Default layout | How a view shows its tasks when no layout is saved for it: a **list**, a table, a board, a calendar or a Gantt chart. |
| Layout per view | **Remembered**: each view or tag selection keeps the layout, calendar span and Gantt scale last picked in it. Saved by hand: each keeps its own once Save layout is pressed. Same everywhere: a layout picked in one view applies to every view. |
| Scroll the table sideways | The table's columns keep their widths and scroll sideways when they do not fit, instead of shrinking. **Off**. |
| Default grouping | The headings a view puts its tasks under when no grouping is saved for it: **none**, date, or a filter group. Upcoming always goes by date. |
| Grouping per view | **Remembered**: each view or tag selection keeps the grouping last picked in it. Saved by hand: each keeps its own once Save grouping is pressed. Same everywhere: a grouping picked at the top of a view applies to every view. |
| Time slots | How much time each row covers in the calendar's week and day views, which is also the step a dragged task snaps to. **30** minutes. |
| Time labels | How often a time is printed down the side of the calendar's week and day views. Every **60** minutes. |

## Tags and search

| Setting                    | What it does                                                                              |
| :------------------------- | :---------------------------------------------------------------------------------------- |
| New filter group | Adds a section to the sidebar with its own tags: plain tags given by hand, such as Context, or rule tags that apply themselves, such as Overdue. |
| Tag selection | How many sidebar tags can be selected at once: one in all, **one from each group**, or any number. Clicking a selected tag clears it. |
| Match tasks with | Whether a task must have **every selected tag**, or just one of them, to show. |
| Parent tags show | Whether selecting a tag with tags inside it shows **their tasks too**, or only the tasks with that tag itself. |
| Show empty tags | **On**. When off, the sidebar hides tags no task has, done or not. A selected tag, and one holding a tag that shows, still shows. |
| Ask before deleting a tag | Deleting a tag also deletes its sub-tags. Tasks are kept. **On**. |
| Tag colours                | The palette offered when colouring a tag.                                                 |
| Search in | Whether typing in the bar at the top searches only **the view on screen**, or every task. Enter still adds the task to the view on screen. |
| Syntax | How typing in the bar filters tasks; words a syntax does not know are looked for in titles and notes. **Todoist**. |

## Data

| Setting            | What it does                                                                                         |
| :----------------- | :--------------------------------------------------------------------------------------------------- |
| Database           | Shows where your tasks are stored.                                                                   |
| Backups            | Back up now, back up daily, how many daily backups to keep, and the list of backups.                 |
| History | Delete old history (**off**) deletes versions older than the days of history to keep, on every device. Each task keeps its newest version. A deleted task can be restored only while its last version is kept. |
| Sync               | This device's name, your linked devices and Link a device. See [Sync](/user/sync-and-backups/#sync).    |
| MCP server         | Desktop only. Lets AI assistants on this computer work with your tasks. See [AI assistants](/user/ai-assistants/). |

## Daemon settings

Folded at the end of Settings. On the desktop: which X-Tasks this window shows, this computer's own or another at its
https address, and whether web pages on other devices may reach this computer's X-Tasks, always over https and signed in
with the owner's password. None of it changes [sync](/user/sync-and-backups/#sync) between devices.
