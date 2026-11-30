import process from "node:process"

import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { devApi } from './scripts/dev-api.mjs'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  for (const name of ['OPENAI_API_KEY', 'OPENAI_MODEL', 'ANTHROPIC_API_KEY']) {
    if (!process.env[name] && env[name]) process.env[name] = env[name]
  }
  return { plugins: [react(), devApi()] }
})
