import { read_setting, read_stored_settings, write_setting } from '@x-tech-laboratories/x-app/settings'
import { in_transaction, type SqlDatabase } from '@x-tech-laboratories/x-app/sql'

import { settings_from, type Settings } from './settings.ts'
import { as_code_block } from '@x-tech-laboratories/x-app/web/markdown_text'
import { stored_rule } from './saved_rules.ts'
import { EMPTY_RULE, type Completion, type CompletionLogChange, type Tag, type TagGroup, type TagRule, type Task, type TaskLink, type TaskSchedule } from './tasks.ts'
import type { TimeEntry } from './time_tracking.ts'
import { advance_pomodoro, pomodoro_in_phase, type PomodoroState } from './pomodoro.ts'
import type { TaskVersion } from './versions.ts'
import { read_recent_versions, read_task_versions, record_task_versions, restore_version } from './task_versions.ts'

// ============================================================================
// Schema
// ============================================================================

// Each entry upgrades the schema by one version, as SQL or as code; append new ones, never edit old ones.
export const task_migrations: (string | ((database: SqlDatabase) => void))[] = [
  `CREATE TABLE IF NOT EXISTS tasks (
     id TEXT PRIMARY KEY,
     title TEXT NOT NULL,
     is_done INTEGER NOT NULL DEFAULT 0,
     created_at TEXT NOT NULL
   )`,
  `CREATE TABLE task_lists (
     id TEXT PRIMARY KEY,
     name TEXT NOT NULL,
     created_at TEXT NOT NULL
   );
   ALTER TABLE tasks ADD COLUMN list_id TEXT REFERENCES task_lists (id) ON DELETE CASCADE;
   CREATE INDEX tasks_by_list ON tasks (list_id)`,
  `ALTER TABLE tasks ADD COLUMN parent_id TEXT REFERENCES tasks (id) ON DELETE CASCADE;
   CREATE INDEX tasks_by_parent ON tasks (parent_id)`,
  `ALTER TABLE tasks ADD COLUMN position REAL NOT NULL DEFAULT 0;
   UPDATE tasks SET position = (SELECT COUNT(*) FROM tasks AS earlier WHERE earlier.created_at < tasks.created_at);
   ALTER TABLE task_lists ADD COLUMN position REAL NOT NULL DEFAULT 0;
   UPDATE task_lists
     SET position = (SELECT COUNT(*) FROM task_lists AS earlier WHERE earlier.created_at < task_lists.created_at)`,
  `ALTER TABLE tasks ADD COLUMN notes TEXT NOT NULL DEFAULT ''`,
  // The base app's settings feature makes the same table first on a new database, so this step keeps one already there.
  `CREATE TABLE IF NOT EXISTS settings (
     key TEXT PRIMARY KEY,
     value TEXT NOT NULL
   )`,
  // Starts an Area group, and turns lists into tags of a Lists group; subtasks pick up their parent's tags.
  `CREATE TABLE tag_groups (
     id TEXT PRIMARY KEY,
     name TEXT NOT NULL,
     created_at TEXT NOT NULL,
     position REAL NOT NULL DEFAULT 0
   );
   CREATE TABLE tags (
     id TEXT PRIMARY KEY,
     name TEXT NOT NULL,
     created_at TEXT NOT NULL,
     group_id TEXT NOT NULL REFERENCES tag_groups (id) ON DELETE CASCADE,
     parent_id TEXT REFERENCES tags (id) ON DELETE CASCADE,
     position REAL NOT NULL DEFAULT 0
   );
   CREATE INDEX tags_by_group ON tags (group_id);
   CREATE INDEX tags_by_parent ON tags (parent_id);
   CREATE TABLE task_tags (
     task_id TEXT NOT NULL REFERENCES tasks (id) ON DELETE CASCADE,
     tag_id TEXT NOT NULL REFERENCES tags (id) ON DELETE CASCADE,
     PRIMARY KEY (task_id, tag_id)
   );
   CREATE INDEX task_tags_by_tag ON task_tags (tag_id);
   INSERT INTO tag_groups (id, name, created_at, position) VALUES ('area', 'Area', strftime('%Y-%m-%dT%H:%M:%fZ'), 0);
   INSERT INTO tags (id, name, created_at, group_id, position)
     SELECT lower(hex(randomblob(16))), column1, strftime('%Y-%m-%dT%H:%M:%fZ'), 'area', column2
     FROM (VALUES ('Career', 1), ('Finances', 2), ('Home', 3), ('Car', 4), ('Tech', 5), ('Fitness', 6), ('Grooming', 7),
                  ('Sexual', 8), ('Social', 9), ('Health', 10), ('Mental', 11), ('Productivity', 12), ('Fun', 13));
   INSERT INTO tag_groups (id, name, created_at, position)
     SELECT 'lists', 'Lists', MIN(created_at), 1 FROM task_lists HAVING COUNT(*) > 0;
   INSERT INTO tags (id, name, created_at, group_id, position) SELECT id, name, created_at, 'lists', position FROM task_lists;
   INSERT INTO task_tags (task_id, tag_id) SELECT id, list_id FROM tasks WHERE list_id IS NOT NULL AND parent_id IS NULL;
   DROP INDEX tasks_by_list;
   ALTER TABLE tasks DROP COLUMN list_id;
   DROP TABLE task_lists`,
  `ALTER TABLE tasks ADD COLUMN start_at TEXT;
   ALTER TABLE tasks ADD COLUMN due_at TEXT;
   ALTER TABLE tasks ADD COLUMN recurrence TEXT NOT NULL DEFAULT ''`,
  // Starts a Priority group after Area, unless a group by that name already exists.
  `INSERT INTO tag_groups (id, name, created_at, position)
     SELECT 'priority', 'Priority', strftime('%Y-%m-%dT%H:%M:%fZ'), 0.5
     WHERE NOT EXISTS (SELECT 1 FROM tag_groups WHERE name = 'Priority');
   INSERT INTO tags (id, name, created_at, group_id, position)
     SELECT lower(hex(randomblob(16))), column1, strftime('%Y-%m-%dT%H:%M:%fZ'), 'priority', column2
     FROM (VALUES ('High', 1), ('Medium', 2), ('Low', 3))
     WHERE EXISTS (SELECT 1 FROM tag_groups WHERE id = 'priority')`,
  // The preset Area and Priority groups start as one tag per task; tasks already holding several keep them.
  `ALTER TABLE tag_groups ADD COLUMN is_single_choice INTEGER NOT NULL DEFAULT 0;
   UPDATE tag_groups SET is_single_choice = 1 WHERE id IN ('area', 'priority')`,
  // Starts a one-tag-per-task Type group after Priority, unless a group by that name already exists.
  `INSERT INTO tag_groups (id, name, created_at, position, is_single_choice)
     SELECT 'type', 'Type', strftime('%Y-%m-%dT%H:%M:%fZ'), 0.75, 1
     WHERE NOT EXISTS (SELECT 1 FROM tag_groups WHERE name = 'Type');
   INSERT INTO tags (id, name, created_at, group_id, position)
     SELECT lower(hex(randomblob(16))), column1, strftime('%Y-%m-%dT%H:%M:%fZ'), 'type', column2
     FROM (VALUES ('Goal', 1), ('Task', 2), ('Routine', 3), ('Habit', 4))
     WHERE EXISTS (SELECT 1 FROM tag_groups WHERE id = 'type')`,
  // Tasks already done have no known completion time, so theirs stays empty.
  `ALTER TABLE tasks ADD COLUMN done_at TEXT`,
  `ALTER TABLE tasks ADD COLUMN my_day_on TEXT`,
  // A rule tag keeps its rule here as JSON; plain tags leave it empty.
  `ALTER TABLE tags ADD COLUMN rule TEXT`,
  // Each task's last known completion starts the log; earlier ones were never kept.
  `CREATE TABLE task_completions (
     id INTEGER PRIMARY KEY,
     task_id TEXT NOT NULL REFERENCES tasks (id) ON DELETE CASCADE,
     done_at TEXT NOT NULL,
     occurrence_on TEXT
   );
   CREATE INDEX task_completions_by_task ON task_completions (task_id);
   INSERT INTO task_completions (task_id, done_at) SELECT id, done_at FROM tasks WHERE done_at IS NOT NULL ORDER BY done_at`,
  // A group holding only rule tags becomes a rule group; a group mixing both stays plain and its rule tags keep working.
  `ALTER TABLE tag_groups ADD COLUMN is_rule INTEGER NOT NULL DEFAULT 0;
   UPDATE tag_groups SET is_rule = 1, is_single_choice = 0
     WHERE EXISTS (SELECT 1 FROM tags WHERE tags.group_id = tag_groups.id AND tags.rule IS NOT NULL)
       AND NOT EXISTS (SELECT 1 FROM tags WHERE tags.group_id = tag_groups.id AND tags.rule IS NULL)`,
  `ALTER TABLE tags ADD COLUMN color TEXT`,
  // Completions get an id every device agrees on, and sync keeps the version of each value it tracks; see task_sync.ts.
  `ALTER TABLE task_completions ADD COLUMN uid TEXT;
   UPDATE task_completions SET uid = lower(hex(randomblob(16)));
   CREATE UNIQUE INDEX task_completions_by_uid ON task_completions (uid);
   CREATE TABLE sync_state (
     id INTEGER PRIMARY KEY CHECK (id = 1),
     site TEXT NOT NULL,
     generation TEXT NOT NULL,
     server_generation TEXT NOT NULL DEFAULT '',
     last_seq INTEGER NOT NULL DEFAULT 0,
     pushed_seq INTEGER NOT NULL DEFAULT 0,
     pulled_seq INTEGER NOT NULL DEFAULT 0,
     is_applying INTEGER NOT NULL DEFAULT 0
   );
   INSERT INTO sync_state (id, site, generation) VALUES (1, lower(hex(randomblob(16))), lower(hex(randomblob(16))));
   CREATE TABLE sync_cells (
     table_name TEXT NOT NULL,
     row_key TEXT NOT NULL,
     column_name TEXT NOT NULL,
     ts INTEGER NOT NULL,
     site TEXT NOT NULL,
     seq INTEGER NOT NULL,
     PRIMARY KEY (table_name, row_key, column_name)
   ) WITHOUT ROWID;
   CREATE INDEX sync_cells_by_seq ON sync_cells (seq)`,
  `ALTER TABLE tags ADD COLUMN icon TEXT`,
  // The Priority group becomes the MoSCoW or Standard group its tags already match, and the other is started beside it with ids every device shares.
  `UPDATE tag_groups
     SET name = CASE WHEN EXISTS (SELECT 1 FROM tags WHERE group_id = 'priority' AND parent_id IS NULL AND name = 'Must have')
                     THEN 'Priority (MoSCoW)' ELSE 'Priority (Standard)' END
     WHERE id = 'priority' AND name = 'Priority';
   INSERT INTO tag_groups (id, name, created_at, position, is_single_choice)
     SELECT column1, column2, strftime('%Y-%m-%dT%H:%M:%fZ'),
            COALESCE((SELECT position FROM tag_groups WHERE id = 'priority') + 0.01, 0.5), 1
     FROM (VALUES ('priority_moscow', 'Priority (MoSCoW)'), ('priority_standard', 'Priority (Standard)'))
     WHERE NOT EXISTS (SELECT 1 FROM tag_groups WHERE name = column2);
   INSERT INTO tags (id, name, created_at, group_id, position)
     SELECT column1, column2, strftime('%Y-%m-%dT%H:%M:%fZ'), column3, column4
     FROM (VALUES ('priority_moscow_must', 'Must have', 'priority_moscow', 1), ('priority_moscow_should', 'Should have', 'priority_moscow', 2),
                  ('priority_moscow_could', 'Could have', 'priority_moscow', 3), ('priority_moscow_wont', 'Won''t have', 'priority_moscow', 4),
                  ('priority_standard_high', 'High', 'priority_standard', 1), ('priority_standard_medium', 'Medium', 'priority_standard', 2),
                  ('priority_standard_low', 'Low', 'priority_standard', 3))
     WHERE EXISTS (SELECT 1 FROM tag_groups WHERE id = column3);
   DELETE FROM settings WHERE key = 'priority_scale'`,
  // Actionable and Untagged rule tags start in a Filters rule group, one already made by hand or a new one, with ids every device shares.
  `INSERT INTO tag_groups (id, name, created_at, position, is_rule)
     SELECT 'filters', 'Filters', strftime('%Y-%m-%dT%H:%M:%fZ'), COALESCE((SELECT MAX(position) FROM tag_groups), 0) + 1, 1
     WHERE NOT EXISTS (SELECT 1 FROM tag_groups WHERE id = 'filters' OR (name = 'Filters' AND is_rule = 1));
   INSERT INTO tags (id, name, created_at, group_id, position, rule)
     SELECT column1, column2, strftime('%Y-%m-%dT%H:%M:%fZ'),
            (SELECT id FROM tag_groups WHERE id = 'filters' OR (name = 'Filters' AND is_rule = 1) ORDER BY id = 'filters' DESC, position LIMIT 1),
            column3, column4
     FROM (VALUES
       ('filter_actionable', 'Actionable', 1,
        '{"match":"all","conditions":[{"kind":"status","is_done":false},{"kind":"start","when":"passed_or_none"},{"kind":"open_subtasks","has_open":false}]}'),
       ('filter_untagged', 'Untagged', 2, '{"match":"all","conditions":[{"kind":"tagged","is_tagged":false}]}'))
     WHERE NOT EXISTS (SELECT 1 FROM tags WHERE id = column1)`,
  // Tags can be left off task rows; the preset Actionable and Untagged filters start off them, since nearly every task matches one.
  `ALTER TABLE tags ADD COLUMN shows_on_rows INTEGER NOT NULL DEFAULT 1;
   UPDATE tags SET shows_on_rows = 0 WHERE id IN ('filter_actionable', 'filter_untagged')`,
  // A task can wait on other tasks, as the Gantt chart's arrows show.
  `CREATE TABLE task_dependencies (
     task_id TEXT NOT NULL REFERENCES tasks (id) ON DELETE CASCADE,
     depends_on_id TEXT NOT NULL REFERENCES tasks (id) ON DELETE CASCADE,
     PRIMARY KEY (task_id, depends_on_id)
   );
   CREATE INDEX task_dependencies_by_dependency ON task_dependencies (depends_on_id)`,
  // Each link names its relationship from the Relationships setting; links made before then are the preset Waits on.
  `ALTER TABLE task_dependencies ADD COLUMN relationship_id TEXT NOT NULL DEFAULT 'waits_on'`,
  // A task's start and due dates move together unless its Duration is set to Unset.
  `ALTER TABLE tasks ADD COLUMN are_dates_linked INTEGER NOT NULL DEFAULT 1`,
  // Each task's history keeps the whole task after every change; tasks touched by a write wait in the pending table until it is recorded.
  `CREATE TABLE task_versions (
     id INTEGER PRIMARY KEY,
     task_id TEXT NOT NULL,
     changed_at TEXT NOT NULL,
     kind TEXT NOT NULL,
     origin TEXT NOT NULL,
     restored_from INTEGER,
     snapshot TEXT NOT NULL
   );
   CREATE INDEX task_versions_by_task ON task_versions (task_id, id);
   CREATE TABLE task_versions_pending (task_id TEXT PRIMARY KEY) WITHOUT ROWID`,
  // Notes are Markdown; each plain one goes into a code block, so every character shows as it was written.
  wrap_notes_in_code_blocks,
  // History syncs: versions get ids every device shares and name the device that made them; ones recorded on hearing of another device's change go, since that device's own arrive.
  `ALTER TABLE task_versions ADD COLUMN uid TEXT;
   UPDATE task_versions SET uid = CASE WHEN kind = 'first_seen' THEN 'first_seen:' || task_id ELSE lower(hex(randomblob(16))) END;
   ALTER TABLE task_versions ADD COLUMN site TEXT NOT NULL DEFAULT '';
   UPDATE task_versions SET site = (SELECT site FROM sync_state);
   ALTER TABLE task_versions ADD COLUMN restored_from_uid TEXT;
   UPDATE task_versions SET restored_from_uid = (SELECT source.uid FROM task_versions AS source WHERE source.id = task_versions.restored_from);
   DELETE FROM task_versions WHERE origin = 'elsewhere';
   ALTER TABLE task_versions DROP COLUMN origin;
   ALTER TABLE task_versions DROP COLUMN restored_from;
   ALTER TABLE task_versions RENAME COLUMN restored_from_uid TO restored_from;
   CREATE UNIQUE INDEX task_versions_by_uid ON task_versions (uid);
   DROP INDEX task_versions_by_task;
   CREATE INDEX task_versions_by_task ON task_versions (task_id, changed_at);
   CREATE INDEX task_versions_by_time ON task_versions (changed_at)`,
  // Each stretch of work on a task; the one with no end is the running timer.
  `CREATE TABLE time_entries (
     id TEXT PRIMARY KEY,
     task_id TEXT NOT NULL REFERENCES tasks (id) ON DELETE CASCADE,
     started_at TEXT NOT NULL,
     ended_at TEXT
   );
   CREATE INDEX time_entries_by_task ON time_entries (task_id)`,
  `ALTER TABLE tasks ADD COLUMN estimate_minutes INTEGER`,
  // Reminders at times of the task's own, a JSON list of local times.
  `ALTER TABLE tasks ADD COLUMN reminders TEXT NOT NULL DEFAULT '[]'`,
  // The base app keeps this device's backup schedule in one setting of its own.
  move_backup_schedule,
  // The base app's history keeps every version while history_days is 0, as pruning turned off did.
  move_history_pruning
]

