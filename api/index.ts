import type { VercelRequest, VercelResponse } from '@vercel/node'
import { getPool } from './_lib/db.js'
import {
  ApiHttpError,
  sendError,
  sendJson,
  setCorsHeaders,
} from './_lib/http.js'
import { handleAccountRoutes } from './_lib/routes/accounts.js'
import { handleAuthRoutes } from './_lib/routes/auth.js'
import { handleBudgetRoutes } from './_lib/routes/budgets.js'
import { handleCategoryRoutes } from './_lib/routes/categories.js'
import { handleImportRoutes } from './_lib/routes/imports.js'
import { handleNotificationRoutes } from './_lib/routes/notifications.js'
import { handleSummaryRoutes } from './_lib/routes/summaries.js'
import { handleTransactionRoutes } from './_lib/routes/transactions.js'

export const config = {
  api: {
    bodyParser: false,
  },
}

const ROUTE_HANDLERS = [
  handleAuthRoutes,
  handleCategoryRoutes,
  handleAccountRoutes,
  handleTransactionRoutes,
  handleBudgetRoutes,
  handleNotificationRoutes,
  handleSummaryRoutes,
  handleImportRoutes,
]

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
): Promise<void> {
  setCorsHeaders(req, res)
  if (req.method === 'OPTIONS') {
    res.status(204).end()
    return
  }

  try {
    const rawPath = (req.url || '/').split('?')[0]
    const stripped = rawPath.replace(/^\/api\/v1\/?/, '').replace(/^\/api\/?/, '')
    const segments = stripped.split('/').filter(Boolean)

    if (segments.length === 1 && segments[0] === 'health' && req.method === 'GET') {
      await getPool().query('SELECT 1')
      sendJson(res, 200, { status: 'ok', database: 'neon' })
      return
    }

    for (const handleRoute of ROUTE_HANDLERS) {
      if (await handleRoute(req, res, segments)) {
        return
      }
    }

    throw new ApiHttpError(404, `Endpoint ${req.method} ${rawPath} not found.`)
  } catch (error) {
    sendError(res, error)
  }
}
