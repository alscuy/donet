import { createApp } from '../server/src/app'

let app: any

export default async function handler(req: any, res: any) {
  if (!app) {
    app = createApp()
  }
  return app(req, res)
}
