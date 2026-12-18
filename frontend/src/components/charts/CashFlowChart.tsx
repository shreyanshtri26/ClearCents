import { useState } from 'react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { formatCurrency } from '../../utils/formatters'

export interface CashFlowSeriesPoint {
  month: string
  label: string
  income: number
  expenses: number
  netCashFlow: number
}

export interface CashFlowChartProps {
  data: CashFlowSeriesPoint[]
  currency: string
}

interface TooltipPayloadEntry {
  name?: string
  value?: number
  color?: string
}

interface CustomTooltipProps {
  active?: boolean
  payload?: TooltipPayloadEntry[]
  label?: string
  currency: string
}

function CashFlowTooltip({
  active,
  payload,
  label,
  currency,
}: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) {
    return null
  }

  return (
    <div className="rounded-xl border border-[#6E6E6E]/40 bg-[#111113]/95 px-3.5 py-2.5 text-xs shadow-2xl backdrop-blur-md">
      <p className="mb-1.5 font-semibold text-[#FFFFFF]">{label}</p>
      <div className="grid gap-1">
        {payload.map((entry) => (
          <div
            className="flex items-center justify-between gap-4"
            key={entry.name}
          >
            <span className="inline-flex items-center gap-1.5 text-[#FAF5E9]/80">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: entry.color }}
              />
              {entry.name}
            </span>
            <strong className="font-semibold tabular-nums text-[#FFFFFF]">
              {formatCurrency(Number(entry.value ?? 0), currency)}
            </strong>
          </div>
        ))}
      </div>
    </div>
  )
}

export function CashFlowChart({ data, currency }: CashFlowChartProps) {
  const [chartMode, setChartMode] = useState<'bar' | 'area'>('bar')

  return (
    <div className="p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4 text-xs text-[var(--color-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#009B4D]" />
            Income
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#EF4444]" />
            Expenses
          </span>
        </div>

        <div
          aria-label="Chart visualization mode"
          className="inline-flex rounded-lg border border-white/10 bg-[#141416] p-0.5 text-xs"
          role="group"
        >
          <button
            className={`cursor-pointer rounded-md px-2.5 py-1 font-medium transition ${
              chartMode === 'bar'
                ? 'bg-[#BAFF39] text-[#09090B]'
                : 'text-[#6E6E6E] hover:text-white'
            }`}
            onClick={() => setChartMode('bar')}
            type="button"
          >
            Bars
          </button>
          <button
            className={`cursor-pointer rounded-md px-2.5 py-1 font-medium transition ${
              chartMode === 'area'
                ? 'bg-[#BAFF39] text-[#09090B]'
                : 'text-[#6E6E6E] hover:text-white'
            }`}
            onClick={() => setChartMode('area')}
            type="button"
          >
            Area
          </button>
        </div>
      </div>

      <div className="h-[260px] w-full">
        <ResponsiveContainer height="100%" width="100%">
          {chartMode === 'bar' ? (
            <BarChart
              data={data}
              margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
            >
              <CartesianGrid
                stroke="rgba(148, 163, 184, 0.12)"
                strokeDasharray="3 3"
                vertical={false}
              />
              <XAxis
                axisLine={false}
                dataKey="label"
                tick={{ fill: '#94A3B8', fontSize: 12 }}
                tickLine={false}
              />
              <YAxis
                axisLine={false}
                tick={{ fill: '#94A3B8', fontSize: 11 }}
                tickFormatter={(value: number) =>
                  new Intl.NumberFormat(undefined, {
                    notation: 'compact',
                  }).format(value)
                }
                tickLine={false}
                width={52}
              />
              <Tooltip
                content={<CashFlowTooltip currency={currency} />}
                cursor={{ fill: 'rgba(148, 163, 184, 0.07)' }}
              />
              <Bar
                dataKey="income"
                fill="#009B4D"
                name="Income"
                radius={[6, 6, 0, 0]}
              />
              <Bar
                dataKey="expenses"
                fill="#EF4444"
                name="Expenses"
                radius={[6, 6, 0, 0]}
              />
            </BarChart>
          ) : (
            <AreaChart
              data={data}
              margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
            >
              <defs>
                <linearGradient id="incomeArea" x1="0" x2="0" y1="0" y2="1">
                  <stop offset="5%" stopColor="#009B4D" stopOpacity={0.36} />
                  <stop offset="95%" stopColor="#009B4D" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="expenseArea" x1="0" x2="0" y1="0" y2="1">
                  <stop offset="5%" stopColor="#EF4444" stopOpacity={0.32} />
                  <stop offset="95%" stopColor="#EF4444" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid
                stroke="rgba(110, 110, 110, 0.2)"
                strokeDasharray="3 3"
                vertical={false}
              />
              <XAxis
                axisLine={false}
                dataKey="label"
                tick={{ fill: '#6E6E6E', fontSize: 12 }}
                tickLine={false}
              />
              <YAxis
                axisLine={false}
                tick={{ fill: '#6E6E6E', fontSize: 11 }}
                tickFormatter={(value: number) =>
                  new Intl.NumberFormat(undefined, {
                    notation: 'compact',
                  }).format(value)
                }
                tickLine={false}
                width={52}
              />
              <Tooltip content={<CashFlowTooltip currency={currency} />} />
              <Area
                dataKey="income"
                fill="url(#incomeArea)"
                name="Income"
                stroke="#009B4D"
                strokeWidth={2.2}
                type="monotone"
              />
              <Area
                dataKey="expenses"
                fill="url(#expenseArea)"
                name="Expenses"
                stroke="#EF4444"
                strokeWidth={2.2}
                type="monotone"
              />
            </AreaChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  )
}
