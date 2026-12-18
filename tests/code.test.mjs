import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  tokenize,
  secretInCode,
  invalidLinks,
  activeLink,
  relink,
  splitLine,
  longLines,
  windowFor,
  emptyCode,
  clipCode,
} from '../src/code.ts'
import { checkProject, makeProject, splitScene } from '../src/model.ts'

test('TypeScript, SQL and JSON are coloured locally, plain text stays plain', () => {
  const ts = tokenize("const key = req.headers['Idempotency-Key'] // tekrar", 'ts')
  assert.equal(ts[0].kind, 'keyword')
  assert.ok(ts.some((t) => t.kind === 'string' && t.text === "'Idempotency-Key'"))
  assert.equal(ts.at(-1).kind, 'comment')
  const sql = tokenize("INSERT INTO orders (key) VALUES ('k1') ON CONFLICT DO NOTHING", 'sql')
  assert.deepEqual(
    sql.filter((t) => t.kind === 'keyword').map((t) => t.text.toLowerCase()),
    ['insert', 'into', 'key', 'values', 'on', 'conflict', 'do', 'nothing'],
  )
  const json = tokenize('{"key": "k1", "count": 1}', 'json')
  assert.equal(json.find((t) => t.text === '"key"').kind, 'key')
  assert.equal(json.find((t) => t.text === '"k1"').kind, 'string')
  assert.deepEqual(tokenize('<script>alert(1)</script>', 'text'), [
    { text: '<script>alert(1)</script>', kind: 'plain' },
  ])
  // Every character survives tokenization.
  for (const line of ['a--b #x', '// yorum', "x = 'açık", 'SELECT 1 -- not']) {
    assert.equal(
      tokenize(line, 'ts')
        .map((t) => t.text)
        .join(''),
      line,
    )
    assert.equal(
      tokenize(line, 'sql')
        .map((t) => t.text)
        .join(''),
      line,
    )
  }
})
test('access data in code is caught, ordinary routes and env lookups are allowed', () => {
  for (const bad of [
    'const key = "sk_live_51HabcdefghijklmnOP"',
    'Authorization: Bearer abcdefghijklmnop.qrs',
    "password: 'hunter2hunter2'",
    'postgres://admin:pa55word@db:5432/app',
    'AKIAABCDEFGHIJKLMNOP',
    'const ip = "10.0.12.4"',
  ])
    assert.ok(secretInCode(bad), bad)
  for (const ok of [
    "fetch('/api/orders', { method: 'POST' })",
    'const token = process.env.API_TOKEN',
    "headers['Idempotency-Key'] = key",
    'password: <örnek>',
  ])
    assert.equal(secretInCode(ok), '', ok)
  const p = makeProject('Video', {
    scenes: [{ kind: 'flow', title: 'A', notes: '', seconds: 5 }],
    cards: [],
  })
  p.scenes[0].code = { ...emptyCode(), text: "fetch('/api/orders')" }
  assert.equal(checkProject(p, ''), '')
  p.scenes[0].code.text = 'token = "ghp_abcdefghijklmnopqrstuvwx"'
  assert.ok(checkProject(p, ''))
})
test('a link follows its line when code moves and is flagged when the line changes', () => {
  const code = {
    ...emptyCode(),
    text: 'a\nb\nc',
    links: [{ id: 'l', line: 1, node: 1, t: 2, text: 'b' }],
  }
  const moved = relink(code, 'x\na\nb\nc')
  assert.equal(moved.links[0].line, 2)
  assert.equal(invalidLinks(moved).size, 0)
  const changed = relink(code, 'a\nB\nc')
  assert.ok(invalidLinks(changed).has('l'))
  assert.equal(activeLink(changed, 3), null)
  assert.equal(activeLink(moved, 1.9), null)
  assert.equal(activeLink(moved, 2).line, 2)
})
test('long lines are split instead of shrunk, and the window follows the active line', () => {
  const long = "const response = await fetch('/api/orders', { method: 'POST', body })"
  const code = { ...emptyCode(), text: long }
  assert.equal(longLines(code, false).length, 1)
  const split = splitLine(long, 0, 46).split('\n')
  assert.equal(split.length, 2)
  assert.ok(split[0].length <= 46)
  assert.equal(split.join(' ').replace(/\s+/g, ' '), long)
  const many = { ...emptyCode(), text: Array.from({ length: 40 }, (_, i) => 'line ' + i).join('\n') }
  assert.deepEqual(windowFor(many, 30, false), { first: 26, last: 40 })
  assert.deepEqual(windowFor({ ...many, zoom: false, first: 5 }, 30, false), { first: 5, last: 19 })
})
test('a split keeps code links with their time', () => {
  const code = {
    ...emptyCode(),
    text: 'a',
    links: [1, 6].map((t, i) => ({ id: 'l' + i, line: 0, node: 0, t, text: 'a' })),
  }
  const [l, r] = splitScene([{ id: 's', kind: 'flow', title: 'A', notes: '', seconds: 10, code }], 0, 4)
  assert.deepEqual(
    l.code.links.map((x) => x.t),
    [1],
  )
  assert.deepEqual(
    r.code.links.map((x) => x.t),
    [2],
  )
  assert.equal(clipCode(undefined, 0, 1), undefined)
})
