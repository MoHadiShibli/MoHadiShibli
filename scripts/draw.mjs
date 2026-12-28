// Fills the board's picture with what changes: the days, the date of the last push and the latest visitor.
import { bits, wave } from './signal.mjs'
import { columns } from './font.mjs'

const LEVELS = ['NONE', 'FIRST_QUARTILE', 'SECOND_QUARTILE', 'THIRD_QUARTILE', 'FOURTH_QUARTILE']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const COLUMNS = 26
const month = date => MONTHS[date.slice(5, 7) - 1]
const short = (v, places = 1) => +v.toFixed(places)

/** "Last push 23 Dec 2026", by the calendar in Saudi Arabia. */
export function pushed(at) {
  const day = new Date(Date.parse(at) + 3 * 36e5)
  return `Last push ${day.getUTCDate()} ${MONTHS[day.getUTCMonth()]} ${day.getUTCFullYear()}`
}

function lamps(calendar, { rows, months }, guest) {
  const weeks = calendar.weeks.slice(-COLUMNS)
  const today = weeks.at(-1).contributionDays.at(-1).date
  const x = (column, row) => rows[row][0] + rows[row][1] * column
  const first = weeks.map(week => month(week.contributionDays[0].date))

  // a month's name stands over its first full week, unless the next one follows too closely
  const names = first.flatMap((name, c) => (c ? name !== first[c - 1] : name === first[2])
    ? `<path transform="translate(${short(x(c, 0) - 14)} 131)" d="${months[name]}"/>` : [])

  const days = weeks.map((week, c) => {
    const lit = week.contributionDays.map(({ date, weekday, contributionLevel }) => {
      const level = LEVELS.indexOf(contributionLevel)
      if (level < 0) throw new Error(`unknown level ${contributionLevel}`)
      if (date !== today && !level) return ''
      const lamp = `<use href="#n${level || 2}" x="${short(x(c, weekday))}" y="${short(rows[weekday][2])}"/>`
      return date === today ? `<g class="t">${lamp}</g>` : lamp
    }).join('')
    return lit && `<g class="d" style="--c:${c}">${lit}</g>`
  }).join('')
  // without a visitor the days stay lit during the visitor's part of the loop
  return [`<g fill="#b9bcc0">${names.join('')}</g>`, guest ? days : days + days.replaceAll('class="d"', 'class="v"')]
}

/** The name runs from right to left, one column of lamps at a time. The board lies in perspective, so every row has its own step. */
function passing(name, { rows, loop: [on, loop], guest: [from, to] }) {
  const word = columns(`HI ${name}`), steps = COLUMNS + word.length
  const p = t => short(100 * t / loop, 3)
  return rows.map(([x0, step, y], r) => {
    const lit = word.flatMap((column, i) => column >> r & 1 ? `<use href="#n4" x="${short(x0 + i * step)}" y="${short(y)}"/>` : []).join('')
    const box = `<clipPath id="p${r}"><path d="M${short(x0 - step / 2)} ${short(y - 40)}h${short(COLUMNS * step)}v80h${short(-COLUMNS * step)}z"/></clipPath>`
    const style = `<style>.p${r}{animation:p${r} ${loop}s ${on}s infinite both}@keyframes p${r}{0%,${p(from)}%{transform:translateX(${short(COLUMNS * step, 2)}px);animation-timing-function:steps(${steps})}${p(to)}%,to{transform:translateX(${short(-word.length * step, 2)}px)}}</style>`
    return `${style}${box}<g class="v" style="--c:0" clip-path="url(#p${r})"><g class="p${r}">${lit}</g></g>`
  }).join('')
}

/** The signal runs through, and each letter shows up once its last bit has passed the reading point. */
function decoder(text, { glyphs, loop: [on, loop], signal: s }) {
  const line = bits(text), wide = s.ratio / 32, n = v => short(v, 4)
  const read = s.ratio * .84, end = read - line.length * wide, travel = s.ratio - end
  const p = t => short(100 * t / loop, 3)
  const when = i => `style="animation-delay:${short(on + s.start + s.run * (s.ratio + (i + 1) * 10 * wide - read) / travel, 2)}s"`
  const frame = ([a, b, c, d, e, f]) => `matrix(${a} ${b} ${c} ${d} ${e} ${f})`
  const glyph = ch => glyphs[ch] ?? (() => { throw new Error(`no letter for ${ch}`) })()

  const path = wave(line, wide, s.high, s.low)
  const beam = [['#ff5a10', .1, 26], ['#ff5a10', .2, 13], ['#ff7a30', 1, 4.6]].map(([colour, opacity, width]) => `<path d="${path}" stroke="${colour}" stroke-opacity="${opacity}" stroke-width="${n(width / s.line[0])}"/>`).join('')
  const letters = [...text].map((ch, i) => {
    const at = i * 10 * wide, mark = `<path d="M${n(at + wide)} .43v.03h${n(8 * wide)}v-.03" stroke="#fff" stroke-opacity=".4" stroke-width="${n(2 / s.line[0])}"/>`
    return mark + (ch === ' ' ? '' : `<g class="c" ${when(i)}><path transform="translate(${n(at + 5 * wide - glyph(ch)[1] * .0425)} .56)scale(.085)" d="${glyph(ch)[0]}" fill="#e9e6e2"/></g>`)
  }).join('')

  const size = .145, width = [...text].reduce((sum, ch) => sum + glyph(ch)[1] * size, 0)
  let x = (s.ratio - width) / 2
  const words = [...text].map((ch, i) => {
    const out = ch === ' ' ? '' : `<g class="c" ${when(i)}><path transform="translate(${n(x)} .05)scale(${size})" d="${glyph(ch)[0]}"/></g>`
    x += glyph(ch)[1] * size
    return out
  }).join('')
  // a frame fitted to the height .27 begins there, the signal's own heights begin at the top of the glass
  return `<style>.c{opacity:0;animation:c ${loop}s step-end infinite}@keyframes c{0%{opacity:1}50%{opacity:0}}.z{animation:z ${loop}s ${on}s linear infinite both}@keyframes z{0%,${p(s.start)}%{transform:translateX(${n(s.ratio)}px)}${p(s.start + s.run)}%,to{transform:translateX(${n(end)}px)}}</style>`
    + `<g transform="${frame(s.line)}translate(0 -.27)" fill="none"><g class="z">${beam}${letters}</g></g><g transform="${frame(s.text)}" fill="#ff7a30">${words}</g>`
}

/** template: display.svg, or display-still.svg for visitors who asked their system for less motion. */
export function draw(template, data, { calendar, push, visitor }) {
  const [months, days] = lamps(calendar, data, visitor || !template.includes('<!--guest-->'))
  const parts = { months, days, guest: visitor ? passing(visitor, data) : '', signal: push ? decoder(pushed(push), data) : '' }
  return template.replace(/<!--(\w+)-->/g, (_, part) => parts[part])
}
