// Command-line rendering (S39): YAML and .akis in, MP4, captions and sheets out, with the
// same checks as the studio. Usage: node tests/render.mjs
import { spawnSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { strToU8, zipSync } from 'fflate'
import assert from 'node:assert/strict'

const script = resolve('scripts/render.mjs')
const env = {
  ...process.env,
  CHROMIUM_PATH:
    process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : ''),
}
const dir = mkdtempSync(join(tmpdir(), 'akis-render-'))
const run = (...args) => {
  const r = spawnSync(process.execPath, [script, ...args], { env, encoding: 'utf8', timeout: 240000 })
  return { code: r.status, out: r.stdout + r.stderr }
}
// One second of a quiet tone as 48 kHz mono WAV.
function wav(seconds = 1) {
  const rate = 48000,
    n = rate * seconds
  const b = Buffer.alloc(44 + n * 2)
  b.write('RIFF', 0)
  b.writeUInt32LE(36 + n * 2, 4)
  b.write('WAVEfmt ', 8)
  b.writeUInt32LE(16, 16)
  b.writeUInt16LE(1, 20)
  b.writeUInt16LE(1, 22)
  b.writeUInt32LE(rate, 24)
  b.writeUInt32LE(rate * 2, 28)
  b.writeUInt16LE(2, 32)
  b.writeUInt16LE(16, 34)
  b.write('data', 36)
  b.writeUInt32LE(n * 2, 40)
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(i / 20) * 3000), 44 + i * 2)
  return b
}
const yaml = (label = 'Kuyruk') =>
  [
    'name: Komut satırı',
    'scenes:',
    '  - title: Kuyruk ve işçi',
    '    kind: flow',
    '    seconds: 2',
    '    voice: ses-01.wav',
    '    diagram:',
    '      nodes:',
    '        - { id: q, label: ' + label + ', item: queue, x: 450, y: 450 }',
    '        - { id: w, label: İşçi, x: 1150, y: 450 }',
    '      edges: [q -> w]',
    '    events:',
    '      - { t: 0.2, focus: q }',
    '      - { t: 0.2, camera: q }',
    '    cues:',
    '      - { from: 0.1, to: 1.6, text: İş kuyruğa düşer. }',
    '  - title: Bitti',
    '    kind: text',
    '    seconds: 1',
    '',
  ].join('\n')
const hasAudio = (file) => readFileSync(file).includes('mp4a')

