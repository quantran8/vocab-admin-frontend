import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { Link } from 'react-router-dom'
import { AppSelect } from '@/components/app-select'
import { PageHeader, Pagination, QueryState } from '@/components/common'
import { DataTable, type Column, type Sort } from '@/components/data-table'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { api } from '@/lib/api'
import { formatDate } from '@/lib/labels'
import type { Page } from '@/lib/types'
import { useDebounced } from '@/lib/use-debounced'
import { useMeta } from '@/lib/use-meta'
import type { WordRow } from './words-api'

const LIMIT = 50

export function WordsPage() {
  const meta = useMeta()
  const [search, setSearch] = useState('')
  const [partOfSpeech, setPartOfSpeech] = useState<string | null>(null)
  const [sort, setSort] = useState<Sort>({ id: 'lemma', desc: false })
  const [offset, setOffset] = useState(0)
  const q = useDebounced(search.trim())
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['words', { q, partOfSpeech, sort, offset }],
    queryFn: () => api<Page<WordRow>>('/admin/words', { query: { q, partOfSpeech, sort: sort.id, order: sort.desc ? 'desc' : 'asc', limit: LIMIT, offset } }),
  })
  const columns = useMemo<Column<WordRow>[]>(() => [
    {
      id: 'lemma',
      header: 'Từ',
      sortable: true,
      cell: (w) => (
        <Link className="font-medium underline-offset-4 hover:underline" to={`/words/${w.id}`}>
          {w.lemma}
          {w.homographKey && <span className="ml-1 font-normal text-muted-foreground">({w.homographKey})</span>}
        </Link>
      ),
    },
    { id: 'pos', header: 'Loại từ', cell: (w) => <div className="flex flex-wrap gap-1">{w.partsOfSpeech.map((p) => <Badge key={p} variant="outline">{p}</Badge>)}</div> },
    { id: 'meanings', header: 'Nghĩa dùng chung', cell: (w) => w.meaningCount },
    { id: 'live', header: 'Đang live', cell: (w) => w.liveMeaningCount },
    { id: 'private', header: 'Nghĩa riêng', cell: (w) => w.privateMeaningCount },
    { id: 'createdAt', header: 'Tạo lúc', sortable: true, cell: (w) => formatDate(w.createdAt) },
  ], [])

  // Newest first is what a first click on the date means.
  const toggleSort = (id: string) => {
    setSort((current) => ({ id, desc: current.id === id ? !current.desc : id === 'createdAt' }))
    setOffset(0)
  }

  return (
    <>
      <PageHeader
        title="Từ vựng"
        description="Quản lý từ, loại từ, nghĩa và bản dịch dùng chung."
        actions={<Link to="/words/new" className={buttonVariants()}><Plus /> Thêm từ</Link>}
      />
      <div className="mb-4 flex flex-wrap gap-2">
        <Input
          className="max-w-sm"
          placeholder="Tìm theo đầu từ…"
          aria-label="Tìm từ"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value)
            setOffset(0)
          }}
        />
        <AppSelect
          className="w-48"
          options={meta.partsOfSpeech.map((value) => ({ value, label: value }))}
          value={partOfSpeech}
          clearLabel="Tất cả loại từ"
          onChange={(value) => {
            setPartOfSpeech(value)
            setOffset(0)
          }}
        />
      </div>
      <QueryState isLoading={isLoading} error={error} onRetry={() => void refetch()} />
      {data && (
        <>
          <DataTable columns={columns} rows={data.items} rowKey={(w) => w.id} rowHref={(w) => `/words/${w.id}`} empty="Không tìm thấy từ nào." sort={sort} onSort={toggleSort} />
          <Pagination total={data.total} limit={LIMIT} offset={offset} onChange={setOffset} />
        </>
      )}
    </>
  )
}
