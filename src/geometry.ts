import {
  movable,
  type Movable,
  type Mark,
  type Photo,
  type Dimensions,
} from "./model.ts";
function top(m: Movable) {
  return m.y - (m.type === "text" ? m.size * 0.94 : 0);
}
const clamp = (n: number, min: number, max: number) =>
  Math.min(max, Math.max(min, n));
export function dragGroup(
  all: Mark[],
  ids: number[],
  dx: number,
  dy: number,
  { width, height }: Dimensions,
  snap = true,
) {
  const marks = ids.map((i) => all[i]).filter(movable);
  const left = Math.min(...marks.map((m) => m.x)),
    right = Math.max(...marks.map((m) => m.x + m.w));
  const y = Math.min(...marks.map(top)),
    bottom = Math.max(...marks.map((m) => top(m) + m.h));
  const cx = (width - right - left) / 2,
    cy = (height - bottom - y) / 2;
  const guideX = snap && Math.abs(dx - cx) < 4,
    guideY = snap && Math.abs(dy - cy) < 4;
  dx = clamp(guideX ? cx : dx, -left, width - right);
  dy = clamp(guideY ? cy : dy, -y, height - bottom);
  return {
    guideX,
    guideY,
    next: all.map((m, i) =>
      ids.includes(i) && movable(m) ? { ...m, x: m.x + dx, y: m.y + dy } : m,
    ),
  };
}
export function resizeImage(m: Photo, x: number, y: number, view: Dimensions) {
  const scale = clamp(
    Math.max((x - m.x) / m.w, (y - m.y) / m.h),
    5 / m.w,
    Math.min((view.width - m.x) / m.w, (view.height - m.y) / m.h),
  );
  return { ...m, w: m.w * scale, h: m.h * scale };
}