function move_backup_schedule(database: SqlDatabase): void {
  const automatic = read_setting(database, 'auto_backup')
  const to_keep = read_setting(database, 'auto_backups_to_keep')
  if ((automatic === undefined && to_keep === undefined) || read_setting(database, 'backup_schedule') !== undefined) return
  write_setting(database, 'backup_schedule', { automatic: automatic !== false, to_keep: typeof to_keep === 'number' ? to_keep : 14 })
}

// The prune_history row stays, so a device still on an older version keeps pruning as it was set.
function move_history_pruning(database: SqlDatabase): void {
  if (read_setting(database, 'prune_history') === true) {
    if (read_setting(database, 'history_days') === undefined) write_setting(database, 'history_days', 365)
  } else if (read_setting(database, 'history_days') !== undefined) {
    write_setting(database, 'history_days', 0)
  }
}

// The schema version that starts syncing history; the versions kept before it are sent to the other devices as new.
export const history_sync_version = 28

export function wrap_notes_in_code_blocks(database: SqlDatabase): void {
  const notes = database.prepare("SELECT id, notes FROM tasks WHERE notes <> ''").all() as { id: string; notes: string }[]
  const update = database.prepare('UPDATE tasks SET notes = ? WHERE id = ?')
  for (const task of notes) update.run(as_code_block(task.notes), task.id)
}

