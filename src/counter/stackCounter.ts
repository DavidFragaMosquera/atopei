/**
 * Cuenta chapas entre dos puntos marcados por la persona: el borde de arriba
 * de la primera chapa y el borde de abajo de la última.
 *
 * Usa dos estrategias y ninguna distancia fija en píxeles:
 * - Pila apretada: las juntas siguen un ritmo regular. Se prueba cada cantidad
 *   posible y gana la que mejor explica las juntas, incluidas las que casi no
 *   se ven porque dos chapas se tocan.
 * - Pila suelta (cartón, separadores, chapas movidas): el hueco cambia pero el
 *   espesor no. Se buscan cantos claros del mismo grosor con huecos libres.
 */

export type Point = { x: number; y: number };

export type GrayImage = {
  data: Uint8Array | Float32Array;
  width: number;
  height: number;
  /** Píxeles reales por unidad en horizontal si la foto viene estrechada. */
  scaleX?: number;
};

export type CountOptions = {
  onProgress?: (fraction: number) => void;
  isCancelled?: () => boolean;
};

export type Reliability = 'high' | 'medium' | 'low';

/** Canto de una chapa, de 0 (punto de arriba) a 1 (punto de abajo). */
export type SheetSpan = { from: number; to: number };

export type StackCount = {
  count: number;
  sheets: SheetSpan[];
  reliability: Reliability;
  /** Falso si las chapas están separadas de forma irregular. */
  regular: boolean;
  /** Píxeles por chapa en la imagen analizada. */
  pixelsPerSheet: number;
};

const MIN_SAMPLES = 640;
const MAX_SAMPLES = 1000;
const COLUMNS = 32;
/** Mitad del ancho leído, en proporción a la altura de la pila. */
const HALF_BAND = 0.06;
const MIN_PIXELS_PER_SHEET = 3.5;
const MAX_SHEETS = 400;
/** Cuánto se castiga que una chapa mida distinto que las demás. */
const SPACING_PENALTY = 40;
/** Lo mismo, pero para medir si la pila es regular de verdad. */
const FREE_SPACING_PENALTY = 5;
const MIN_SPACING = 0.65;
const MAX_SPACING = 1.4;
/** Resolución mínima por chapa para cada estrategia. */
const PIXELS_FOR_RHYTHM = 10;
const PIXELS_FOR_LOOSE = 14;
const WEAK_JOINTS_PENALTY = 0.6;
/** Margen de error al tocar, en chapas. */
const TAP_TOLERANCE = 0.45;

type Grid = { rows: number; columns: number; values: Float32Array };

function bilinear(image: GrayImage, x: number, y: number): number {
  const cx = Math.min(image.width - 1.001, Math.max(0, x));
  const cy = Math.min(image.height - 1.001, Math.max(0, y));
  const x0 = Math.floor(cx);
  const y0 = Math.floor(cy);
  const u = cx - x0;
  const v = cy - y0;
  const i = y0 * image.width + x0;
  const d = image.data;
  return (
    (d[i] * (1 - u) + d[i + 1] * u) * (1 - v) +
    (d[i + image.width] * (1 - u) + d[i + image.width + 1] * u) * v
  );
}

/** Endereza una banda junto a la línea marcada. `pad` filas extra por lado. */
function sampleBand(
  image: GrayImage,
  top: Point,
  bottom: Point,
  rows: number,
  pad: number,
  from: number,
  to: number,
): Grid {
  const dx = bottom.x - top.x;
  const dy = bottom.y - top.y;
  const total = rows + 2 * pad;
  const scaleX = image.scaleX ?? 1;
  const values = new Float32Array(total * COLUMNS);
  for (let c = 0; c < COLUMNS; c += 1) {
    const side = from + ((to - from) * (c + 0.5)) / COLUMNS;
    for (let r = 0; r < total; r += 1) {
      const t = (r - pad) / rows;
      values[r * COLUMNS + c] = bilinear(
        image,
        (top.x + dx * t + dy * side) * scaleX,
        top.y + dy * t - dx * side,
      );
    }
  }
  return { rows: total, columns: COLUMNS, values };
}

