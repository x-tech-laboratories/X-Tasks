---
title: X-Tasks Standard
description: The rules of X-Tasks' subject, tasks, that every feature respects.
---

These are the rules of how X-Tasks models tasks. They come after the
[Application Standard](https://x-tech-laboratories.github.io/standards/application/), which every X-Tech app
follows, and before anything about how the code is written.

Every feature respects them. A feature that would break a rule is not built until the rule itself is changed, in a
pull request of its own.

## One list

All tasks are in one hierarchical list. There are no separate buckets or containers for tasks, such as lists,
projects, folders or an inbox.

<details>
<summary>Why</summary>

- Filters are more powerful and less restrictive than containers for sorting tasks, and every filter can act as an
  equal way to categorise.
- With separate containers, the user has to choose one primary way to categorise, and filters become secondary.

</details>

## Views are filters

Every view is a filter over the one list. A feature that needs a new way to group, hide or set tasks apart is built
as a filter, never as a place tasks are moved to.

## Everything is a task

Tasks nest with no limit on depth. A project, a checklist or a goal is a task with subtasks, not a kind of thing of
its own.

## Tags, not fields

Anything a task is categorised by, such as area, priority, context or person, is a filter group of tags that the
user defines and can change. It is not a fixed field on the task.

## Worked-out states are rule tags

A state that is worked out from a task's data, such as overdue, actionable or waiting on someone, is a rule tag. It
can be clicked, combined and reported on like any other tag.
