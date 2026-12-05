import { useId, useRef, useState } from 'react'
import { ImageUp, RotateCcw, Undo2 } from 'lucide-react'
import { cn } from 'cn'
import { Button } from '@/components/ui/button'
import { ACCEPTED_IMAGES } from './puzzle-api'
import { CUT_SIDE, cutPieces } from './puzzle-cut'

/** How many pieces wait in the tray at once (backend rule: the first 3 unplaced in `order`). */
const TRAY_SIZE = 3

/** Click or drop a picture. Shows `previewUrl` when there is one. */
export function ImageDropzone({ previewUrl, label, disabled, onFile }: {
  previewUrl: string | null; label: string; disabled?: boolean; onFile: (file: File) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  return (
    <div
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-disabled={disabled}
      aria-label={previewUrl ? `Đổi ảnh: ${label}` : `Chọn ảnh: ${label}`}
      className={cn(
        'group relative grid aspect-square w-full place-items-center overflow-hidden rounded-lg border-2 border-dashed bg-muted/40 text-center text-sm text-muted-foreground outline-none transition-colors',
        'focus-visible:ring-3 focus-visible:ring-ring/50',
        disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer hover:border-primary/60 hover:bg-muted',
        over && 'border-primary bg-primary/5',
      )}
      onClick={() => !disabled && input.current?.click()}
      onKeyDown={(e) => {
        if (disabled || (e.key !== 'Enter' && e.key !== ' ')) return
        e.preventDefault()
        input.current?.click()
      }}
      onDragOver={(e) => {
        if (disabled) return
        e.preventDefault()
        e.dataTransfer.dropEffect = 'copy'
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        setOver(false)
        const file = e.dataTransfer.files[0]
        if (!disabled && file) onFile(file)
      }}
    >
      {previewUrl && <img src={previewUrl} alt="" className="absolute inset-0 size-full object-cover" />}
      <span className={cn('relative grid justify-items-center gap-1 p-3', previewUrl && 'rounded-md bg-background/85 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100', over && 'opacity-100')}>
        <ImageUp className="size-6" />
        <span className="font-medium text-foreground">{previewUrl ? 'Kéo ảnh khác vào hoặc bấm để đổi' : 'Kéo thả ảnh vào đây'}</span>
        {!previewUrl && <span className="text-xs">hoặc bấm để chọn file</span>}
      </span>
      <input
        ref={input}
        type="file"
        accept={ACCEPTED_IMAGES.join(',')}
        className="hidden"
        aria-label={label}
        disabled={disabled}
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) onFile(file)
          e.target.value = ''
        }}
      />
    </div>
  )
}

