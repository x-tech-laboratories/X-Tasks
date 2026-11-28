import type { SyncedTable } from '@x-tech-laboratories/x-app/sync_engine'

// ============================================================================
// Synced tables
// ============================================================================

// Parents come before children, so a batch adds groups before their tags and tasks before their tags, completions and
// time; the base app adds the settings and the tasks' versions.
export const TASK_SYNC_TABLES: SyncedTable[] = [
  { name: 'tag_groups', key_columns: ['id'] },
  { name: 'tags', key_columns: ['id'] },
  { name: 'tasks', key_columns: ['id'] },
  { name: 'task_tags', key_columns: ['task_id', 'tag_id'] },
  { name: 'task_dependencies', key_columns: ['task_id', 'depends_on_id'] },
  { name: 'task_completions', key_columns: ['uid'], local_columns: ['id'] },
  { name: 'time_entries', key_columns: ['id'] }
]