/** Derivada a lo largo de la pila, con cada columna a la misma escala. */
function normalizedGradient(grid: Grid): Float32Array {
  const { rows, columns, values } = grid;
  const out = new Float32Array(values.length);
  for (let c = 0; c < columns; c += 1) {
    let energy = 0;
    for (let r = 1; r < rows - 1; r += 1) {
      const g = values[(r + 1) * columns + c] - values[(r - 1) * columns + c];
      out[r * columns + c] = g;
      energy += g * g;
    }
    const scale = 1 / (Math.sqrt(energy / rows) + 2);
    for (let r = 0; r < rows; r += 1) {
      const i = r * columns + c;
      out[i] = Math.max(-3, Math.min(3, out[i] * scale));
    }
  }
  return out;
}

type Shear = { slope: number; fan: number; score: number };

function shiftAt(
  shear: Shear,
  row: number,
  column: number,
  rows: number,
  width: number,
): number {
  const side = ((column + 0.5) / COLUMNS - 0.5) * width;
  return side * (shear.slope + shear.fan * (row / rows - 0.5));
}

/** Energía del perfil medio: máxima cuando los cantos quedan alineados. */
function coherence(
  gradient: Float32Array,
  rows: number,
  width: number,
  slope: number,
  fan: number,
  rowStep: number,
  columnStep: number,
): number {
  const columns = Math.ceil(COLUMNS / columnStep);
  const firstSide =
    (((COLUMNS - (columns - 1) * columnStep) / 2) / COLUMNS - 0.5) * width;
  const firstColumn = Math.floor((COLUMNS - 1 - (columns - 1) * columnStep) / 2);
  const sideStep = (columnStep / COLUMNS) * width;
  let energy = 0;
  let count = 0;
  for (let r = 1; r < rows - 1; r += rowStep) {
    const local = slope + fan * (r / rows - 0.5);
    const shift = sideStep * local;
    let row = r + firstSide * local + 0.5;
    let column = firstColumn;
    let sum = 0;
    for (let c = 0; c < columns; c += 1) {
      const whole = row | 0;
      if (whole > 0 && whole < rows - 1) {
        sum += gradient[whole * COLUMNS + column];
      }
      row += shift;
      column += columnStep;
    }
    energy += sum * sum;
    count += 1;
  }
  return energy / (count * columns * columns);
}

function findShear(grid: Grid, gradient: Float32Array, width: number): Shear {
  let best: Shear = { slope: 0, fan: 0, score: -1 };
  // El paso fino evita saltarse el ángulo bueno cuando las chapas son finas.
  const step = Math.max(0.006, Math.min(0.03, 2.5 / width));
  const rowStep = Math.max(1, Math.round(grid.rows / 220));
  for (let fan = -0.6; fan <= 0.601; fan += 0.1) {
    for (let slope = -0.4; slope <= 0.4; slope += step) {
      const score = coherence(gradient, grid.rows, width, slope, fan, rowStep, 3);
      if (score > best.score) best = { slope, fan, score };
    }
  }
  return best;
}

function refineShear(
  grid: Grid,
  gradient: Float32Array,
  width: number,
  initial: Shear,
): Shear {
  const step = Math.max(0.006, Math.min(0.03, 2.5 / width));
  let best: Shear = { ...initial, score: -1 };
  for (const scale of [1, 0.35, 0.12]) {
    const { slope, fan } = best;
    for (let i = -3; i <= 3; i += 1) {
      for (let j = -3; j <= 3; j += 1) {
        const nextSlope = slope + i * step * 0.35 * scale;
        const nextFan = fan + j * 0.03 * scale;
        const score = coherence(gradient, grid.rows, width, nextSlope, nextFan, 2, 2);
        if (score > best.score) best = { slope: nextSlope, fan: nextFan, score };
      }
    }
  }
  return best;
}

