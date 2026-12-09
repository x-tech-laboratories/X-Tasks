// X-App's test preset, with X-Tasks's coverage floor, which only rises.

import { defineConfig, mergeConfig } from 'vitest/config'
import { vitest_config } from '@x-tech-laboratories/x-app/config/vitest'

export default mergeConfig(
  vitest_config(),
  defineConfig({
    test: {
      coverage: {
        thresholds: {
          autoUpdate: (new_threshold) => Math.floor(new_threshold),
          lines: 66,
          statements: 62,
          functions: 54,
          branches: 60
        }
      }
    }
  })
)
