/**
 * The four jigsaw cuts the apps use, ported from ios_app Syll/Domain/DailyChallenge/PuzzleCut.swift
 * (and `pzPieces` in ios_app docs/ui-mockup.html). Pieces are numbered from 0, left to right, top to bottom,
 * on a square picture `CUT_SIDE` units wide. Keep the numbers in step with the apps: they are the contract.
 */
export const CUT_SIDE = 220

const CUTS: Record<number, { knob: number; rows: number[][] }> = {
  5: { knob: 12, rows: [[0.46, 0.54], [0.36, 0.3, 0.34]] },
  8: { knob: 9.5, rows: [[0.3, 0.36, 0.34], [0.46, 0.54], [0.34, 0.3, 0.36]] },
  10: { knob: 8.5, rows: [[0.3, 0.36, 0.34], [0.27, 0.24, 0.23, 0.26], [0.36, 0.3, 0.34]] },
  15: { knob: 7, rows: [[0.27, 0.22, 0.23, 0.28], [0.36, 0.3, 0.34], [0.25, 0.27, 0.22, 0.26], [0.22, 0.28, 0.26, 0.24]] },
}

export interface CutPiece {
  id: number
  /** SVG path of the outline, knobs included. */
  d: string
  /** Around the outline: [left, top, right, bottom]. */
  box: [number, number, number, number]
  /** Centre of the piece's own cell, knobs left out. */
  cx: number
  cy: number
}

type Point = [number, number]
/** Cubic segments [control1, control2, end], starting from `a`. */
interface Edge { a: Point; segs: [Point, Point, Point][] }

function edge(a: Point, b: Point, knob: number, seed: number): Edge {
  const dx = b[0] - a[0], dy = b[1] - a[1], length = Math.hypot(dx, dy), ux = dx / length, uy = dy / length
  const line = (p: Point, q: Point): [Point, Point, Point] => [p, q, q]
  if (!knob || length < knob * 3.6) return { a, segs: [line(a, b)] }
  // Fixed noise: the cut is the same on every device.
  const noise = (k: number) => {
    const v = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453
    return v - Math.floor(v)
  }
  const side = noise(1) < 0.5 ? -1 : 1
  const middle = length * (0.42 + noise(2) * 0.16)
  const P = (along: number, out: number): Point => {
    const u = middle + along * knob, v = out * knob * side
    return [a[0] + ux * u - uy * v, a[1] + uy * u + ux * v]
  }
  return {
    a,
    segs: [
      line(a, P(-0.62, 0)),
      [P(-0.3, 0), P(-0.34, 0.3), P(-0.55, 0.62)],
      [P(-0.98, 1.12), P(-0.6, 1.72), P(0, 1.72)],
      [P(0.6, 1.72), P(0.98, 1.12), P(0.55, 0.62)],
      [P(0.34, 0.3), P(0.3, 0), P(0.62, 0)],
      line(P(0.62, 0), b),
    ],
  }
}

/** The same edge, walked the other way by the neighbour. */
const reverse = ({ a, segs }: Edge): Edge => ({
  a: segs[segs.length - 1][2],
  segs: segs.map(([c1, c2], i): [Point, Point, Point] => [c2, c1, i ? segs[i - 1][2] : a]).reverse(),
})

const cache = new Map<number, CutPiece[]>()

export function cutPieces(count: number): CutPiece[] {
  const cached = cache.get(count)
  if (cached) return cached
  const cut = CUTS[count]
  if (!cut) throw new Error(`No cut into ${count} pieces`)
  const { knob, rows } = cut, Z = CUT_SIDE, H = Z / rows.length
  const xs = rows.map((widths) => {
    const borders = [0]
    for (const w of widths.slice(0, -1)) borders.push(borders[borders.length - 1] + w * Z)
    return [...borders, Z]
  })
  let seed = count
  const across = Array.from({ length: rows.length + 1 }, (_, b) => {
    const outer = b === 0 || b === rows.length
    const cuts = outer ? xs[b ? b - 1 : 0] : [...new Set([...xs[b - 1], ...xs[b]])].sort((p, q) => p - q)
    return cuts.slice(1).map((x, i) => ({ from: cuts[i], to: x, edge: edge([cuts[i], b * H], [x, b * H], outer ? 0 : knob, ++seed) }))
  })
  const down = xs.map((x, row) => x.map((v, i) => edge([v, row * H], [v, (row + 1) * H], i === 0 || i === x.length - 1 ? 0 : knob, ++seed)))
  const f = (p: Point) => p.map((n) => n.toFixed(1)).join(' ')
  const pieces = xs.flatMap((x, row) => x.slice(1).map((right, i) => {
    const left = x[i]
    const span = (b: number) => across[b].filter((e) => e.from >= left - 0.01 && e.to <= right + 0.01).map((e) => e.edge)
    const loop = [...span(row), down[row][i + 1], ...span(row + 1).reverse().map(reverse), reverse(down[row][i])]
    const pts = loop.flatMap((e) => e.segs.flat())
    const X = pts.map((p) => p[0]), Y = pts.map((p) => p[1])
    return {
      d: `M${f(loop[0].a)}${loop.flatMap((e) => e.segs.map((s) => `C${s.map(f).join(' ')}`)).join('')}Z`,
      box: [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)] as CutPiece['box'],
      cx: (left + right) / 2,
      cy: (row + 0.5) * H,
    }
  })).map((p, id) => ({ id, ...p }))
  cache.set(count, pieces)
  return pieces
}