/** Perfil de brillo medio, descartando columnas que no son pila. */
function alignedProfile(grid: Grid, shear: Shear, width: number): Float32Array {
  const { rows } = grid;
  const aligned = new Float32Array(rows * COLUMNS);
  for (let c = 0; c < COLUMNS; c += 1) {
    for (let r = 0; r < rows; r += 1) {
      const row = Math.min(
        rows - 1.001,
        Math.max(0, r + shiftAt(shear, r, c, rows, width)),
      );
      const r0 = Math.floor(row);
      const f = row - r0;
      aligned[r * COLUMNS + c] =
        grid.values[r0 * COLUMNS + c] * (1 - f) +
        grid.values[(r0 + 1) * COLUMNS + c] * f;
    }
  }
  const gradient = normalizedGradient({ rows, columns: COLUMNS, values: aligned });
  let weights = new Float32Array(COLUMNS).fill(1);
  for (let pass = 0; pass < 3; pass += 1) {
    const mean = new Float32Array(rows);
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < COLUMNS; c += 1) {
        mean[r] += gradient[r * COLUMNS + c] * weights[c];
      }
    }
    const next = new Float32Array(COLUMNS);
    let top = 0;
    for (let c = 0; c < COLUMNS; c += 1) {
      let ab = 0;
      let aa = 0;
      let bb = 0;
      for (let r = 0; r < rows; r += 1) {
        const a = gradient[r * COLUMNS + c];
        ab += a * mean[r];
        aa += a * a;
        bb += mean[r] * mean[r];
      }
      next[c] = Math.max(0, ab / Math.sqrt(aa * bb + 1e-9));
      top = Math.max(top, next[c]);
    }
    for (let c = 0; c < COLUMNS; c += 1) {
      next[c] = next[c] < top * 0.4 ? 0 : next[c] ** 2;
    }
    weights = next;
  }
  let total = 1e-9;
  for (const weight of weights) total += weight;
  const profile = new Float32Array(rows);
  for (let r = 0; r < rows; r += 1) {
    let sum = 0;
    for (let c = 0; c < COLUMNS; c += 1) {
      sum += aligned[r * COLUMNS + c] * weights[c];
    }
    profile[r] = sum / total;
  }
  return profile;
}

function prefixSum(values: Float32Array): Float64Array {
  const sums = new Float64Array(values.length + 1);
  for (let i = 0; i < values.length; i += 1) sums[i + 1] = sums[i] + values[i];
  return sums;
}

/** Media entre dos posiciones reales, con los extremos ponderados. */
function meanBetween(sums: Float64Array, from: number, to: number): number {
  const last = sums.length - 1;
  const a = from < 0 ? 0 : from > last ? last : from;
  const b = to < 0 ? 0 : to > last ? last : to;
  if (b - a < 1e-6) return 0;
  const i = a >= last ? last - 1 : a | 0;
  const j = b >= last ? last - 1 : b | 0;
  return (
    (sums[j] + (sums[j + 1] - sums[j]) * (b - j) -
      sums[i] - (sums[i + 1] - sums[i]) * (a - i)) /
    (b - a)
  );
}

/** El mismo perfil a varias resoluciones: las chapas gruesas van más rápido. */
type Level = {
  factor: number;
  profile: Float32Array;
  sums: Float64Array;
  squares: Float64Array;
};

function makeLevels(profile: Float32Array): Level[] {
  const levels: Level[] = [];
  let current = profile;
  for (let factor = 1; factor <= 32 && current.length > 40; factor *= 2) {
    levels.push({
      factor,
      profile: current,
      sums: prefixSum(current),
      squares: prefixSum(current.map((value) => value * value)),
    });
    const half = new Float32Array(Math.floor(current.length / 2));
    for (let i = 0; i < half.length; i += 1) {
      half[i] = (current[2 * i] + current[2 * i + 1]) / 2;
    }
    current = half;
  }
  return levels;
}

/** Nivel más reducido en el que cada chapa conserva al menos `pixels`. */
function levelFor(levels: Level[], size: number, pixels: number): Level {
  let chosen = levels[0];
  for (const level of levels) {
    if (size / level.factor >= pixels) chosen = level;
  }
  return chosen;
}

/** Cede el turno a la pantalla para que no se quede bloqueada. */
type Breathe = (fraction: number) => Promise<void>;

function makeBreathe({ onProgress, isCancelled }: CountOptions): Breathe {
  let last = Date.now();
  return async (fraction) => {
    if (isCancelled?.()) throw new Error('Conteo cancelado.');
    if (Date.now() - last < 60) return;
    onProgress?.(fraction);
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    last = Date.now();
  };
}

