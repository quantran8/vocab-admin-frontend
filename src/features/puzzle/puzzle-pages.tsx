import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ImageUp, Pencil, Plus, Trash2 } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { z } from 'zod'
import { AppSelect } from '@/components/app-select'
import { EmptyState, PageHeader, QueryState } from '@/components/common'
import { ConfirmAction } from '@/components/confirm-action'
import { DataTable, type Column } from '@/components/data-table'
import { FormDialog } from '@/components/form-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { describeError } from '@/lib/errors'
import { useApiMutation } from '@/lib/query'
import {
  ACCEPTED_IMAGES, createSet, deletePicture, deleteSet, getSet, imageProblem, LANGUAGES, listSets, MIN_IMAGE_PX, orderProblem, PIECE_COUNTS, PUZZLE_SETS_KEY,
  putPicture, releaseSet, releaseStatus, uploadImage, utcToday, type Names, type PuzzlePicture, type PuzzleSet,
} from './puzzle-api'
import { ImageDropzone, TrayOrderPicker } from './puzzle-picture-fields'

const STATUS_VARIANT = { draft: 'outline', scheduled: 'secondary', released: 'default' } as const
/** Sets are named after their year; next year's is the one usually being prepared. */
const NEXT_YEAR = String(new Date().getUTCFullYear() + 1)

function ReleaseBadge({ set }: { set: Pick<PuzzleSet, 'releasedOn'> }) {
  const status = releaseStatus(set)
  return <Badge variant={STATUS_VARIANT[status.key]}>{status.label}</Badge>
}

const namedCount = (names: Names) => LANGUAGES.filter((l) => names[l.code]?.trim()).length

const createSchema = z.object({ id: z.string().trim().regex(/^[a-z0-9-]{1,16}$/, 'Chữ thường, số và "-", tối đa 16 ký tự') })

export function PuzzleSetsPage() {
  const navigate = useNavigate()
  const { data, isLoading, error, refetch } = useQuery({ queryKey: PUZZLE_SETS_KEY, queryFn: listSets })
  const create = useApiMutation<string, PuzzleSet>({ mutationFn: createSet, invalidate: [PUZZLE_SETS_KEY], silent: true })
  const columns: Column<PuzzleSet>[] = [
    { id: 'id', header: 'Bộ', cell: (s) => <Link className="font-medium underline-offset-4 hover:underline" to={`/puzzle-sets/${s.id}`}>{s.id}</Link> },
    { id: 'status', header: 'Trạng thái', cell: (s) => <ReleaseBadge set={s} /> },
    { id: 'pictures', header: 'Số bức', cell: (s) => <span className="tabular-nums">{s.pictures.length}</span> },
    { id: 'pieces', header: 'Tổng mảnh', cell: (s) => <span className="tabular-nums">{s.pieceCount}</span> },
    {
      id: 'problems',
      header: 'Còn thiếu',
      cell: (s) => (s.problems.length === 0 ? <span className="text-muted-foreground">—</span> : <span className="tabular-nums text-destructive">{s.problems.length} mục</span>),
    },
    { id: 'learners', header: 'Số người học', cell: (s) => <span className="tabular-nums">{s.learners}</span> },
  ]
  return (
    <>
      <PageHeader
        title="Bộ tranh"
        description="Mỗi năm một bộ, thường 12 bức. Tạo bản nháp, thêm từng bức với ảnh và tên ở mọi ngôn ngữ, rồi ra mắt. Sau khi ra mắt chỉ sửa được tên và ảnh."
        actions={
          <FormDialog
            trigger={<Button />}
            triggerLabel={<><Plus /> Tạo bộ</>}
            title="Tạo bộ tranh"
            description="Mã bộ thường là năm, ví dụ 2027. Không đổi được sau khi tạo."
            schema={createSchema}
            fields={[{ name: 'id', label: 'Mã bộ' }]}
            defaultValues={{ id: NEXT_YEAR }}
            submitLabel="Tạo"
            onSubmit={async ({ id }) => {
              await create.mutateAsync(id)
              navigate(`/puzzle-sets/${id}`)
            }}
          />
        }
      />
      <QueryState isLoading={isLoading} error={error} onRetry={() => void refetch()} />
      {data && (data.sets.length === 0 ? <EmptyState>Chưa có bộ tranh nào.</EmptyState> : <DataTable columns={columns} rows={data.sets} rowKey={(s) => s.id} />)}
    </>
  )
}

