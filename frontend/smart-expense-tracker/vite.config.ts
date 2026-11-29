import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// React and the router change far less often than app code, so they ship as their
// own long-cached file and a deploy doesn't make browsers download them again.
// Everything else is left to Rollup: the lazy routes already keep the chart library
// in its own chunk, and naming MUI or recharts here would drag modules they share
// with the first page (clsx, react-is, ...) along, so the entry would preload them.
const VENDOR_CHUNKS: [string, RegExp][] = [
  ['react', /[\\/]node_modules[\\/](react|react-dom|scheduler|react-router|react-router-dom)[\\/]/],
]

// https://vite.dev/config/
export default defineConfig({
  base : "/",
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          return VENDOR_CHUNKS.find(([, pattern]) => pattern.test(id))?.[0]
        },
      },
    },
  },
  preview : {
    port : 5173,
    strictPort : true
  },
  server : {
    port : 5173,
    strictPort : true,
    host : true,
    origin : "http://0.0.0.0:8080"
  }
})
