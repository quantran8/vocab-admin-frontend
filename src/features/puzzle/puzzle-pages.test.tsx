import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { LANGUAGES, orderProblem, releaseStatus, type PuzzleSet } from './puzzle-api'
import { CUT_SIDE, cutPieces } from './puzzle-cut'
import { PuzzleSetPage, PuzzleSetsPage } from './puzzle-pages'

const BASE = 'http://api.test'
const server = setupServer()
const allNames = Object.fromEntries(LANGUAGES.map((l) => [l.code, `Tên ${l.code}`]))
const picture = (n: number, over = {}) => ({ picture: n, pieces: 5, order: [3, 2, 4, 0, 1], imageUrl: `https://cdn.test/${n}.png`, names: allNames, ...over })
const set = (over: Partial<PuzzleSet> = {}): PuzzleSet => ({
  id: '2027', releasedOn: null, inUse: false, learners: 0, pieceCount: 10, pictures: [picture(1), picture(2, { imageUrl: null, names: { vi: 'Cá voi' } })],
  problems: ['picture 2: no image'], ...over,
})

/** jsdom does not decode images: report every one as a square of `side` px. */
async function withImageSize<T>(side: number, run: () => Promise<T>) {
  const original = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src')
  Object.defineProperty(HTMLImageElement.prototype, 'src', {
    configurable: true,
    set(this: HTMLImageElement) {
      Object.defineProperty(this, 'naturalWidth', { value: side })
      Object.defineProperty(this, 'naturalHeight', { value: side })
      setTimeout(() => this.onload?.(new Event('load')))
    },
  })
  try {
    return await run()
  } finally {
    if (original) Object.defineProperty(HTMLImageElement.prototype, 'src', original)
  }
}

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
      sets: [set(), set({ id: '2026', releasedOn: '2026-01-01', inUse: true, learners: 3, problems: [] })],
    })))
    renderAt('/puzzle-sets')
    const draft = (await screen.findByRole('link', { name: '2027' })).closest('tr')!
    expect(draft).toHaveTextContent('Nháp')
    expect(draft).toHaveTextContent('1 mục')
    const released = screen.getByRole('link', { name: '2026' }).closest('tr')!
    expect(released).toHaveTextContent('Đã ra mắt')
    expect(released).toHaveTextContent('3')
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
    const save = within(dialog).getByRole('button', { name: 'Lưu' })
    expect(save).toBeDisabled()
    for (const piece of [4, 3, 2, 1, 0]) await userEvent.click(within(dialog).getByRole('button', { name: `Mảnh ${piece}` }))
    expect(within(dialog).getByRole('button', { name: 'Mảnh 4' })).toHaveAttribute('aria-pressed', 'true')
    // Clicking a chosen piece takes it out again.
    await userEvent.click(within(dialog).getByRole('button', { name: 'Mảnh 2' }))
    expect(save).toBeDisabled()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Mảnh 2' }))
    expect(within(within(dialog).getByRole('list', { name: 'Thứ tự vào khay' })).getAllByRole('listitem')).toHaveLength(5)
    await userEvent.type(within(dialog).getByLabelText('Tiếng Việt'), ' Tàu ngầm ')
    await userEvent.click(save)
    await waitFor(() => expect(saved).toEqual([{ pieces: 5, order: [4, 3, 1, 0, 2], names: { vi: 'Tàu ngầm' } }]))
  })

  it('uploads the image dropped while adding a picture, after saving it', async () => {
    const calls: string[] = []
    let received: File | null = null
    server.use(
      http.get(`${BASE}/admin/puzzle-sets/2027`, () => HttpResponse.json(set())),
      http.put(`${BASE}/admin/puzzle-sets/2027/pictures/3`, () => {
        calls.push('put')
        return HttpResponse.json(set())
      }),
      http.post(`${BASE}/admin/puzzle-sets/2027/pictures/3/image`, async ({ request }) => {
        calls.push('image')
        received = (await request.formData()).get('image') as File
        return HttpResponse.json(set())
      }),
    )
    URL.createObjectURL ??= () => 'blob:test'
    URL.revokeObjectURL ??= () => {}
    renderAt('/puzzle-sets/2027')
    await userEvent.click(await screen.findByRole('button', { name: /Thêm bức/ }))
    const dialog = screen.getByRole('dialog')
    const input = within(dialog).getByLabelText('Ảnh bức 3')
    await withImageSize(1024, async () => {
      await userEvent.upload(input, new File(['png'], 'small.png', { type: 'image/png' }))
      expect(await within(dialog).findByText(/Ảnh này 1024×1024/)).toBeInTheDocument()
    })
    await withImageSize(2048, async () => {
      await userEvent.upload(input, new File(['png'], 'whale.png', { type: 'image/png' }))
      expect(await within(dialog).findByText('Sẽ tải lên: whale.png')).toBeInTheDocument()
    })
    for (const piece of [3, 2, 4, 0, 1]) await userEvent.click(within(dialog).getByRole('button', { name: `Mảnh ${piece}` }))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }))
    await waitFor(() => expect(calls).toEqual(['put', 'image']))
    expect(received).toMatchObject({ type: 'image/png', size: 3 })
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
    expect(within(screen.getByRole('dialog')).getByRole('button', { name: 'Mảnh 3' })).toHaveAttribute('aria-disabled', 'true')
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
    renderAt('/puzzle-sets/2027')
    const file = new File(['png'], 'whale.png', { type: 'image/png' })
    const input = await screen.findByLabelText('Ảnh bức 2')
    await withImageSize(2048, async () => {
      await userEvent.upload(input, file)
      await waitFor(() => expect(received).toMatchObject({ type: 'image/png', size: 3 }))
    })
  })
})

describe('puzzle helpers', () => {
  it('checks the tray order', () => {
    expect(orderProblem([3, 2, 4, 0, 1], 5)).toBeNull()
    expect(orderProblem([0, 1, 2], 5)).not.toBeNull()
    expect(orderProblem([0, 0, 1, 2, 3], 5)).not.toBeNull()
  })

  it('cuts every size into its pieces, numbered left to right, top to bottom', () => {
    for (const count of [5, 8, 10, 15]) {
      const pieces = cutPieces(count)
      expect(pieces.map((p) => p.id)).toEqual([...Array(count).keys()])
      for (const p of pieces) {
        expect(p.d).toMatch(/^M[\d. ]+(C[\d. -]+)+Z$/)
        expect(p.cx).toBeGreaterThan(0)
        expect(p.cy).toBeLessThan(CUT_SIDE)
      }
      const order = pieces.map((p) => [p.cy, p.cx])
      expect(order).toEqual(order.toSorted((a, b) => a[0] - b[0] || a[1] - b[1]))
    }
  })

  it('tells drafts, scheduled and released sets apart in UTC days', () => {
    expect(releaseStatus({ releasedOn: null }, '2027-01-01').key).toBe('draft')
    expect(releaseStatus({ releasedOn: '2027-01-02' }, '2027-01-01').key).toBe('scheduled')
    expect(releaseStatus({ releasedOn: '2027-01-01' }, '2027-01-01').key).toBe('released')
  })
})
