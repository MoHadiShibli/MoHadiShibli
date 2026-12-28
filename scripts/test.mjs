// node --test scripts/test.mjs
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'
import { draw, pushed } from './draw.mjs'
import { columns } from './font.mjs'
import { bits, read, wave } from './signal.mjs'
import { remember, requests, TITLE, update } from './update.mjs'

const file = name => readFileSync(new URL(name, import.meta.url), 'utf8')
const data = JSON.parse(file('display.json')), moving = file('display.svg'), calm = file('display-still.svg')
const calendar = (from, days, lit = {}) => {
  const weeks = []
  for (let i = 0; i < days; i++) {
    const date = new Date(Date.parse(from) + i * 864e5).toISOString().slice(0, 10), weekday = new Date(date).getUTCDay()
    if (!i || !weekday) weeks.push({ contributionDays: [] })
    weeks.at(-1).contributionDays.push({ date, weekday, contributionLevel: lit[date] ?? 'NONE' })
  }
  return { weeks }
}
const YEAR = calendar('2026-01-04', 358, { '2026-12-25': 'FOURTH_QUARTILE', '2026-01-05': 'FOURTH_QUARTILE' })
const show = (more = {}, template = moving) => draw(template, data, { calendar: YEAR, push: '2026-12-23T16:51:17Z', visitor: null, ...more })
const broken = svg => /<!--|undefined|NaN/.test(svg.replace(/base64,[^"]+/g, ''))
const groups = (svg, name) => svg.split(`<g class="${name}" style="--c:`).slice(1).map(g => g.split('</g>')[0])

test('the display shows the last 26 weeks, each day at its own lamp', () => {
  const days = groups(show(), 'd')
  assert.equal(days.length, 2)                              // one lit day and today; the day in January is long gone
  assert(days[0].startsWith('24"') && days[0].includes('#n4'))
  assert.equal(show().match(/<path transform="translate\([\d.]+ 131\)"/g).length, 6)
})

test('a calendar that begins or ends in the middle of a week still fits', () => {
  assert.equal(groups(show({ calendar: calendar('2026-12-23', 3, { '2026-12-23': 'FIRST_QUARTILE' }) }), 'd').length, 1)
})

test('an unknown level stops the script instead of drawing nonsense', () => {
  assert.throws(() => show({ calendar: calendar('2026-12-20', 7, { '2026-12-22': 'FIFTH' }) }), /FIFTH/)
})

test('no placeholder is left and no value is missing', () => {
  for (const svg of [show(), show({ visitor: 'octocat', push: null }), show({}, calm), show({ visitor: 'octocat' }, calm)])
    assert(!broken(svg))
})

test('the signal is the text: it can be read back from the bits and from the drawn line', () => {
  const text = pushed('2026-12-23T16:51:17Z')
  assert.equal(text, 'Last push 23 Dec 2026')
  assert.equal(read(bits(text)), text)
  const drawn = [], steps = [...wave(bits(text), 1, 5, 9).matchAll(/H(\d+)V(\d)/g)].map(m => [+m[1], +(m[2] === '5')])
  for (let i = 0, now = 1; i < text.length * 10; i++) { now = steps.find(([x]) => x === i)?.[1] ?? now; drawn.push(now) }
  assert.equal(read(drawn), text)
})

test('the date follows the calendar in Saudi Arabia, in every month', () => {
  assert.equal(pushed('2026-12-31T21:30:00Z'), 'Last push 1 Jan 2027')
  for (let m = 1; m <= 12; m++) assert(!show({ push: `2026-${String(m).padStart(2, '0')}-10T00:00:00Z` }).includes('undefined'))
})

test('without a visitor the days stay, with one the name runs through', () => {
  assert.equal(groups(show(), 'v').length, 2)
  const svg = show({ visitor: 'octocat' })
  assert.equal(groups(svg, 'v').length, 7)
  const lit = columns('HI OCTOCAT').reduce((sum, c) => sum + c.toString(2).replaceAll('0', '').length, 0)
  assert.equal(svg.split('id="p0"')[1].split('id="glass"')[0].split('<image')[0].match(/#n4/g).length, lit)
})

test('the longest and strangest possible names can be drawn', () => {
  for (const visitor of ['a'.repeat(39), 'A-b-C_9', '0123456789', 'abcdefghijklmnopqrstuvwxyz']) assert(!broken(show({ visitor })))
})

const ask = (number, login, title = TITLE, is_bot = false) => ({ number, title, author: { login, is_bot } })

test('only the fixed title and real account names count', () => {
  const bad = [ask(1, 'eve', 'Put my name on the display; rm -rf /'), ask(2, 'eve', 'a bug'), ask(3, '<script>'), ask(4, 'a b'), ask(5, '$(id)'), ask(6, 'x'.repeat(40)), ask(7, 'robot', TITLE, true), { number: 8, title: TITLE, author: null }]
  assert.deepEqual(requests(bad), [])
})

test('everyone who asked gets an answer, the latest one is shown', () => {
  const asked = requests([ask(9, 'second'), ask(4, 'first')])
  assert.deepEqual(asked, [{ number: 4, login: 'first' }, { number: 9, login: 'second' }])
  assert.equal(remember({}, asked, [], 'me').visitor, 'second')
})

test('what is missing stays as it was, clearing takes the name off, the profile itself is no push', () => {
  const before = { visitor: 'old', push: '2026-01-01T00:00:00Z' }
  assert.deepEqual(remember(before, [], [], 'me'), before)
  assert.deepEqual(remember(before, [], [{ name: 'Me', pushedAt: '2026-12-01T00:00:00Z' }], 'me'), before)
  assert.equal(remember(before, [], [{ name: 'other', pushedAt: '2026-02-01T00:00:00Z' }], 'me').push, '2026-02-01T00:00:00Z')
  assert.equal(remember(before, [{ number: 1, login: 'new' }], [], 'me', true).visitor, null)
})

test('a new picture gets a new name, the README follows and only the one before is kept', () => {
  const dir = mkdtempSync(join(tmpdir(), 'board-')), root = pathToFileURL(`${dir}/`)
  try {
    for (const name of ['README.md', 'scripts', 'state.json']) cpSync(new URL(`../${name}`, import.meta.url), join(dir, name), { recursive: true })
    const account = { user: { login: 'me', repositories: { nodes: [] }, contributionsCollection: { contributionCalendar: YEAR } } }
    const seen = []
    for (const login of ['one', 'two', 'three', 'three']) {
      update(root, account, [{ number: 1, login }])
      const shown = readFileSync(join(dir, 'README.md'), 'utf8').match(/board\/\w+(-still)?\.svg/g)
      assert.equal(shown.length, 2)
      for (const picture of shown) assert(readFileSync(join(dir, picture), 'utf8').startsWith('<svg'))
      seen.push(shown[1])
    }
    assert.equal(new Set(seen).size, 3)
    assert.equal(readdirSync(join(dir, 'board')).length, 4)
    writeFileSync(join(dir, 'README.md'), 'no picture')
    assert.throws(() => update(root, account, []), /no board/)
  } finally { rmSync(dir, { recursive: true }) }
})
