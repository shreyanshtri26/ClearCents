import {
  AlertTriangle,
  CheckCircle2,
  Clock3,
  Download,
  FileSpreadsheet,
  Landmark,
  LoaderCircle,
  RefreshCw,
  Rows3,
  Search,
  UploadCloud,
  XCircle,
} from 'lucide-react'
import {
  useEffect,
  useMemo,
  useState,
  type DragEvent,
  type FormEvent,
} from 'react'
import {
  Button,
  DataTable,
  EmptyState,
  GlassCard,
  StatusBadge,
  type DataTableColumn,
  type StatusTone,
} from '../components/ui'
import { accountApi } from '../services/accountApi'
import { transactionImportApi } from '../services/transactionImportApi'
import type { FinancialAccount } from '../types/account'
import type {
  TransactionImport,
  TransactionImportStatus,
} from '../types/transactionImport'
import { formatApiErrorMessage } from '../utils/formatters'

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024

const TERMINAL_STATUSES = new Set<TransactionImportStatus>([
  'COMPLETED',
  'FAILED',
  'ABANDONED',
])

const STATUS_DETAILS = {
  QUEUED: {
    label: 'QUEUED',
    description: 'Waiting for a worker to begin processing.',
    tone: 'info' as StatusTone,
    Icon: Clock3,
  },
  RUNNING: {
    label: 'PROCESSING',
    description: 'The worker is currently processing this file.',
    tone: 'warning' as StatusTone,
    Icon: LoaderCircle,
  },
  COMPLETED: {
    label: 'COMPLETED',
    description: 'The import finished processing.',
    tone: 'success' as StatusTone,
    Icon: CheckCircle2,
  },
  FAILED: {
    label: 'FAILED',
    description: 'The import stopped because of a processing failure.',
    tone: 'danger' as StatusTone,
    Icon: XCircle,
  },
  ABANDONED: {
    label: 'ABANDONED',
    description: 'The import exhausted its recovery window.',
    tone: 'danger' as StatusTone,
    Icon: AlertTriangle,
  },
} satisfies Record<
  TransactionImportStatus,
  {
    label: string
    description: string
    tone: StatusTone
    Icon: typeof Clock3
  }
>

