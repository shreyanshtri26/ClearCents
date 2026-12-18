import crypto from 'node:crypto'
import type { VercelRequest, VercelResponse } from '@vercel/node'
import Busboy from 'busboy'
import { requireAuthUser } from '../auth.js'
import { getPool, withTransaction } from '../db.js'
import {
  TRANSACTION_TYPES,
  evaluateBudgetThreshold,
  matchCategoryId,
  parseIsoDate,
  parseMoneyAmount,
} from '../domain.js'
import { ApiHttpError, getQueryString, parsePositiveInt, sendJson } from '../http.js'

interface ImportRow {
  id: string
  account_id: string
  account_name: string
  original_file_name: string
  content_type: string
  file_size_bytes: string
  rejected_object_key: string | null
  status: 'QUEUED' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'ABANDONED'
  total_rows: string | null
  processed_rows: string
  successful_rows: string
  skipped_rows: string
  failed_rows: string
  failure_summary: string | null
  version: string
  started_at: Date | null
  completed_at: Date | null
  created_at: Date
  updated_at: Date
}

function toImportDto(row: ImportRow) {
  return {
    id: Number(row.id),
    accountId: Number(row.account_id),
    accountName: row.account_name,
    originalFileName: row.original_file_name,
    contentType: row.content_type,
    fileSizeBytes: Number(row.file_size_bytes),
    status: row.status,
    totalRows: row.total_rows !== null ? Number(row.total_rows) : null,
    processedRows: Number(row.processed_rows),
    successfulRows: Number(row.successful_rows),
    skippedRows: Number(row.skipped_rows),
    failedRows: Number(row.failed_rows),
    failureSummary: row.failure_summary,
    rejectedOutputAvailable: Boolean(row.rejected_object_key),
    version: Number(row.version),
    startedAt: row.started_at ? new Date(row.started_at).toISOString() : null,
    completedAt: row.completed_at
      ? new Date(row.completed_at).toISOString()
      : null,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  }
}

const MAX_CSV_BYTES = 10 * 1024 * 1024

function parseMultipartFile(
  req: VercelRequest,
): Promise<{ fileName: string; mimeType: string; content: Buffer }> {
  return new Promise((resolve, reject) => {
    const contentType = req.headers['content-type']
    if (!contentType || !contentType.includes('multipart/form-data')) {
      reject(new ApiHttpError(400, 'Expected multipart/form-data CSV upload.'))
      return
    }

    let fileData: { fileName: string; mimeType: string; content: Buffer } | null =
      null
    let totalBytes = 0
    const busboy = Busboy({
      headers: req.headers,
      limits: { fileSize: MAX_CSV_BYTES, files: 1 },
    })

    busboy.on('file', (_fieldName, stream, info) => {
      const chunks: Buffer[] = []
      stream.on('data', (chunk: Buffer) => {
        totalBytes += chunk.length
        if (totalBytes > MAX_CSV_BYTES) {
          stream.resume()
          reject(new ApiHttpError(400, 'CSV file exceeds 10 MB maximum limit.'))
          return
        }
        chunks.push(chunk)
      })
      stream.on('end', () => {
        fileData = {
          fileName: info.filename || 'upload.csv',
          mimeType: info.mimeType || 'text/csv',
          content: Buffer.concat(chunks),
        }
      })
    })

    busboy.on('error', (error: Error) => {
      reject(new ApiHttpError(400, `Failed to parse CSV upload: ${error.message}`))
    })

    busboy.on('finish', () => {
      if (!fileData || fileData.content.length === 0) {
        reject(new ApiHttpError(400, 'Uploaded CSV file is missing or empty.'))
        return
      }
      resolve(fileData)
    })

    if (Buffer.isBuffer(req.body)) {
      busboy.end(req.body)
    } else if (typeof req.body === 'string') {
      busboy.end(Buffer.from(req.body))
    } else {
      req.pipe(busboy)
    }
  })
}

function splitCsvFields(line: string): string[] {
  const fields: string[] = []
  let current = ''
  let inQuotes = false

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"'
        i += 1
      } else {
        inQuotes = !inQuotes
      }
    } else if (ch === ',' && !inQuotes) {
      fields.push(current.trim())
      current = ''
    } else {
      current += ch
    }
  }
  fields.push(current.trim())
  return fields
}

