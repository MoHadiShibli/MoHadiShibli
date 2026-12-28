// The text on the oscilloscope as the line really carries it: one start bit, eight data bits with the lowest first, one stop bit.
export const bits = text => [...text].flatMap(c => {
  const code = c.charCodeAt(0)
  if (code > 126 || code < 32) throw new Error(`cannot send ${JSON.stringify(c)}`)
  return [0, ...Array.from({ length: 8 }, (_, i) => code >> i & 1), 1]
})

export const read = line => String.fromCharCode(...Array.from({ length: line.length / 10 }, (_, k) => {
  const frame = line.slice(k * 10, k * 10 + 10)
  if (frame[0] !== 0 || frame[9] !== 1) throw new Error(`broken frame ${k}`)
  return frame.slice(1, 9).reduce((sum, bit, i) => sum + (bit << i), 0)
}))

/** The square wave: each bit is `wide`, high is `top`, low is `low`. The line rests high before and after. */
export function wave(line, wide, top, low) {
  const n = v => +v.toFixed(4)
  let path = `M${n(-wide * 40)} ${top}H0`, now = 1
  line.forEach((bit, i) => { if (bit !== now) { path += `H${n(i * wide)}V${bit ? top : low}`; now = bit } })
  return `${path}H${n(line.length * wide + wide * 40)}`
}
