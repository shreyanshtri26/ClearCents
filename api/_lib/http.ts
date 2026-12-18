import type { VercelRequest, VercelResponse } from '@vercel/node'

export class ApiHttpError extends Error {
  readonly status: number
  readonly fieldErrors: Record<string, string>

  constructor(
    status: number,
    message: string,
    fieldErrors: Record<string, string> = {},
  ) {
    super(message)
    this.name = 'ApiHttpError'
    this.status = status
    this.fieldErrors = fieldErrors
  }
}

export function setCorsHeaders(req: VercelRequest, res: VercelResponse): void {
  const origin = req.headers.origin
  res.setHeader('Access-Control-Allow-Origin', origin || '*')
  res.setHeader(
    'Access-Control-Allow-Methods',
    'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  )
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type')
  res.setHeader('Vary', 'Origin')
}

export function sendJson(
  res: VercelResponse,
  status: number,
  payload: unknown,
): void {
  res.status(status).json(payload)
}

export function sendError(res: VercelResponse, error: unknown): void {
  if (error instanceof ApiHttpError) {
    sendJson(res, error.status, {
      status: error.status,
      message: error.message,
      timestamp: new Date().toISOString(),
      errors: error.fieldErrors,
    })
    return
  }

  console.error('Unhandled API error:', error)
  sendJson(res, 500, {
    status: 500,
    message: 'An unexpected server error occurred.',
    timestamp: new Date().toISOString(),
    errors: {},
  })
}

export async function readJsonBody<T extends Record<string, unknown>>(
  req: VercelRequest,
): Promise<T> {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return req.body as T
  }

  if (typeof req.body === 'string' && req.body.trim()) {
    try {
      return JSON.parse(req.body) as T
    } catch {
      throw new ApiHttpError(400, 'Malformed JSON request body.')
    }
  }

  const chunks: Buffer[] = []
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
  }

  const raw = Buffer.concat(chunks).toString('utf8').trim()
  if (!raw) {
    return {} as T
  }

  try {
    return JSON.parse(raw) as T
  } catch {
    throw new ApiHttpError(400, 'Malformed JSON request body.')
  }
}

export function parsePositiveInt(
  raw: string | undefined,
  label: string,
): number {
  const num = Number(raw)
  if (!raw || !Number.isInteger(num) || num <= 0) {
    throw new ApiHttpError(400, `${label} must be a positive integer.`)
  }
  return num
}

export function parseNonNegativeInt(
  raw: string | string[] | undefined,
  fallback: number,
  max?: number,
): number {
  const value = Array.isArray(raw) ? raw[0] : raw
  if (value === undefined || value === '') {
    return fallback
  }
  const num = Number(value)
  if (!Number.isInteger(num) || num < 0) {
    throw new ApiHttpError(400, 'Query parameter must be a non-negative integer.')
  }
  return max !== undefined ? Math.min(num, max) : num
}

export function getQueryString(
  query: VercelRequest['query'],
  key: string,
): string | undefined {
  const val = query[key]
  return Array.isArray(val) ? val[0] : val
}

export function buildPageResponse<T>(
  content: T[],
  page: number,
  size: number,
  totalElements: number,
) {
  const totalPages =
    totalElements === 0 ? 0 : Math.ceil(totalElements / Math.max(size, 1))
  return {
    content,
    page,
    size,
    totalElements,
    totalPages,
    first: page === 0,
    last: totalPages === 0 || page + 1 >= totalPages,
  }
}
