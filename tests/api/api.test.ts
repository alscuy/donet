import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from '/server/src/app.ts'

const app = createApp()

describe('API surface', () => {
  it('reports service health with an envelope', async () => {
    const response = await request(app).get('/api/health')
    expect([200, 503]).toContain(response.status)
    expect(response.body.data.service).toBe('donet-api')
    expect(['ok', 'degraded']).toContain(response.body.data.status)
  })

  it('returns a structured 404 for unknown API routes', async () => {
    const response = await request(app).get('/api/definitely-not-a-route')
    expect(response.status).toBe(404)
    expect(response.body.error.code).toBe('ROUTE_NOT_FOUND')
  })

  it('protects creator endpoints with authentication', async () => {
    const response = await request(app).get('/api/creator/dashboard')
    expect(response.status).toBe(401)
    expect(response.body.error.code).toBe('UNAUTHORIZED')
  })

  it('protects admin endpoints with authentication', async () => {
    const response = await request(app).get('/api/admin/stats')
    expect(response.status).toBe(401)
    expect(response.body.error.code).toBe('UNAUTHORIZED')
  })

  it('rejects invalid donation payloads before touching the database', async () => {
    const response = await request(app).post('/api/creators/nova/donations').send({})
    expect(response.status).toBe(422)
    expect(response.body.error.code).toBe('VALIDATION_ERROR')
    expect(Array.isArray(response.body.error.fields)).toBe(true)
  })

  it('rejects unknown overlay sub-routes with 404', async () => {
    const response = await request(app).get('/api/overlay/')
    expect(response.status).toBe(404)
    expect(response.body.error.code).toBe('ROUTE_NOT_FOUND')
  })
})
