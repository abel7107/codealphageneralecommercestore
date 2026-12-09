import process from 'node:process'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), '')

  if (command === 'build' && !env.VITE_API_URL?.trim()) {
    throw new Error(
      'VITE_API_URL is required for production builds. Set it to your API origin (for example https://api.example.com) or "/" for a same-origin reverse proxy.'
    )
  }

  return {
    plugins: [
      react(),
      tailwindcss(),
    ],
  }
})