try {
  // YAML with its recording next to it: both formats, captions and sheets.
  const a = join(dir, 'a')
  mkdirSync(a)
  writeFileSync(join(a, 'bolum.yaml'), yaml())
  writeFileSync(join(a, 'ses-01.wav'), wav())
  let r = run(join(a, 'bolum.yaml'), '--height', '720', '--sheet')
  assert.equal(r.code, 0, r.out)
  assert.deepEqual(readdirSync(a).sort(), [
    'bolum-16x9.mp4',
    'bolum-9x16.mp4',
    'bolum-kareler-16x9.png',
    'bolum-kareler-9x16.png',
    'bolum.srt',
    'bolum.vtt',
    'bolum.yaml',
    'ses-01.wav',
  ])
  for (const f of ['bolum-16x9.mp4', 'bolum-9x16.mp4']) {
    const head = readFileSync(join(a, f)).subarray(4, 8).toString()
    assert.equal(head, 'ftyp', f)
    assert.ok(hasAudio(join(a, f)), f + ' has the recording')
  }
  assert.match(
    readFileSync(join(a, 'bolum.srt'), 'utf8'),
    /00:00:00,100 --> 00:00:01,600\nİş kuyruğa düşer\./,
  )
  assert.match(readFileSync(join(a, 'bolum.vtt'), 'utf8'), /^WEBVTT/)
  assert.match(r.out, /2 sahne · 3 sn/)

  // A missing recording is named, and the video is still made, silent.
  const b = join(dir, 'b')
  mkdirSync(b)
  writeFileSync(join(b, 'bolum.yaml'), yaml())
  r = run(
    join(b, 'bolum.yaml'),
    '--format',
    '16x9',
    '--height',
    '720',
    '--scene',
    '1',
    '--out',
    join(b, 'cikti'),
  )
  assert.equal(r.code, 0, r.out)
  assert.match(r.out, /Bulunamayan kayıtlar: ses-01\.wav/)
  assert.deepEqual(readdirSync(join(b, 'cikti')).sort(), ['bolum-16x9.mp4', 'bolum.srt', 'bolum.vtt'])
  assert.ok(!hasAudio(join(b, 'cikti', 'bolum-16x9.mp4')))

  // A YAML mistake is reported by line and nothing is written.
  writeFileSync(join(b, 'bozuk.yaml'), yaml().replace('camera: q', 'camera: yok'))
  r = run(join(b, 'bozuk.yaml'), '--out', join(b, 'bozuk'))
  assert.equal(r.code, 1)
  assert.match(r.out, /Proje okunamadı:\n {2}\d+\. satır · .*"yok" düğümü yok/)
  assert.ok(!existsSync(join(b, 'bozuk')))

  // Privacy: an address in a label stops the run; a blocked name too; --force renders anyway.
  writeFileSync(join(b, 'adres.yaml'), yaml('www.kuyruk.dev'))
  r = run(join(b, 'adres.yaml'), '--out', join(b, 'adres'))
  assert.equal(r.code, 1)
  assert.match(r.out, /Gizlilik · Sahne 1 · Diyagram · Bağlantı, adres/)
  assert.ok(!existsSync(join(b, 'adres')))
  writeFileSync(join(b, 'yasak.txt'), 'Gizli Proje\nkuyruk\n')
  r = run(join(b, 'bolum.yaml'), '--block', join(b, 'yasak.txt'), '--check')
  assert.equal(r.code, 1)
  assert.match(r.out, /Yasaklı bir ad bulundu/)
  r = run(
    join(b, 'adres.yaml'),
    '--force',
    '--format',
    '9x16',
    '--height',
    '720',
    '--out',
    join(b, 'adres'),
  )
  assert.equal(r.code, 0, r.out)
  assert.match(r.out, /--force ile yine de üretildi/)
  assert.ok(existsSync(join(b, 'adres', 'adres-9x16.mp4')))

  // --strict turns readability findings into a failure; without it they are only listed.
  // Two nodes on top of each other: their labels collide.
  writeFileSync(join(b, 'uzun.yaml'), yaml('Uzun kuyruk adı').replace('x: 1150', 'x: 560'))
  r = run(join(b, 'uzun.yaml'), '--check', '--strict')
  assert.equal(r.code, 1, r.out)
  assert.match(r.out, /Okunurluk:\n {2}Sahne 1 · /)
  assert.equal(run(join(b, 'uzun.yaml'), '--check').code, 0)

  // Reading time (S53): a note that leaves before it can be read is listed with its second.
  writeFileSync(
    join(b, 'kisa.yaml'),
    yaml().replace(
      '      - { t: 0.2, camera: q }',
      '      - { t: 0.2, camera: q }\n      - { t: 1, note: q, text: Kuyruk dolarsa işçi yetişemez }',
    ),
  )
  r = run(join(b, 'kisa.yaml'), '--check')
  assert.equal(r.code, 0, r.out)
  assert.match(r.out, /Sahne 1 · Süre · Not 1,0 sn'de 1,0 sn kalıyor, okumak 3,4 sn ister/)

  // A .akis backup with the recording inside.
  const zip = zipSync(
    { 'project.yaml': strToU8(yaml()), 'ses-01.wav': new Uint8Array(wav()) },
    { level: 0 },
  )
  writeFileSync(join(dir, 'yedek.akis'), zip)
  r = run(
    join(dir, 'yedek.akis'),
    '--format',
    '16x9',
    '--height',
    '720',
    '--plain',
    '--out',
    join(dir, 'z'),
  )
  assert.equal(r.code, 0, r.out)
  assert.ok(hasAudio(join(dir, 'z', 'yedek-16x9.mp4')))
  assert.doesNotMatch(r.out, /Bulunamayan/)

  // Captions from the narration (S40). Speech in the recording: 0.3–2.5 s and 4–7 s.
  const c = join(dir, 'c')
  mkdirSync(c)
  const talk = wav(8)
  for (let i = 0; i < 48000 * 8; i++) {
    const t = i / 48000
    const on = (t >= 0.3 && t < 2.5) || (t >= 4 && t < 7)
    talk.writeInt16LE(on ? Math.round(Math.sin(i / 9) * 6000) : 0, 44 + i * 2)
  }
  writeFileSync(join(c, 'ses-01.wav'), talk)
  writeFileSync(
    join(c, 'metin.yaml'),
    [
      'name: Metinden altyazı',
      'scenes:',
      '  - title: Sesli',
      '    kind: text',
      '    seconds: 8',
      '    voice: ses-01.wav',
      '    say: Önce sayıyoruz. Sonra iki deponun sonucunu yan yana karşılaştırıyoruz.',
      '  - title: Sessiz',
      '    kind: flow',
      '    seconds: 4',
      '    say: ' + 'Bu sahnenin metni dört saniyeye sığmayacak kadar uzun bir anlatım. '.repeat(3),
      '    events:',
      '      - { t: 3.5, type: hold }',
      '',
    ].join('\n'),
  )
  r = run(join(c, 'metin.yaml'), '--format', '16x9', '--height', '720')
  assert.equal(r.code, 0, r.out)
  assert.match(r.out, /Konuşma metninden altyazı · 2 sahne/)
  assert.match(r.out, /Sahne 2 · metin ~\d+ sn, sahne 4 sn/)
  const srt = readFileSync(join(c, 'metin.srt'), 'utf8')
  // The second sentence starts when the second burst of speech starts.
  assert.match(srt, /00:00:00,300 --> 00:00:0[23],\d+\nÖnce sayıyoruz\./)
  assert.match(srt, /00:00:04,000 --> 00:00:07,000\nSonra iki deponun/)
  // A Shorts cut: a range and a list, in the order given.
  r = run(join(c, 'metin.yaml'), '--scene', '2,1', '--check')
  assert.equal(r.code, 0, r.out)
  assert.match(r.out, /2 sahne · 12 sn/)
  assert.equal(run(join(c, 'metin.yaml'), '--scene', '1-3', '--check').code, 1)
  assert.equal(run(join(c, 'metin.yaml'), '--scene', '2-1', '--check').code, 2)
  r = run(join(c, 'metin.yaml'), '--format', '16x9', '--height', '720', '--fit', '--check')
  assert.equal(r.code, 0, r.out)
  assert.doesNotMatch(r.out, /metin ~/)
  assert.doesNotMatch(r.out, /· 12 sn/)
  r = run(
    join(c, 'metin.yaml'),
    '--format',
    '16x9',
    '--height',
    '720',
    '--no-say',
    '--out',
    join(c, 'yok'),
  )
  assert.equal(r.code, 0, r.out)
  assert.ok(!existsSync(join(c, 'yok', 'metin.srt')))

  // Sound effects (S49): each event is heard on its own frame; under speech the effect stays
  // at least 12 dB below the voice; sfx: false leaves the audio as it was.
  const e = join(dir, 'e')
  mkdirSync(e)
  const speak = wav(4)
  for (let i = 0; i < 48000 * 4; i++)
    speak.writeInt16LE(i < 48000 * 2 ? Math.round(Math.sin(i / 9) * 6000) : 0, 44 + i * 2)
  writeFileSync(join(e, 'ses-02.wav'), speak)
  const fx = (on) =>
    [
      'name: Efekt',
      ...(on === null ? [] : ['sfx: ' + on]),
      'scenes:',
      '  - title: Sessiz',
      '    kind: flow',
      '    seconds: 4',
      '    diagram:',
      '      nodes:',
      '        - { id: q, label: Kuyruk, item: queue, x: 450, y: 450 }',
      '        - { id: w, label: İşçi, x: 1150, y: 450 }',
      '      edges: [q -> w]',
      '    events:',
      '      - { t: 1, state: w, is: fail }',
      '      - { t: 2.5, count: İstek, value: 3 }',
      '  - title: Sesli',
      '    kind: flow',
      '    seconds: 4',
      '    voice: ses-02.wav',
      '    diagram:',
      '      nodes:',
      '        - { id: q, label: Kuyruk, item: queue, x: 450, y: 450 }',
      '        - { id: w, label: İşçi, x: 1150, y: 450 }',
      '      edges: [q -> w]',
      '    events:',
      '      - { t: 1, state: w, is: fail }',
      '      - { t: 3, state: w, is: ok }',
      '',
    ].join('\n')
  const pcm = (file) => {
    const r = spawnSync(
      'ffmpeg',
      ['-v', 'error', '-i', file, '-f', 'f32le', '-ac', '1', '-ar', '48000', '-'],
      {
        maxBuffer: 1 << 26,
      },
    )
    assert.equal(r.status, 0, String(r.stderr))
    return new Float32Array(r.stdout.buffer, r.stdout.byteOffset, r.stdout.length / 4)
  }
  const outputs = {}
  for (const [name, on] of [
    ['acik', 'true'],
    ['kapali', 'false'],
    ['yok', null],
  ]) {
    writeFileSync(join(e, name + '.yaml'), fx(on))
    r = run(join(e, name + '.yaml'), '--format', '16x9', '--height', '720')
    assert.equal(r.code, 0, r.out)
    outputs[name] = pcm(join(e, name + '-16x9.mp4'))
  }
  const peak = (x, a, b) => {
    let p = 0
    for (let i = Math.round(a * 48000); i < Math.round(b * 48000) && i < x.length; i++)
      p = Math.max(p, Math.abs(x[i]))
    return p
  }
  const onset = (x, from, to) => {
    for (let i = Math.round(from * 48000); i < Math.round(to * 48000); i++)
      if (Math.abs(x[i]) > 0.01) return i / 48000
    return null
  }
  const on = outputs.acik,
    off = outputs.kapali
  assert.deepEqual(off, outputs.yok, 'sfx: false changes nothing')
  // Scene 1 has no recording: before S49 it was silent, now it has the effects.
  assert.ok(peak(off, 0, 3.8) < 1e-3)
  const measured = []
  for (const t of [1, 2.5, 7]) {
    const at = onset(on, t - 0.1, t + 0.2)
    assert.ok(at !== null, 'effect at ' + t)
    measured.push(at - t)
    assert.ok(Math.abs(at - t) <= 1 / 30, 'effect at ' + t + ' starts at ' + at)
  }
  // Scene 2: a fail at 5 s, under speech. The effect is the difference of the two renders.
  const diff = on.map((v, i) => v - (off[i] ?? 0))
  const under = 20 * Math.log10(peak(diff, 5, 5.4) / peak(off, 4.95, 5.45))
  const alone = 20 * Math.log10(peak(diff, 1, 1.4) / peak(off, 4.95, 5.45))
  assert.ok(under <= -12, 'effect under speech ' + under.toFixed(1) + ' dB')
  console.log(
    'S49 effects: onsets ' +
      measured.map((d) => (d * 1000).toFixed(0) + ' ms').join(', ') +
      ' · under speech ' +
      under.toFixed(1) +
      ' dB, alone ' +
      alone.toFixed(1) +
      ' dB next to the voice peak',
  )

  // Cold open (S48): the strongest moment goes in front for 3 s; --no-hook and hook: false leave
  // the video as it was.
  const probe = (file) =>
    Number(
      spawnSync(
        'ffprobe',
        ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file],
        {
          encoding: 'utf8',
        },
      ).stdout,
    )
  writeFileSync(join(e, 'kanca.yaml'), fx('true').replace('sfx: true', 'sfx: true\nhook: true'))
  r = run(join(e, 'kanca.yaml'), '--format', '16x9', '--height', '720')
  assert.equal(r.code, 0, r.out)
  assert.match(r.out, /Soğuk açılış · Sahne [12], \d+(,\d)?\. saniyeden 3 sn/)
  assert.match(r.out, /2 sahne · 11 sn/)
  assert.ok(Math.abs(probe(join(e, 'kanca-16x9.mp4')) - 11) < 0.1)
  const hooked = pcm(join(e, 'kanca-16x9.mp4'))
  // The opening's effects are heard, then the episode as before, 3 s later.
  assert.ok(peak(hooked, 0, 2.2) > 0.05)
  const later = onset(hooked, 3 + 0.9, 3 + 1.2)
  assert.ok(later !== null && Math.abs(later - 4) <= 1 / 30, 'first event of scene 1 at ' + later)
  r = run(
    join(e, 'kanca.yaml'),
    '--format',
    '16x9',
    '--height',
    '720',
    '--no-hook',
    '--out',
    join(e, 'kancasiz'),
  )
  assert.equal(r.code, 0, r.out)
  assert.doesNotMatch(r.out, /Soğuk açılış/)
  assert.deepEqual(pcm(join(e, 'kancasiz', 'kanca-16x9.mp4')), outputs.acik)
  writeFileSync(join(e, 'sakin.yaml'), yaml().replace('scenes:', 'hook: true\nscenes:'))
  writeFileSync(join(e, 'ses-01.wav'), wav())
  r = run(join(e, 'sakin.yaml'), '--check')
  assert.match(r.out, /Soğuk açılış · çarpıcı bir an bulunamadı/)

  // Animations locked to the recording (S45). The draft planned the sentences at 0.3, 4 and
  // 8.7 s; the speaker starts them at 0.8, 5.6 and 11.5 s. The fail event of the second sentence
  // must sound with it, heard as the difference between renders with and without effects.
  const g = join(dir, 'g')
  mkdirSync(g)
  const take = wav(15)
  for (let i = 0; i < 48000 * 15; i++) {
    const t = i / 48000
    const on = (t >= 0.8 && t < 3.4) || (t >= 5.6 && t < 9.2) || (t >= 11.5 && t < 14.1)
    take.writeInt16LE(on ? Math.round(Math.sin(i / 9) * 6000) : 0, 44 + i * 2)
  }
  writeFileSync(join(g, 'ses-01.wav'), take)
  const locked = (on) =>
    [
      'name: Kilit',
      'sfx: ' + on,
      'scenes:',
      '  - title: Tekrar',
      '    kind: flow',
      '    seconds: 12',
      '    voice: ses-01.wav',
      '    say: Servis yavaşlar ve istekler birikir. Herkes aynı anda tekrar dener ve yük katlanır. Rastgele bekleme bu dalgayı dağıtır.',
      '    diagram:',
      '      nodes:',
      '        - { id: q, label: Kuyruk, item: queue, x: 450, y: 450 }',
      '        - { id: w, label: İşçi, x: 1150, y: 450 }',
      '      edges: [q -> w]',
      '    events:',
      '      - { t: 4, state: w, is: fail }',
      '',
    ].join('\n')
  const heard = {}
  for (const lock of [true, false])
    for (const on of [true, false]) {
      const name = (lock ? 'kilit' : 'serbest') + (on ? '-efekt' : '')
      writeFileSync(join(g, name + '.yaml'), locked(on))
      r = run(
        join(g, name + '.yaml'),
        '--format',
        '16x9',
        '--height',
        '720',
        '--fit',
        ...(lock ? [] : ['--no-lock']),
      )
      assert.equal(r.code, 0, r.out)
      if (lock) assert.match(r.out, /Hareketler kayda kilitlendi · 1 sahne/)
      else assert.doesNotMatch(r.out, /kilitlendi/)
      heard[name] = pcm(join(g, name + '-16x9.mp4'))
    }
  const effectAt = (a, b) => {
    for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - (b[i] ?? 0)) > 0.01) return i / 48000
    return null
  }
  const lockedAt = effectAt(heard['kilit-efekt'], heard.kilit)
  const freeAt = effectAt(heard['serbest-efekt'], heard.serbest)
  assert.ok(Math.abs(lockedAt - 5.6) <= 0.3, 'locked fail at ' + lockedAt)
  assert.ok(Math.abs(freeAt - 4) <= 0.05, 'unlocked fail at ' + freeAt)
  assert.ok(heard.kilit.length >= 48000 * 14.9, '--fit takes the recording length')
  console.log(
    'S45 lock: fail event at ' +
      lockedAt.toFixed(2) +
      ' s (sentence at 5.60 s), unlocked ' +
      freeAt.toFixed(2) +
      ' s',
  )

  // Usage mistakes.
  assert.equal(run().code, 2)
  assert.equal(run(join(a, 'bolum.yaml'), '--format', 'kare').code, 2)
  assert.equal(run(join(a, 'bolum.yaml'), '--scene', '9', '--check').code, 1)
  console.log(
    'Command-line render: YAML, .akis, recordings, captions, sheets, privacy and checks passed',
  )
} finally {
  rmSync(dir, { recursive: true, force: true })
}
