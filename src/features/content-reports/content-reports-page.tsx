import { useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { z } from 'zod'
import { AppSelect } from '@/components/app-select'
import { EmptyState, PageHeader, Pagination, QueryState } from '@/components/common'
import { DataTable, type Column } from '@/components/data-table'
import { FormDialog } from '@/components/form-dialog'
import { JsonEditor } from '@/components/json-editor'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { formatDate } from '@/lib/labels'
import { useApiMutation } from '@/lib/query'
import {
  getReport, isClosing, listReports, moveReport, REASON_LABELS, REPORT_STATUSES, REPORTS_KEY, SOURCE_LABELS, STATUS_LABELS, TRANSITIONS,
  type CurrentRevision, type MeaningSnapshot, type ReportDetail, type ReportFilters, type ReportRow, type ReportStatus,
} from './content-reports-api'

const LIMIT = 50
const options = (labels: Record<string, string>) => Object.entries(labels).map(([value, label]) => ({ value, label }))
const SORT_OPTIONS = [{ value: 'oldest', label: 'Cũ nhất trước' }, { value: 'most_reported', label: 'Nhiều người báo nhất' }]

function ReportStatusBadge({ status }: { status: ReportStatus }) {
  const variant = status === 'pending' ? 'default' : status === 'under_review' ? 'secondary' : 'outline'
  return <Badge variant={variant}>{STATUS_LABELS[status]}</Badge>
}

export function ContentReportsPage() {
  const [filters, setFilters] = useState<ReportFilters>({ status: 'pending', reason: null, source: null, locale: null, sort: 'oldest' })
  const [offset, setOffset] = useState(0)
  const update = (patch: Partial<ReportFilters>) => { setFilters((f) => ({ ...f, ...patch })); setOffset(0) }
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: [...REPORTS_KEY, filters, offset],
    queryFn: () => listReports(filters, offset / LIMIT + 1, LIMIT),
  })

  const columns: Column<ReportRow>[] = [
    {
      id: 'lemma',
      header: 'Từ',
      cell: (r) => <Link className="font-medium underline-offset-4 hover:underline" to={`/content-reports/${r.id}`}>{r.lemma ?? 'Không rõ'}</Link>,
    },
    { id: 'reason', header: 'Lý do', cell: (r) => REASON_LABELS[r.reason] ?? r.reason },
    { id: 'source', header: 'Nguồn', cell: (r) => SOURCE_LABELS[r.source] ?? r.source },
    { id: 'locale', header: 'Locale', cell: (r) => r.explanationLocale },
    { id: 'reporters', header: 'Người báo', cell: (r) => r.reporterCount },
    { id: 'note', header: 'Ghi chú', cell: (r) => <span className="line-clamp-2 max-w-xs text-muted-foreground">{r.note ?? '—'}</span> },
    { id: 'createdAt', header: 'Thời gian', cell: (r) => formatDate(r.createdAt) },
  ]

  return (
    <>
      <PageHeader
        title="Báo lỗi nội dung"
        description="Báo cáo của người học về thẻ học, bài luyện và nghĩa trong chi tiết từ. Sửa nội dung qua màn Từ vựng hoặc Bài luyện; báo cáo không tự sửa gì và không chấm lại điểm."
      />
      <Tabs value={filters.status} onValueChange={(value) => update({ status: value as ReportStatus })} className="mb-4">
        <TabsList>
          {REPORT_STATUSES.map((s) => <TabsTrigger key={s} value={s}>{STATUS_LABELS[s]}</TabsTrigger>)}
        </TabsList>
      </Tabs>
      <div className="mb-4 flex flex-wrap gap-2">
        <AppSelect className="w-56" options={options(REASON_LABELS)} value={filters.reason} onChange={(reason) => update({ reason })} placeholder="Lý do" clearLabel="Mọi lý do" />
        <AppSelect className="w-56" options={options(SOURCE_LABELS)} value={filters.source} onChange={(source) => update({ source })} placeholder="Nguồn" clearLabel="Mọi nguồn" />
        <AppSelect className="w-56" options={SORT_OPTIONS} value={filters.sort} onChange={(sort) => update({ sort: (sort ?? 'oldest') as ReportFilters['sort'] })} />
      </div>
      <QueryState isLoading={isLoading} error={error} onRetry={() => void refetch()} />
      {data && (
        <>
          <DataTable columns={columns} rows={data.items} rowKey={(r) => r.id} rowHref={(r) => `/content-reports/${r.id}`} empty="Không có báo cáo nào." />
          <Pagination total={data.total} limit={LIMIT} offset={offset} onChange={setOffset} />
        </>
      )}
    </>
  )
}

