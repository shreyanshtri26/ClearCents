export interface SpendingBarChartItem {
  id: string | number
  label: string
  amount: number
}

export interface SpendingBarChartProps {
  title: string
  totalFormatted: string
  items: SpendingBarChartItem[]
  emptyMessage: string
  formatAmount: (amount: number) => string
}

function getProgressWidth(value: number, highest: number) {
  if (highest <= 0) {
    return 0
  }

  return Math.min(Math.max((value / highest) * 100, 0), 100)
}

export function SpendingBarChart({
  title,
  totalFormatted,
  items,
  emptyMessage,
  formatAmount,
}: SpendingBarChartProps) {
  const highestAmount = Math.max(
    ...items.map((item) => Number(item.amount)),
    1,
  )

  return (
    <div className="dashboard-breakdown">
      <div className="dashboard-breakdown__heading">
        <div>
          <span>{title}</span>
          <strong>{totalFormatted}</strong>
        </div>
      </div>

      {items.length === 0 ? (
        <p className="dashboard-empty-copy">{emptyMessage}</p>
      ) : (
        <div className="dashboard-breakdown-list" role="list">
          {items.map((item) => {
            const numericAmount = Number(item.amount)
            const widthPercent = getProgressWidth(numericAmount, highestAmount)

            return (
              <div
                className="dashboard-breakdown-item"
                key={item.id}
                role="listitem"
              >
                <div className="dashboard-breakdown-label">
                  <span>{item.label}</span>
                  <strong>{formatAmount(numericAmount)}</strong>
                </div>

                <div
                  aria-label={`${item.label}: ${formatAmount(numericAmount)}`}
                  className="dashboard-breakdown-track"
                >
                  <span style={{ width: `${widthPercent}%` }} />
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
