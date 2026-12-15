import { expect, test } from '@playwright/test'
import { createRestClient } from '../../src/clients/rest/client'
import { passwordOf, testHeadline, testNoticeWindow, tokenOf } from '../support'

/** /api/v1 through the client generated from openapi/openapi.json: the types are the published contract. */
const client = (baseURL: string, headers: Record<string, string> = {}) => createRestClient(baseURL, { headers })

test('stops: cursor pagination across two pages', async ({ baseURL }) => {
  const api = client(baseURL!)
  const first = await api.GET('/api/v1/stops', { params: { query: { name: 'ka', limit: 3 } } })
  expect(first.response.status).toBe(200)
  expect(first.data!.data.items).toHaveLength(3)
  const cursor = first.data!.data.nextCursor
  expect(cursor).toBeTruthy()
  const second = await api.GET('/api/v1/stops', { params: { query: { name: 'ka', limit: 3, cursor: cursor! } } })
  expect(second.response.status).toBe(200)
  const firstIds = first.data!.data.items.map((s) => s.id)
  for (const s of second.data!.data.items) expect(firstIds).not.toContain(s.id)
  expect(second.data!.data.items.length).toBeGreaterThan(0)
  expect(first.response.headers.get('cache-control')).toBe('public, max-age=30')
})

test('departures carry meta.attribution and the retrieval time', async ({ baseURL }) => {
  const res = await client(baseURL!).GET('/api/v1/stops/{id}/departures', { params: { path: { id: 'HSL:1020448' } } })
  expect(res.response.status).toBe(200)
  expect(res.data!.meta.attribution).toContain('Creative Commons Attribution 4.0')
  expect(Date.parse(res.data!.meta.retrievedAt)).not.toBeNaN()
  expect(Array.isArray(res.data!.data.departures)).toBe(true)
})

test('a bad request is application/problem+json with the field named', async ({ baseURL }) => {
  const res = await client(baseURL!).GET('/api/v1/stops', { params: { query: { name: 'a', limit: 500 } } })
  expect(res.response.status).toBe(400)
  expect(res.response.headers.get('content-type')).toBe('application/problem+json')
  expect(res.error).toMatchObject({ status: 400, title: 'Bad Request' })
  expect(Object.keys((res.error as { errors?: Record<string, unknown> }).errors ?? {})).toContain('limit')
})

test('token, then the own favourites: PUT, GET, DELETE', async ({ baseURL }) => {
  let token = await client(baseURL!).POST('/api/v1/tokens', { body: { username: 'rider-b', password: passwordOf('rider-b') } })
  if (token.response.status === 429) {
    // The whole run shares one sign-in budget (5 a minute from this client): wait for the window once.
    await new Promise((r) => setTimeout(r, 61_000))
    token = await client(baseURL!).POST('/api/v1/tokens', { body: { username: 'rider-b', password: passwordOf('rider-b') } })
  }
  expect(token.response.status).toBe(200)
  expect(token.data!.tokenType).toBe('Bearer')
  const me = client(baseURL!, { authorization: `Bearer ${token.data!.token}` })
  const stopId = 'HSL:1203416'

  const put = await me.PUT('/api/v1/me/favourites/{stopId}', { params: { path: { stopId } } })
  expect(put.response.status).toBe(204)
  const list = await me.GET('/api/v1/me/favourites')
  expect(list.response.status).toBe(200)
  expect(list.response.headers.get('cache-control')).toBe('private, no-store')
  expect(list.data!.data.map((s) => s.stopId)).toContain(stopId)
  const del = await me.DELETE('/api/v1/me/favourites/{stopId}', { params: { path: { stopId } } })
  expect(del.response.status).toBe(204)
  expect((await me.GET('/api/v1/me/favourites')).data!.data.map((s) => s.stopId)).not.toContain(stopId)
})

test('a notice POST with the same Idempotency-Key twice gives the same id', async ({ baseURL }) => {
  const api = client(baseURL!, { authorization: `Bearer ${tokenOf('operator')}` })
  const key = `e2e-${Date.now()}`
  const body = {
    routeIds: ['HSL:1004'],
    headline: testHeadline('Idempotent notice'),
    description: '',
    severity: 'INFO' as const,
    ...testNoticeWindow(),
  }
  const one = await api.POST('/api/v1/notices', { params: { header: { 'Idempotency-Key': key } }, body })
  const two = await api.POST('/api/v1/notices', { params: { header: { 'Idempotency-Key': key } }, body })
  expect(one.response.status).toBe(202)
  expect(two.response.status).toBe(202)
  expect(one.data!.id).toBe(two.data!.id)
  expect(one.response.headers.get('location')).toBe(`/api/v1/notices/${encodeURIComponent(one.data!.id)}`)
})
