import { plannerMiddleware } from './server/planner.mjs'
const attach = (server) => {
  server.middlewares.use(plannerMiddleware())
}
export default {
  server: {
    host: '127.0.0.1',
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/models/**', '**/server/**'] },
  },
  preview: { host: '127.0.0.1' },
  plugins: [
    { name: 'local-quest-builder', configureServer: attach, configurePreviewServer: attach },
  ],
}
