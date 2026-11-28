// Starts the desktop app's daemon on the database and socket the window names, with its reminders and Pomodoro notices.

import { run_daemon } from '@x-tech-laboratories/x-app/app/daemon'

import { app } from '../app.ts'
import { move_older_settings } from './older_settings.ts'
import { notice_services } from './notices.ts'

if (process.env.X_TASKS_DB) move_older_settings(process.env.X_TASKS_DB)
await run_daemon(app, process.env, { services: notice_services })