// Runs a change as one transaction; the base app saves a version of every task it touched once it is done.
function write<Result>(database: SqlDatabase, work: (database: SqlDatabase) => Result): Result {
  return in_transaction(database, () => work(database))
}

// ============================================================================
// Rows
// ============================================================================

interface TaskRow {
  id: string
  title: string
  notes: string
  is_done: number
  done_at: string | null
  start_at: string | null
  due_at: string | null
  recurrence: string
  are_dates_linked: number
  my_day_on: string | null
  estimate_minutes: number | null
  reminders: string
  created_at: string
  parent_id: string | null
  position: number
}

// New rows go after every existing one.
function next_position(database: SqlDatabase, table: 'tasks' | 'tag_groups' | 'tags'): number {
  const { last } = database.prepare(`SELECT MAX(position) AS last FROM ${table}`).get() as { last: number | null }
  return (last ?? 0) + 1
}

function row_to_task(row: TaskRow, tag_ids: string[], links: TaskLink[]): Task {
  return {
    id: row.id,
    title: row.title,
    notes: row.notes,
    is_done: row.is_done === 1,
    done_at: row.done_at,
    start_at: row.start_at,
    due_at: row.due_at,
    recurrence: row.recurrence,
    are_dates_linked: row.are_dates_linked === 1,
    my_day_on: row.my_day_on,
    estimate_minutes: row.estimate_minutes,
    reminders: parse_reminders(row.reminders),
    created_at: row.created_at,
    parent_id: row.parent_id,
    position: row.position,
    tag_ids,
    links
  }
}

