import { api } from '@/lib/api'

export const PUZZLE_SETS_KEY = ['puzzle-sets'] as const
/** The apps ship one cut per size. */
export const PIECE_COUNTS = [5, 8, 10, 15] as const
/** Every picture is named in each language the apps ship in. */
export const LANGUAGES = [
  { code: 'vi', label: 'Tiếng Việt' }, { code: 'en', label: 'English' }, { code: 'hi', label: 'हिन्दी' }, { code: 'es', label: 'Español' },
  { code: 'ja', label: '日本語' }, { code: 'pt', label: 'Português' }, { code: 'ko', label: '한국어' }, { code: 'zh', label: '繁體中文' },
  { code: 'th', label: 'ไทย' }, { code: 'ar', label: 'العربية' }, { code: 'id', label: 'Bahasa Indonesia' },
] as const
export const MIN_IMAGE_PX = 2048

export type Names = Partial<Record<(typeof LANGUAGES)[number]['code'], string>>

export interface PuzzlePicture {
  picture: number
  pieces: number
  /** Pieces in the order they enter the tray, the main subject last. */
  order: number[]
  imageUrl: string | null
  names: Names
}

export interface PuzzleSet {
  id: string
  /** Null: draft. A future day: scheduled (UTC). */
  releasedOn: string | null
  /** A learner has a turn or a piece in it: the release can no longer move. */
  inUse: boolean
  /** Learners with a turn or a piece in the set. */
  learners: number
  pieceCount: number
  pictures: PuzzlePicture[]
  /** What still stops the release; empty when it can be released. */
  problems: string[]
}

export interface PictureBody {
  pieces: number
  order: number[]
  names: Names
}

const base = (id: string) => `/admin/puzzle-sets/${encodeURIComponent(id)}`

export const listSets = () => api<{ sets: PuzzleSet[] }>('/admin/puzzle-sets')
export const getSet = (id: string) => api<PuzzleSet>(base(id))
export const createSet = (id: string) => api<PuzzleSet>('/admin/puzzle-sets', { method: 'POST', body: { id } })
export const deleteSet = (id: string) => api<void>(base(id), { method: 'DELETE' })
export const releaseSet = (id: string, releasedOn: string | null) => api<PuzzleSet>(`${base(id)}/release`, { method: 'PUT', body: { releasedOn } })
export const putPicture = (id: string, picture: number, body: PictureBody) => api<PuzzleSet>(`${base(id)}/pictures/${picture}`, { method: 'PUT', body })
export const deletePicture = (id: string, picture: number) => api<PuzzleSet>(`${base(id)}/pictures/${picture}`, { method: 'DELETE' })

export function uploadImage(id: string, picture: number, file: File) {
  const form = new FormData()
  form.append('image', file, file.name)
  return api<PuzzleSet>(`${base(id)}/pictures/${picture}/image`, { method: 'POST', body: form })
}

/** UTC calendar day, the same day the backend compares `releasedOn` with. */
export const utcToday = () => new Date().toISOString().slice(0, 10)

export function releaseStatus(set: Pick<PuzzleSet, 'releasedOn'>, today = utcToday()) {
  if (!set.releasedOn) return { key: 'draft', label: 'Nháp' } as const
  return set.releasedOn <= today ? { key: 'released', label: 'Đã ra mắt' } as const : { key: 'scheduled', label: `Hẹn ${set.releasedOn}` } as const
}

/** Every piece once, from 0; the message to show otherwise. */
export function orderProblem(order: number[], pieces: number) {
  if (order.length < pieces) return `Mới chọn ${order.length}/${pieces} mảnh.`
  const sorted = order.toSorted((a, b) => a - b)
  return sorted.length === pieces && sorted.every((p, i) => p === i) ? null : `Phải có đủ các mảnh 0–${pieces - 1}, mỗi mảnh một lần.`
}

/** Reads the pixel size, so a wrong file is refused before the upload. */
export function imageDimensions(file: File): Promise<{ width: number; height: number } | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => {
      resolve({ width: image.naturalWidth, height: image.naturalHeight })
      URL.revokeObjectURL(url)
    }
    image.onerror = () => {
      resolve(null)
      URL.revokeObjectURL(url)
    }
    image.src = url
  })
}

export const ACCEPTED_IMAGES = ['image/jpeg', 'image/png']

/** What is wrong with a picture file, or null when the apps can use it. */
export async function imageProblem(file: File): Promise<string | null> {
  const size = ACCEPTED_IMAGES.includes(file.type) ? await imageDimensions(file) : null
  if (size && size.width === size.height && size.width >= MIN_IMAGE_PX) return null
  const got = size ? ` Ảnh này ${size.width}×${size.height}.` : ''
  return `Cần ảnh vuông JPEG hoặc PNG, ít nhất ${MIN_IMAGE_PX} px.${got}`
}
