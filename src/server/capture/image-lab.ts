import type { Page } from 'playwright';

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Boxes around everything that differs between equally sized pictures. `lab` is a blank page. */
export function changedBoxes(lab: Page, pictures: readonly Buffer[]): Promise<Box[]> {
  return lab.evaluate(async (sources) => {
    const cell = 16;
    // Cells closer than this belong to one moving thing.
    const reach = 3;
    let columns = 0;
    let rows = 0;
    let first: Uint8ClampedArray | null = null;
    let changed = new Uint8Array(0);
    for (const source of sources) {
      const blob = await (await fetch(`data:image/png;base64,${source}`)).blob();
      const bitmap = await createImageBitmap(blob);
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const pen = canvas.getContext('2d', { willReadFrequently: true })!;
      pen.drawImage(bitmap, 0, 0);
      const { data } = pen.getImageData(0, 0, bitmap.width, bitmap.height);
      if (!first) {
        first = data;
        columns = Math.ceil(bitmap.width / cell);
        rows = Math.ceil(bitmap.height / cell);
        changed = new Uint8Array(columns * rows);
        continue;
      }
      for (let i = 0; i < data.length; i += 4) {
        const difference =
          Math.abs(data[i]! - first[i]!) +
          Math.abs(data[i + 1]! - first[i + 1]!) +
          Math.abs(data[i + 2]! - first[i + 2]!);
        if (difference < 40) continue;
        const pixel = i / 4;
        const row = Math.floor(pixel / bitmap.width / cell);
        changed[row * columns + Math.floor((pixel % bitmap.width) / cell)] = 1;
      }
    }

    const boxes: { x: number; y: number; width: number; height: number }[] = [];
    for (let start = 0; start < changed.length; start += 1) {
      if (!changed[start]) continue;
      changed[start] = 0;
      const queue = [start];
      let [left, right, top, bottom] = [columns, 0, rows, 0];
      let count = 0;
      while (queue.length > 0) {
        const index = queue.pop()!;
        const column = index % columns;
        const row = Math.floor(index / columns);
        count += 1;
        left = Math.min(left, column);
        right = Math.max(right, column);
        top = Math.min(top, row);
        bottom = Math.max(bottom, row);
        for (let r = Math.max(0, row - reach); r <= Math.min(rows - 1, row + reach); r += 1) {
          for (let c = Math.max(0, column - reach); c <= Math.min(columns - 1, column + reach); c += 1) {
            if (!changed[r * columns + c]) continue;
            changed[r * columns + c] = 0;
            queue.push(r * columns + c);
          }
        }
      }
      // A single cell is a blinking text cursor or noise.
      if (count < 2) continue;
      boxes.push({
        x: left * cell,
        y: top * cell,
        width: (right - left + 1) * cell,
        height: (bottom - top + 1) * cell,
      });
    }
    return boxes;
  }, pictures.map((picture) => picture.toString('base64')));
}

/** Mixes two JPEGs. `share` is how much of `over` shows, from 0 to 1. */
export async function blend(lab: Page, under: Buffer, over: Buffer, share: number): Promise<Buffer> {
  const base64 = await lab.evaluate(
    async (input) => {
      let canvas: HTMLCanvasElement | null = null;
      for (const [source, alpha] of [
        [input.under, 1],
        [input.over, input.share],
      ] as const) {
        const blob = await (await fetch(`data:image/jpeg;base64,${source}`)).blob();
        const bitmap = await createImageBitmap(blob);
        canvas ??= Object.assign(document.createElement('canvas'), {
          width: bitmap.width,
          height: bitmap.height,
        });
        const pen = canvas.getContext('2d')!;
        pen.globalAlpha = alpha;
        pen.drawImage(bitmap, 0, 0);
      }
      return canvas!.toDataURL('image/jpeg', 0.9).split(',')[1]!;
    },
    { under: under.toString('base64'), over: over.toString('base64'), share },
  );
  return Buffer.from(base64, 'base64');
}