// ============================================================================
// Task queries
// ============================================================================

export function list_tasks(database: SqlDatabase): Task[] {
  const rows = database.prepare('SELECT * FROM tasks ORDER BY position').all() as unknown as TaskRow[]
  const links = database.prepare('SELECT task_id, tag_id FROM task_tags').all() as { task_id: string; tag_id: string }[]

  const task_links = database.prepare('SELECT task_id, depends_on_id, relationship_id FROM task_dependencies').all() as {
    task_id: string
    depends_on_id: string
    relationship_id: string
  }[]

  const tag_ids_by_task = new Map<string, string[]>()
  for (const link of links) {
    const tag_ids = tag_ids_by_task.get(link.task_id)
    if (tag_ids) tag_ids.push(link.tag_id)
    else tag_ids_by_task.set(link.task_id, [link.tag_id])
  }
  const links_by_task = new Map<string, TaskLink[]>()
  for (const link of task_links) {
    const task_link: TaskLink = { other_id: link.depends_on_id, relationship_id: link.relationship_id }
    const kept_links = links_by_task.get(link.task_id)
    if (kept_links) kept_links.push(task_link)
    else links_by_task.set(link.task_id, [task_link])
  }

  return rows.map((row) => row_to_task(row, tag_ids_by_task.get(row.id) ?? [], links_by_task.get(row.id) ?? []))
}

