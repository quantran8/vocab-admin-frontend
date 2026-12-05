import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { LANGUAGES, orderProblem, parseOrder, releaseStatus, type PuzzleSet } from './puzzle-api'
import { PuzzleSetPage, PuzzleSetsPage } from './puzzle-pages'

const BASE = 'http://api.test'
const server = setupServer()
const allNames = Object.fromEntries(LANGUAGES.map((l) => [l.code, `Tên ${l.code}`]))
const picture = (n: number, over = {}) => ({ picture: n, pieces: 5, order: [3, 2, 4, 0, 1], imageUrl: `https://cdn.test/${n}.png`, names: allNames, ...over })
const set = (over: Partial<PuzzleSet> = {}): PuzzleSet => ({
  id: '2027', releasedOn: null, inUse: false, pieceCount: 10, pictures: [picture(1), picture(2, { imageUrl: null, names: { vi: 'Cá voi' } })],
  problems: ['picture 2: no image'], ...over,
})

function renderAt(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/puzzle-sets" element={<PuzzleSetsPage />} />
          <Route path="/puzzle-sets/:id" element={<PuzzleSetPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('puzzle sets', () => {
  beforeAll(() => server.listen())
  afterEach(() => server.resetHandlers())
  afterAll(() => server.close())

  it('lists sets with their status and what is missing', async () => {
    server.use(http.get(`${BASE}/admin/puzzle-sets`, () => HttpResponse.json({
      sets: [set(), set({ id: '2026', releasedOn: '2026-01-01', inUse: true, problems: [] })],
    })))
    renderAt('/puzzle-sets')
    const draft = (await screen.findByRole('link', { name: '2027' })).closest('tr')!
    expect(draft).toHaveTextContent('Nháp')
    expect(draft).toHaveTextContent('1 mục')
    expect(screen.getByRole('link', { name: '2026' }).closest('tr')).toHaveTextContent('Đã ra mắt')
  })

  it('creates a set and opens it', async () => {
    const created: unknown[] = []
    server.use(
      http.get(`${BASE}/admin/puzzle-sets`, () => HttpResponse.json({ sets: [] })),
      http.post(`${BASE}/admin/puzzle-sets`, async ({ request }) => {
        created.push(await request.json())
        return HttpResponse.json(set({ id: '2030', pictures: [], problems: ['no picture'] }), { status: 201 })
      }),
      http.get(`${BASE}/admin/puzzle-sets/2030`, () => HttpResponse.json(set({ id: '2030', pictures: [], problems: ['no picture'] }))),
    )
    renderAt('/puzzle-sets')
    await userEvent.click(await screen.findByRole('button', { name: /Tạo bộ/ }))
    const field = screen.getByLabelText('Mã bộ')
    await userEvent.clear(field)
    await userEvent.type(field, '2030')
    await userEvent.click(screen.getByRole('button', { name: 'Tạo' }))
    expect(await screen.findByText('Chưa có bức nào. Bấm "Thêm bức" để bắt đầu.')).toBeInTheDocument()
    expect(created).toEqual([{ id: '2030' }])
  })

  it('shows pictures and problems, and adds the next picture', async () => {
    const saved: unknown[] = []
    server.use(
      http.get(`${BASE}/admin/puzzle-sets/2027`, () => HttpResponse.json(set())),
      http.put(`${BASE}/admin/puzzle-sets/2027/pictures/3`, async ({ request }) => {
        saved.push(await request.json())
        return HttpResponse.json(set())
      }),
    )
    renderAt('/puzzle-sets/2027')
    expect(await screen.findByText('picture 2: no image')).toBeInTheDocument()
    expect(screen.getByText('Chưa có ảnh')).toBeInTheDocument()
    expect(screen.getByText(`Tên: 1/${LANGUAGES.length} ngôn ngữ`)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ra mắt' })).toBeDisabled()

    await userEvent.click(screen.getByRole('button', { name: /Thêm bức/ }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText('Thêm bức 3')).toBeInTheDocument()
    const order = within(dialog).getByLabelText('Thứ tự vào khay')
    await userEvent.clear(order)
    await userEvent.type(order, '1, 1, 2, 3, 4')
    expect(within(dialog).getByRole('button', { name: 'Lưu' })).toBeDisabled()
    await userEvent.clear(order)
    await userEvent.type(order, '4 3 2 1 0')
    await userEvent.type(within(dialog).getByLabelText('Tiếng Việt'), ' Tàu ngầm ')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }))
    await waitFor(() => expect(saved).toEqual([{ pieces: 5, order: [4, 3, 2, 1, 0], names: { vi: 'Tàu ngầm' } }]))
  })

  it('releases a complete set and locks it once learners play it', async () => {
    let current = set({ pictures: [picture(1)], problems: [], pieceCount: 5 })
    const released: unknown[] = []
    server.use(
      http.get(`${BASE}/admin/puzzle-sets/2027`, () => HttpResponse.json(current)),
      http.put(`${BASE}/admin/puzzle-sets/2027/release`, async ({ request }) => {
        const body = (await request.json()) as { releasedOn: string }
        released.push(body)
        current = { ...current, releasedOn: body.releasedOn, inUse: true }
        return HttpResponse.json(current)
      }),
    )
    renderAt('/puzzle-sets/2027')
    const day = await screen.findByLabelText('Ngày ra mắt (UTC)')
    await userEvent.clear(day)
    await userEvent.type(day, '2027-01-01')
    await userEvent.click(screen.getByRole('button', { name: 'Ra mắt' }))
    await waitFor(() => expect(released).toEqual([{ releasedOn: '2027-01-01' }]))
    expect(await screen.findByText(/không đổi ngày hay rút về nháp được nữa/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Thêm bức/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Xoá bức 1' })).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /Sửa/ }))
    expect(within(screen.getByRole('dialog')).getByLabelText('Thứ tự vào khay')).toBeDisabled()
  })

  it('uploads an image as multipart', async () => {
    let received: File | null = null
    server.use(
      http.get(`${BASE}/admin/puzzle-sets/2027`, () => HttpResponse.json(set())),
      http.post(`${BASE}/admin/puzzle-sets/2027/pictures/2/image`, async ({ request }) => {
        received = (await request.formData()).get('image') as File
        return HttpResponse.json(set())
      }),
    )
    // jsdom does not decode images: report a square 2048 px one.
    const original = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src')
    Object.defineProperty(HTMLImageElement.prototype, 'src', {
      configurable: true,
      set(this: HTMLImageElement) {
        Object.defineProperty(this, 'naturalWidth', { value: 2048 })
        Object.defineProperty(this, 'naturalHeight', { value: 2048 })
        setTimeout(() => this.onload?.(new Event('load')))
      },
    })
    try {
      renderAt('/puzzle-sets/2027')
      const file = new File(['png'], 'whale.png', { type: 'image/png' })
      await userEvent.upload(await screen.findByLabelText('Ảnh bức 2'), file)
      await waitFor(() => expect(received).toMatchObject({ type: 'image/png', size: 3 }))
    } finally {
      if (original) Object.defineProperty(HTMLImageElement.prototype, 'src', original)
    }
  })
})

describe('puzzle helpers', () => {
  it('checks the tray order', () => {
    expect(parseOrder('3, 2,4 0 1')).toEqual([3, 2, 4, 0, 1])
    expect(parseOrder('3, x')).toBeNull()
    expect(orderProblem([3, 2, 4, 0, 1], 5)).toBeNull()
    expect(orderProblem([0, 1, 2], 5)).not.toBeNull()
    expect(orderProblem([0, 0, 1, 2, 3], 5)).not.toBeNull()
  })

  it('tells drafts, scheduled and released sets apart in UTC days', () => {
    expect(releaseStatus({ releasedOn: null }, '2027-01-01').key).toBe('draft')
    expect(releaseStatus({ releasedOn: '2027-01-02' }, '2027-01-01').key).toBe('scheduled')
    expect(releaseStatus({ releasedOn: '2027-01-01' }, '2027-01-01').key).toBe('released')
  })
})
