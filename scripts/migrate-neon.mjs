import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Client } from 'pg'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/)
  for (const line of lines) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eqIndex = trimmed.indexOf('=')
    if (eqIndex <= 0) continue
    const key = trimmed.slice(0, eqIndex).trim()
    let val = trimmed.slice(eqIndex + 1).trim()
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1)
    }
    if (!process.env[key]) {
      process.env[key] = val
    }
  }
}

loadEnvFile(path.join(rootDir, '.env.local'))
loadEnvFile(path.join(rootDir, '.env'))

const connectionString =
  process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL
if (!connectionString) {
  throw new Error(
    'Missing DATABASE_URL_UNPOOLED or DATABASE_URL in environment/.env.local',
  )
}

const migrationsDir = path.join(
  rootDir,
  'services',
  'api-service',
  'src',
  'main',
  'resources',
  'db',
  'migration',
)

const migrationFiles = fs
  .readdirSync(migrationsDir)
  .filter((name) => /^V\d+__.*\.sql$/i.test(name))
  .sort((a, b) => {
    const va = Number(a.match(/^V(\d+)__/i)?.[1] ?? 0)
    const vb = Number(b.match(/^V(\d+)__/i)?.[1] ?? 0)
    return va - vb
  })

const client = new Client({ connectionString })

await client.connect()
try {
  await client.query(`
    CREATE TABLE IF NOT EXISTS clearcents_schema_migration (
      version INTEGER PRIMARY KEY,
      script VARCHAR(255) NOT NULL,
      applied_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `)

  const { rows: existingRows } = await client.query(
    'SELECT version FROM clearcents_schema_migration ORDER BY version',
  )
  const applied = new Set(existingRows.map((row) => Number(row.version)))

  let newlyApplied = 0
  for (const fileName of migrationFiles) {
    const version = Number(fileName.match(/^V(\d+)__/i)[1])
    if (applied.has(version)) {
      continue
    }

    const sql = fs.readFileSync(path.join(migrationsDir, fileName), 'utf8')
    await client.query('BEGIN')
    try {
      await client.query(sql)
      await client.query(
        'INSERT INTO clearcents_schema_migration (version, script) VALUES ($1, $2)',
        [version, fileName],
      )
      await client.query('COMMIT')
      newlyApplied += 1
      console.log(`Applied ${fileName}`)
    } catch (error) {
      await client.query('ROLLBACK')
      throw new Error(`Failed migration ${fileName}: ${error.message}`)
    }
  }

  console.log(
    `Neon schema up to date (${migrationFiles.length} total migrations, ${newlyApplied} newly applied).`,
  )
} finally {
  await client.end()
}
