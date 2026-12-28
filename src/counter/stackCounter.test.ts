import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'vitest';
import { PNG } from 'pngjs';
import { countStack, type GrayImage } from './stackCounter';
import {
  addSheet,
  positionOnStack,
  removeNearestSheet,
} from './sheetMarks';

/** Pila sintética: cantos claros con juntas oscuras, inclinada y con ruido. */
function makeStack(sheets: number, pitch: number, hidden: number[] = []) {
  let seed = 7;
  const random = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  const length = sheets * pitch;
  const width = Math.max(120, Math.ceil(length * 0.4));
  const height = length + 120;
  const data = new Uint8Array(width * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const u = y - 60 - (x - width / 2) * 0.06;
      let value = u < 0 ? 170 : 60;
      if (u >= 0 && u <= length) {
        const joint = Math.round(u / pitch);
        const depth =
          joint === 0 || joint === sheets ? 0 : hidden.includes(joint) ? 8 : 70;
        const distance = (u - joint * pitch) / Math.max(0.8, pitch * 0.08);
        value = 130 - depth * Math.exp(-distance * distance);
      }
      data[y * width + x] = value + (random() - 0.5) * 16;
    }
  }
  return {
    image: { data, width, height } satisfies GrayImage,
    top: { x: width / 2, y: 60 },
    bottom: { x: width / 2, y: 60 + length },
  };
}

for (const [sheets, pitch] of [[3, 90], [12, 40], [40, 20], [100, 8], [150, 6]]) {
  test(`cuenta ${sheets} chapas de ${pitch} px`, async () => {
    const { image, top, bottom } = makeStack(sheets, pitch);
    assert.equal((await countStack(image, top, bottom)).count, sheets);
  });
}

test('deduce las juntas que no se ven porque las chapas se tocan', async () => {
  const { image, top, bottom } = makeStack(30, 20, [7, 15, 16, 24]);
  assert.equal((await countStack(image, top, bottom)).count, 30);
});

test('avisa si los dos puntos están demasiado juntos', async () => {
  const { image, top } = makeStack(5, 40);
  await assert.rejects(
    countStack(image, top, { x: top.x, y: top.y + 5 }),
    /demasiado juntos/,
  );
});

const png = PNG.sync.read(
  readFileSync('public/ejemplo-pila.png'),
);

function photoAtScale(scale: number): GrayImage {
  const width = Math.round(png.width * scale);
  const height = Math.round(png.height * scale);
  const data = new Uint8Array(width * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const column = Math.min(png.width - 1, Math.round(x / scale));
      const row = Math.min(png.height - 1, Math.round(y / scale));
      const i = (row * png.width + column) * 4;
      data[y * width + x] =
        0.299 * png.data[i] + 0.587 * png.data[i + 1] + 0.114 * png.data[i + 2];
    }
  }
  return { data, width, height };
}

for (const scale of [1, 2, 4]) {
  test(`foto real de 32 chapas a escala ${scale}`, async () => {
    const image = photoAtScale(scale);
    for (const [x1, y1, x2, y2] of [
      [90, 209, 114, 470],
      [140, 205.5, 150, 469],
      [190, 202, 190, 467],
    ]) {
      const result = await countStack(
        image,
        { x: x1 * scale, y: y1 * scale },
        { x: x2 * scale, y: y2 * scale },
      );
      assert.equal(result.count, 32);
      assert.equal(result.sheets.length, 32);
    }
  });
}

test('se puede cancelar a mitad del conteo', async () => {
  const { image, top, bottom } = makeStack(100, 10);
  await assert.rejects(
    countStack(image, top, bottom, { isCancelled: () => true }),
    /cancelado/,
  );
});

test('las correcciones a mano añaden y quitan la chapa tocada', () => {
  const sheets = [
    { from: 0, to: 0.2 },
    { from: 0.4, to: 0.6 },
    { from: 0.8, to: 1 },
  ];
  const top = { x: 0.5, y: 0.2 };
  const bottom = { x: 0.5, y: 0.7 };
  const at = positionOnStack({ x: 0.6, y: 0.35 }, top, bottom, 0.75);
  assert.ok(Math.abs(at - 0.3) < 1e-9);
  const added = addSheet(sheets, at);
  assert.equal(added.length, 4);
  assert.ok(Math.abs((added[1].from + added[1].to) / 2 - 0.3) < 1e-9);
  assert.deepEqual(removeNearestSheet(added, 0.31), sheets);
  assert.equal(addSheet(sheets, 1.4), sheets);
});