function escapeCsvCell(value: string): string {
  const escaped = value.replaceAll('"', '""')
  return `"${escaped}"`
}

export async function handleImportRoutes(
  req: VercelRequest,
  res: VercelResponse,
  segments: string[],
): Promise<boolean> {
  if (segments[0] !== 'imports') return false
  const { userId } = requireAuthUser(req)

  if (segments.length === 1 && req.method === 'POST') {
    const accountId = parsePositiveInt(
      getQueryString(req.query, 'accountId'),
      'accountId',
    )
    const upload = await parseMultipartFile(req)
    if (!upload.fileName.toLowerCase().endsWith('.csv')) {
      throw new ApiHttpError(400, 'Uploaded file must use a .csv extension.')
    }

    const lines = upload.content
      .toString('utf8')
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0)

    if (lines.length === 0) {
      throw new ApiHttpError(400, 'CSV file contains no rows.')
    }

    const firstRowLower = lines[0].toLowerCase()
    const hasHeader =
      firstRowLower.includes('transaction_date') ||
      firstRowLower.includes('transaction_type') ||
      firstRowLower.includes('amount')
    const dataLines = hasHeader ? lines.slice(1) : lines

    const createdImport = await withTransaction(async (client) => {
      const accRes = await client.query<{ status: string }>(
        `SELECT status FROM financial_account
         WHERE id = $1 AND user_id = $2
         FOR UPDATE`,
        [accountId, userId],
      )
      if (!accRes.rows[0]) {
        throw new ApiHttpError(404, 'Financial account not found.')
      }
      if (accRes.rows[0].status !== 'ACTIVE') {
        throw new ApiHttpError(409, 'Cannot import transactions into a closed account.')
      }

      const sourceKey = `imports/vercel/${userId}/${crypto.randomUUID()}.csv`
      const impRes = await client.query<{ id: string }>(
        `INSERT INTO transaction_import (
           account_id, original_file_name, content_type, file_size_bytes,
           source_object_key, status, started_at
         ) VALUES ($1, $2, $3, $4, $5, 'RUNNING', CURRENT_TIMESTAMP)
         RETURNING id`,
        [
          accountId,
          upload.fileName.slice(0, 255),
          upload.mimeType.slice(0, 100),
          upload.content.length,
          sourceKey,
        ],
      )
      const importId = Number(impRes.rows[0].id)

      let successfulRows = 0
      let skippedRows = 0
      let balanceDelta = 0

      for (let idx = 0; idx < dataLines.length; idx += 1) {
        const rawLine = dataLines[idx]
        const rowNumber = idx + 2 // V18 constraint requires row_number >= 2
        try {
          const cols = splitCsvFields(rawLine)
          if (cols.length < 4) {
            throw new Error(
              'Expected at least 4 columns: transaction_date, transaction_type, amount, merchant[, description].',
            )
          }
          const txDate = parseIsoDate(cols[0], 'transaction_date')
          const txType = cols[1].toUpperCase()
          if (!TRANSACTION_TYPES.has(txType)) {
            throw new Error('transaction_type must be INCOME or EXPENSE.')
          }
          const amount = parseMoneyAmount(cols[2], 'amount')
          const merchant = cols[3] ? cols[3].slice(0, 200) : null
          const description = cols[4] ? cols[4].slice(0, 500) : null
          if (!merchant && !description) {
            throw new Error('Merchant or description is required.')
          }

          const categoryId = await matchCategoryId(
            client,
            merchant,
            description,
            txType,
          )
          const txRes = await client.query<{ id: string }>(
            `INSERT INTO financial_transaction (
               account_id, category_id, transaction_type, amount,
               merchant, description, transaction_date,
               processing_status, source, manual_category_override,
               import_id, import_row_number
             ) VALUES ($1, $2, $3, $4, $5, $6, $7::date, 'PROCESSED', 'IMPORT', FALSE, $8, $9)
             RETURNING id`,
            [
              accountId,
              categoryId,
              txType,
              amount,
              merchant,
              description,
              txDate,
              importId,
              rowNumber,
            ],
          )

          balanceDelta += txType === 'INCOME' ? amount : -amount
          successfulRows += 1

          if (txType === 'EXPENSE') {
            await evaluateBudgetThreshold(
              client,
              userId,
              categoryId,
              txDate,
              Number(txRes.rows[0].id),
            )
          }
        } catch (err) {
          skippedRows += 1
          const reason =
            err instanceof Error ? err.message : 'Row validation failed.'
          await client.query(
            `INSERT INTO transaction_import_rejected_row_staging (
               import_id, row_number, raw_record, failure_reason
             ) VALUES ($1, $2, $3, $4)`,
            [importId, rowNumber, rawLine, reason.slice(0, 1000)],
          )
        }
      }

      if (balanceDelta !== 0) {
        await client.query(
          `UPDATE financial_account
           SET current_balance = current_balance + $1,
               version = version + 1,
               updated_at = CURRENT_TIMESTAMP
           WHERE id = $2`,
          [Number(balanceDelta.toFixed(2)), accountId],
        )
      }

      const totalRows = dataLines.length
      const rejectedKey =
        skippedRows > 0 ? `imports/vercel/${userId}/rejected-${importId}.csv` : null

      const { rows } = await client.query<ImportRow>(
        `WITH upd AS (
           UPDATE transaction_import
           SET status = 'COMPLETED',
               total_rows = $1,
               processed_rows = $1,
               successful_rows = $2,
               skipped_rows = $3,
               failed_rows = 0,
               rejected_object_key = $4,
               version = version + 1,
               completed_at = CURRENT_TIMESTAMP,
               updated_at = CURRENT_TIMESTAMP
           WHERE id = $5
           RETURNING *
         )
         SELECT upd.*, fa.account_name
         FROM upd
         JOIN financial_account fa ON fa.id = upd.account_id`,
        [totalRows, successfulRows, skippedRows, rejectedKey, importId],
      )

      return rows[0]
    })

    sendJson(res, 202, toImportDto(createdImport))
    return true
  }

  const importId = parsePositiveInt(segments[1], 'importId')

  if (segments.length === 2 && req.method === 'GET') {
    const { rows } = await getPool().query<ImportRow>(
      `SELECT ti.*, fa.account_name
       FROM transaction_import ti
       JOIN financial_account fa ON fa.id = ti.account_id
       WHERE ti.id = $1 AND fa.user_id = $2`,
      [importId, userId],
    )
    if (!rows[0]) {
      throw new ApiHttpError(404, 'Transaction import not found.')
    }
    sendJson(res, 200, toImportDto(rows[0]))
    return true
  }

  if (
    segments.length === 3 &&
    segments[2] === 'rejected-output' &&
    req.method === 'GET'
  ) {
    const pool = getPool()
    const check = await pool.query<{ id: string }>(
      `SELECT ti.id
       FROM transaction_import ti
       JOIN financial_account fa ON fa.id = ti.account_id
       WHERE ti.id = $1 AND fa.user_id = $2 AND ti.rejected_object_key IS NOT NULL`,
      [importId, userId],
    )
    if (!check.rows[0]) {
      throw new ApiHttpError(404, 'Rejected rows output is not available.')
    }

    const { rows } = await pool.query<{
      row_number: number
      raw_record: string
      failure_reason: string
    }>(
      `SELECT row_number, raw_record, failure_reason
       FROM transaction_import_rejected_row_staging
       WHERE import_id = $1
       ORDER BY row_number ASC`,
      [importId],
    )

    const csvLines = [
      'row_number,raw_record,failure_reason',
      ...rows.map(
        (r) =>
          `${r.row_number},${escapeCsvCell(r.raw_record)},${escapeCsvCell(r.failure_reason)}`,
      ),
    ]
    const body = `${csvLines.join('\n')}\n`

    res.setHeader('Content-Type', 'text/csv; charset=utf-8')
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="transaction-import-${importId}-rejected.csv"`,
    )
    res.status(200).send(body)
    return true
  }

  return false
}
