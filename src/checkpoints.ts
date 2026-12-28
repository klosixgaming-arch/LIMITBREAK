// Only indexes and timestamps live here. Contents use the same protection as the active save.
export type Point = { id: string; at: number; date: string; records?: string }
export type Recovery = { points: Point[]; before?: Point; checked?: number; checkedMarker?: string }
export const emptyRecovery = (): Recovery => ({ points: [] })
export function retain(points: Point[], latest: Point) {
  // Two most recent saves, then one per earlier active date for up to three dates.
  const keep = [latest]
  const seen = new Set([latest.date])
  for (const p of points) {
    if (p.id === latest.id) continue
    if (keep.length === 1 || (!seen.has(p.date) && seen.size < 4)) keep.push(p)
    seen.add(p.date)
  }
  return keep
}
