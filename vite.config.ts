import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import vercel from './vercel.json' with { type: 'json' }

// `npm run preview` sends the same security headers as the live site.
const headers = Object.fromEntries(vercel.headers[0]!.headers.map((h) => [h.key, h.value]))

export default defineConfig({
  plugins: [react()],
  preview: { headers },
  test: { include: ['tests/**/*.test.{ts,tsx}'] },
})