export function add_task(database: SqlDatabase, title: string, parent_id: string | null, tag_ids: string[], my_day_on: string | null): Task {
  const task: Task = {
    id: crypto.randomUUID(),
    title,
    notes: '',
    is_done: false,
    done_at: null,
    start_at: null,
    due_at: null,
    recurrence: '',
    are_dates_linked: true,
    my_day_on,
    estimate_minutes: null,
    reminders: [],
    created_at: new Date().toISOString(),
    parent_id,
    position: next_position(database, 'tasks'),
    tag_ids,
    links: []
  }

  write(database, (database) => {
    database
      .prepare('INSERT INTO tasks (id, title, is_done, my_day_on, created_at, parent_id, position) VALUES (?, ?, 0, ?, ?, ?, ?)')
      .run(task.id, task.title, task.my_day_on, task.created_at, task.parent_id, task.position)
    const add_tag = database.prepare('INSERT INTO task_tags (task_id, tag_id) VALUES (?, ?)')
    for (const tag_id of tag_ids) add_tag.run(task.id, tag_id)
  })

  return task
}

// A recurring task stays open when ticked, yet still records the time it was done.
export function set_task_done(database: SqlDatabase, task_id: string, is_done: boolean, done_at: string | null, log_change: CompletionLogChange): void {
  const latest_entry = 'SELECT MAX(id) FROM task_completions WHERE task_id = ?'

  write(database, (database) => {
    database.prepare('UPDATE tasks SET is_done = ?, done_at = ? WHERE id = ?').run(is_done ? 1 : 0, done_at, task_id)
    if (log_change.kind === 'add' && done_at !== null) {
      database
        .prepare('INSERT INTO task_completions (uid, task_id, done_at, occurrence_on) VALUES (?, ?, ?, ?)')
        .run(crypto.randomUUID(), task_id, done_at, log_change.occurrence_on)
    }
    if (log_change.kind === 'remove') database.prepare(`DELETE FROM task_completions WHERE id = (${latest_entry})`).run(task_id)
    // A time given to a task never ticked starts its log.
    if (log_change.kind === 'retime' && done_at !== null) {
      const { changes } = database.prepare(`UPDATE task_completions SET done_at = ? WHERE id = (${latest_entry})`).run(done_at, task_id)
      if (changes === 0) database.prepare('INSERT INTO task_completions (uid, task_id, done_at) VALUES (?, ?, ?)').run(crypto.randomUUID(), task_id, done_at)
    }
  })
}

export function list_completions(database: SqlDatabase): Completion[] {
  return database
    .prepare('SELECT task_id, done_at, occurrence_on FROM task_completions ORDER BY id')
    .all() as unknown as Completion[]
}

export function set_task_title(database: SqlDatabase, task_id: string, title: string): void {
  write(database, (database) => database.prepare('UPDATE tasks SET title = ? WHERE id = ?').run(title, task_id))
}

export function set_task_notes(database: SqlDatabase, task_id: string, notes: string): void {
  write(database, (database) => database.prepare('UPDATE tasks SET notes = ? WHERE id = ?').run(notes, task_id))
}

// A schedule that carries reminders, as a repeat's next one does, moves them too.
export function set_task_schedule(database: SqlDatabase, task_id: string, schedule: TaskSchedule): void {
  write(database, (database) =>
    database
      .prepare('UPDATE tasks SET start_at = ?, due_at = ?, recurrence = ?, are_dates_linked = COALESCE(?, are_dates_linked), reminders = COALESCE(?, reminders) WHERE id = ?')
      .run(
        schedule.start_at, schedule.due_at, schedule.recurrence, schedule.are_dates_linked === undefined ? null : Number(schedule.are_dates_linked),
        schedule.reminders === undefined ? null : JSON.stringify(sorted_reminders(schedule.reminders)), task_id
      )
  )
}

export function set_task_reminders(database: SqlDatabase, task_id: string, reminders: string[]): void {
  write(database, (database) => database.prepare('UPDATE tasks SET reminders = ? WHERE id = ?').run(JSON.stringify(sorted_reminders(reminders)), task_id))
}

// Earliest first, each once.
function sorted_reminders(reminders: string[]): string[] {
  return [...new Set(reminders)].sort()
}