export function ContentReportDetailPage() {
  const { id = '' } = useParams()
  const { data, isLoading, error, refetch } = useQuery({ queryKey: [...REPORTS_KEY, 'detail', id], queryFn: () => getReport(id) })
  const lemma = data && snapshotLemma(data)
  return (
    <>
      <PageHeader
        back="/content-reports"
        title={data ? `${lemma ?? 'Báo cáo'} · ${REASON_LABELS[data.reason] ?? data.reason}` : 'Báo cáo'}
        actions={data && <StatusActions report={data} />}
      />
      <QueryState isLoading={isLoading} error={error} onRetry={() => void refetch()} />
      {data && (
        <div className="grid gap-4">
          <SummaryCard report={data} />
          <Card>
            <CardHeader><CardTitle>Bản gốc người học đã thấy</CardTitle></CardHeader>
            <CardContent className="grid gap-3 text-sm">
              <OriginalSnapshot report={data} />
              <details>
                <summary className="cursor-pointer text-muted-foreground">JSON gốc</summary>
                <div className="mt-2"><JsonEditor label="Snapshot" value={JSON.stringify(data.originalSnapshot, null, 2)} readOnly rows={14} /></div>
              </details>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Bản đang dùng hiện tại</CardTitle></CardHeader>
            <CardContent className="grid gap-3 text-sm">
              <p className="text-muted-foreground">Bản này có thể đã được sửa sau khi người học báo. Đừng dùng nó làm bằng chứng cho báo cáo.</p>
              {data.currentRevisions.length === 0 && <EmptyState>Không còn bản publish nào ở locale {data.explanationLocale}.</EmptyState>}
              {data.currentRevisions.map((r) => (
                // A curated item's version is the item, not a publication: nothing to compare.
                <CurrentRevisionView key={r.meaningId} revision={r} reportedVersion={asText(data.originalSnapshot.curatedItemId) ? null : data.contentVersion} />
              ))}
            </CardContent>
          </Card>
          <HistoryCard report={data} />
        </div>
      )}
    </>
  )
}

function SummaryCard({ report }: { report: ReportDetail }) {
  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center gap-2">
        <ReportStatusBadge status={report.status} />
        <Badge variant="outline">{SOURCE_LABELS[report.source] ?? report.source}</Badge>
        <Badge variant="outline">{report.explanationLocale}</Badge>
        <span className="text-sm text-muted-foreground">{formatDate(report.createdAt)}</span>
      </CardHeader>
      <CardContent className="grid gap-3 text-sm">
        <Field label="Ghi chú của người học">
          {/* Learner text: React renders it as text, never as HTML. */}
          <p className="whitespace-pre-wrap break-words">{report.note ?? '—'}</p>
        </Field>
        {report.attemptExcerpt && (
          <Field label="Câu trả lời của người học (chỉ để tham khảo, không phải bằng chứng chấm)">
            <pre className="overflow-x-auto rounded-md bg-muted p-2 font-mono text-xs">{JSON.stringify(report.attemptExcerpt, null, 2)}</pre>
          </Field>
        )}
        {report.resolutionNote && (
          <Field label="Ghi chú xử lý">
            <p className="whitespace-pre-wrap break-words">{report.resolutionNote}</p>
          </Field>
        )}
        <p className="font-mono text-xs text-muted-foreground break-all">{report.targetKey}</p>
      </CardContent>
    </Card>
  )
}

