import process from "node:process"

import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { initGroupDevDatabase } from './scripts/group-dev.mjs'
import { devApi } from './scripts/dev-api.mjs'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  for (const name of ['OPENAI_API_KEY', 'OPENAI_MODEL', 'ANTHROPIC_API_KEY', 'DATABASE_URL', 'POSTGRES_URL', 'MEALCARE_COACH_KEY', 'MEALCARE_GROUP_DEV']) {
    if (!process.env[name] && env[name]) process.env[name] = env[name]
  }
  if (process.env.MEALCARE_GROUP_DEV === '1') initGroupDevDatabase()
  return { plugins: [react(), devApi()] }
})