export function PuzzleSetPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const key = [...PUZZLE_SETS_KEY, id]
  const { data: set, isLoading, error, refetch } = useQuery({ queryKey: key, queryFn: () => getSet(id) })
  const [editing, setEditing] = useState<PuzzlePicture | 'new' | null>(null)
  const invalidate = [PUZZLE_SETS_KEY]
  const remove = useApiMutation({ mutationFn: () => deleteSet(id), invalidate, success: 'Đã xoá bộ tranh', onSuccess: () => navigate('/puzzle-sets') })
  const removePicture = useApiMutation<number>({ mutationFn: (picture) => deletePicture(id, picture), invalidate, success: 'Đã xoá bức tranh' })

  if (!set) {
    return (
      <>
        <PageHeader title={`Bộ ${id}`} back="/puzzle-sets" />
        <QueryState isLoading={isLoading} error={error} onRetry={() => void refetch()} />
      </>
    )
  }
  const isReleased = set.releasedOn !== null
  const nextNumber = Math.max(0, ...set.pictures.map((p) => p.picture)) + 1
  return (
    <>
      <PageHeader
        title={<span className="flex items-center gap-3">Bộ {set.id} <ReleaseBadge set={set} /></span>}
        description={`${set.pictures.length} bức · ${set.pieceCount} mảnh${set.learners > 0 ? ` · ${set.learners} người học đang chơi bộ này` : ''}`}
        back="/puzzle-sets"
        actions={
          <>
            {!isReleased && <Button variant="outline" onClick={() => setEditing('new')}><Plus /> Thêm bức</Button>}
            {!isReleased && (
              <ConfirmAction
                label={<><Trash2 /> Xoá bộ</>}
                title={`Xoá bộ ${set.id}?`}
                description="Xoá cả các bức trong bộ. Ảnh đã tải lên R2 vẫn còn đó."
                confirmLabel="Xoá"
                size="default"
                onConfirm={() => remove.mutate()}
              />
            )}
          </>
        }
      />
      <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
        <div className="grid content-start gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {set.pictures.length === 0 && <div className="sm:col-span-2 xl:col-span-3"><EmptyState>Chưa có bức nào. Bấm "Thêm bức" để bắt đầu.</EmptyState></div>}
          {set.pictures.map((p) => (
            <PictureCard
              key={p.picture}
              setId={set.id}
              picture={p}
              isReleased={isReleased}
              onEdit={() => setEditing(p)}
              onDelete={() => removePicture.mutate(p.picture)}
            />
          ))}
        </div>
        <div className="grid content-start gap-4">
          {/* Remounts when the date changes, so the field shows the saved day. */}
          <ReleaseCard key={set.releasedOn ?? 'draft'} set={set} />
          <Card>
            <CardHeader><CardTitle className="text-base">Còn thiếu</CardTitle></CardHeader>
            <CardContent>
              {set.problems.length === 0 ? (
                <p className="text-sm text-muted-foreground">Đủ điều kiện ra mắt.</p>
              ) : (
                <ul className="list-disc space-y-1 pl-4 text-sm text-destructive">{set.problems.map((p) => <li key={p}>{p}</li>)}</ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
      {editing !== null && (
        <PictureDialog
          setId={set.id}
          picture={editing === 'new' ? null : editing}
          number={editing === 'new' ? nextNumber : editing.picture}
          isReleased={isReleased}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  )
}

function ReleaseCard({ set }: { set: PuzzleSet }) {
  const [day, setDay] = useState(set.releasedOn ?? utcToday())
  const release = useApiMutation<string | null>({
    mutationFn: (releasedOn) => releaseSet(set.id, releasedOn),
    invalidate: [PUZZLE_SETS_KEY],
    success: 'Đã lưu ngày ra mắt',
  })
  const locked = set.inUse
  const canRelease = set.problems.length === 0 && !locked && day !== '' && day !== set.releasedOn
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">Ra mắt</CardTitle></CardHeader>
      <CardContent className="grid gap-3 text-sm">
        <div className="grid gap-1.5">
          <Label htmlFor="released-on">Ngày ra mắt (UTC)</Label>
          <Input id="released-on" type="date" value={day} disabled={locked} onChange={(e) => setDay(e.target.value)} />
          <p className="text-xs text-muted-foreground">Chọn ngày tương lai để hẹn ra mắt. Người học thấy bộ từ 0 giờ UTC ngày đó.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button disabled={!canRelease || release.isPending} onClick={() => release.mutate(day)}>
            {set.releasedOn ? 'Đổi ngày' : 'Ra mắt'}
          </Button>
          {set.releasedOn && !locked && (
            <ConfirmAction
              label="Rút về nháp"
              title="Rút bộ về nháp?"
              description="Người học sẽ không thấy bộ này nữa cho tới khi ra mắt lại."
              confirmLabel="Rút về nháp"
              size="default"
              onConfirm={() => release.mutate(null)}
            />
          )}
        </div>
        {locked && <p className="text-xs text-muted-foreground">Người học đã chơi bộ này: không đổi ngày hay rút về nháp được nữa.</p>}
        {!locked && set.problems.length > 0 && <p className="text-xs text-muted-foreground">Bổ sung các mục còn thiếu để ra mắt.</p>}
      </CardContent>
    </Card>
  )
}

function PictureCard({ setId, picture: p, isReleased, onEdit, onDelete }: {
  setId: string; picture: PuzzlePicture; isReleased: boolean; onEdit: () => void; onDelete: () => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const upload = useApiMutation<File>({ mutationFn: (file) => uploadImage(setId, p.picture, file), invalidate: [PUZZLE_SETS_KEY], success: `Đã tải ảnh bức ${p.picture}` })

  async function pick(file: File | undefined) {
    if (!file) return
    const problem = await imageProblem(file)
    if (problem) {
      toast.error('Ảnh chưa đạt', { description: problem })
      return
    }
    upload.mutate(file)
  }

  const named = namedCount(p.names)
  return (
    <Card className="overflow-hidden pt-0">
      <div className="relative aspect-square bg-muted">
        {p.imageUrl ? (
          <img src={p.imageUrl} alt={p.names.vi ?? `Bức ${p.picture}`} className="size-full object-cover" loading="lazy" />
        ) : (
          <span className="absolute inset-0 grid place-items-center text-sm text-muted-foreground">Chưa có ảnh</span>
        )}
        <Badge className="absolute top-2 left-2" variant="secondary">Bức {p.picture}</Badge>
      </div>
      <CardContent className="grid gap-2 text-sm">
        <p className="font-medium">{p.names.vi || <span className="text-muted-foreground">Chưa có tên</span>}</p>
        <p className="text-muted-foreground">{p.pieces} mảnh · thứ tự {p.order.join(', ')}</p>
        <p className={named === LANGUAGES.length ? 'text-muted-foreground' : 'text-destructive'}>Tên: {named}/{LANGUAGES.length} ngôn ngữ</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={onEdit}><Pencil /> Sửa</Button>
          <Button variant="outline" size="sm" disabled={upload.isPending} onClick={() => input.current?.click()}>
            <ImageUp /> {upload.isPending ? 'Đang tải…' : p.imageUrl ? 'Đổi ảnh' : 'Tải ảnh'}
          </Button>
          <input
            ref={input}
            type="file"
            accept={ACCEPTED_IMAGES.join(',')}
            className="hidden"
            aria-label={`Ảnh bức ${p.picture}`}
            onChange={(e) => {
              void pick(e.target.files?.[0])
              e.target.value = ''
            }}
          />
          {!isReleased && (
            <ConfirmAction
              label={<Trash2 />}
              ariaLabel={`Xoá bức ${p.picture}`}
              title={`Xoá bức ${p.picture}?`}
              description="Các bức sau giữ nguyên số. Bộ chỉ ra mắt được khi các bức đánh số liền nhau từ 1."
              confirmLabel="Xoá"
              onConfirm={onDelete}
            />
          )}
        </div>
      </CardContent>
    </Card>
  )
}

/** The picked file with a URL for previews, released when another file replaces it or the dialog closes. */
function useLocalImage() {
  const [local, setLocal] = useState<{ file: File; url: string } | null>(null)
  useEffect(() => {
    if (!local) return
    return () => URL.revokeObjectURL(local.url)
  }, [local])
  const replace = (file: File) => setLocal({ file, url: URL.createObjectURL(file) })
  return [local, replace] as const
}

function PictureDialog({ setId, picture, number, isReleased, onClose }: {
  setId: string; picture: PuzzlePicture | null; number: number; isReleased: boolean; onClose: () => void
}) {
  const [pieces, setPieces] = useState(picture?.pieces ?? PIECE_COUNTS[0])
  const [order, setOrder] = useState<number[]>(picture?.order ?? [])
  const [names, setNames] = useState<Names>(picture?.names ?? {})
  const [local, setLocal] = useLocalImage()
  const file = local?.file ?? null
  const [imageError, setImageError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const imageUrl = local?.url ?? picture?.imageUrl ?? null
  const save = useApiMutation({
    mutationFn: async () => {
      const saved = await putPicture(setId, number, { pieces, order, names: trimNames(names) })
      return file ? uploadImage(setId, number, file) : saved
    },
    invalidate: [PUZZLE_SETS_KEY],
    success: `Đã lưu bức ${number}`,
    silent: true,
    onSuccess: onClose,
  })
  const problem = orderProblem(order, pieces)
  const missing = LANGUAGES.length - namedCount(names)

  async function pick(next: File) {
    const wrong = await imageProblem(next)
    setImageError(wrong)
    if (!wrong) setLocal(next)
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-3xl">
        <form
          className="grid gap-5"
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            if (problem) return
            setFormError(null)
            save.mutate(undefined, {
              onError: (error) => {
                const { title, detail } = describeError(error)
                setFormError(detail ? `${title} ${detail}` : title)
              },
            })
          }}
        >
          <DialogHeader>
            <DialogTitle>{picture ? `Sửa bức ${number}` : `Thêm bức ${number}`}</DialogTitle>
            <DialogDescription>
              {isReleased ? 'Bộ đã ra mắt: chỉ sửa được tên và ảnh.' : `Ảnh vuông JPEG hoặc PNG, ít nhất ${MIN_IMAGE_PX} px, tải lên khi bấm Lưu.`}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-[12rem_1fr]">
            <div className="grid content-start gap-1.5">
              <Label>Ảnh</Label>
              <ImageDropzone previewUrl={imageUrl} label={`Ảnh bức ${number}`} onFile={(f) => void pick(f)} />
              {imageError ? (
                <p role="alert" className="text-xs text-destructive">{imageError}</p>
              ) : file ? (
                <p className="truncate text-xs text-muted-foreground" title={file.name}>Sẽ tải lên: {file.name}</p>
              ) : null}
            </div>
            <div className="grid content-start gap-4">
              <div className="grid max-w-40 gap-1.5">
                <Label htmlFor="pieces">Số mảnh</Label>
                <AppSelect
                  id="pieces"
                  options={PIECE_COUNTS.map((n) => ({ value: String(n), label: `${n} mảnh` }))}
                  value={String(pieces)}
                  disabled={isReleased}
                  onChange={(value) => {
                    const next = Number(value)
                    if (next === pieces) return
                    setPieces(next)
                    setOrder([])
                  }}
                />
              </div>
              <fieldset className="grid gap-1.5">
                <legend className="mb-1.5 text-sm font-medium">
                  Thứ tự vào khay{' '}
                  <span className={problem ? 'font-normal text-destructive' : 'font-normal text-muted-foreground'}>{problem ?? `(đủ ${pieces} mảnh)`}</span>
                </legend>
                <TrayOrderPicker pieces={pieces} order={order} imageUrl={imageUrl} disabled={isReleased} onChange={setOrder} />
              </fieldset>
            </div>
          </div>
          <fieldset className="grid gap-2 sm:grid-cols-2 sm:gap-x-6">
            <legend className="mb-1 text-sm font-medium">
              Tên tranh {missing > 0 && <span className="font-normal text-muted-foreground">(còn thiếu {missing}; cần đủ để ra mắt)</span>}
            </legend>
            {LANGUAGES.map((l) => (
              <div key={l.code} className="grid grid-cols-[8rem_1fr] items-center gap-2">
                <Label htmlFor={`name-${l.code}`} className="text-muted-foreground">{l.label}</Label>
                <Input
                  id={`name-${l.code}`}
                  dir={l.code === 'ar' ? 'rtl' : undefined}
                  maxLength={80}
                  value={names[l.code] ?? ''}
                  onChange={(e) => setNames({ ...names, [l.code]: e.target.value })}
                />
              </div>
            ))}
          </fieldset>
          {formError && <p role="alert" className="text-sm text-destructive">{formError}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Huỷ</Button>
            <Button type="submit" disabled={!!problem || save.isPending}>{save.isPending ? (file ? 'Đang tải ảnh…' : 'Đang lưu…') : 'Lưu'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** Empty names are left out, so a draft can be saved half named. */
function trimNames(names: Names): Names {
  return Object.fromEntries(Object.entries(names).map(([k, v]) => [k, v?.trim()]).filter(([, v]) => v)) as Names
}
