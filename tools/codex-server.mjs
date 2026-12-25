// A small local server so the page can use the Codex CLI as its model: node tools/codex-server.mjs, then use http://127.0.0.1:8788/v1
// It answers only pages opened from this computer.
import { execFile } from 'node:child_process'
import { createServer } from 'node:http'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const empty = mkdtempSync(join(tmpdir(), 'codex-')); let n = 0
createServer((req, res) => {
  const from = req.headers.origin || ''; if (from && !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(from)) return res.writeHead(403).end()
  const head = { 'access-control-allow-origin': from || 'null', 'access-control-allow-headers': 'content-type, authorization', 'content-type': 'application/json' }
  if (req.method === 'OPTIONS') return res.writeHead(204, head).end()
  if (req.method !== 'POST' || req.url !== '/v1/chat/completions') return res.writeHead(404, head).end('{}')
  let body = ''; req.on('data', d => { body += d; if (body.length > 2e5) req.destroy() }).on('end', () => {
    let text; try { text = JSON.parse(body).messages.map(m => `${m.role}: ${m.content}`).join('\n\n') } catch { return res.writeHead(400, head).end('{}') }
    const out = join(empty, `${n++}.txt`), p = execFile('codex', ['exec', '--sandbox', 'read-only', '--skip-git-repo-check', '-C', empty, '-o', out, '--', text], { timeout: 180000, maxBuffer: 1e8 }, err => { if (err) return res.writeHead(502, head).end('{}'); res.writeHead(200, head).end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: readFileSync(out, 'utf8') } }] })) }); p.stdin.end()
  })
}).listen(+process.env.PORT || 8788, '127.0.0.1', () => console.log('Listening on http://127.0.0.1:' + (process.env.PORT || 8788) + '/v1'))