// A list some other program wrote unreadably counts as none.
function parse_reminders(text: string | undefined): string[] {
  try {
    const parsed: unknown = JSON.parse(text ?? '[]')
    return Array.isArray(parsed) ? parsed.filter((each): each is string => typeof each === 'string') : []
  } catch {
    return []
  }
}

export function set_task_my_day(database: SqlDatabase, task_id: string, my_day_on: string | null): void {
  write(database, (database) => database.prepare('UPDATE tasks SET my_day_on = ? WHERE id = ?').run(my_day_on, task_id))
}

export function set_task_estimate(database: SqlDatabase, task_id: string, estimate_minutes: number | null): void {
  write(database, (database) => database.prepare('UPDATE tasks SET estimate_minutes = ? WHERE id = ?').run(estimate_minutes, task_id))
}

export function remove_task(database: SqlDatabase, task_id: string): void {
  write(database, (database) => database.prepare('DELETE FROM tasks WHERE id = ?').run(task_id))
}

export function move_task(database: SqlDatabase, task_id: string, parent_id: string | null, position: number): void {
  write(database, (database) => database.prepare('UPDATE tasks SET parent_id = ?, position = ? WHERE id = ?').run(parent_id, position, task_id))
}

// In a one-tag-per-task group, the new tag replaces whichever tag of that group the task had.
export function tag_task(database: SqlDatabase, task_id: string, tag_id: string): void {
  write(database, (database) => {
    database
      .prepare(
        `DELETE FROM task_tags WHERE task_id = ? AND tag_id IN (
           SELECT other.id FROM tags AS other
             JOIN tags AS chosen ON chosen.group_id = other.group_id
             JOIN tag_groups ON tag_groups.id = chosen.group_id
           WHERE chosen.id = ? AND tag_groups.is_single_choice = 1
         )`
      )
      .run(task_id, tag_id)
    database.prepare('INSERT OR IGNORE INTO task_tags (task_id, tag_id) VALUES (?, ?)').run(task_id, tag_id)
  })
}

export function untag_task(database: SqlDatabase, task_id: string, tag_id: string): void {
  write(database, (database) => database.prepare('DELETE FROM task_tags WHERE task_id = ? AND tag_id = ?').run(task_id, tag_id))
}

// Two tasks share at most one link, so a link made the other way round goes first.
export function link_tasks(database: SqlDatabase, task_id: string, other_id: string, relationship_id: string): void {
  write(database, (database) => {
    database.prepare('DELETE FROM task_dependencies WHERE task_id = ? AND depends_on_id = ?').run(other_id, task_id)
    database
      .prepare(
        `INSERT INTO task_dependencies (task_id, depends_on_id, relationship_id) VALUES (?, ?, ?)
         ON CONFLICT (task_id, depends_on_id) DO UPDATE SET relationship_id = excluded.relationship_id`
      )
      .run(task_id, other_id, relationship_id)
  })
}

// Removes the two tasks' link whichever of them made it.
export function unlink_tasks(database: SqlDatabase, task_id: string, other_id: string): void {
  write(database, (database) =>
    database
      .prepare('DELETE FROM task_dependencies WHERE (task_id = ? AND depends_on_id = ?) OR (task_id = ? AND depends_on_id = ?)')
      .run(task_id, other_id, other_id, task_id)
  )
}

// ============================================================================
// Task history
// ============================================================================

export function list_task_versions(database: SqlDatabase, task_id: string): TaskVersion[] {
  return read_task_versions(database, task_id)
}

export function list_recent_versions(database: SqlDatabase, limit: number): TaskVersion[] {
  return read_recent_versions(database, limit)
}

// The restore is itself a change, so the history gains a new version rather than losing the ones after the restored one.
export function restore_task_version(database: SqlDatabase, version_id: string): void {
  in_transaction(database, () => {
    record_task_versions(database)
    restore_version(database, version_id)
  })
}

// ============================================================================
// Time tracking
// ============================================================================

export function list_time_entries(database: SqlDatabase): TimeEntry[] {
  return database.prepare('SELECT id, task_id, started_at, ended_at FROM time_entries ORDER BY started_at').all() as unknown as TimeEntry[]
}

export function start_timer(database: SqlDatabase, task_id: string, started_at: string): TimeEntry {
  return in_transaction(database, () => {
    if (!task_settings(database).allow_several_timers) stop_running_entries(database, started_at, task_id)
    const running = database
      .prepare('SELECT id, task_id, started_at, ended_at FROM time_entries WHERE task_id = ? AND ended_at IS NULL ORDER BY started_at DESC')
      .get(task_id) as TimeEntry | undefined
    if (running) return running

    const entry: TimeEntry = { id: crypto.randomUUID(), task_id, started_at, ended_at: null }
    database.prepare('INSERT INTO time_entries (id, task_id, started_at) VALUES (?, ?, ?)').run(entry.id, task_id, started_at)
    return entry
  })
}

export function stop_timer(database: SqlDatabase, ended_at: string, task_id: string | null): void {
  if (task_id === null) stop_running_entries(database, ended_at, null)
  else database.prepare('UPDATE time_entries SET ended_at = MAX(started_at, ?) WHERE ended_at IS NULL AND task_id = ?').run(ended_at, task_id)
}

export function remove_time_entry(database: SqlDatabase, entry_id: string): void {
  database.prepare('DELETE FROM time_entries WHERE id = ?').run(entry_id)
}

