// Letters five lamps wide and seven high. One byte for each column, its lowest bit is the top lamp. GitHub names need nothing else.
const FONT = {
  0: '3e5149453e', 1: '427f40', 2: '4261514946', 3: '2141454b31', 4: '1814127f10', 5: '2745454539', 6: '3c4a494930', 7: '0171090503', 8: '3649494936', 9: '064949291e',
  A: '7e1111117e', B: '7f49494936', C: '3e41414122', D: '7f4141221c', E: '7f49494941', F: '7f09090901', G: '3e4149497a', H: '7f0808087f', I: '417f41', J: '2040413f01',
  K: '7f08142241', L: '7f40404040', M: '7f020c027f', N: '7f0408107f', O: '3e4141413e', P: '7f09090906', Q: '3e4151215e', R: '7f09192946', S: '4649494931', T: '01017f0101',
  U: '3f4040403f', V: '1f2040201f', W: '3f4038403f', X: '6314081463', Y: '0708700807', Z: '6151494543', '-': '08080808', _: '40404040', ' ': '0000',
}

/** The columns of a line, with a dark one after each letter. */
export const columns = text => [...text.toUpperCase()].flatMap(ch => {
  if (!Object.hasOwn(FONT, ch)) throw new Error(`no letter for ${JSON.stringify(ch)}`)
  return [...FONT[ch].match(/../g).map(byte => parseInt(byte, 16)), 0]
})
