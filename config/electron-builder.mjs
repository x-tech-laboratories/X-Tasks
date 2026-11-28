// The desktop app's AppImage and Flatpak bundle, from X-App's preset.

import { electron_builder_config } from '@x-tech-laboratories/x-app/config/electron_builder'

export default electron_builder_config({
  id: 'x-tasks',
  name: 'X-Tasks',
  app_id: 'com.xtechlaboratories.xtasks',
  comment: 'Todo manager',
  categories: ['Office', 'ProjectManagement'],
  link_scheme: 'x-tasks'
})
