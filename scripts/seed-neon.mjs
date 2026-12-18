import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import bcrypt from 'bcryptjs'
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
  throw new Error('Missing DATABASE_URL_UNPOOLED or DATABASE_URL')
}

const DEMO_USERNAME = process.env.CLEARCENTS_DEMO_USERNAME || 'demo'
const DEMO_EMAIL = process.env.CLEARCENTS_DEMO_EMAIL || 'demo@clearcents.app'
const DEMO_PASSWORD = process.env.CLEARCENTS_DEMO_PASSWORD || 'ClearCents#2026'

function formatYearMonth(date) {
  const y = date.getUTCFullYear()
  const m = String(date.getUTCMonth() + 1).padStart(2, '0')
  return `${y}-${m}`
}

function getTrailingMonths(count) {
  const now = new Date()
  const out = []
  for (let offset = count - 1; offset >= 0; offset -= 1) {
    const d = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1),
    )
    out.push(formatYearMonth(d))
  }
  return out
}

const client = new Client({ connectionString })
await client.connect()

try {
  await client.query('BEGIN')

  // 1. Ensure extra categorization rules alongside V7 seeds
  const extraRules = [
    ['SWIGGY', 'Restaurants', 15],
    ['ZOMATO', 'Restaurants', 15],
    ['BLINKIT', 'Groceries', 25],
    ['BIGBASKET', 'Groceries', 25],
    ['BESCOM', 'Utilities', 65],
    ['AIRTEL', 'Utilities', 65],
    ['APOLLO PHARMACY', 'Healthcare', 75],
    ['PRESTIGE RESIDENCY', 'Housing', 12],
    ['INDIGO', 'Transportation', 35],
    ['SALARY', 'Income', 90],
  ]

  for (const [pattern, categoryName, priority] of extraRules) {
    await client.query(
      `INSERT INTO categorization_rule (merchant_pattern, category_id, priority)
       SELECT $1, id, $2 FROM category WHERE LOWER(name) = LOWER($3)
       ON CONFLICT DO NOTHING`,
      [pattern, priority, categoryName],
    )
  }

  // 2. Load category map
  const { rows: categoryRows } = await client.query(
    'SELECT id, name FROM category',
  )
  const categoryByName = new Map(
    categoryRows.map((row) => [row.name.toLowerCase(), Number(row.id)]),
  )
  const catId = (name) => {
    const id = categoryByName.get(name.toLowerCase())
    if (!id) throw new Error(`Unknown category: ${name}`)
    return id
  }

  // 3. Upsert / reset demo user data cleanly so seeding is deterministic & idempotent
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10)
  const existingUserRes = await client.query(
    'SELECT id FROM clearcents_user WHERE LOWER(username) = LOWER($1)',
    [DEMO_USERNAME],
  )

  let userId
  if (existingUserRes.rows.length > 0) {
    userId = Number(existingUserRes.rows[0].id)
    await client.query(
      `UPDATE clearcents_user
       SET email = $1, password_hash = $2, currency = 'INR'
       WHERE id = $3`,
      [DEMO_EMAIL, passwordHash, userId],
    )

    // Clear dependent data in FK order for clean re-seed
    await client.query('DELETE FROM notification WHERE user_id = $1', [userId])
    await client.query('DELETE FROM budget WHERE user_id = $1', [userId])
    await client.query(
      `DELETE FROM financial_transaction
       WHERE account_id IN (SELECT id FROM financial_account WHERE user_id = $1)`,
      [userId],
    )
    await client.query(
      `DELETE FROM transaction_import
       WHERE account_id IN (SELECT id FROM financial_account WHERE user_id = $1)`,
      [userId],
    )
    await client.query('DELETE FROM financial_account WHERE user_id = $1', [
      userId,
    ])
    await client.query('DELETE FROM refresh_token WHERE user_id = $1', [
      userId,
    ])
  } else {
    const insertUser = await client.query(
      `INSERT INTO clearcents_user (username, email, password_hash, user_role, currency)
       VALUES ($1, $2, $3, 'USER', 'INR')
       RETURNING id`,
      [DEMO_USERNAME, DEMO_EMAIL, passwordHash],
    )
    userId = Number(insertUser.rows[0].id)
  }

  // 4. Seed Financial Accounts (4 ACTIVE + 1 CLOSED legacy account)
  const accountSpecs = [
    {
      key: 'checking',
      name: 'HDFC Salary Checking',
      type: 'CHECKING',
      openingBalance: 148000.0,
      status: 'ACTIVE',
    },
    {
      key: 'savings',
      name: 'SBI Wealth Savings',
      type: 'SAVINGS',
      openingBalance: 620000.0,
      status: 'ACTIVE',
    },
    {
      key: 'credit',
      name: 'HDFC Millennia Card',
      type: 'CREDIT_CARD',
      openingBalance: 120000.0,
      status: 'ACTIVE',
    },
    {
      key: 'cash',
      name: 'Household Cash Reserve',
      type: 'CASH',
      openingBalance: 32000.0,
      status: 'ACTIVE',
    },
    {
      key: 'legacy',
      name: 'ICICI Legacy Account',
      type: 'INVESTMENT',
      openingBalance: 95000.0,
      status: 'CLOSED',
    },
  ]

  const accountIds = {}
  const balanceDelta = {}
  for (const spec of accountSpecs) {
    const res = await client.query(
      `INSERT INTO financial_account (
         user_id, account_name, account_type, opening_balance, current_balance, status
       ) VALUES ($1, $2, $3, $4, $4, $5)
       RETURNING id`,
      [userId, spec.name, spec.type, spec.openingBalance, spec.status],
    )
    accountIds[spec.key] = Number(res.rows[0].id)
    balanceDelta[spec.key] = 0
  }

  // 5. Seed two completed CSV imports (one clean, one with rejected rows for testing /imports)
  const importRes = await client.query(
    `INSERT INTO transaction_import (
       account_id, original_file_name, content_type, file_size_bytes,
       source_object_key, rejected_object_key, status,
       total_rows, processed_rows, successful_rows, skipped_rows, failed_rows,
       started_at, completed_at
     ) VALUES (
       $1, 'hdfc-december-statement.csv', 'text/csv', 2480,
       $2, $3, 'COMPLETED',
       8, 8, 7, 1, 0,
       CURRENT_TIMESTAMP - INTERVAL '2 hours', CURRENT_TIMESTAMP - INTERVAL '1 hour 58 minutes'
     )
     RETURNING id`,
    [
      accountIds.checking,
      `imports/seed/${userId}/hdfc-december-statement-${Date.now()}.csv`,
      `imports/seed/${userId}/hdfc-december-statement-rejected-${Date.now()}.csv`,
    ],
  )
  const sampleImportId = Number(importRes.rows[0].id)

  await client.query(
    `INSERT INTO transaction_import (
       account_id, original_file_name, content_type, file_size_bytes,
       source_object_key, status,
       total_rows, processed_rows, successful_rows, skipped_rows, failed_rows,
       started_at, completed_at
     ) VALUES (
       $1, 'sbi-november-reconcile.csv', 'text/csv', 1640,
       $2, 'COMPLETED',
       12, 12, 12, 0, 0,
       CURRENT_TIMESTAMP - INTERVAL '25 days', CURRENT_TIMESTAMP - INTERVAL '25 days'
     )`,
    [
      accountIds.savings,
      `imports/seed/${userId}/sbi-november-reconcile-${Date.now()}.csv`,
    ],
  )

  await client.query(
    `INSERT INTO transaction_import_rejected_row_staging (
       import_id, row_number, raw_record, failure_reason
     ) VALUES ($1, 5, $2, $3)`,
    [
      sampleImportId,
      '2026-12-09,EXPENSE,-240.00,Unknown POS,Invalid negative expense amount',
      'Amount must be greater than 0.00',
    ],
  )

  // 6. Seed 6 months of transactions up to current month
  const months = getTrailingMonths(6)
  const currentMonth = months[months.length - 1]

  const insertedCurrentMonthTxIds = {}

  async function addTx({
    accountKey,
    categoryName,
    type,
    amount,
    merchant,
    description,
    date,
    status = 'PROCESSED',
    source = 'MANUAL',
    importId = null,
    importRowNumber = null,
  }) {
    const res = await client.query(
      `INSERT INTO financial_transaction (
         account_id, category_id, transaction_type, amount, merchant, description,
         transaction_date, processing_status, source, manual_category_override,
         import_id, import_row_number
       ) VALUES ($1, $2, $3, $4, $5, $6, $7::date, $8, $9, FALSE, $10, $11)
       RETURNING id`,
      [
        accountIds[accountKey],
        categoryName ? catId(categoryName) : null,
        type,
        amount,
        merchant,
        description,
        date,
        status,
        source,
        importId,
        importRowNumber,
      ],
    )
    balanceDelta[accountKey] += type === 'INCOME' ? amount : -amount
    return Number(res.rows[0].id)
  }

  // Historical 5 months (m-5 .. m-1)
  const historicalTemplates = [
    {
      salary: 185000,
      bonus: 12500,
      rent: 42000,
      groceries: 11200,
      fuel: 4200,
      dining: 6400,
      utilities: 3950,
      entertainment: 1499,
      health: 2200,
    },
    {
      salary: 185000,
      bonus: 0,
      rent: 42000,
      groceries: 12850,
      fuel: 4900,
      dining: 7850,
      utilities: 4300,
      entertainment: 2299,
      health: 1650,
    },
    {
      salary: 185000,
      bonus: 18000,
      rent: 42000,
      groceries: 10940,
      fuel: 3850,
      dining: 5900,
      utilities: 3780,
      entertainment: 1499,
      health: 3400,
    },
    {
      salary: 192000,
      bonus: 8500,
      rent: 42000,
      groceries: 13600,
      fuel: 5100,
      dining: 8950,
      utilities: 4620,
      entertainment: 2890,
      health: 1200,
    },
    {
      salary: 192000,
      bonus: 14200,
      rent: 42000,
      groceries: 11850,
      fuel: 4550,
      dining: 7450,
      utilities: 4050,
      entertainment: 1698,
      health: 2750,
    },
  ]

  for (let i = 0; i < months.length - 1; i += 1) {
    const ym = months[i]
    const tpl = historicalTemplates[i]
    await addTx({
      accountKey: 'checking',
      categoryName: 'Income',
      type: 'INCOME',
      amount: tpl.salary,
      merchant: 'Direct Deposit',
      description: 'Monthly institutional salary credit',
      date: `${ym}-01`,
    })
    if (tpl.bonus > 0) {
      await addTx({
        accountKey: 'savings',
        categoryName: 'Income',
        type: 'INCOME',
        amount: tpl.bonus,
        merchant: 'Portfolio Dividend',
        description: 'Quarterly equity dividend credit',
        date: `${ym}-14`,
      })
    }
    await addTx({
      accountKey: 'checking',
      categoryName: 'Housing',
      type: 'EXPENSE',
      amount: tpl.rent,
      merchant: 'Prestige Residency',
      description: 'Monthly apartment lease',
      date: `${ym}-03`,
    })
    await addTx({
      accountKey: 'checking',
      categoryName: 'Groceries',
      type: 'EXPENSE',
      amount: tpl.groceries,
      merchant: 'BigBasket',
      description: 'Monthly household groceries',
      date: `${ym}-08`,
    })
    await addTx({
      accountKey: 'credit',
      categoryName: 'Transportation',
      type: 'EXPENSE',
      amount: tpl.fuel,
      merchant: 'Shell',
      description: 'Fuel and urban transit',
      date: `${ym}-11`,
    })
    await addTx({
      accountKey: 'credit',
      categoryName: 'Restaurants',
      type: 'EXPENSE',
      amount: tpl.dining,
      merchant: 'Swiggy',
      description: 'Dining and coffee',
      date: `${ym}-16`,
    })
    await addTx({
      accountKey: 'checking',
      categoryName: 'Utilities',
      type: 'EXPENSE',
      amount: tpl.utilities,
      merchant: 'BESCOM',
      description: 'Power and fiber broadband',
      date: `${ym}-19`,
    })
    await addTx({
      accountKey: 'credit',
      categoryName: 'Entertainment',
      type: 'EXPENSE',
      amount: tpl.entertainment,
      merchant: 'Netflix',
      description: 'Streaming & media subscriptions',
      date: `${ym}-22`,
    })
    await addTx({
      accountKey: 'cash',
      categoryName: 'Healthcare',
      type: 'EXPENSE',
      amount: tpl.health,
      merchant: 'Apollo Pharmacy',
      description: 'Wellness & prescriptions',
      date: `${ym}-25`,
    })
    await addTx({
      accountKey: 'credit',
      categoryName: 'Other',
      type: 'EXPENSE',
      amount: 1450 + i * 320,
      merchant: 'Amazon Cloud Services',
      description: 'Cloud infrastructure & storage',
      date: `${ym}-27`,
    })
  }

  // Current month detailed transactions (matching CSV import + manual entries)
  await addTx({
    accountKey: 'checking',
    categoryName: 'Income',
    type: 'INCOME',
    amount: 192000.0,
    merchant: 'Direct Deposit',
    description: 'December payroll salary',
    date: `${currentMonth}-01`,
    source: 'IMPORT',
    importId: sampleImportId,
    importRowNumber: 2,
  })
  await addTx({
    accountKey: 'checking',
    categoryName: 'Income',
    type: 'INCOME',
    amount: 34500.0,
    merchant: 'Freelance Advisory',
    description: 'Architecture & technical advisory retainer',
    date: `${currentMonth}-14`,
  })
  await addTx({
    accountKey: 'savings',
    categoryName: 'Income',
    type: 'INCOME',
    amount: 22500.0,
    merchant: 'Treasury Interest',
    description: 'High-yield savings interest payout',
    date: `${currentMonth}-04`,
  })

  const housingTxId = await addTx({
    accountKey: 'checking',
    categoryName: 'Housing',
    type: 'EXPENSE',
    amount: 42000.0,
    merchant: 'Prestige Residency',
    description: 'December apartment rent',
    date: `${currentMonth}-03`,
    source: 'IMPORT',
    importId: sampleImportId,
    importRowNumber: 3,
  })
  insertedCurrentMonthTxIds.housing = housingTxId

  await addTx({
    accountKey: 'checking',
    categoryName: 'Groceries',
    type: 'EXPENSE',
    amount: 7650.0,
    merchant: 'BigBasket',
    description: 'Pantry & fresh produce delivery',
    date: `${currentMonth}-06`,
    source: 'IMPORT',
    importId: sampleImportId,
    importRowNumber: 4,
  })
  await addTx({
    accountKey: 'cash',
    categoryName: 'Groceries',
    type: 'EXPENSE',
    amount: 4800.0,
    merchant: 'Whole Foods',
    description: 'Specialty organic groceries',
    date: `${currentMonth}-11`,
    source: 'IMPORT',
    importId: sampleImportId,
    importRowNumber: 6,
  })
  await addTx({
    accountKey: 'credit',
    categoryName: 'Groceries',
    type: 'EXPENSE',
    amount: 1640.0,
    merchant: 'Blinkit',
    description: '10-minute household essentials',
    date: `${currentMonth}-16`,
  })
  await addTx({
    accountKey: 'checking',
    categoryName: 'Utilities',
    type: 'EXPENSE',
    amount: 2820.0,
    merchant: 'BESCOM',
    description: 'Monthly electricity utility bill',
    date: `${currentMonth}-07`,
    source: 'IMPORT',
    importId: sampleImportId,
    importRowNumber: 7,
  })
  await addTx({
    accountKey: 'checking',
    categoryName: 'Utilities',
    type: 'EXPENSE',
    amount: 1300.0,
    merchant: 'Airtel',
    description: 'Fiber gigabit internet',
    date: `${currentMonth}-10`,
  })
  await addTx({
    accountKey: 'credit',
    categoryName: 'Transportation',
    type: 'EXPENSE',
    amount: 3150.0,
    merchant: 'Shell',
    description: 'Highway fuel refill',
    date: `${currentMonth}-08`,
    source: 'IMPORT',
    importId: sampleImportId,
    importRowNumber: 8,
  })
  await addTx({
    accountKey: 'credit',
    categoryName: 'Transportation',
    type: 'EXPENSE',
    amount: 1700.0,
    merchant: 'Uber',
    description: 'Airport and client transit',
    date: `${currentMonth}-13`,
  })
  await addTx({
    accountKey: 'credit',
    categoryName: 'Restaurants',
    type: 'EXPENSE',
    amount: 4490.0,
    merchant: 'Swiggy',
    description: 'Team lunch & dinner orders',
    date: `${currentMonth}-09`,
  })
  const diningExceededTxId = await addTx({
    accountKey: 'credit',
    categoryName: 'Restaurants',
    type: 'EXPENSE',
    amount: 5150.0,
    merchant: 'Starbucks',
    description: 'Coffee meetings & weekend dining',
    date: `${currentMonth}-15`,
  })
  insertedCurrentMonthTxIds.restaurants = diningExceededTxId

  await addTx({
    accountKey: 'credit',
    categoryName: 'Entertainment',
    type: 'EXPENSE',
    amount: 1698.0,
    merchant: 'Netflix',
    description: 'Netflix & Spotify Duo bundle',
    date: `${currentMonth}-12`,
  })
  await addTx({
    accountKey: 'credit',
    categoryName: 'Entertainment',
    type: 'EXPENSE',
    amount: 920.0,
    merchant: 'AMC Theatres',
    description: 'IMAX movie tickets',
    date: `${currentMonth}-15`,
  })
  await addTx({
    accountKey: 'cash',
    categoryName: 'Healthcare',
    type: 'EXPENSE',
    amount: 2450.0,
    merchant: 'Apollo Pharmacy',
    description: 'Annual health checkup & pharmacy',
    date: `${currentMonth}-14`,
    source: 'IMPORT',
    importId: sampleImportId,
    importRowNumber: 9,
  })
  await addTx({
    accountKey: 'credit',
    categoryName: 'Other',
    type: 'EXPENSE',
    amount: 2650.0,
    merchant: 'Amazon AWS',
    description: 'Personal sandbox hosting & S3 backup',
    date: `${currentMonth}-16`,
  })

  // Queued PENDING entries to showcase async categorization badges
  await addTx({
    accountKey: 'credit',
    categoryName: null,
    type: 'EXPENSE',
    amount: 1950.0,
    merchant: 'IndiGo Airlines',
    description: 'Seat upgrade fee (awaiting categorization)',
    date: `${currentMonth}-17`,
    status: 'PENDING',
  })
  await addTx({
    accountKey: 'cash',
    categoryName: null,
    type: 'EXPENSE',
    amount: 680.0,
    merchant: 'Blue Tokai Coffee',
    description: 'Artisanal espresso roast (pending review)',
    date: `${currentMonth}-18`,
    status: 'PENDING',
  })

  // 7. Reconcile financial_account.current_balance deterministically
  for (const spec of accountSpecs) {
    const finalBalance = Number(
      (spec.openingBalance + balanceDelta[spec.key]).toFixed(2),
    )
    await client.query(
      'UPDATE financial_account SET current_balance = $1 WHERE id = $2',
      [finalBalance, accountIds[spec.key]],
    )
  }

  // 8. Seed Current Month + Prior Month Budgets (ON_TRACK, WARNING, and EXCEEDED states)
  const budgetMonthDate = `${currentMonth}-01`
  const prevMonth = months[months.length - 2]
  const prevMonthDate = `${prevMonth}-01`

  const budgetSpecs = [
    { category: 'Housing', amount: 45000.0, threshold: 80 }, // spent 42000 -> 93.3% WARNING
    { category: 'Restaurants', amount: 9000.0, threshold: 80 }, // spent 9640 -> 107.1% EXCEEDED
    { category: 'Groceries', amount: 18000.0, threshold: 80 }, // spent 14090 -> 78.3% ON_TRACK
    { category: 'Transportation', amount: 8000.0, threshold: 80 }, // spent 4850 -> 60.6% ON_TRACK
    { category: 'Utilities', amount: 6000.0, threshold: 80 }, // spent 4120 -> 68.7% ON_TRACK
    { category: 'Entertainment', amount: 4000.0, threshold: 80 }, // spent 2618 -> 65.5% ON_TRACK
    { category: 'Healthcare', amount: 5000.0, threshold: 80 }, // spent 2450 -> 49.0% ON_TRACK
  ]

  const budgetIds = {}
  for (const spec of budgetSpecs) {
    const res = await client.query(
      `INSERT INTO budget (user_id, category_id, budget_month, amount, warning_threshold_percentage)
       VALUES ($1, $2, $3::date, $4, $5)
       RETURNING id`,
      [userId, catId(spec.category), budgetMonthDate, spec.amount, spec.threshold],
    )
    budgetIds[spec.category] = Number(res.rows[0].id)
  }

  let prevHousingBudgetId = null
  for (const spec of [
    { category: 'Housing', amount: 45000.0, threshold: 80 },
    { category: 'Groceries', amount: 15000.0, threshold: 80 },
    { category: 'Restaurants', amount: 8500.0, threshold: 80 },
  ]) {
    const prevRes = await client.query(
      `INSERT INTO budget (user_id, category_id, budget_month, amount, warning_threshold_percentage)
       VALUES ($1, $2, $3::date, $4, $5)
       RETURNING id`,
      [userId, catId(spec.category), prevMonthDate, spec.amount, spec.threshold],
    )
    if (spec.category === 'Housing') {
      prevHousingBudgetId = Number(prevRes.rows[0].id)
    }
  }

  // 9. Seed Persistent Notifications matching WARNING (Housing), EXCEEDED (Restaurants), and 1 read alert
  await client.query(
    `INSERT INTO notification (
       user_id, budget_id, category_id, transaction_id, budget_month,
       notification_type, budget_amount, spent_amount, currency, message, read_at
     ) VALUES
     (
       $1, $2, $3, $4, $5::date,
       'WARNING', 45000.00, 42000.00, 'INR',
       'Housing spending has reached 93.3% of your monthly budget.',
       NULL
     ),
     (
       $1, $6, $7, $8, $5::date,
       'EXCEEDED', 9000.00, 9640.00, 'INR',
       'Restaurants spending exceeded your monthly limit at ₹9,640.00 of ₹9,000.00.',
       NULL
     ),
     (
       $1, $10, $3, $4, $9::date,
       'WARNING', 45000.00, 42000.00, 'INR',
       'Prior month Housing spending reached 93.3% of your budget threshold.',
       CURRENT_TIMESTAMP - INTERVAL '22 days'
     )`,
    [
      userId,
      budgetIds.Housing,
      catId('Housing'),
      insertedCurrentMonthTxIds.housing,
      budgetMonthDate,
      budgetIds.Restaurants,
      catId('Restaurants'),
      insertedCurrentMonthTxIds.restaurants,
      prevMonthDate,
      prevHousingBudgetId,
    ],
  )

  const countTx = await client.query(
    `SELECT COUNT(*)::text AS total FROM financial_transaction ft
     JOIN financial_account fa ON fa.id = ft.account_id
     WHERE fa.user_id = $1`,
    [userId],
  )

  await client.query('COMMIT')
  console.log(
    `Seeded Neon database for user "${DEMO_USERNAME}" (${DEMO_EMAIL}): 5 accounts, ${countTx.rows[0].total} transactions across 6 months, 10 budgets, 3 alerts (2 unread), and 2 CSV imports.`,
  )
} catch (error) {
  await client.query('ROLLBACK')
  throw error
} finally {
  await client.end()
}