// Ends every running entry but those of the task kept running; an end before an entry's start, as another device's clock can give, ends it where it began.
function stop_running_entries(database: SqlDatabase, ended_at: string, kept_task_id: string | null): void {
  database.prepare('UPDATE time_entries SET ended_at = MAX(started_at, ?) WHERE ended_at IS NULL AND task_id IS NOT ?').run(ended_at, kept_task_id)
}

// ============================================================================
// Pomodoro queries
// ============================================================================

export function get_pomodoro(database: SqlDatabase): PomodoroState | null {
  return task_settings(database).pomodoro
}

// A first round of work on the task, timing it from the start.
export function start_pomodoro(database: SqlDatabase, task_id: string, started_at: string): PomodoroState {
  const state = pomodoro_in_phase({ task_id, phase: 'work', round: 1 }, new Date(started_at), task_settings(database))
  save_setting(database, 'pomodoro', state)
  start_timer(database, task_id, started_at)
  return state
}

// The next round of work, after a break or skipping what is left of one.
export function next_pomodoro_round(database: SqlDatabase, started_at: string): PomodoroState | null {
  const current = get_pomodoro(database)
  if (!current) return null
  const state = pomodoro_in_phase({ task_id: current.task_id, phase: 'work', round: current.phase === 'work' ? current.round : current.round + 1 }, new Date(started_at), task_settings(database))
  save_setting(database, 'pomodoro', state)
  start_timer(database, state.task_id, started_at)
  return state
}

export function skip_pomodoro_break(database: SqlDatabase): PomodoroState | null {
  const current = get_pomodoro(database)
  if (!current || current.phase === 'work') return current
  const state: PomodoroState = { ...current, phase: 'ready', phase_ends_at: null }
  save_setting(database, 'pomodoro', state)
  return state
}

export function stop_pomodoro(database: SqlDatabase): void {
  save_setting(database, 'pomodoro', null)
}

// A round of work that ended stops its task's timer at the moment it ended, even when this runs later, as after a restart.
export function tick_pomodoro(database: SqlDatabase, now: string): PomodoroState[] {
  const current = get_pomodoro(database)
  if (!current) return []
  const { state, ended } = advance_pomodoro(current, new Date(now), task_settings(database))
  if (ended.length === 0) return []
  for (const phase of ended) if (phase.phase === 'work' && phase.phase_ends_at) stop_timer(database, phase.phase_ends_at, phase.task_id)
  save_setting(database, 'pomodoro', state)
  return ended
}

// ============================================================================
// Tag group queries
// ============================================================================

export function list_tag_groups(database: SqlDatabase): TagGroup[] {
  const rows = database.prepare('SELECT * FROM tag_groups ORDER BY position').all() as unknown as (Omit<TagGroup, 'is_single_choice' | 'is_rule'> & {
    is_single_choice: number
    is_rule: number
  })[]
  return rows.map((row) => ({ ...row, is_single_choice: row.is_single_choice === 1, is_rule: row.is_rule === 1 }))
}

export function add_tag_group(database: SqlDatabase, name: string, is_rule: boolean): TagGroup {
  const group: TagGroup = {
    id: crypto.randomUUID(),
    name,
    created_at: new Date().toISOString(),
    position: next_position(database, 'tag_groups'),
    is_single_choice: false,
    is_rule
  }

  database
    .prepare('INSERT INTO tag_groups (id, name, created_at, position, is_rule) VALUES (?, ?, ?, ?, ?)')
    .run(group.id, group.name, group.created_at, group.position, is_rule ? 1 : 0)

  return group
}

// A group turned to rules gives each plain tag an empty rule and takes its tags off every task; one turned plain drops the rules.
// Only a plain group can limit a task to one tag, and turning that on leaves tasks already holding several as they are.
export function update_tag_group(database: SqlDatabase, group_id: string, name: string, is_rule: boolean, is_single_choice: boolean): void {
  write(database, (database) => {
    database
      .prepare('UPDATE tag_groups SET name = ?, is_rule = ?, is_single_choice = ? WHERE id = ?')
      .run(name, is_rule ? 1 : 0, is_single_choice && !is_rule ? 1 : 0, group_id)
    if (is_rule) {
      database.prepare('UPDATE tags SET rule = ? WHERE group_id = ? AND rule IS NULL').run(JSON.stringify(EMPTY_RULE), group_id)
      database.prepare('DELETE FROM task_tags WHERE tag_id IN (SELECT id FROM tags WHERE group_id = ?)').run(group_id)
    } else {
      database.prepare('UPDATE tags SET rule = NULL WHERE group_id = ?').run(group_id)
    }
  })
}

// Its tags go with it, while their tasks stay and only lose the tags.
export function remove_tag_group(database: SqlDatabase, group_id: string): void {
  write(database, (database) => database.prepare('DELETE FROM tag_groups WHERE id = ?').run(group_id))
}

export function move_tag_group(database: SqlDatabase, group_id: string, position: number): void {
  database.prepare('UPDATE tag_groups SET position = ? WHERE id = ?').run(position, group_id)
}

// ============================================================================
// Tag queries
// ============================================================================