/** Cuánto se parece cada fila a una junta oscura para una chapa de `pitch` px. */
function jointEvidence(
  sums: Float64Array,
  squares: Float64Array,
  pitch: number,
  length: number,
): Float32Array {
  const half = Math.max(0.6, pitch * 0.09);
  const outer = Math.max(half + 0.8, pitch * 0.42);
  const windowSize = Math.max(8, pitch * 2.5);
  const evidence = new Float32Array(length);
  for (let i = 0; i < length; i += 1) {
    const center = i + 0.5;
    const inside = meanBetween(sums, center - half, center + half);
    const before = meanBetween(sums, center - outer, center - half);
    const after = meanBetween(sums, center + half, center + outer);
    const mean = meanBetween(sums, center - windowSize, center + windowSize);
    const square = meanBetween(squares, center - windowSize, center + windowSize);
    const deviation = Math.sqrt(Math.max(0, square - mean * mean)) + 1.5;
    // Una junta es más oscura que las dos chapas vecinas, no solo que una:
    // así un cambio de luz o un borde suelto puntúa menos.
    const contrast =
      0.5 * (Math.min(before, after) + (before + after) / 2) - inside;
    evidence[i] = Math.max(-1.5, Math.min(2.5, contrast / deviation));
  }
  return evidence;
}

type Rhythm = { sheets: number; score: number; joints: number[] };

/**
 * Baja la nota si muchas juntas no se ven. Contar el doble o el triple deja
 * una junta clara por cada una o dos inventadas; unas pocas chapas pegadas, no.
 */
function consistency(strengths: number[]): number {
  const sorted = [...strengths].sort((a, b) => a - b);
  const strong = sorted[Math.floor((sorted.length - 1) * 0.8)];
  const visible = strengths.filter((value) => value >= strong * 0.35).length;
  const share = visible / strengths.length;
  return 1 - WEAK_JOINTS_PENALTY * (1 - share);
}

/** Mejor reparto de juntas para un paso de chapa dado. */
function fitJoints(
  evidence: Float32Array,
  start: number,
  end: number,
  pitch: number,
  drift: number,
  penalty = SPACING_PENALTY,
): Rhythm | null {
  const slack = pitch * TAP_TOLERANCE;
  const first = Math.max(0, Math.round(start - slack));
  const last = Math.min(evidence.length - 1, Math.round(end + slack));
  const size = last - first + 1;
  const best = new Float32Array(size).fill(-1e9);
  const previous = new Int32Array(size).fill(-1);
  const span = end - start;

  const endCost = (distance: number) => 1.5 * (distance / pitch) ** 2;
  for (let i = 0; i < size; i += 1) {
    const u = first + i;
    if (Math.abs(u - start) <= slack) best[i] = -endCost(u - start);
    const local = pitch * (1 + drift * ((2 * (u - start)) / span - 1));
    const low = Math.max(1, Math.floor(local * MIN_SPACING));
    const high = Math.min(i, Math.ceil(local * MAX_SPACING));
    let value = -1e9;
    let from = -1;
    for (let s = low; s <= high; s += 1) {
      const deviation = (s - local) / local;
      const score = best[i - s] - penalty * deviation * deviation;
      if (score > value) {
        value = score;
        from = i - s;
      }
    }
    if (from >= 0) {
      const interior = value + evidence[u];
      if (interior > best[i]) {
        best[i] = interior;
        previous[i] = from;
      }
    }
  }

  let finish = -1;
  let finishScore = -1e9;
  // El final no tiene por qué ser una junta: solo cuenta la distancia.
  for (let i = 0; i < size; i += 1) {
    const u = first + i;
    if (Math.abs(u - end) > slack || previous[i] < 0) continue;
    const score = best[i] - evidence[u] - endCost(u - end);
    if (score > finishScore) {
      finishScore = score;
      finish = i;
    }
  }
  if (finish < 0) return null;
  const path: number[] = [];
  for (let i = finish; i >= 0; i = previous[i]) path.push(first + i);
  path.reverse();
  const sheets = path.length - 1;
  if (sheets < 2) return null;
  return {
    sheets,
    score:
      (finishScore / Math.sqrt(sheets - 1)) *
      consistency(path.slice(1, -1).map((u) => evidence[u])),
    joints: path.slice(1, -1).map((u) => (u - start) / span),
  };
}

