// Starts the page on whichever host it runs: the desktop app, the phone app or a browser.

import { render_app } from '@x-tech-laboratories/x-app/app/web/app_page'
import { follow_host_theme } from '@x-tech-laboratories/x-app/web/theme'

import './app.css'
import { app_pages } from './pages.tsx'

// The Linux sidebar's web plugin hands the page its colours as --sidebar-* variables, and the page follows them when they are there.
follow_host_theme()

void render_app(app_pages)
