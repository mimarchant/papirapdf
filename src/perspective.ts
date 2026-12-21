import type { Point } from "./model.ts";

// Clockwise normalized coordinates, starting at the top left.
export type Quad = [Point, Point, Point, Point];
export const fullFrame = (): Quad => [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
];
function cross(a: Point, b: Point, c: Point) {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}
export function validQuad(q: Quad) {
  return q.every((p, i) => {
    const next = q[(i + 1) % 4];
    return (
      p.every((n) => n >= 0 && n <= 1) &&
      Math.hypot(next[0] - p[0], next[1] - p[1]) >= 0.08 &&
      cross(p, next, q[(i + 2) % 4]) > 0.012
    );
  });
}
export function rotateQuad(q: Quad): Quad {
  return [q[3], q[0], q[1], q[2]].map(([x, y]) => [1 - y, x]) as Quad;
}

// Build the convex hull of a connected region from its row endpoints.
// Remove the least significant bend until only four corners remain.
function outline(points: Point[]) {
  points.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  function chain(path: Point[]) {
    const line: Point[] = [];
    for (const p of path) {
      while (
        line.length >= 2 &&
        cross(line[line.length - 2], line[line.length - 1], p) <= 0
      )
        line.pop();
      line.push(p);
    }
    return line.slice(0, -1);
  }
  const hull = chain(points).concat(chain(points.reverse()));
  while (hull.length > 4) {
    const n = hull.length;
    let min = Infinity,
      drop = 0;
    for (let i = 0; i < n; i++) {
      const area = cross(hull[(i + n - 1) % n], hull[i], hull[(i + 1) % n]);
      if (area < min) {
        min = area;
        drop = i;
      }
    }
    hull.splice(drop, 1);
  }
  if (hull.length !== 4) return;
  const start = hull.reduce(
    (best, [x, y], i) => (x + y < hull[best][0] + hull[best][1] ? i : best),
    0,
  );
  return [...hull.slice(start), ...hull.slice(0, start)] as Quad;
}

// Otsu segmentation on a small preview. Test both light and dark paper.
// Reject irregular regions, backgrounds touching the frame and flat photos.
export function detectPaper({
  width: w,
  height: h,
  data,
}: Pick<ImageData, "width" | "height" | "data">): Quad | null {
  const n = w * h;
  const gray = new Uint8Array(n),
    hist = new Uint32Array(256);
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const j = i * 4;
    const v = (77 * data[j] + 150 * data[j + 1] + 29 * data[j + 2]) >> 8;
    gray[i] = v;
    hist[v]++;
    sum += v;
  }
  let split = 0,
    count = 0,
    total = 0,
    best = 0;
  for (let v = 0; v < 255; v++) {
    count += hist[v];
    total += hist[v] * v;
    if (!count || count === n) continue;
    const diff = (sum - total) / (n - count) - total / count;
    const score = count * (n - count) * diff * diff;
    if (diff >= 24 && score > best) {
      best = score;
      split = v;
    }
  }
  if (!best) return null;
  const seen = new Uint8Array(n),
    queue = new Int32Array(n);
  let result: Quad | null = null,
    largest = 0.12;
  for (let start = 0; start < n; start++) {
    if (seen[start]) continue;
    const light = gray[start] > split;
    let length = 1,
      edge = 0;
    queue[0] = start;
    seen[start] = 1;
    function visit(i: number) {
      if (!seen[i] && gray[i] > split === light) {
        queue[length++] = i;
        seen[i] = 1;
      }
    }
    for (let k = 0; k < length; k++) {
      const i = queue[k],
        x = i % w;
      if (x === 0 || x === w - 1 || i < w || i >= n - w) edge++;
      if (x > 0) visit(i - 1);
      if (x < w - 1) visit(i + 1);
      if (i >= w) visit(i - w);
      if (i < n - w) visit(i + w);
    }
    if (length < n * 0.09 || edge > 0.4 * (w + h)) continue;
    const lo = new Int32Array(h).fill(w),
      hi = new Int32Array(h).fill(-1);
    for (let k = 0; k < length; k++) {
      const y = Math.floor(queue[k] / w),
        x = queue[k] % w;
      lo[y] = Math.min(lo[y], x);
      hi[y] = Math.max(hi[y], x);
    }
    const boundary: Point[] = [];
    for (let y = 0; y < h; y++)
      if (hi[y] >= 0) {
        boundary.push(
          [lo[y] / w, y / h],
          [(hi[y] + 1) / w, y / h],
          [lo[y] / w, (y + 1) / h],
          [(hi[y] + 1) / w, (y + 1) / h],
        );
      }
    const q = outline(boundary);
    if (!q || !validQuad(q)) continue;
    const area = (cross(q[0], q[1], q[2]) + cross(q[0], q[2], q[3])) / 2;
    const coverage = length / (area * n);
    if (area <= largest || coverage < 0.68 || coverage > 1.13) continue;
    largest = area;
    result = q;
  }
  return result;
}