async function findRhythms(
  levels: Level[],
  start: number,
  end: number,
  breathe: Breathe,
  progress: [number, number],
  around?: number,
): Promise<Rhythm[]> {
  const length = end - start;
  const maximum = Math.min(
    MAX_SHEETS,
    Math.floor(length / MIN_PIXELS_PER_SHEET),
  );
  const byCount = new Map<number, Rhythm>();
  let evidence: Float32Array = new Float32Array(0);
  let evidencePitch = 0;
  let evidenceLevel: Level | null = null;
  const evaluate = (sheets: number, drifts: number[]) => {
    const pitch = length / sheets;
    const level = levelFor(levels, pitch, PIXELS_FOR_RHYTHM);
    // Pasos casi iguales comparten evidencia: es la parte más cara.
    if (
      level !== evidenceLevel ||
      Math.abs(pitch / evidencePitch - 1) > 0.025
    ) {
      evidence = jointEvidence(
        level.sums,
        level.squares,
        pitch / level.factor,
        level.profile.length,
      );
      evidenceLevel = level;
      evidencePitch = pitch;
    }
    for (const drift of drifts) {
      const found = fitJoints(
        evidence,
        start / level.factor,
        end / level.factor,
        pitch / level.factor,
        drift,
      );
      if (!found) continue;
      const known = byCount.get(found.sheets);
      if (!known || found.score > known.score) byCount.set(found.sheets, found);
    }
  };
  // Para contrastar un resultado basta con mirar cerca de él.
  const from = around ? Math.max(2, Math.floor(around * 0.8)) : 2;
  const to = around ? Math.min(maximum, Math.ceil(around * 1.25)) : maximum;
  const [low, high] = progress;
  for (let sheets = from; sheets <= to; sheets += 1) {
    evaluate(sheets, [0]);
    await breathe(low + ((high - low) * (sheets - from)) / (to - from + 1));
  }
  const ranked = () => [...byCount.values()].sort((a, b) => b.score - a.score);
  const promising = new Set<number>();
  for (const { sheets } of ranked().slice(0, 5)) {
    for (let d = -1; d <= 1; d += 1) promising.add(sheets + d);
  }
  for (const sheets of [...promising].sort((a, b) => a - b)) {
    if (sheets >= 2 && sheets <= maximum) {
      evaluate(sheets, [-0.24, -0.16, -0.08, 0.08, 0.16, 0.24]);
      await breathe(high);
    }
  }
  return ranked();
}

type Loose = { score: number; sheets: { from: number; to: number }[] };

/** Peso de que los dos bordes del canto se vean igual de nítidos. */
const EDGE_BALANCE = 0.6;
/** Coste de añadir una chapa: evita inventarlas en los reflejos. */
const SHEET_COST = 1.4;
const THICKNESS_PENALTY = 12;
const GAP_COST = 0.15;

/** Mejor reparto de cantos de un mismo espesor con huecos libres. */
function fitThickness(
  profile: Float32Array,
  sums: Float64Array,
  squares: Float64Array,
  start: number,
  end: number,
  thickness: number,
  drift: number,
): Loose | null {
  const n = profile.length;
  const edge = Math.max(0.8, thickness * 0.05);
  const windowSize = Math.max(10, thickness * 2.5);
  const rise = new Float32Array(n + 1);
  const tone = new Float32Array(n);
  for (let i = 0; i <= n; i += 1) {
    const mean = meanBetween(sums, i - windowSize, i + windowSize);
    const square = meanBetween(squares, i - windowSize, i + windowSize);
    const deviation = Math.sqrt(Math.max(0, square - mean * mean)) + 1.5;
    const change =
      meanBetween(sums, i, i + 2 * edge) - meanBetween(sums, i - 2 * edge, i);
    rise[i] = Math.max(-1.5, Math.min(1.5, change / deviation));
    if (i < n) {
      tone[i] = Math.max(-1.2, Math.min(1.2, (profile[i] - mean) / deviation));
    }
  }
  const tones = prefixSum(tone);
  const slack = thickness * 0.5;
  const minimumGap = Math.max(1, Math.round(thickness * 0.06));
  const first = Math.max(0, Math.round(start - slack));
  const last = Math.min(n, Math.round(end + slack));
  // sheetEnds[u]: mejor nota si una chapa acaba en u; sheetStarts[u]: si empieza.
  const sheetEnds = new Float64Array(n + 1).fill(-1e9);
  const sheetStarts = new Float64Array(n + 1).fill(-1e9);
  const startOf = new Int32Array(n + 1).fill(-1);
  const previousEnd = new Int32Array(n + 1).fill(-1);
  const gapScore = (u: number) => (-tones[u] - GAP_COST * u) / thickness;
  let bestEnd = -1e9;
  let bestEndAt = -1;

  for (let u = first; u <= last; u += 1) {
    const closed = u - minimumGap;
    if (closed >= first && sheetEnds[closed] - gapScore(closed) > bestEnd) {
      bestEnd = sheetEnds[closed] - gapScore(closed);
      bestEndAt = closed;
    }
    if (bestEndAt >= 0) {
      sheetStarts[u] = bestEnd + gapScore(u) + rise[u];
      previousEnd[u] = bestEndAt;
    }
    if (Math.abs(u - start) <= slack) {
      const value = -2 * ((u - start) / thickness) ** 2;
      if (value > sheetStarts[u]) {
        sheetStarts[u] = value;
        previousEnd[u] = -1;
      }
    }
    const local =
      thickness * (1 + drift * ((2 * (u - start)) / (end - start) - 1));
    const low = Math.max(2, Math.round(local * 0.7));
    const high = Math.min(u - first, Math.round(local * 1.35));
    for (let size = low; size <= high; size += 1) {
      const from = u - size;
      if (sheetStarts[from] < -1e8) continue;
      const deviation = (size - local) / local;
      const value =
        sheetStarts[from] -
        THICKNESS_PENALTY * deviation * deviation +
        (tones[u] - tones[from]) / size -
        SHEET_COST -
        EDGE_BALANCE * Math.abs(rise[from] + rise[u]);
      if (value > sheetEnds[u]) {
        sheetEnds[u] = value;
        startOf[u] = from;
      }
    }
    sheetEnds[u] -= rise[u];
  }

  let finish = -1;
  let score = -1e8;
  for (let u = Math.max(first, Math.round(end - slack)); u <= last; u += 1) {
    const value = sheetEnds[u] + rise[u] - 2 * ((u - end) / thickness) ** 2;
    if (value > score) {
      score = value;
      finish = u;
    }
  }
  if (finish < 0) return null;
  const sheets: Loose['sheets'] = [];
  for (let u = finish; u >= 0; ) {
    const from = startOf[u];
    if (from < 0) return null;
    sheets.push({ from, to: u });
    u = previousEnd[from];
  }
  sheets.reverse();
  return { score: score / Math.sqrt(sheets.length), sheets };
}

