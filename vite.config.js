import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// `npm run dev` (plain Vite) does not run the /api serverless functions —
// that only happens when deployed to Vercel, or via a separate `vercel dev`
// process. This plugin shims each /api/* route locally by loading and
// calling the matching api/*.js handler directly inside Vite's dev server,
// so those panels work during local development without needing the
// Vercel CLI. Add new routes to the list below as new api/*.js files appear.
const LOCAL_API_ROUTES = ['/api/news', '/api/fixtures']

function localApiDevPlugin() {
  return {
    name: 'local-api-dev-shim',
    configureServer(server) {
      for (const route of LOCAL_API_ROUTES) {
        server.middlewares.use(route, async (req, res) => {
          try {
            const { default: handler } = await server.ssrLoadModule(`${route}.js`)
            const url = new URL(req.url, 'http://localhost')
            req.query = Object.fromEntries(url.searchParams)
            res.status = (code) => { res.statusCode = code; return res }
            res.json = (obj) => {
              res.setHeader('Content-Type', 'application/json')
              res.end(JSON.stringify(obj))
            }
            await handler(req, res)
          } catch (err) {
            console.error(`[local ${route} dev shim] failed:`, err)
            res.statusCode = 500
            res.setHeader('Content-Type', 'application/json')
            res.end(JSON.stringify({ error: 'Local dev shim failed', message: err.message }))
          }
        })
      }
    },
  }
}

export default defineConfig({
  plugins: [react(), localApiDevPlugin()],
  build: {
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom'],
          motion: ['framer-motion'],
          icons: ['lucide-react'],
        },
      },
    },
  },
})
