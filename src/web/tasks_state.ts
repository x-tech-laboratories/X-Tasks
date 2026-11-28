import type { Settings, TaskRelationship } from '../shared/settings.ts'
import type { Tag, TagGroup, Task } from '../shared/tasks.ts'

// ============================================================================
// The page's state, for the settings
// ============================================================================

// What the task pages hold, handed to X-Tasks's own categories in the base app's Settings, which the base draws apart from them.
export interface TasksState {
  settings: Settings
  tags: Tag[]
  tag_groups: TagGroup[]
  tasks: Task[]
  change_setting: <Key extends keyof Settings>(key: Key, value: Settings[Key]) => void | Promise<void>
  // Saves the relationships and removes the links of any taken out.
  change_relationships: (relationships: TaskRelationship[]) => void
  add_tag_group: (name: string, is_rule: boolean) => void
}

// Set on every render of the task pages, before the base app draws Settings.
export const tasks_state: { current: TasksState | null } = { current: null }
