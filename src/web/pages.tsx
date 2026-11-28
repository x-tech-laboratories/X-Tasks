// X-Tasks's pages in X-App's base app: the tasks, with their views and tags in the sidebar, a task's link, and its own
// categories in Settings.

import type { AppPage } from '@x-tech-laboratories/x-app/app/web/settings_page'

import { app } from '../app.ts'
import { use_tasks_chrome } from './App.tsx'
import { task_settings_categories } from './SettingsPage.tsx'

// ============================================================================
// Pages
// ============================================================================

// The views and tags are X-Tasks's own sidebar, so the pages themselves stay out of it; the chrome draws the tasks.
export const pages: readonly AppPage[] = [
  { id: 'tasks', label: 'Tasks', in_sidebar: false, view: () => null },
  // An x-tasks://task/<id> link, from a reminder or another program, opens the task over the tasks.
  { id: 'task', label: 'Task', in_sidebar: false, active_as: 'tasks', view: () => null }
]

// Everything the base app's page is given, as render_app takes it; the phone's own work loads only on the phone.
export const app_pages = {
  app,
  pages,
  default_page: 'tasks',
  use_chrome: use_tasks_chrome,
  settings_categories: task_settings_categories,
  phone_services: async () => (await import('./android/phone_notices.ts')).phone_services
}