function formatFileSize(bytes: number) {
  if (bytes < 1024) {
    return `${bytes} B`
  }

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`
  }

  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function formatDateTime(value: string | null) {
  if (!value) {
    return 'Not available'
  }

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}

function count(value: number | null) {
  return value ?? 0
}

function validateCsvFile(file: File | null): string | null {
  if (!file) {
    return 'Select a CSV file to upload.'
  }

  if (!file.name.toLowerCase().endsWith('.csv')) {
    return 'The selected file must use the .csv extension.'
  }

  if (file.size === 0) {
    return 'The selected CSV file is empty.'
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    return 'The CSV file exceeds the 10 MB maximum upload limit.'
  }

  return null
}

function upsertTrackedJob(
  jobs: TransactionImport[],
  nextJob: TransactionImport,
): TransactionImport[] {
  const remaining = jobs.filter((job) => job.id !== nextJob.id)
  return [nextJob, ...remaining]
}

function ImportsPage() {
  const [accounts, setAccounts] = useState<FinancialAccount[]>([])
  const [accountsLoading, setAccountsLoading] = useState(true)
  const [accountsError, setAccountsError] = useState<string | null>(null)

  const [accountId, setAccountId] = useState('')
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [dragActive, setDragActive] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)

  const [lookupId, setLookupId] = useState('')
  const [lookupLoading, setLookupLoading] = useState(false)
  const [lookupError, setLookupError] = useState<string | null>(null)

  const [trackedImport, setTrackedImport] =
    useState<TransactionImport | null>(null)
  const [jobHistory, setJobHistory] = useState<TransactionImport[]>([])
  const [refreshing, setRefreshing] = useState(false)
  const [pollingError, setPollingError] = useState<string | null>(null)
  const [downloadingId, setDownloadingId] = useState<number | null>(null)
  const [downloadError, setDownloadError] = useState<string | null>(null)

  useEffect(() => {
    let active = true

    accountApi
      .getAccounts(0, 100)
      .then((response: { content: FinancialAccount[] }) => {
        if (!active) {
          return
        }

        const activeAccounts = response.content.filter(
          (account: FinancialAccount) => account.status === 'ACTIVE',
        )

        setAccounts(activeAccounts)
        setAccountId((currentAccountId) => {
          if (currentAccountId || activeAccounts.length === 0) {
            return currentAccountId
          }

          return String(activeAccounts[0].id)
        })
        setAccountsError(null)
      })
      .catch((error: unknown) => {
        if (active) {
          setAccountsError(
            formatApiErrorMessage(error, 'Accounts could not be loaded.'),
          )
        }
      })
      .finally(() => {
        if (active) {
          setAccountsLoading(false)
        }
      })

    return () => {
      active = false
    }
  }, [])

  const trackedImportId = trackedImport?.id
  const trackedImportStatus = trackedImport?.status

  useEffect(() => {
    if (
      !trackedImportId ||
      !trackedImportStatus ||
      TERMINAL_STATUSES.has(trackedImportStatus)
    ) {
      return
    }

    let active = true

    const intervalId = window.setInterval(() => {
      transactionImportApi
        .getImport(trackedImportId)
        .then((response: TransactionImport) => {
          if (active) {
            setTrackedImport(response)
            setJobHistory((current) => upsertTrackedJob(current, response))
            setPollingError(null)
          }
        })
        .catch((error: unknown) => {
          if (active) {
            setPollingError(
              formatApiErrorMessage(
                error,
                'Automatic status refresh temporarily failed.',
              ),
            )
          }
        })
    }, 2500)

    return () => {
      active = false
      window.clearInterval(intervalId)
    }
  }, [trackedImportId, trackedImportStatus])

  const progressPercentage = useMemo(() => {
    if (!trackedImport || count(trackedImport.totalRows) === 0) {
      return 0
    }

    return Math.min(
      100,
      Math.round(
        (count(trackedImport.processedRows) / count(trackedImport.totalRows)) *
          100,
      ),
    )
  }, [trackedImport])

  function handlePickedFile(file: File | null) {
    setUploadError(null)

    if (!file) {
      setSelectedFile(null)
      return
    }

    const validationError = validateCsvFile(file)
    if (validationError) {
      setSelectedFile(null)
      setUploadError(validationError)
      return
    }

    setSelectedFile(file)
  }

  function handleDragOver(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault()
    event.stopPropagation()
    setDragActive(true)
  }

  function handleDragLeave(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault()
    event.stopPropagation()
    setDragActive(false)
  }

  function handleDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault()
    event.stopPropagation()
    setDragActive(false)
    handlePickedFile(event.dataTransfer.files?.[0] ?? null)
  }

  async function handleUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setUploadError(null)
    setDownloadError(null)

    if (!accountId) {
      setUploadError('Select an account for this import.')
      return
    }

    const validationError = validateCsvFile(selectedFile)
    if (validationError || !selectedFile) {
      setUploadError(validationError ?? 'Select a CSV file to upload.')
      return
    }

    setUploading(true)

    try {
      const response = await transactionImportApi.submitImport(
        Number(accountId),
        selectedFile,
      )

      setTrackedImport(response)
      setJobHistory((current) => upsertTrackedJob(current, response))
      setLookupId(String(response.id))
      setSelectedFile(null)
      setPollingError(null)
    } catch (error) {
      setUploadError(
        formatApiErrorMessage(error, 'The CSV file could not be submitted.'),
      )
    } finally {
      setUploading(false)
    }
  }

  async function handleLookup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setLookupError(null)
    setDownloadError(null)

    const parsedImportId = Number(lookupId)

    if (!Number.isInteger(parsedImportId) || parsedImportId <= 0) {
      setLookupError('Enter a valid positive import ID.')
      return
    }

    setLookupLoading(true)

    try {
      const response = await transactionImportApi.getImport(parsedImportId)

      setTrackedImport(response)
      setJobHistory((current) => upsertTrackedJob(current, response))
      setPollingError(null)
    } catch (error) {
      setLookupError(
        formatApiErrorMessage(error, 'The requested import could not be loaded.'),
      )
    } finally {
      setLookupLoading(false)
    }
  }

  async function refreshImportById(importId: number) {
    setRefreshing(true)
    setPollingError(null)

    try {
      const response = await transactionImportApi.getImport(importId)

      setTrackedImport(response)
      setJobHistory((current) => upsertTrackedJob(current, response))
    } catch (error) {
      setPollingError(
        formatApiErrorMessage(
          error,
          'The import status could not be refreshed.',
        ),
      )
    } finally {
      setRefreshing(false)
    }
  }

  async function downloadRejectedOutput(importId: number) {
    setDownloadingId(importId)
    setDownloadError(null)

    try {
      const download =
        await transactionImportApi.getRejectedOutput(importId)

      const downloadUrl = URL.createObjectURL(download.blob)
      const anchor = document.createElement('a')

      anchor.href = downloadUrl
      anchor.download = download.fileName
      document.body.append(anchor)
      anchor.click()
      anchor.remove()
      URL.revokeObjectURL(downloadUrl)
    } catch (error) {
      setDownloadError(
        formatApiErrorMessage(
          error,
          'The rejected-row CSV could not be downloaded.',
        ),
      )
    } finally {
      setDownloadingId(null)
    }
  }

  const statusDetails = trackedImport
    ? STATUS_DETAILS[trackedImport.status]
    : null
  const StatusIcon = statusDetails?.Icon

  const trackerColumns: DataTableColumn<TransactionImport>[] = [
    {
      key: 'id',
      header: 'Import ID',
      render: (job) => (
        <strong className="tabular-nums text-[var(--color-heading)]">
          #{job.id}
        </strong>
      ),
    },
    {
      key: 'file',
      header: 'File & Account',
      render: (job) => (
        <div className="min-w-0">
          <strong className="block truncate text-sm text-[var(--color-heading)]">
            {job.originalFileName}
          </strong>
          <span className="text-xs text-[var(--color-muted)]">
            {job.accountName} · {formatFileSize(job.fileSizeBytes)}
          </span>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (job) => {
        const meta = STATUS_DETAILS[job.status]
        return (
          <StatusBadge pulse={job.status === 'RUNNING'} tone={meta.tone}>
            {meta.label}
          </StatusBadge>
        )
      },
    },
    {
      key: 'counts',
      header: 'Rows (Total / Proc / Skip)',
      align: 'right',
      render: (job) => (
        <span className="tabular-nums text-xs text-[var(--color-text)]">
          {count(job.totalRows)} / {count(job.processedRows)} /{' '}
          {count(job.skippedRows)}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (job) => (
        <div className="inline-flex items-center gap-2">
          {job.rejectedOutputAvailable && (
            <Button
              disabled={downloadingId === job.id}
              icon={<Download size={14} />}
              onClick={() => void downloadRejectedOutput(job.id)}
              variant="secondary"
            >
              Rejected CSV
            </Button>
          )}
          <Button
            icon={<RefreshCw size={14} />}
            onClick={() => void refreshImportById(job.id)}
            variant="secondary"
          >
            Inspect
          </Button>
        </div>
      ),
    },
  ]

  return (
    <div className="imports-page">
      <header className="page-heading">
        <div>
          <p className="eyebrow">Batch processing</p>
          <h1>CSV imports</h1>
          <p className="page-heading__description">
            Upload transaction CSV files to S3 and monitor restartable Spring
            Batch worker jobs.
          </p>
        </div>
      </header>

      <section className="imports-layout">
        <article className="content-card import-upload-card">
          <div className="content-card__header">
            <div>
              <h2>Drag &amp; drop CSV upload</h2>
              <p>Select an active account and drop a .csv file up to 10 MB.</p>
            </div>

            <span className="import-card-icon">
              <UploadCloud size={21} />
            </span>
          </div>

          <form className="import-form" onSubmit={handleUpload}>
            {accountsError && (
              <div className="form-message form-message--error">
                {accountsError}
              </div>
            )}

            {uploadError && (
              <div className="form-message form-message--error">
                {uploadError}
              </div>
            )}

            <label className="form-field">
              Account
              <span className="form-control">
                <Landmark size={18} />

                <select
                  disabled={accountsLoading || accounts.length === 0}
                  onChange={(event) => setAccountId(event.target.value)}
                  value={accountId}
                >
                  {accountsLoading && (
                    <option value="">Loading accounts...</option>
                  )}

                  {!accountsLoading && accounts.length === 0 && (
                    <option value="">No active accounts available</option>
                  )}

                  {accounts.map((account) => (
                    <option key={account.id} value={account.id}>
                      {account.name} · {account.currency}
                    </option>
                  ))}
                </select>
              </span>
            </label>

            <label
              className={`import-file-picker ${
                dragActive ? 'border-emerald-400 bg-emerald-500/10' : ''
              }`}
              onDragLeave={handleDragLeave}
              onDragOver={handleDragOver}
              onDrop={handleDrop}
            >
              <input
                accept=".csv,text/csv"
                onChange={(event) =>
                  handlePickedFile(event.target.files?.[0] ?? null)
                }
                type="file"
              />

              <span className="import-file-picker__icon">
                <FileSpreadsheet size={25} />
              </span>

              <span className="import-file-picker__copy">
                <strong>
                  {selectedFile
                    ? selectedFile.name
                    : dragActive
                      ? 'Drop your CSV file here'
                      : 'Drag and drop a CSV file, or click to browse'}
                </strong>

                <small>
                  {selectedFile
                    ? `${formatFileSize(selectedFile.size)} · Ready to upload`
                    : 'Supports .csv files up to 10 MB'}
                </small>
              </span>
            </label>

            <Button
              className="import-submit"
              disabled={uploading || accountsLoading || accounts.length === 0}
              icon={
                uploading ? (
                  <LoaderCircle className="import-icon--spinning" size={18} />
                ) : (
                  <UploadCloud size={18} />
                )
              }
              type="submit"
              variant="primary"
            >
              {uploading ? 'Submitting import...' : 'Submit import'}
            </Button>
          </form>
        </article>

        <div className="imports-side-column">
          <article className="content-card import-lookup-card">
            <div className="content-card__header">
              <div>
                <h2>Track an import</h2>
                <p>Retrieve an existing import using its ID.</p>
              </div>

              <span className="import-card-icon">
                <Search size={20} />
              </span>
            </div>

            <form className="import-lookup-form" onSubmit={handleLookup}>
              {lookupError && (
                <div className="form-message form-message--error">
                  {lookupError}
                </div>
              )}

              <label className="form-field">
                Import ID
                <span className="form-control">
                  <Rows3 size={18} />

                  <input
                    min="1"
                    onChange={(event) => setLookupId(event.target.value)}
                    placeholder="For example, 42"
                    step="1"
                    type="number"
                    value={lookupId}
                  />
                </span>
              </label>

              <Button
                disabled={lookupLoading}
                icon={
                  lookupLoading ? (
                    <LoaderCircle className="import-icon--spinning" size={17} />
                  ) : (
                    <Search size={17} />
                  )
                }
                type="submit"
                variant="secondary"
              >
                {lookupLoading ? 'Loading...' : 'Find import'}
              </Button>
            </form>
          </article>

          <article className="content-card import-format-card">
            <div className="import-format-card__heading">
              <FileSpreadsheet size={20} />

              <div>
                <h2>Required CSV format</h2>
                <p>The header must match exactly.</p>
              </div>
            </div>

            <code className="import-format-card__code">
              transaction_date,transaction_type,amount,merchant,description
            </code>

            <p className="import-format-card__example">
              Example: 2026-08-20,EXPENSE,24.95,Coffee Shop,Morning coffee
            </p>
          </article>
        </div>
      </section>

      <GlassCard
        className="import-status-card mb-5"
        subtitle="Real-time lifecycle state, chunk progress, and rejected-row artifact recovery."
        title="Active import job"
      >
        {!trackedImport || !statusDetails || !StatusIcon ? (
          <EmptyState
            className="import-empty-state"
            description="Submit a CSV or enter an import ID to monitor its status."
            icon={<Rows3 size={27} />}
            title="No import selected"
          />
        ) : (
          <>
            <div className="import-status-card__header">
              <div className="import-status-card__identity">
                <span
                  className={`import-status-icon import-status-icon--${trackedImport.status.toLowerCase()}`}
                >
                  <StatusIcon
                    className={
                      trackedImport.status === 'RUNNING'
                        ? 'import-icon--spinning'
                        : undefined
                    }
                    size={22}
                  />
                </span>

                <div>
                  <div className="import-status-card__title">
                    <h2>{trackedImport.originalFileName}</h2>

                    <StatusBadge
                      pulse={trackedImport.status === 'RUNNING'}
                      tone={statusDetails.tone}
                    >
                      {statusDetails.label}
                    </StatusBadge>
                  </div>

                  <p>
                    Import #{trackedImport.id} · {trackedImport.accountName}
                  </p>
                </div>
              </div>

              <div className="import-status-card__actions">
                {trackedImport.rejectedOutputAvailable && (
                  <Button
                    disabled={downloadingId === trackedImport.id}
                    icon={
                      downloadingId === trackedImport.id ? (
                        <LoaderCircle
                          className="import-icon--spinning"
                          size={17}
                        />
                      ) : (
                        <Download size={17} />
                      )
                    }
                    onClick={() =>
                      void downloadRejectedOutput(trackedImport.id)
                    }
                    variant="secondary"
                  >
                    {downloadingId === trackedImport.id
                      ? 'Downloading...'
                      : 'Rejected CSV'}
                  </Button>
                )}

                <Button
                  disabled={refreshing}
                  icon={
                    <RefreshCw
                      className={
                        refreshing ? 'import-icon--spinning' : undefined
                      }
                      size={17}
                    />
                  }
                  onClick={() => void refreshImportById(trackedImport.id)}
                  variant="secondary"
                >
                  Refresh
                </Button>
              </div>
            </div>

            <div className="import-status-summary tabular-nums">
              <div>
                <strong>{count(trackedImport.totalRows)}</strong>
                <span>Total rows</span>
              </div>

              <div>
                <strong>{count(trackedImport.processedRows)}</strong>
                <span>Processed</span>
              </div>

              <div>
                <strong>{count(trackedImport.successfulRows)}</strong>
                <span>Successful</span>
              </div>

              <div>
                <strong>{count(trackedImport.skippedRows)}</strong>
                <span>Skipped</span>
              </div>

              <div>
                <strong>{count(trackedImport.failedRows)}</strong>
                <span>Failed</span>
              </div>
            </div>

            <div className="import-progress-section">
              <div className="import-progress-section__heading">
                <div>
                  <strong>{statusDetails.description}</strong>

                  {!TERMINAL_STATUSES.has(trackedImport.status) && (
                    <span> Status refreshes automatically.</span>
                  )}
                </div>

                {count(trackedImport.totalRows) > 0 && (
                  <strong className="tabular-nums">{progressPercentage}%</strong>
                )}
              </div>

              <div
                className={`import-progress-track ${
                  trackedImport.status === 'RUNNING' &&
                  count(trackedImport.totalRows) === 0
                    ? 'import-progress-track--indeterminate'
                    : ''
                }`}
              >
                <span
                  style={{
                    width:
                      count(trackedImport.totalRows) > 0
                        ? `${progressPercentage}%`
                        : trackedImport.status === 'COMPLETED'
                          ? '100%'
                          : '0%',
                  }}
                />
              </div>
            </div>

            {(pollingError || downloadError) && (
              <div className="import-inline-message import-inline-message--error">
                <AlertTriangle size={17} />
                <span>{pollingError || downloadError}</span>
              </div>
            )}

            {trackedImport.failureSummary && (
              <div className="import-failure-summary">
                <AlertTriangle size={19} />

                <div>
                  <strong>Failure details</strong>
                  <p>{trackedImport.failureSummary}</p>
                </div>
              </div>
            )}

            <div className="import-metadata-grid">
              <div>
                <span>Account</span>
                <strong>{trackedImport.accountName}</strong>
              </div>

              <div>
                <span>File size</span>
                <strong>{formatFileSize(trackedImport.fileSizeBytes)}</strong>
              </div>

              <div>
                <span>Submitted</span>
                <strong>{formatDateTime(trackedImport.createdAt)}</strong>
              </div>

              <div>
                <span>Started</span>
                <strong>{formatDateTime(trackedImport.startedAt)}</strong>
              </div>

              <div>
                <span>Completed</span>
                <strong>{formatDateTime(trackedImport.completedAt)}</strong>
              </div>

              <div>
                <span>Rejected output</span>
                <strong>
                  {trackedImport.rejectedOutputAvailable
                    ? 'Available'
                    : 'Not available'}
                </strong>
              </div>
            </div>
          </>
        )}
      </GlassCard>

      {jobHistory.length > 0 && (
        <GlassCard
          subtitle="Jobs submitted or looked up during this session."
          title="Import job tracker"
        >
          <DataTable<TransactionImport>
            caption="Import job tracker"
            columns={trackerColumns}
            rowKey={(job) => job.id}
            rows={jobHistory}
          />
        </GlassCard>
      )}
    </div>
  )
}

export default ImportsPage
