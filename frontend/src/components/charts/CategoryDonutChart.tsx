import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { formatCurrency } from '../../utils/formatters'

export interface CategorySlice {
  categoryId: number
  categoryName: string
  spentAmount: number
}

export interface CategoryDonutChartProps {
  categories: CategorySlice[]
  totalExpenses: number
  currency: string
}

const SLICE_COLORS = [
  '#BAFF39',
  '#009B4D',
  '#FFCC00',
  '#EF4444',
  '#FAF5E9',
  '#6E6E6E',
]

interface DonutTooltipPayload {
  name?: string
  value?: number
}

interface DonutTooltipProps {
  active?: boolean
  payload?: DonutTooltipPayload[]
  totalExpenses: number
  currency: string
}

function DonutTooltip({
  active,
  payload,
  totalExpenses,
  currency,
}: DonutTooltipProps) {
  if (!active || !payload || payload.length === 0) {
    return null
  }

  const item = payload[0]
  const value = Number(item.value ?? 0)
  const share = totalExpenses > 0 ? (value / totalExpenses) * 100 : 0

  return (
    <div className="rounded-xl border border-[#6E6E6E]/40 bg-[#111113]/95 px-3 py-2 text-xs shadow-2xl backdrop-blur-md">
      <p className="font-semibold text-[#FFFFFF]">{item.name}</p>
      <p className="mt-0.5 tabular-nums text-[#BAFF39]">
        {formatCurrency(value, currency)} ({share.toFixed(1)}%)
      </p>
    </div>
  )
}

export function CategoryDonutChart({
  categories,
  totalExpenses,
  currency,
}: CategoryDonutChartProps) {
  const slices = categories.slice(0, 6).map((item) => ({
    id: item.categoryId,
    name: item.categoryName,
    value: Number(item.spentAmount),
  }))

  if (slices.length === 0) {
    return (
      <p className="dashboard-empty-copy px-5 py-16">
        No processed expenses for this month.
      </p>
    )
  }

  return (
    <div className="p-5">
      <div className="h-[195px] w-full">
        <ResponsiveContainer height="100%" width="100%">
          <PieChart>
            <Pie
              cx="50%"
              cy="50%"
              data={slices}
              dataKey="value"
              innerRadius={56}
              nameKey="name"
              outerRadius={82}
              paddingAngle={3}
              stroke="rgba(15, 23, 42, 0.7)"
              strokeWidth={2}
            >
              {slices.map((slice, index) => (
                <Cell
                  fill={SLICE_COLORS[index % SLICE_COLORS.length]}
                  key={slice.id}
                />
              ))}
            </Pie>
            <Tooltip
              content={
                <DonutTooltip
                  currency={currency}
                  totalExpenses={totalExpenses}
                />
              }
            />
          </PieChart>
        </ResponsiveContainer>
      </div>

      <div className="mt-3 grid gap-2">
        {slices.map((slice, index) => {
          const share =
            totalExpenses > 0 ? (slice.value / totalExpenses) * 100 : 0

          return (
            <div
              className="flex items-center justify-between gap-3 text-xs"
              key={slice.id}
            >
              <span className="inline-flex min-w-0 items-center gap-2 text-[var(--color-text)]">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{
                    backgroundColor:
                      SLICE_COLORS[index % SLICE_COLORS.length],
                  }}
                />
                <span className="truncate">{slice.name}</span>
              </span>

              <span className="shrink-0 font-semibold tabular-nums text-[var(--color-heading)]">
                {share.toFixed(1)}%
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