/** The picture cut the way the apps cut it; clicking pieces one by one sets the order they enter the tray. */
export function TrayOrderPicker({ pieces, order, imageUrl, disabled, onChange }: {
  pieces: number; order: number[]; imageUrl: string | null; disabled?: boolean; onChange: (order: number[]) => void
}) {
  const uid = useId()
  const cut = cutPieces(pieces)
  const toggle = (piece: number) => {
    if (disabled) return
    onChange(order.includes(piece) ? order.filter((p) => p !== piece) : [...order, piece])
  }
  const badge = CUT_SIDE / 18
  return (
    <div className="grid gap-3 sm:grid-cols-[minmax(0,16rem)_1fr]">
      <svg viewBox={`0 0 ${CUT_SIDE} ${CUT_SIDE}`} className="w-full rounded-lg bg-muted" role="group" aria-label="Các mảnh của tranh">
        {imageUrl && <image href={imageUrl} width={CUT_SIDE} height={CUT_SIDE} preserveAspectRatio="xMidYMid slice" />}
        {cut.map((p) => {
          const position = order.indexOf(p.id)
          const chosen = position >= 0
          return (
            <path
              key={p.id}
              d={p.d}
              role="button"
              tabIndex={disabled ? -1 : 0}
              aria-label={`Mảnh ${p.id}`}
              aria-pressed={chosen}
              aria-disabled={disabled}
              className={cn(
                'stroke-white outline-none transition-[fill] [stroke-width:1.2]',
                chosen ? 'fill-black/55' : imageUrl ? 'fill-transparent' : 'fill-background/60',
                !disabled && 'cursor-pointer hover:fill-white/30 focus-visible:fill-white/30',
                chosen && !disabled && 'hover:fill-black/40',
                !imageUrl && 'stroke-border',
              )}
              onClick={() => toggle(p.id)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' && e.key !== ' ') return
                e.preventDefault()
                toggle(p.id)
              }}
            />
          )
        })}
        {cut.map((p) => {
          const position = order.indexOf(p.id)
          return position >= 0 ? (
            <g key={p.id} className="pointer-events-none">
              <circle cx={p.cx} cy={p.cy} r={badge} className={position < TRAY_SIZE ? 'fill-amber-400' : 'fill-primary'} />
              <text x={p.cx} y={p.cy} dy="0.35em" textAnchor="middle" fontSize={badge * 1.2} fontWeight={700} className={position < TRAY_SIZE ? 'fill-black' : 'fill-primary-foreground'}>
                {position + 1}
              </text>
            </g>
          ) : (
            <text key={p.id} x={p.cx} y={p.cy} dy="0.35em" textAnchor="middle" fontSize={badge} className="pointer-events-none fill-white/80 [paint-order:stroke] stroke-black/40 [stroke-width:2]">
              {p.id}
            </text>
          )
        })}
      </svg>
      <div className="grid content-start gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-muted-foreground">
            {disabled ? 'Bộ đã ra mắt: không đổi được thứ tự.' : 'Bấm lần lượt từng mảnh theo thứ tự vào khay. Bấm lại mảnh đã chọn để bỏ.'}
          </p>
          {!disabled && (
            <div className="flex gap-1">
              <Button type="button" variant="ghost" size="sm" disabled={order.length === 0} onClick={() => onChange(order.slice(0, -1))}><Undo2 /> Bỏ mảnh cuối</Button>
              <Button type="button" variant="ghost" size="sm" disabled={order.length === 0} onClick={() => onChange([])}><RotateCcw /> Chọn lại</Button>
            </div>
          )}
        </div>
        <ol className="flex flex-wrap gap-1.5" aria-label="Thứ tự vào khay">
          {order.map((id, i) => {
            const piece = cut[id]
            if (!piece) return null
            const [l, t, r, b] = piece.box
            const clip = `${uid}-tray-${id}`
            return (
              <li
                key={id}
                className={cn('relative grid w-14 justify-items-center rounded-md border p-1', i < TRAY_SIZE ? 'border-amber-400 bg-amber-50 dark:bg-amber-950/30' : 'bg-muted/40')}
                title={`Thứ ${i + 1}: mảnh ${id}`}
              >
                <svg viewBox={`${l - 1} ${t - 1} ${r - l + 2} ${b - t + 2}`} className="h-12 w-full">
                  <clipPath id={clip}><path d={piece.d} /></clipPath>
                  {imageUrl ? (
                    <image href={imageUrl} width={CUT_SIDE} height={CUT_SIDE} preserveAspectRatio="xMidYMid slice" clipPath={`url(#${clip})`} />
                  ) : (
                    <path d={piece.d} className="fill-muted-foreground/30" />
                  )}
                  <path d={piece.d} className="fill-none stroke-foreground/40 [stroke-width:1]" />
                </svg>
                <span className="text-[11px] tabular-nums text-muted-foreground">{i + 1} · #{id}</span>
              </li>
            )
          })}
          {Array.from({ length: pieces - order.length }, (_, i) => (
            <li key={`empty-${i}`} className="grid h-[4.25rem] w-14 place-items-center rounded-md border border-dashed text-[11px] tabular-nums text-muted-foreground">
              {order.length + i + 1}
            </li>
          ))}
        </ol>
        <p className="text-xs text-muted-foreground">
          <span className="mr-1 inline-block size-2 rounded-full bg-amber-400 align-middle" />
          {TRAY_SIZE} mảnh đầu nằm sẵn trong khay. Viền và nền trước, phần đắt nhất của chủ thể ở cuối.
        </p>
      </div>
    </div>
  )
}
