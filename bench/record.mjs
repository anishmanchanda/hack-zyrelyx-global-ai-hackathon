// Records what a real model does when each step of a plan fails. Needs the Codex CLI. Writes results/replans/* and data for the demo.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parse, replanPrompt } from '../src/prompts.js'
import { problems, run } from '../src/runtime.js'
import { sandbox } from '../src/sandbox.js'
const tasks = JSON.parse(readFileSync('bench/tasks.json')), empty = mkdtempSync(join(tmpdir(), 'plan-')), demo = []
for (const t of [1, 4, 15, 17]) {
  const nn = String(t).padStart(2, '0'), steps = parse(readFileSync(`results/plans/${nn}-informed.txt`, 'utf8')), replans = []
  for (const s of steps) {
    const file = `results/replans/${nn}-${s.id}.txt`, b = sandbox((w, a) => w === 'before-call' && a === s.tool && b.journal.at(-1)?.id === s.id ? 'refuse' : null); await b.store.append({ t: 'plan', steps })
    let rep; await run({ ...b, replan: async r => { rep ??= r; return null } })
    if (!existsSync(file)) execFileSync('codex', ['exec', '--sandbox', 'read-only', '--skip-git-repo-check', '-C', empty, '-o', join(process.cwd(), file), replanPrompt(tasks[t - 1], rep)], { stdio: ['ignore', 'ignore', 'ignore'], timeout: 180000 })
    const text = readFileSync(file, 'utf8'), next = parse(text), bad = next ? problems(next) : []; let why; try { why = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)).why } catch {}
    replans.push({ failed: { tool: s.tool, args: s.args }, answer: next && !bad.length ? { steps: next, why } : null, gaveUp: !next, why }); console.log(nn, s.id, s.tool, next ? next.map(x => x.tool).join(' > ') : 'gives up', bad.join('; '), '|', why)
  }
  demo.push({ task: tasks[t - 1], steps, replans })
}
writeFileSync('results/demo.json', JSON.stringify({ model: 'Codex CLI, default model', recorded: '2026-12-25', demo }, null, 1) + '\n')
