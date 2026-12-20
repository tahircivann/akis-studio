// Channel styles: one set of colours and text sizes for diagrams, code, titles and captions.
export type Theme = {
  name: string
  bg: string
  glowA: string
  glowB: string
  grid: string
  dots: string
  vignette: string
  title: string
  number: string
  rule: string
  label: string
  panel: string
  captionBg: string
  captionText: string
  info: string
  ok: string
  fail: string
  warn: string
  muted: string
  titleScale: number
  captionScale: number
  // Flat isometric parts and ink routes on a light or a dark ground (S55).
  flat?: 'light' | 'dark'
}
export const themes = {
  gece: {
    name: 'Gece mavisi',
    bg: '#080d1a',
    glowA: '#263465',
    glowB: '#0a3767',
    grid: '#718bd81b',
    dots: '#8eaeed39',
    vignette: '#060915',
    title: '#f6f7ff',
    number: '#68efbb',
    rule: '#64748a',
    label: '#edf3ff',
    panel: '#0c1527',
    captionBg: '#030713',
    captionText: '#ffffff',
    info: '#439cff',
    ok: '#38e7b5',
    fail: '#ff605e',
    warn: '#ffba50',
    muted: '#8190ab',
    titleScale: 1,
    captionScale: 1,
  },
  kontrast: {
    name: 'Büyük yazı · yüksek kontrast',
    bg: '#050505',
    glowA: '#1f2a1a',
    glowB: '#2a2410',
    grid: '#ffffff12',
    dots: '#ffffff26',
    vignette: '#000000',
    title: '#ffffff',
    number: '#ffd23f',
    rule: '#9a9a9a',
    label: '#ffffff',
    panel: '#000000',
    captionBg: '#000000',
    captionText: '#ffd23f',
    info: '#7cc4ff',
    ok: '#5cf2a0',
    fail: '#ff8a80',
    warn: '#ffd23f',
    muted: '#b8b8b8',
    titleScale: 1.12,
    captionScale: 1.18,
  },
  izometrik: {
    name: 'İzometrik · açık zemin',
    bg: '#f3efe6',
    glowA: '#f3efe6',
    glowB: '#f3efe6',
    grid: '#00000000',
    dots: '#2a2f3a24',
    vignette: '#f3efe6',
    title: '#1f232b',
    number: '#b4441c',
    rule: '#b8b0a0',
    label: '#262a33',
    panel: '#fffdf8',
    captionBg: '#fffdf8',
    captionText: '#1f232b',
    info: '#2a65a8',
    ok: '#1d7550',
    fail: '#be3220',
    warn: '#8f5400',
    muted: '#6b6658',
    titleScale: 1,
    captionScale: 1,
    flat: 'light',
  },
  'izometrik-gece': {
    name: 'İzometrik · gece mavisi',
    bg: '#080d1a',
    glowA: '#263465',
    glowB: '#0a3767',
    grid: '#718bd81b',
    dots: '#8eaeed39',
    vignette: '#060915',
    title: '#f6f7ff',
    number: '#68efbb',
    rule: '#64748a',
    label: '#edf3ff',
    panel: '#0c1527',
    captionBg: '#030713',
    captionText: '#ffffff',
    info: '#439cff',
    ok: '#38e7b5',
    fail: '#ff605e',
    warn: '#ffba50',
    muted: '#8190ab',
    titleScale: 1,
    captionScale: 1,
    flat: 'dark',
  },
} satisfies Record<string, Theme>
export type ThemeId = keyof typeof themes
export const themeIds = Object.keys(themes) as ThemeId[]
export const defaultThemeId: ThemeId = 'gece'
export const theme = (id?: string): Theme =>
  themes[(id as ThemeId) in themes ? (id as ThemeId) : defaultThemeId]

// WCAG 2.x relative luminance and contrast ratio. Alpha is ignored: text sits on solid fills.
function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
export function contrast(a: string, b: string) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}
// Every text colour against the surface it is drawn on. The product target is 4.5:1.
export function textPairs(t: Theme): [string, string, string][] {
  return [
    ['Başlık', t.title, t.bg],
    ['Sahne numarası', t.number, t.bg],
    ['Düğüm etiketi', t.label, t.bg],
    ['Altyazı', t.captionText, t.captionBg],
    ['Durum · bilgi', t.info, t.panel],
    ['Durum · başarı', t.ok, t.panel],
    ['Durum · hata', t.fail, t.panel],
    ['Durum · uyarı', t.warn, t.panel],
    ['Satır numarası', t.muted, t.panel],
  ]
}
export const lowContrast = (t: Theme) =>
  textPairs(t)
    .map(([name, fg, bg]) => ({ name, ratio: contrast(fg, bg) }))
    .filter((p) => p.ratio < 4.5)
