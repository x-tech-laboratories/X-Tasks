// X-Tasks as the base app runs it: its name, ports and files, the tasks feature, the tools assistants reach over MCP,
// and the move of a database an older version kept onto the base's bookkeeping.

// ============================================================================
// Imports
// ============================================================================

import { icalendar_plugin } from './shared/transfer/icalendar.ts'
import { define_app, type AppMethodsOf } from '@x-tech-laboratories/x-app/app/define'
import { in_transaction, type SqlDatabase } from '@x-tech-laboratories/x-app/sql'

import package_json from '../package.json' with { type: 'json' }
import { OLDER_SETTING_KEYS } from './shared/settings.ts'
import { history_sync_version } from './shared/task_database.ts'
import { tasks_feature } from './shared/tasks_feature.ts'
import { task_tools } from './shared/task_tools.ts'
import { task_history } from './shared/task_versions.ts'

// ============================================================================
// Older databases
// ============================================================================

// The history's trigger names from before it moved into X-Libs.
const OLD_VERSION_TRIGGERS = [
  'versions_tasks_insert', 'versions_tasks_update', 'versions_tasks_delete', 'versions_task_tags_insert', 'versions_task_tags_delete',
  'versions_task_dependencies_insert', 'versions_task_dependencies_update', 'versions_task_dependencies_delete'
]

function user_version(database: SqlDatabase): number {
  return (database.prepare('PRAGMA user_version').get() as { user_version: number }).user_version
}

function has_table(database: SqlDatabase, name: string): boolean {
  return database.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(name) !== undefined
}

// Databases from before history synced, whose versions are sent to the other devices as new once sync is set up.
const sends_history = new WeakSet<SqlDatabase>()

// An older version counted its steps in user_version; they become the tasks feature's own count, and the settings table it made the settings feature's.
export const tasks_layout = {
  needed: (database: SqlDatabase): boolean => user_version(database) > 0 && !(has_table(database, 'schema_versions') && database.prepare("SELECT 1 FROM schema_versions WHERE owner = 'tasks'").get() !== undefined),
  run: (database: SqlDatabase): void => {
    in_transaction(database, () => {
      for (const name of OLD_VERSION_TRIGGERS) database.exec(`DROP TRIGGER IF EXISTS ${name}`)
      // A reverted upgrade once took version 4 and added task_lists.parent_id; it comes out and version 4 runs again.
      const list_columns = database.prepare('PRAGMA table_info(task_lists)').all() as { name: string }[]
      if (list_columns.some((column) => column.name === 'parent_id')) {
        database.exec('DROP INDEX IF EXISTS task_lists_by_parent')
        database.exec('ALTER TABLE task_lists DROP COLUMN parent_id')
        database.exec('PRAGMA user_version = 3')
      }
      const version = user_version(database)
      if (version < history_sync_version) sends_history.add(database)
      database.exec('CREATE TABLE IF NOT EXISTS schema_versions (owner TEXT PRIMARY KEY, version INTEGER NOT NULL)')
      database.prepare("INSERT OR REPLACE INTO schema_versions (owner, version) VALUES ('tasks', ?)").run(version)
      if (has_table(database, 'settings')) database.exec("INSERT OR IGNORE INTO schema_versions (owner, version) VALUES ('settings', 1)")
    })
  }
}

// Stamps the versions an old database kept, once sync's triggers are on, so they reach the other devices.
function send_older_history(database: SqlDatabase): void {
  if (!sends_history.delete(database)) return
  in_transaction(database, () => app.sync_engine.stamp_existing_rows(database, task_history.synced_table.name))
}

// ============================================================================
// App
// ============================================================================

export const app = define_app({
  id: 'x-tasks',
  name: 'X-Tasks',
  env_prefix: 'X_TASKS',
  version: package_json.version,
  summary: 'Serves X-Tasks as a web app and syncs its devices.',
  instructions: [
    'X-Tasks holds one person\'s tasks: each with a title, Markdown notes, start and due dates as local dates or times, a repeat rule, tags in groups such as Area and Priority, subtasks, links such as "Waits on", time spent and reminders.',
    'Start with list_tasks and list_tags; tag and link tasks by the ids they give.'
  ].join(' '),
  data_name: 'tasks',
  database_file: 'tasks.db',
  backup_prefix: 'tasks',
  ports: { server: 3918, peer: 23928 },
  server_example: 'https://tasks.example.org',
  token_prefix: 'xtk',
  link_scheme: 'x-tasks',
  local_mcp: { default_port: 3917 },
  // The theme follows the tasks to every device, as it always has.
  synced_theme: true,
  // Every version is kept until the user chooses, as before pruning was turned on.
  history_days: 0,
  features: [{ ...tasks_feature, on_open: send_older_history }],
  tools: task_tools,
  // Formats other programs read, beside X-App's JSON and CSV.
  transfer_plugins: [icalendar_plugin],
  settings_knows: (key) => OLDER_SETTING_KEYS.includes(key),
  upgrade_layout: tasks_layout
})

// Every call the page can make, as it makes them.
export type TasksMethods = AppMethodsOf<typeof app>
