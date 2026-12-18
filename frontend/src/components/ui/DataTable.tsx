import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'

export interface DataTableColumn<T> {
  key: string
  header: string
  align?: 'left' | 'right'
  className?: string
  render: (row: T) => ReactNode
}

export interface DataTablePagination {
  page: number
  totalPages: number
  first: boolean
  last: boolean
  onPageChange: (nextPage: number) => void
}

export interface DataTableProps<T> {
  columns: DataTableColumn<T>[]
  rows: T[]
  rowKey: (row: T) => string | number
  caption?: string
  pagination?: DataTablePagination
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  caption,
  pagination,
}: DataTableProps<T>) {
  return (
    <div className="ui-table-shell">
      <div className="ui-table-scroll">
        <table className="ui-data-table">
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead>
            <tr>
              {columns.map((column) => (
                <th
                  key={column.key}
                  className={column.align === 'right' ? 'ui-table-align-right' : ''}
                  scope="col"
                >
                  {column.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={rowKey(row)}>
                {columns.map((column) => (
                  <td
                    key={column.key}
                    className={[
                      column.align === 'right' ? 'ui-table-align-right' : '',
                      column.className,
                    ]
                      .filter(Boolean)
                      .join(' ')}
                  >
                    {column.render(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {pagination && pagination.totalPages > 1 && (
        <footer className="pagination">
          <p>
            Page {pagination.page + 1} of {pagination.totalPages}
          </p>

          <div className="pagination__actions">
            <button
              aria-label="Previous page"
              className="icon-button pagination__button"
              disabled={pagination.first}
              onClick={() => pagination.onPageChange(pagination.page - 1)}
              type="button"
            >
              <ChevronLeft size={19} />
            </button>

            <button
              aria-label="Next page"
              className="icon-button pagination__button"
              disabled={pagination.last}
              onClick={() => pagination.onPageChange(pagination.page + 1)}
              type="button"
            >
              <ChevronRight size={19} />
            </button>
          </div>
        </footer>
      )}
    </div>
  )
}
