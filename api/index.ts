import { createApp } from '../server/src/app'

let app: any

export default async function handler(req: any, res: any) {
  try {
    if (!app) {
      console.log('Initializing app...');
      app = createApp()
      console.log('App initialized.');
    }
    return app(req, res)
  } catch (error: any) {
    console.error('CRITICAL HANDLER ERROR:', error);
    res.statusCode = 500
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify({
      error: {
        message: error?.message || 'Serverless initialization error',
        stack: error?.stack?.substring(0, 500),
        code: 'SERVERLESS_CRASH'
      }
    }))
  }
}
