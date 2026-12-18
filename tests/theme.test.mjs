import { test } from 'node:test'
import assert from 'node:assert/strict'
import { themes, themeIds, contrast, lowContrast, theme } from '../src/theme.ts'
import { audit } from '../src/readability.ts'
import { kinds, styled } from '../src/model.ts'

test('both channel styles keep every text colour at 4.5:1 or more', () => {
  assert.equal(themeIds.length, 2)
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
