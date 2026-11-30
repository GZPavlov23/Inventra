import { currentLanguage, currentMessages } from '@/i18n/language'
import { serverText } from '@/i18n/server-text'
import { serverAddress } from '@/lib/api-origin'
import { demoAnswer } from '@/lib/demo'

// The website's api.ts for a phone: the same functions and errors, but a full address and no
// window. The session cookie is kept by the phone's own networking (URLSession on iOS, the cookie
// jar on Android), so here too JavaScript never sees or stores the session token.

const API_BASE = '/api/v1'
// A phone that lost its Wi-Fi can wait a very long time for an answer.
const TIMEOUT_MS = 20_000

// Called on every 401 response, so the app can return to the login page when a session ends.
let onUnauthorized: () => void = () => undefined
export function setUnauthorizedHandler(handler: () => void) {
  onUnauthorized = handler
}

// Demo mode: invented data kept in the app, so every screen can be seen without a server.
let demo = false
export const isDemo = () => demo
export function setDemo(on: boolean) {
  demo = on
}

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  // Validation messages per field name, so forms can show each one under its own input.
  readonly fieldErrors: Record<string, string>

  constructor(status: number, code: string, message: string, fieldErrors: Record<string, string> = {}) {
    super(message)
    this.status = status
    this.code = code
    this.fieldErrors = fieldErrors
  }
}

type ValidationIssue = { loc: (string | number)[]; msg: string }

function readFieldErrors(issues: ValidationIssue[] = []): Record<string, string> {
  const fields: Record<string, string> = {}
  for (const { loc, msg } of issues) {
    // loc looks like ["body", "barcode"]; keep the first message of each field.
    const field = loc[0] === 'body' ? loc[1] : undefined
    if (typeof field === 'string' && !(field in fields)) fields[field] = serverText('validation_error', msg, true)
  }
  return fields
}

const serverUnreachable = () => new ApiError(0, 'network_error', currentMessages().errors.network_error)

type RequestOptions = {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'
  body?: unknown
}

async function send(address: string, path: string, { method = 'GET', body }: RequestOptions = {}) {
  const abort = new AbortController()
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS)
  try {
    const response = await fetch(`${address}${API_BASE}${path}`, {
      method,
      headers: {
        // The app's language, not the phone's: the emails a request causes are written in it.
        'Accept-Language': currentLanguage(),
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: 'include',
      signal: abort.signal,
    })
    const data = response.status === 204 ? undefined : await response.json().catch(() => null)
    return { status: response.status, ok: response.ok, data }
  } catch {
    throw serverUnreachable()
  } finally {
    clearTimeout(timer)
  }
}

export async function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  if (demo) {
    const answer = demoAnswer(path, options.method ?? 'GET')
    if (answer.error) throw new ApiError(answer.error.status, answer.error.code, answer.error.message)
    return answer.data as T
  }

  const { status, ok, data } = await send(serverAddress(), path, options)
  if (status === 401) onUnauthorized()
  if (status === 204) return undefined as T
  if (!ok || data === null) {
    // Every API error has the shape {code, detail}. Anything else means the API itself is down.
    if (!data?.code) throw serverUnreachable()
    throw new ApiError(status, data.code, serverText(data.code, data.detail), readFieldErrors(data.errors))
  }
  return data as T
}

// Whether an Inventra API answers at an address: for the server setting, before it is saved.
export async function checkServer(address: string): Promise<'ok' | 'degraded' | 'unreachable'> {
  try {
    const { data } = await send(address, '/health')
    return data?.status === 'ok' ? 'ok' : data?.status === 'degraded' ? 'degraded' : 'unreachable'
  } catch {
    return 'unreachable'
  }
}

export function toApiError(error: unknown): ApiError {
  return error instanceof ApiError ? error : new ApiError(0, 'unknown', currentMessages().errors.unknown)
}