async function findLoose(
  levels: Level[],
  start: number,
  end: number,
  breathe: Breathe,
): Promise<Loose | null> {
  const found: (Loose & { size: number })[] = [];
  const evaluate = (size: number, drift: number) => {
    const { factor, profile, sums, squares } = levelFor(
      levels,
      size,
      PIXELS_FOR_LOOSE,
    );
    const result = fitThickness(
      profile,
      sums,
      squares,
      start / factor,
      end / factor,
      size / factor,
      drift,
    );
    if (!result) return;
    found.push({
      size,
      score: result.score,
      sheets: result.sheets.map(({ from, to }) => ({
        from: from * factor,
        to: to * factor,
      })),
    });
  };
  const largest = (end - start) / 1.8;
  for (let size = MIN_PIXELS_PER_SHEET; size < largest; size *= 1.06) {
    evaluate(size, 0);
    await breathe(0.75 + (0.2 * Math.log(size)) / Math.log(largest));
  }
  found.sort((a, b) => b.score - a.score);
  for (const { size } of found.slice(0, 8)) {
    for (const drift of [-0.15, 0.15]) evaluate(size, drift);
    await breathe(0.97);
  }
  found.sort((a, b) => b.score - a.score);
  return found[0] ?? null;
}

/**
 * Comprueba el ritmo repitiendo el reparto casi sin exigirlo. Si la pila es
 * regular, las juntas caen donde estaban; si no, cambian de número o tamaño.
 */
function checkRhythm(
  { profile, sums, squares }: Level,
  start: number,
  end: number,
  sheets: number,
): { regular: boolean; exact: boolean } {
  if (sheets < 4) return { regular: true, exact: true };
  const pitch = (end - start) / sheets;
  const evidence = jointEvidence(
    sums,
    squares,
    pitch,
    profile.length,
  );
  const free = fitJoints(evidence, start, end, pitch, 0, FREE_SPACING_PENALTY);
  if (!free) return { regular: false, exact: false };
  const sizes = free.joints
    .slice(1)
    .map((joint, i) => joint - free.joints[i])
    .sort((a, b) => a - b);
  const at = (q: number) => sizes[Math.floor(q * (sizes.length - 1))];
  // Con pocos píxeles por chapa, el redondeo ya cambia los tamaños.
  const rounding = 1 + 1.5 / pitch;
  return {
    regular:
      Math.abs(free.sheets - sheets) <= Math.max(0.5, sheets * 0.075) &&
      at(0.9) / at(0.1) <= 1.36 * rounding,
    exact: free.sheets === sheets,
  };
}