function StatusActions({ report }: { report: ReportDetail }) {
  const move = useApiMutation<{ status: ReportStatus; note?: string }>({
    mutationFn: ({ status, note }) => moveReport(report.id, status, note),
    invalidate: [REPORTS_KEY],
    success: 'Đã cập nhật báo cáo',
  })
  const noteSchema = z.object({ note: z.string().trim().min(1, 'Cần ghi chú cách xử lý').max(2000) })
  return (
    <>
      {TRANSITIONS[report.status].map((to) =>
        isClosing(to) ? (
          <FormDialog
            key={to}
            trigger={<Button variant={to === 'resolved' ? 'default' : 'outline'} size="sm" />}
            triggerLabel={to === 'resolved' ? 'Đánh dấu đã xử lý' : 'Bỏ qua'}
            title={to === 'resolved' ? 'Đánh dấu đã xử lý' : 'Bỏ qua báo cáo'}
            description={to === 'resolved'
              ? 'Ghi lại đã sửa gì. Việc này không chấm lại điểm hay thay đổi tiến độ của người học.'
              : 'Ghi lại vì sao không có lỗi hoặc không đủ căn cứ.'}
            schema={noteSchema}
            fields={[{ name: 'note', label: 'Ghi chú xử lý', type: 'textarea' }]}
            defaultValues={{ note: '' }}
            submitLabel="Lưu"
            onSubmit={({ note }) => move.mutateAsync({ status: to, note })}
          />
        ) : (
          <Button key={to} variant="outline" size="sm" disabled={move.isPending} onClick={() => move.mutate({ status: to })}>
            {to === 'under_review' ? 'Nhận xem' : report.status === 'under_review' ? 'Trả về chờ xử lý' : 'Mở lại'}
          </Button>
        ),
      )}
    </>
  )
}

function HistoryCard({ report }: { report: ReportDetail }) {
  return (
    <Card>
      <CardHeader><CardTitle>Lịch sử xử lý</CardTitle></CardHeader>
      <CardContent className="grid gap-2 text-sm">
        {report.events.length === 0 && <p className="text-muted-foreground">Chưa có thao tác nào.</p>}
        {report.events.map((e, index) => (
          <div key={index} className="rounded-md border p-2">
            <p>
              {STATUS_LABELS[e.fromStatus]} → <span className="font-medium">{STATUS_LABELS[e.toStatus]}</span>
              <span className="text-muted-foreground"> · {formatDate(e.createdAt)} · {e.actorId}</span>
            </p>
            {e.note && <p className="mt-1 whitespace-pre-wrap break-words text-muted-foreground">{e.note}</p>}
          </div>
        ))}
      </CardContent>
    </Card>
  )
}

// MARK: Snapshots

type Json = Record<string, unknown>
const asObject = (value: unknown): Json | null => (value && typeof value === 'object' && !Array.isArray(value) ? value as Json : null)
const asText = (value: unknown) => (typeof value === 'string' && value.length > 0 ? value : null)

function snapshotLemma(report: ReportDetail) {
  const s = report.originalSnapshot
  return asText(s.lemma) ?? asText(asObject(s.clientCard)?.word) ?? asText(report.currentRevisions[0]?.snapshot.lemma)
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p className="mb-1 text-xs font-medium text-muted-foreground uppercase">{label}</p>
      {children}
    </div>
  )
}

function OriginalSnapshot({ report }: { report: ReportDetail }) {
  const snapshot = report.originalSnapshot
  const card = asObject(snapshot.clientCard)
  if (card) {
    return (
      <SenseView
        lemma={asText(card.word)}
        meaning={asText(card.meaning)}
        definition={asText(card.definition)}
        ipa={asText(card.ipa)}
        examples={(Array.isArray(card.examples) ? card.examples : []).map((e) => ({ text: asText(asObject(e)?.text), translation: asText(asObject(e)?.translation) }))}
        wordId={asText(card.wordId)}
      />
    )
  }
  if (asText(snapshot.template)) return <TaskView task={snapshot} />
  return <MeaningView snapshot={snapshot as MeaningSnapshot} />
}

