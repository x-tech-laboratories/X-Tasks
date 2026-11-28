// The page's calls typed with X-Tasks's own, on whichever host the base app started the page, and what only some hosts can do.

import { page_hooks } from '@x-tech-laboratories/x-app/app/web/page'
import { save_text } from '@x-tech-laboratories/x-app/web/files'

import type { TasksMethods } from '../app.ts'
import { settings_from, type Settings } from '../shared/settings.ts'

export const { calls, page, use_data } = page_hooks<TasksMethods>()

// Every setting, with older shapes read as today's.
export async function load_settings(): Promise<Settings> {
  return settings_from(await calls().get_settings())
}

export function save_setting<Key extends keyof Settings>(key: Key, value: Settings[Key]): Promise<void> {
  return calls().set_setting(key, value as never) as Promise<void>
}

// How long the computer has gone without input; nothing where the host cannot tell, as in a browser or on a phone.
export async function idle_seconds(): Promise<number> {
  return (await page().desktop?.get_idle_seconds()) ?? 0
}

// Asks where to save a file on the desktop, or hands it to the browser as a download; false when cancelled.
export async function save_text_file(file_name: string, text: string): Promise<boolean> {
  const { desktop } = page()
  if (desktop) return desktop.save_text_file(file_name, text)
  save_text(file_name, text, 'text/plain')
  return true
}
