// Asks a real model for every plan and saves each raw answer as it arrives. Needs the Codex CLI. Skips answers already saved.
import { execFile } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PROMPTS } from '../src/prompts.js'
const tasks = JSON.parse(readFileSync('bench/tasks.json')), jobs = tasks.flatMap((task, i) => Object.keys(PROMPTS).map(kind => ({ task, i, kind, file: `results/plans/${String(i + 1).padStart(2, '0')}-${kind}.txt` }))).filter(j => !existsSync(j.file))
const empty = mkdtempSync(join(tmpdir(), 'plan-')) // an empty folder, so the model can't read this project
const ask = j => new Promise(done => {
  const out = join(empty, `${j.i}-${j.kind}.txt`)
  const p = execFile('codex', ['exec', '--sandbox', 'read-only', '--skip-git-repo-check', '-C', empty, '-o', out, PROMPTS[j.kind](j.task)], { timeout: 180000, maxBuffer: 1e8 }, err => { if (existsSync(out)) writeFileSync(j.file, readFileSync(out)); console.log(j.file, existsSync(out) ? 'ok' : 'failed ' + (err?.message || '').slice(0, 80)); done() })
  p.stdin.end()
})
const limit = +process.argv[2] || jobs.length, queue = jobs.slice(0, limit); await Promise.all(Array.from({ length: 4 }, async () => { while (queue.length) await ask(queue.shift()) }))
