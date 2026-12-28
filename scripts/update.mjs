// Draws the board anew and answers the visitors who asked for their name on it: node scripts/update.mjs
// state.json remembers the latest visitor and the date of the last push. CLEAR=true takes the visitor's name off.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { draw } from './draw.mjs'

export const TITLE = 'Put my name on the display'
const PICTURE = /board\/[0-9a-f]{12}(?=(-still)?\.svg)/g

/** Everything in an issue comes from a stranger. Only the title is compared, and only the account's own name is used. */
export const requests = issues => issues
  .filter(({ title, author }) => title.trim() === TITLE && !author?.is_bot && /^[a-z\d][\w-]{0,38}$/i.test(author?.login ?? ''))
  .sort((a, b) => a.number - b.number)
  .map(({ number, author }) => ({ number, login: author.login }))

/** What to remember next. A missing date leaves the one from before. */
export const remember = (state, asked, repositories, owner, clear) => ({
  visitor: clear ? null : asked.at(-1)?.login ?? state.visitor,
  push: repositories.filter(({ name, pushedAt }) => pushedAt && name.toLowerCase() !== owner.toLowerCase()).map(r => r.pushedAt).sort().at(-1) ?? state.push,
})

/** GitHub keeps a picture for some minutes under its name, so every new one gets its own. The one before stays for pages that are still open. */
export function publish(root, moving, still) {
  const at = name => new URL(name, root), readme = readFileSync(at('README.md'), 'utf8')
  const name = `board/${createHash('sha256').update(moving).update(still).digest('hex').slice(0, 12)}`
  const before = readme.match(PICTURE)?.[0]
  if (!before) throw new Error('the README shows no board')
  if (name === before) return
  mkdirSync(at('board/'), { recursive: true })
  for (const file of readdirSync(at('board/'))) if (!`board/${file}`.startsWith(before)) rmSync(at(`board/${file}`))
  writeFileSync(at(`${name}.svg`), moving)
  writeFileSync(at(`${name}-still.svg`), still)
  writeFileSync(at('README.md'), readme.replace(PICTURE, name))
}

/** Draws both pictures from the answer of GitHub's API and what was remembered. */
export function update(root, { user }, asked, clear = false) {
  const read = name => readFileSync(new URL(name, root), 'utf8')
  const state = remember(JSON.parse(read('state.json')), asked, user.repositories.nodes, user.login, clear)
  const data = JSON.parse(read('scripts/display.json')), now = { ...state, calendar: user.contributionsCollection.contributionCalendar }
  publish(root, draw(read('scripts/display.svg'), data, now), draw(read('scripts/display-still.svg'), data, now))
  writeFileSync(new URL('state.json', root), JSON.stringify(state, null, 2) + '\n')
}

const QUERY = `query($login: String!) { user(login: $login) { login
  contributionsCollection { contributionCalendar { weeks { contributionDays { date weekday contributionLevel } } } }
  repositories(first: 5, privacy: PUBLIC, ownerAffiliations: OWNER, orderBy: { field: PUSHED_AT, direction: DESC }) { nodes { name pushedAt } } } }`

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const run = (command, ...args) => execFileSync(command, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] })
  const owner = process.env.GITHUB_REPOSITORY_OWNER, clear = process.env.CLEAR === 'true'
  const asked = requests(JSON.parse(run('gh', 'issue', 'list', '--state', 'open', '--limit', '200', '--json', 'number,title,author')))
  update(new URL('../', import.meta.url), JSON.parse(run('gh', 'api', 'graphql', '-f', `login=${owner}`, '-f', `query=${QUERY}`)).data, asked, clear)
  run('git', 'add', '--all', 'README.md', 'state.json', 'board')
  if (run('git', 'status', '--porcelain', '--untracked-files=no')) {
    run('git', 'commit', '--message', asked.length && !clear ? 'A visitor on the display' : 'Lamps of the day')
    run('git', 'pull', '--rebase')
    run('git', 'push')
  }
  for (const { number, login } of asked)
    run('gh', 'issue', 'close', `${number}`, '--comment', clear ? 'The display was just cleared. Please ask again.' : `Hi ${login}! Your name is on the display now, until the next visitor comes: https://github.com/${owner}`)
}