export function list_tags(database: SqlDatabase): Tag[] {
  const rows = database.prepare('SELECT * FROM tags ORDER BY position').all() as unknown as (Omit<Tag, 'rule' | 'shows_on_rows'> & {
    rule: string | null
    shows_on_rows: number
  })[]
  return rows.map((row) => ({ ...row, rule: stored_rule(row.rule), shows_on_rows: row.shows_on_rows !== 0 }))
}

export function add_tag(database: SqlDatabase, name: string, group_id: string, parent_id: string | null, rule: TagRule | null, color: string | null, icon: string | null, shows_on_rows: boolean): Tag {
  const tag: Tag = {
    id: crypto.randomUUID(),
    name,
    created_at: new Date().toISOString(),
    group_id,
    parent_id,
    position: next_position(database, 'tags'),
    rule,
    color,
    icon,
    shows_on_rows
  }

  database
    .prepare('INSERT INTO tags (id, name, created_at, group_id, parent_id, position, rule, color, icon, shows_on_rows) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .run(tag.id, tag.name, tag.created_at, tag.group_id, tag.parent_id, tag.position, rule === null ? null : JSON.stringify(rule), color, icon, shows_on_rows ? 1 : 0)

  return tag
}

// A rule tag is never held by hand, so giving the tag a rule takes it off every task that had it.
export function update_tag(database: SqlDatabase, tag_id: string, name: string, rule: TagRule | null, color: string | null, icon: string | null, shows_on_rows: boolean): void {
  write(database, (database) => {
    database
      .prepare('UPDATE tags SET name = ?, rule = ?, color = ?, icon = ?, shows_on_rows = ? WHERE id = ?')
      .run(name, rule === null ? null : JSON.stringify(rule), color, icon, shows_on_rows ? 1 : 0, tag_id)
    if (rule !== null) database.prepare('DELETE FROM task_tags WHERE tag_id = ?').run(tag_id)
  })
}

// Sub-tags go with it, while its tasks stay and only lose the tags.
export function remove_tag(database: SqlDatabase, tag_id: string): void {
  write(database, (database) => database.prepare('DELETE FROM tags WHERE id = ?').run(tag_id))
}

// A tag given another group takes its sub-tags along, and only into a group of its own kind, rule or plain. In a
// one-tag-per-task group the moved tag wins, as tagging by hand does: a task holding it drops the group's other tags.
export function move_tag(database: SqlDatabase, tag_id: string, parent_id: string | null, position: number, group_id: string | null = null): void {
  write(database, (database) => {
    const tag = database.prepare('SELECT group_id, rule FROM tags WHERE id = ?').get(tag_id) as { group_id: string; rule: string | null } | undefined
    if (!tag) throw new Error(`no tag ${tag_id}`)
    const target_id = group_id ?? tag.group_id
    if (parent_id !== null) {
      const parent = database.prepare('SELECT group_id FROM tags WHERE id = ?').get(parent_id) as { group_id: string } | undefined
      if (parent?.group_id !== target_id) throw new Error(`tag ${parent_id} is not in group ${target_id}`)
    }
    database.prepare('UPDATE tags SET parent_id = ?, position = ? WHERE id = ?').run(parent_id, position, tag_id)
    if (target_id === tag.group_id) return

    const group = database.prepare('SELECT is_rule, is_single_choice FROM tag_groups WHERE id = ?').get(target_id) as
      { is_rule: number; is_single_choice: number } | undefined
    if (!group) throw new Error(`no tag group ${target_id}`)
    if ((group.is_rule === 1) !== (tag.rule !== null)) throw new Error('a tag moves only into a group of its own kind, rule or plain')

    const moved_ids = (
      database
        .prepare(
          `WITH RECURSIVE moved (id) AS (SELECT ? UNION ALL SELECT tags.id FROM tags JOIN moved ON tags.parent_id = moved.id)
           SELECT moved.id FROM moved JOIN tags ON tags.id = moved.id ORDER BY tags.id = ? DESC, tags.position`
        )
        .all(tag_id, tag_id) as { id: string }[]
    ).map((row) => row.id)

    if (group.is_single_choice === 1) {
      const held = database
        .prepare(`SELECT task_id, tag_id FROM task_tags WHERE tag_id IN (${moved_ids.map(() => '?').join(', ')})`)
        .all(...moved_ids) as { task_id: string; tag_id: string }[]
      const kept_by_task = new Map<string, string>()
      for (const id of moved_ids) for (const row of held) if (row.tag_id === id && !kept_by_task.has(row.task_id)) kept_by_task.set(row.task_id, id)
      const drop = database.prepare(
        `DELETE FROM task_tags WHERE task_id = ? AND tag_id <> ?
           AND (tag_id IN (SELECT id FROM tags WHERE group_id = ?) OR tag_id IN (${moved_ids.map(() => '?').join(', ')}))`
      )
      for (const [task_id, kept_id] of kept_by_task) drop.run(task_id, kept_id, target_id, ...moved_ids)
    }

    const regroup = database.prepare('UPDATE tags SET group_id = ? WHERE id = ?')
    for (const id of moved_ids) regroup.run(target_id, id)
  })
}

// ============================================================================
// Setting queries
// ============================================================================

// Every setting, the ones never saved at their defaults.
export function task_settings(database: SqlDatabase): Settings {
  return settings_from(read_stored_settings(database))
}

export function save_setting<Key extends keyof Settings>(database: SqlDatabase, key: Key, value: Settings[Key]): void {
  write_setting(database, key, value)
}
