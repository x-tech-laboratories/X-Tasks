// X-App's test preset, with X-Tasks's coverage floor, which only rises.

import { defineConfig, mergeConfig } from 'vitest/config'
import { vitest_config } from '@x-tech-laboratories/x-app/config/vitest'

export default mergeConfig(
  vitest_config(),
  defineConfig({
    test: {
      coverage: {
        thresholds: {
          lines: 69,
          statements: 65,
          functions: 58,
          branches: 62
        }
      }
    }
  })
)
