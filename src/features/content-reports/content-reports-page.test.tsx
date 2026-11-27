import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { ContentReportDetailPage, ContentReportsPage } from './content-reports-page'

const BASE = 'http://api.test'
const server = setupServer()

const row = {
  id: 'r1', source: 'word_detail', reason: 'incorrect_example', status: 'pending', note: '<b>bad</b>', explanationLocale: 'vi-VN',
  meaningIds: ['m1'], targetKey: 'meaning:m1@p1', contentVersion: 'p1', createdAt: '2026-11-26T03:00:00.000Z', lemma: 'resilient', reporterCount: 3,
}
const snapshot = { wordId: 'w1', lemma: 'resilient', meaningText: 'kiên cường', definitionText: 'able to recover', examples: [{ text: 'She is resilient.', translation: 'Cô ấy kiên cường.' }] }
const detail = (status = 'pending', events: unknown[] = []) => ({
  ...row, status, sessionId: null, taskId: null, learnStepId: null, originalSnapshot: snapshot, attemptExcerpt: null,
  reviewedBy: null, reviewedAt: null, resolutionNote: null, events,
  currentRevisions: [{ meaningId: 'm1', publicationId: 'p2', revision: 2, recalled: false, snapshot: { ...snapshot, meaningText: 'bền bỉ' } }],
})

function renderAt(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/content-reports" element={<ContentReportsPage />} />
          <Route path="/content-reports/:id" element={<ContentReportDetailPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('content reports', () => {
  beforeAll(() => server.listen())
  afterEach(() => server.resetHandlers())
  afterAll(() => server.close())

  it('lists pending reports with their reporter count, and shows notes as text', async () => {
    const queries: string[] = []
    server.use(http.get(`${BASE}/admin/content-reports`, ({ request }) => {
      queries.push(new URL(request.url).search)
      return HttpResponse.json({ total: 1, items: [row] })
    }))
    renderAt('/content-reports')
    expect(await screen.findByRole('link', { name: 'resilient' })).toHaveAttribute('href', '/content-reports/r1')
    expect(screen.getByText('<b>bad</b>')).toBeInTheDocument()
    expect(screen.getByText('3')).toBeInTheDocument()
    expect(queries[0]).toContain('status=pending')
  })

  it('shows the original next to the current revision and resolves with a note', async () => {
    const moves: unknown[] = []
    let current = detail()
    server.use(
      http.get(`${BASE}/admin/content-reports/r1`, () => HttpResponse.json(current)),
      http.post(`${BASE}/admin/content-reports/r1/status`, async ({ request }) => {
        const body = await request.json() as { status: string; note?: string }
        moves.push(body)
        current = detail(body.status, [{ actorId: 'a1', fromStatus: 'pending', toStatus: body.status, note: body.note ?? null, createdAt: row.createdAt }])
        return HttpResponse.json({ id: 'r1', status: body.status })
      }),
    )
    renderAt('/content-reports/r1')
    expect(await screen.findByText('kiên cường')).toBeInTheDocument()
    expect(screen.getByText('bền bỉ')).toBeInTheDocument()
    expect(screen.getByText('Đã khác bản người học thấy')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Đánh dấu đã xử lý' }))
    await userEvent.click(screen.getByRole('button', { name: 'Lưu' }))
    expect(await screen.findByText('Cần ghi chú cách xử lý')).toBeInTheDocument()
    expect(moves).toHaveLength(0)

    await userEvent.type(screen.getByLabelText('Ghi chú xử lý'), 'Sửa ví dụ')
    await userEvent.click(screen.getByRole('button', { name: 'Lưu' }))
    await waitFor(() => expect(moves).toEqual([{ status: 'resolved', note: 'Sửa ví dụ' }]))
    expect(await screen.findByRole('button', { name: 'Mở lại' })).toBeInTheDocument()
  })
})
