export interface OutlinePoint {
  y: number;
  halfWidth: number;
  /** Outward normal of the right-hand side; the left side mirrors it. */
  normalX: number;
  normalY: number;
}

const ARC_SEGMENTS = 16;

/**
 * Right-hand side of a rounded rectangle centred on the origin, top to bottom.
 * Tiles and the side wall are all cut from this one list, so their edges coincide exactly.
 */
export function roundedOutline(width: number, height: number, radius: number): OutlinePoint[] {
  const half = width / 2;
  const r = Math.min(radius, half, height / 2);
  const corner: OutlinePoint[] = [];
  for (let step = ARC_SEGMENTS; step >= 0; step -= 1) {
    const angle = (step / ARC_SEGMENTS) * (Math.PI / 2);
    const normalX = Math.cos(angle);
    const normalY = Math.sin(angle);
    corner.push({
      y: height / 2 - r + r * normalY,
      halfWidth: half - r + r * normalX,
      normalX,
      normalY,
    });
  }
  const bottom = [...corner].reverse().map((p) => ({ ...p, y: -p.y, normalY: -p.normalY }));
  return [...corner, ...bottom];
}

/** Half width of the outline at height `y`. */
export function halfWidthAt(outline: readonly OutlinePoint[], y: number): number {
  for (let i = 1; i < outline.length; i += 1) {
    const above = outline[i - 1]!;
    const below = outline[i]!;
    if (y >= below.y) {
      const span = above.y - below.y;
      const mix = span > 0 ? Math.min(1, (y - below.y) / span) : 1;
      return below.halfWidth + (above.halfWidth - below.halfWidth) * mix;
    }
  }
  return outline[outline.length - 1]!.halfWidth;
}
