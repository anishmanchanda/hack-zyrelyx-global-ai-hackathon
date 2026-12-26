# Architecture

```
 task ──► MODEL ──plan──► CHECK ──► RUNTIME ──call──► TOOLS
            ▲               │         │  ▲              │
            │            problems     │  └── result ────┘
            │                         ▼
            └── what stands ◄──── JOURNAL ◄── approval ── PERSON
```

| Part | File | Job |
|---|---|---|
| Contracts | `src/contracts.js` | For each tool: what it reads and changes, whether it can be undone, what is left behind if it can't, whether it takes an idempotency key, whether its status can be looked up |
| Model | `src/model.js`, `src/prompts.js` | Asks any OpenAI-style chat model for a plan, with the contracts in the prompt. A plan with problems goes back once for correction |
| Check | `problems()` in `src/runtime.js`, `src/order.js` | Unknown tools, missing arguments, steps in an impossible order. Finds dependencies the model forgot from what each tool reads and changes |
| Runtime | `src/runtime.js` | Runs the plan, handles failures, asks for approval, undoes, replans |
| Journal | any store with `list()` and `append()` | The only state. Everything else is worked out from it |
| Tools | `call()`, `lookup()`, `undo()` | The sandbox is in `src/sandbox.js`. A real adapter needs the same three functions |

## The loop

1. Read the journal and work out where things stand. There is no other memory, so starting again after a crash is the same as carrying on.
2. If a step was started but never finished, look up its status. If that isn't possible, repeat it only if the tool takes a key. Otherwise mark it unknown and stop for a person. If they say it happened, carry on. If they say it didn't, it is safe to try again.
3. Before the first step that can't be undone, ask once, showing every such step with its exact arguments. If a new plan changes them, ask again.
4. Write `start`, call the tool, write `done` or `failed`.
5. After a failure, tell the model what is in place and what failed. It returns new steps, or gives up. A step already done with the same arguments is never repeated. After four plans, the runtime stops asking.
6. If the model gives up, undo in reverse. Report anything that has to stay.

## Edge cases

| What happens | What it does |
|---|---|
| Crash before the call | `start` is in the journal, so it checks before trying again |
| Crash after the effect, before the journal | Looks up, or uses the key. With neither: "nobody knows" |
| Reply lost | The same, with up to three tries |
| Tool refuses | Counts as failed, then replans |
| Undo refused three times | Reported as still in place |
| Undo gets no reply in three tries | "Nobody knows if this was undone". The other steps are still undone |
| Undo can only make up for a step | Listed as made up for, with the cost its contract gives |
| Model sends a broken plan | One correction, then stop. While replanning: undo |
| Model repeats finished work | Skipped |
| Model's server is slow or down | 90-second limit, plain error message |
| Approval refused | Undo everything that can be undone |

## Growing it

The journal is append-only and each run has its own, so many runs can go side by side with a shared store, given one runner per journal. That needs a lock or lease, which this project doesn't include.

## Test it

`sh test.sh` runs the tests. `node bench/crash.mjs` breaks every point of a normal run of 20 real plans. `node bench/kill.mjs` scores the plans. `node bench/collect.mjs` and `node bench/record.mjs` ask the model again and need the Codex CLI. They skip answers that are already saved.
