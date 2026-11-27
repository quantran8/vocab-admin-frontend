import { useMemo, type MouseEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { createColumnHelper, tableFeatures, useTable } from '@tanstack/react-table'
import { cn } from '@/lib/utils'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { EmptyState } from './common'

export interface Column<T> {
  id: string
  header: string
  cell: (row: T) => ReactNode
}

const features = tableFeatures({})

interface DataTableProps<T> {
  columns: Column<T>[]
  rows: T[]
  rowKey: (row: T) => string
  empty?: string
  /** Makes the whole row open this page; links and controls inside the row keep their own click. */
  rowHref?: (row: T) => string
}

const INTERACTIVE = 'a, button, input, select, textarea, label, [role="button"], [role="combobox"], [role="checkbox"]'

export function DataTable<T extends object>({ columns, rows, rowKey, empty = 'Chưa có dữ liệu.', rowHref }: DataTableProps<T>) {
  const navigate = useNavigate()
  const defs = useMemo(() => {
    const helper = createColumnHelper<typeof features, T>()
    return columns.map((column) => helper.display({ id: column.id, header: column.header, cell: ({ row }) => column.cell(row.original) }))
    // Column cells close over callers' state, so they rebuild with each render of the caller.
  }, [columns])
  const table = useTable({ features, columns: defs, data: rows, getRowId: rowKey })

  const openRow = (event: MouseEvent<HTMLTableRowElement>, href: string) => {
    const target = event.target as Element
    // Portaled dialogs bubble through React too, so only clicks rendered inside the row count.
    if (!event.currentTarget.contains(target) || target.closest(INTERACTIVE)) return
    if (window.getSelection()?.toString()) return
    if (event.metaKey || event.ctrlKey) window.open(`${import.meta.env.BASE_URL.replace(/\/$/, '')}${href}`, '_blank')
    else navigate(href)
  }

  if (rows.length === 0) return <EmptyState>{empty}</EmptyState>
  return (
    <div className="overflow-x-auto rounded-lg border">
      <Table>
        <TableHeader>
          {table.getHeaderGroups().map((group) => (
            <TableRow key={group.id}>
              {group.headers.map((header) => (
                <TableHead key={header.id}><table.FlexRender header={header} /></TableHead>
              ))}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {table.getRowModel().rows.map((row) => (
            <TableRow
              key={row.id}
              className={cn(rowHref && 'cursor-pointer')}
              onClick={rowHref ? (event) => openRow(event, rowHref(row.original)) : undefined}
            >
              {row.getAllCells().map((cell) => (
                <TableCell key={cell.id}><table.FlexRender cell={cell} /></TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
