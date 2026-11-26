import { api } from '@/lib/api'

// Backend: docs/content-reports.md and /admin/content-reports.

export const REPORTS_KEY = ['content-reports'] as const

export const REPORT_STATUSES = ['pending', 'under_review', 'resolved', 'dismissed'] as const
export type ReportStatus = (typeof REPORT_STATUSES)[number]

export const STATUS_LABELS: Record<ReportStatus, string> = {
  pending: 'Chờ xử lý',
  under_review: 'Đang xem',
  resolved: 'Đã xử lý',
  dismissed: 'Bỏ qua',
}

export const REASON_LABELS: Record<string, string> = {
  incorrect_meaning: 'Nghĩa hoặc bản dịch sai',
  incorrect_definition: 'Định nghĩa sai',
  incorrect_example: 'Ví dụ sai hoặc thiếu tự nhiên',
  answer_should_be_accepted: 'Đáp án nên được chấp nhận',
  incorrect_question: 'Câu hỏi hoặc đáp án chưa hợp lý',
  audio_issue: 'Âm thanh hoặc phát âm',
  other: 'Vấn đề khác',
}

export const SOURCE_LABELS: Record<string, string> = {
  learn_card: 'Thẻ học',
  practice_task: 'Bài luyện trong buổi học',
  word_detail: 'Chi tiết từ',
}

/** The moves the backend allows from each status; closing needs a note. */
export const TRANSITIONS: Record<ReportStatus, ReportStatus[]> = {
  pending: ['under_review', 'resolved', 'dismissed'],
  under_review: ['pending', 'resolved', 'dismissed'],
  resolved: ['pending'],
  dismissed: ['pending'],
}
export const isClosing = (status: ReportStatus) => status === 'resolved' || status === 'dismissed'

export interface ReportRow {
  id: string
  source: string
  reason: string
  status: ReportStatus
  /** Learner text: always rendered as text, never as HTML. */
  note: string | null
  explanationLocale: string
  meaningIds: string[]
  targetKey: string
  contentVersion: string | null
  createdAt: string
  lemma: string | null
  /** Distinct learners with an open report on the same content, reason and locale. */
  reporterCount: number
}

export interface MeaningSnapshot {
  wordId?: string
  lemma?: string
  partOfSpeech?: string
  cefrLevel?: string
  meaningText?: string
  definitionText?: string
  pronunciations?: { ipa?: string; audioUrl?: string | null; accentLocale?: string }[]
  examples?: { text?: string; translation?: string }[]
}

export interface CurrentRevision {
  meaningId: string
  publicationId: string
  revision: number
  recalled: boolean
  snapshot: MeaningSnapshot
}

export interface ReportEvent {
  actorId: string
  fromStatus: ReportStatus
  toStatus: ReportStatus
  note: string | null
  createdAt: string
}

export interface ReportDetail extends Omit<ReportRow, 'lemma' | 'reporterCount'> {
  sessionId: string | null
  taskId: string | null
  learnStepId: string | null
  /** What the learner was shown when they reported: a plan learn step or task, or a publication snapshot. */
  originalSnapshot: Record<string, unknown>
  attemptExcerpt: Record<string, unknown> | null
  reviewedBy: string | null
  reviewedAt: string | null
  resolutionNote: string | null
  currentRevisions: CurrentRevision[]
  events: ReportEvent[]
}

export interface ReportFilters {
  status: ReportStatus
  reason: string | null
  source: string | null
  locale: string | null
  sort: 'oldest' | 'most_reported'
}

export const listReports = (filters: ReportFilters, page: number, perPage: number) =>
  api<{ total: number; items: ReportRow[] }>('/admin/content-reports', { query: { ...filters, page, perPage } })

export const getReport = (id: string) => api<ReportDetail>(`/admin/content-reports/${id}`)

export const moveReport = (id: string, status: ReportStatus, note?: string) =>
  api<{ id: string; status: ReportStatus }>(`/admin/content-reports/${id}/status`, { method: 'POST', body: { status, note: note || undefined } })
