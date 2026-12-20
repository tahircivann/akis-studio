import { test } from 'node:test'
import assert from 'node:assert/strict'
import { themes, themeIds, contrast, lowContrast, theme } from '../src/theme.ts'
import { audit } from '../src/readability.ts'
import { kinds, styled } from '../src/model.ts'

test('every channel style keeps every text colour at 4.5:1 or more', () => {
  assert.equal(themeIds.length, 4)
  for (const id of themeIds) assert.deepEqual(lowContrast(themes[id]), [], id)
  assert.equal(Math.round(contrast('#ffffff', '#000000')), 21)
  assert.ok(lowContrast({ ...themes.gece, muted: '#333333' }).some((l) => l.name === 'Satır numarası'))
  assert.equal(theme('yok').name, themes.gece.name)
})
test('scene overrides win over the project style and can be removed', () => {
  const p = { theme: 'kontrast' }
  const [a, b] = styled(p, [{ id: 'a' }, { id: 'b', theme: 'gece' }])
  assert.equal(a.look, 'kontrast')
  assert.equal(b.look, 'gece')
  assert.equal(styled(p, [{ ...b, theme: undefined }])[0].look, 'kontrast')
})
test('long titles and captions are reported per scene and aspect, short ones pass', () => {
  const ok = kinds.map((kind) => ({
    id: kind,
    kind,
    title: 'İstek kotası',
    notes: '',
    seconds: 5,
    look: 'gece',
    cues: [{ from: 0, to: 2, text: 'Kısa ve okunur bir altyazı.' }],
  }))
  assert.deepEqual(audit(ok), [])
  const long = 'Çok uzun bir başlık: ığüşöç İĞÜŞÖÇ ile yeniden deneme ve geri çekilme stratejisi'
  const caption =
    'Bu altyazı bilerek çok uzun yazıldı; telefonda dört satırdan fazla tutar ve diyagramın, durum etiketinin üstüne biner, okunmaz.'
  const found = audit([
    { kind: 'flow', title: 'Kısa', seconds: 5, look: 'gece' },
    {
      kind: 'backoff',
      title: long,
      seconds: 5,
      look: 'kontrast',
      cues: [{ from: 0, to: 2, text: caption }],
    },
  ])
  assert.ok(found.every((f) => f.index === 1))
  assert.ok(found.some((f) => f.aspect === '16:9' && /Başlık sıkışıyor/.test(f.text)))
  assert.ok(found.some((f) => f.aspect === '9:16' && /Altyazı \d satır/.test(f.text)))
})

test('S55: the isometric look is light, flat and derives three face tones from one colour', async () => {
  const { tones, calmHue, blend } = await import('../src/iso.ts')
  const t = themes.izometrik
  assert.equal(t.flat, 'light')
  assert.equal(themes['izometrik-gece'].flat, 'dark')
  assert.equal(themes['izometrik-gece'].bg, themes.gece.bg)
  // A pale ground: black text on it reads at 10:1 or more.
  assert.ok(contrast(t.bg, '#000000') > 10)
  assert.equal(blend('#000000', '#ffffff', 0.5), '#808080')
  const v = tones(calmHue('#439cff'))
  assert.equal(v.left, '#5b8fd1')
  // Top lighter than the colour, the right side darker, the outline darker still.
  const lum = (h) => contrast(h, '#000000')
  assert.ok(lum(v.top) > lum(v.left) && lum(v.left) > lum(v.right) && lum(v.right) > lum(v.edge))
  // Unknown colours (theme state colours) pass through unchanged.
  assert.equal(calmHue('#be3220'), '#be3220')
})
