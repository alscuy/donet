import { createApp } from '../server/src/app'

let app: any
try {
  app = createApp()
} catch (error: any) {
  console.error('CRITICAL STARTUP ERROR:', error)
}

export default async function handler(req: any, res: any) {
  try {
    if (!app) {
      app = createApp()
    }
    return app(req, res)
  } catch (error: any) {
    console.error('HANDLER ERROR:', error)
    res.statusCode = 500
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify({
      error: {
        message: error?.message || 'Serverless initialization error',
        stack: error?.stack,
        code: 'SERVERLESS_CRASH'
      }
    }))
  }
}