type Band = { grid: Grid; gradient: Float32Array; shear: Shear; width: number; from: number };

function readBand(band: Band, rows: number, pad: number) {
  const { grid, gradient, width, from } = band;
  const shear = refineShear(grid, gradient, width, band.shear);
  const profile = alignedProfile(grid, shear, width);
  // El perfil está referido al centro de la banda; los puntos tocados, a la
  // línea marcada. Se trasladan siguiendo la inclinación de los cantos.
  const side = -(from * rows + width / 2);
  const toProfile = (row: number) =>
    row - side * (shear.slope + shear.fan * (row / grid.rows - 0.5));
  return { profile, start: toProfile(pad), end: toProfile(pad + rows) };
}

export async function countStack(
  image: GrayImage,
  top: Point,
  bottom: Point,
  options: CountOptions = {},
): Promise<StackCount> {
  const breathe = makeBreathe(options);
  const distance = Math.hypot(bottom.x - top.x, bottom.y - top.y);
  if (distance < 24) {
    throw new Error(
      'Los dos puntos están demasiado juntos. Haz la foto más cerca de la pila.',
    );
  }
  const rows = Math.round(
    Math.min(MAX_SAMPLES, Math.max(MIN_SAMPLES, distance)),
  );
  const pad = Math.round(rows * 0.08);
  // La pila puede quedar a un lado del punto tocado si se marca en la esquina.
  const bands: Band[] = [];
  for (const from of [-HALF_BAND, 0.015, -0.015 - 2 * HALF_BAND]) {
    const grid = sampleBand(
      image,
      top,
      bottom,
      rows,
      pad,
      from,
      from + 2 * HALF_BAND,
    );
    const width = 2 * HALF_BAND * rows;
    const gradient = normalizedGradient(grid);
    const shear = findShear(grid, gradient, width);
    bands.push({ grid, gradient, width, from, shear });
    await breathe(0.1 * bands.length);
  }
  bands.sort((a, b) => b.shear.score - a.shear.score);

  const main = readBand(bands[0], rows, pad);
  const levels = makeLevels(main.profile);
  await breathe(0.35);
  const rhythms = await findRhythms(
    levels,
    main.start,
    main.end,
    breathe,
    [0.35, 0.7],
  );
  const rhythm = rhythms[0];
  if (rhythm && rhythm.score > 0) {
    const strength = rhythm.score / Math.sqrt(rhythm.sheets - 1);
    const check = checkRhythm(levels[0], main.start, main.end, rhythm.sheets);
    if (strength >= 0.35 && check.regular) {
      const side = readBand(bands[1], rows, pad);
      const [other] = await findRhythms(
        makeLevels(side.profile),
        side.start,
        side.end,
        breathe,
        [0.75, 0.95],
        rhythm.sheets,
      );
      const agrees = other?.sheets === rhythm.sheets;
      const margin = rhythms[1] ? 1 - rhythms[1].score / rhythm.score : 1;
      const pixelsPerSheet = distance / rhythm.sheets;
      const limits = [0, ...rhythm.joints, 1];
      let reliability: Reliability = agrees ? 'medium' : 'low';
      if (
        agrees &&
        check.exact &&
        margin >= 0.06 &&
        strength >= 0.6 &&
        pixelsPerSheet >= 5
      ) {
        reliability = 'high';
      }
      return {
        count: rhythm.sheets,
        sheets: limits.slice(1).map((to, i) => ({ from: limits[i], to })),
        reliability,
        regular: true,
        pixelsPerSheet,
      };
    }
  }

  const loose = await findLoose(levels, main.start, main.end, breathe);
  if (!loose) {
    throw new Error(
      'No se distinguen los cantos. Acércate más, enfoca y evita los reflejos.',
    );
  }
  const span = main.end - main.start;
  return {
    count: loose.sheets.length,
    sheets: loose.sheets.map(({ from, to }) => ({
      from: Math.max(0, (from - main.start) / span),
      to: Math.min(1, (to - main.start) / span),
    })),
    // Con huecos irregulares los reflejos engañan: siempre hay que repasar.
    reliability: 'low',
    regular: false,
    pixelsPerSheet: distance / loose.sheets.length,
  };
}
