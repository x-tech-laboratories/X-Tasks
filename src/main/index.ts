// The desktop app's window: Electron's main process, which shows X-Tasks with its running timers in the tray and leaves
// the work to this computer's daemon or to the X-Tasks server chosen under Settings → Connections.

import * as electron from 'electron'
import { run_desktop } from '@x-tech-laboratories/x-app/app/desktop'

import { app } from '../app.ts'
import { tray_rows } from './tray_menu.ts'

run_desktop(app, electron, { main_dir: import.meta.dirname, default_size: { width: 1100, height: 700 }, min_size: { width: 640, height: 400 }, tray: tray_rows })
