import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Connect, Plugin } from 'vite'
import {
  LedgerMissingError,
  actOnCheck,
  actOnWire,
  createCheck,
  createWire,
  listAdminAccounts,
  listChecks,
  listFilters,
  listWires,
  searchTransactions,
  setAccountFlag,
  setAccountState,
  type ApiResult,
} from './api.ts'

export function ledgerApiPlugin(): Plugin {
  return {
    name: 'finboard-ledger-api',
    configureServer(server) {
      server.middlewares.use(handleLedgerRequest)
    },
    configurePreviewServer(server) {
      server.middlewares.use(handleLedgerRequest)
    },
  }
}

function handleLedgerRequest(req: IncomingMessage, res: ServerResponse, next: Connect.NextFunction): void {
  const url = new URL(req.url ?? '/', 'http://localhost')
  if (!url.pathname.startsWith('/api/')) {
    next()
    return
  }
  void route(req, url)
    .then((result) => send(res, result.status, result.ok ? result.body : { error: result.error }))
    .catch((error: unknown) => {
      if (res.headersSent) return
      if (error instanceof LedgerMissingError) {
        send(res, 503, { error: error.message })
        return
      }
      if (error instanceof SyntaxError) {
        send(res, 400, { error: 'Request body must be JSON.' })
        return
      }
      send(res, 500, { error: 'The local ledger could not be used.' })
    })
}

async function route(req: IncomingMessage, url: URL): Promise<ApiResult<unknown>> {
  const method = req.method ?? 'GET'
  const wireAction = /^\/api\/wires\/(\d+)\/actions$/.exec(url.pathname)
  const checkAction = /^\/api\/checks\/(\d+)\/actions$/.exec(url.pathname)
  const flag = /^\/api\/admin\/accounts\/(\d+)\/flag$/.exec(url.pathname)
  const state = /^\/api\/admin\/accounts\/(\d+)\/state$/.exec(url.pathname)

  if (method === 'GET' && url.pathname === '/api/transactions') return searchTransactions(url.searchParams)
  if (method === 'GET' && url.pathname === '/api/filters') return listFilters()
  if (method === 'GET' && url.pathname === '/api/wires') return listWires()
  if (method === 'POST' && url.pathname === '/api/wires') return createWire(await readBody(req))
  if (method === 'POST' && wireAction?.[1]) return actOnWire(Number(wireAction[1]), await readBody(req))
  if (method === 'GET' && url.pathname === '/api/checks') return listChecks()
  if (method === 'POST' && url.pathname === '/api/checks') return createCheck(await readBody(req))
  if (method === 'POST' && checkAction?.[1]) return actOnCheck(Number(checkAction[1]), await readBody(req))
  if (method === 'GET' && url.pathname === '/api/admin/accounts') return listAdminAccounts()
  if (method === 'POST' && flag?.[1]) return setAccountFlag(Number(flag[1]), await readBody(req))
  if (method === 'POST' && state?.[1]) return setAccountState(Number(state[1]), await readBody(req))
  if (method !== 'GET' && method !== 'POST') return { ok: false, status: 405, error: 'Use GET or POST for ledger routes.' }
  return { ok: false, status: 404, error: 'Unknown ledger endpoint.' }
}

function readBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    let size = 0
    req.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size > 1_000_000) {
        reject(new Error('body too large'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim()
      if (raw === '') {
        resolve({})
        return
      }
      try {
        resolve(JSON.parse(raw))
      } catch {
        reject(new SyntaxError('invalid json'))
      }
    })
    req.on('error', reject)
  })
}

function send(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(body))
}
