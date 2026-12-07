import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Lets a temporary share link (cloudflared quick tunnel) reach the dev server.
  server: { allowedHosts: ['.trycloudflare.com'] },
})
