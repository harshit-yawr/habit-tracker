export interface ColorSwatch {
  id: string;
  label: string;
  hex: string;
}

/** Curated non-slop semantic palette (zero cheap purple/neon gradients). */
export const PALETTE: readonly ColorSwatch[] = [
  { id: 'emerald', label: 'Emerald', hex: '#10B981' },
  { id: 'cobalt', label: 'Cobalt', hex: '#3B82F6' },
  { id: 'cyan', label: 'Cyan', hex: '#06B6D4' },
  { id: 'amber', label: 'Amber', hex: '#F59E0B' },
  { id: 'coral', label: 'Coral', hex: '#F06449' },
  { id: 'teal', label: 'Teal', hex: '#14B8A6' },
  { id: 'rose', label: 'Rose', hex: '#E11D48' },
  { id: 'olive', label: 'Olive', hex: '#65A30D' },
  { id: 'ochre', label: 'Ochre', hex: '#D97706' },
  { id: 'slate', label: 'Slate', hex: '#64748B' },
] as const;

export const COMPLETION_COLOR = '#10B981';

/** Pick the least-used color from PALETTE so adjacent rows stay distinct. */
export function pickNextColor(usedColors: string[]): string {
  const counts = new Map<string, number>();
  for (const s of PALETTE) counts.set(s.hex.toLowerCase(), 0);
  for (const c of usedColors) {
    const k = c.toLowerCase();
    if (counts.has(k)) counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  let best = PALETTE[0]!.hex;
  let minCount = Infinity;
  for (const s of PALETTE) {
    const count = counts.get(s.hex.toLowerCase()) ?? 0;
    if (count < minCount) {
      minCount = count;
      best = s.hex;
    }
  }
  return best;
}

/** Convert hex (#RRGGBB) to rgba(r, g, b, alpha). */
export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(16, 185, 129, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