// Inverse projection from the destination rectangle to the source quadrilateral.
// Sampling at pixel centers keeps the unmodified full frame pixel-aligned.
export function rectify(
  input: Pick<ImageData, "width" | "height" | "data">,
  q: Quad,
  mono = false,
) {
  if (!validQuad(q)) throw Error("Revisa las esquinas del documento.");
  const { width: w, height: h, data: src } = input;
  const [a, b, c, d] = q.map(([x, y]) => [x * w, y * h]);
  const length = (u: number[], v: number[]) =>
    Math.hypot(u[0] - v[0], u[1] - v[1]);
  const wide = (length(a, b) + length(c, d)) / 2,
    high = (length(b, c) + length(d, a)) / 2;
  const scale = Math.min(1, 2600 / Math.max(wide, high));
  const width = Math.max(1, Math.round(wide * scale)),
    height = Math.max(1, Math.round(high * scale));
  const dx = b[0] - c[0],
    dy = b[1] - c[1],
    ex = d[0] - c[0],
    ey = d[1] - c[1];
  const sx = a[0] - b[0] + c[0] - d[0],
    sy = a[1] - b[1] + c[1] - d[1];
  const det = dx * ey - ex * dy;
  const g = (sx * ey - ex * sy) / det,
    k = (dx * sy - sx * dy) / det;
  const ax = b[0] * (1 + g) - a[0],
    ay = b[1] * (1 + g) - a[1];
  const bx = d[0] * (1 + k) - a[0],
    by = d[1] * (1 + k) - a[1];
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    const v = (y + 0.5) / height;
    for (let x = 0; x < width; x++) {
      const u = (x + 0.5) / width,
        z = 1 + g * u + k * v;
      const px = Math.max(
        0,
        Math.min(w - 1, (ax * u + bx * v + a[0]) / z - 0.5),
      );
      const py = Math.max(
        0,
        Math.min(h - 1, (ay * u + by * v + a[1]) / z - 0.5),
      );
      const ix = Math.floor(px),
        iy = Math.floor(py),
        fx = px - ix,
        fy = py - iy;
      const i = (iy * w + ix) * 4,
        j = (y * width + x) * 4;
      const right = ix < w - 1 ? 4 : 0,
        down = iy < h - 1 ? w * 4 : 0;
      for (let channel = 0; channel < 3; channel++) {
        const pos = i + channel;
        data[j + channel] =
          (1 - fy) * ((1 - fx) * src[pos] + fx * src[pos + right]) +
          fy * ((1 - fx) * src[pos + down] + fx * src[pos + down + right]);
      }
      if (mono) {
        const l =
          0.2126 * data[j] + 0.7152 * data[j + 1] + 0.0722 * data[j + 2];
        data[j] = data[j + 1] = data[j + 2] = (l - 128) * 1.5 + 128;
      }
      data[j + 3] = 255;
    }
  }
  return { width, height, data };
}