function MeaningView({ snapshot }: { snapshot: MeaningSnapshot }) {
  return (
    <SenseView
      lemma={snapshot.lemma ?? null}
      meaning={snapshot.meaningText ?? null}
      definition={snapshot.definitionText ?? null}
      ipa={snapshot.pronunciations?.[0]?.ipa ?? null}
      audioUrl={snapshot.pronunciations?.[0]?.audioUrl ?? null}
      examples={(snapshot.examples ?? []).map((e) => ({ text: e.text ?? null, translation: e.translation ?? null }))}
      wordId={snapshot.wordId ?? null}
    />
  )
}

function SenseView({ lemma, meaning, definition, ipa, audioUrl, examples, wordId }: {
  lemma: string | null; meaning: string | null; definition: string | null; ipa: string | null; audioUrl?: string | null
  examples: { text: string | null; translation: string | null }[]; wordId: string | null
}) {
  return (
    <div className="grid gap-2">
      <p className="text-base">
        {wordId ? <Link className="font-semibold underline-offset-4 hover:underline" to={`/words/${wordId}`}>{lemma}</Link> : <span className="font-semibold">{lemma}</span>}
        {ipa && <span className="ml-2 text-muted-foreground">{ipa}</span>}
      </p>
      {audioUrl && <audio controls src={audioUrl} className="h-8" />}
      <Field label="Nghĩa"><p>{meaning ?? '—'}</p></Field>
      <Field label="Định nghĩa"><p>{definition ?? '—'}</p></Field>
      {examples.length > 0 && (
        <Field label="Ví dụ">
          <ul className="list-inside list-disc space-y-1">
            {examples.map((e, i) => <li key={i}>{e.text}{e.translation && <span className="block pl-5 text-muted-foreground">{e.translation}</span>}</li>)}
          </ul>
        </Field>
      )}
    </div>
  )
}

function TaskView({ task }: { task: Json }) {
  const payload = asObject(task.clientPayload) ?? {}
  const evaluation = asObject(task.serverEvaluation) ?? {}
  const prompt = asObject(payload.prompt)
  const options = Array.isArray(payload.options) ? payload.options.map((o) => asText(asObject(o)?.text)).filter(Boolean) : []
  const answers = Array.isArray(evaluation.answerTexts) ? evaluation.answerTexts.filter((a): a is string => typeof a === 'string') : []
  const curatedItemId = asText(task.curatedItemId)
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-2">
        <Badge variant="outline">{String(task.template)}</Badge>
        {asText(task.variant) && <Badge variant="outline">{String(task.variant)}</Badge>}
        {curatedItemId
          ? <Link className="text-sm underline-offset-4 hover:underline" to={`/practice-items/${curatedItemId}`}>Bài luyện biên tập</Link>
          : <Badge variant="secondary">Tạo tự động</Badge>}
      </div>
      {asText(prompt?.text) && <Field label="Đề bài"><p>{String(prompt?.text)}</p></Field>}
      {asText(payload.question) && <Field label="Câu hỏi"><p>{String(payload.question)}</p></Field>}
      {options.length > 0 && <Field label="Lựa chọn"><p>{options.join(' · ')}</p></Field>}
      <Field label="Đáp án được chấp nhận"><p>{answers.length > 0 ? answers.join(' · ') : '—'}</p></Field>
    </div>
  )
}

function CurrentRevisionView({ revision, reportedVersion }: { revision: CurrentRevision; reportedVersion: string | null }) {
  const changed = reportedVersion !== null && !reportedVersion.split(',').includes(revision.publicationId)
  return (
    <div className="rounded-md border p-3">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <Badge variant="outline">Revision {revision.revision}</Badge>
        {revision.recalled && <Badge variant="destructive">Đã recall</Badge>}
        {reportedVersion !== null && (changed ? <Badge>Đã khác bản người học thấy</Badge> : <Badge variant="secondary">Cùng bản người học thấy</Badge>)}
      </div>
      <MeaningView snapshot={revision.snapshot} />
    </div>
  )
}
