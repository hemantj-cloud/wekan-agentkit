import { hostOf, type SiteRead } from './discovery';

/**
 * The client's own visual identity for the simulated application, taken only from what their public homepage declares:
 * its `theme-color`, read by the site reader. Never a logo, never a hardcoded client. With no usable colour the simulated
 * app keeps the neutral product styling. The outer WeKan AI Studios interface never uses these (D16).
 *
 * Deliberate difference from v34, whose only identity was a hand-studied one for a real company (v34 plan §3b, M32).
 */
export type ClientBrand = { primary: string; deep: string; label: string; action: string; soft: string; font: string; source: string };

const neutralFont = 'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

const parseHex = (hex: string) => {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return undefined;
  const h = m[1].length === 3 ? m[1].split('').map(c => c + c).join('') : m[1];
  return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
};
const toHex = (rgb: number[]) => '#' + rgb.map(v => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('');
const mix = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t);
const luminance = (rgb: number[]) => {
  const [r, g, b] = rgb.map(v => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** WCAG contrast ratio between a colour and white. */
export const contrastWithWhite = (rgb: number[]) => 1.05 / (luminance(rgb) + 0.05);

/**
 * A usable identity from the homepage's declared colour, or undefined. The colour must carry white text on buttons
 * (contrast 4.5:1 or more), so a pale or white `theme-color` gives no branding rather than unreadable buttons.
 */
export function brandFor(site?: Pick<SiteRead, 'themeColor' | 'url'>): ClientBrand | undefined {
  const rgb = site?.themeColor ? parseHex(site.themeColor) : undefined;
  if (!rgb || contrastWithWhite(rgb) < 4.5) return undefined;
  const primary = toHex(rgb);
  const host = hostOf(site?.url ?? '');
  return {
    primary, deep: toHex(mix(rgb, [0, 0, 0], 0.25)), label: primary, action: primary, soft: toHex(mix(rgb, [255, 255, 255], 0.9)), font: neutralFont,
    source: 'Colour declared by ' + (host || 'the client’s') + ' homepage',
  };
}

/** CSS custom properties that theme the simulated application frame. Empty without a usable identity. */
export function brandStyle(site?: Pick<SiteRead, 'themeColor' | 'url'>): Record<string, string> {
  const b = brandFor(site);
  return b ? { '--cb-primary': b.primary, '--cb-deep': b.deep, '--cb-label': b.label, '--cb-action': b.action, '--cb-soft': b.soft, '--cb-font': b.font } : {};
}
