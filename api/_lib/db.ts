import { attachDatabasePool } from '@vercel/functions'
import { Pool, type PoolClient } from 'pg'

const globalForPg = globalThis as unknown as { __clearCentsPool?: Pool }

function getConnectionString(): string {
  const url = process.env.DATABASE_URL || process.env.DATABASE_URL_UNPOOLED
  if (!url) {
    throw new Error('DATABASE_URL is not configured in environment.')
  }
  return url
}

/**
 * Returns a shared Neon Postgres pool attached to Vercel Fluid compute lifecycle
 * so idle pool connections flush safely before function suspension.
 */
export function getPool(): Pool {
  if (!globalForPg.__clearCentsPool) {
    const pool = new Pool({
      connectionString: getConnectionString(),
      max: 10,
      idleTimeoutMillis: 20_000,
      connectionTimeoutMillis: 10_000,
    })
    attachDatabasePool(pool)
    globalForPg.__clearCentsPool = pool
  }
  return globalForPg.__clearCentsPool
}

/**
 * Executes an async database operation inside a strict ACID SQL transaction.
 */
export async function withTransaction<T>(
  work: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await getPool().connect()
  try {
    await client.query('BEGIN')
    const result = await work(client)
    await client.query('COMMIT')
    return result
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined)
    throw error
  } finally {
    client.release()
  }
}
