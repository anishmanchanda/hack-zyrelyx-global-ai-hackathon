# Submission text

## Project name
Point of No Return

## Tagline
When an AI agent breaks halfway, know exactly what it did.

## Links
- Live demo: https://anishmanchanda.github.io/hack-zyrelyx-global-ai-hackathon/
- Code: https://github.com/anishmanchanda/hack-zyrelyx-global-ai-hackathon
- Walkthrough video: https://youtu.be/pmfCOJgj2PE
- Team: Anish Manchanda, solo

## Track
Machine Learning/AI

## Built with
JavaScript, HTML, CSS, Node.js test runner, OpenAI Codex CLI, Claude

## Inspiration
An agent refunds a customer, then loses the connection. Did the refund go through? If it tries again, it may pay twice. If it stops, it may not have paid at all. Most agent loops guess.

## What it does
Point of No Return runs between an agent and its tools.
- **Plans with facts.** The model sees each tool's contract: what it changes, whether it can be undone and what is left behind if it can't.
- **Writes everything down.** Every step goes in a journal before and after it runs, so a crashed run can carry on.
- **Checks instead of guessing.** After a lost reply it looks up what happened. If nobody can know, it asks a person.
- **Asks once.** One approval, just before the first step that can't be undone, showing the exact arguments.
- **Finds another way.** When a step fails, the model hears what is still in place and replans, or gives up and everything that can be undone is undone.

## How we built it
Plain JavaScript with no packages. The journal is the only state: the runtime reads it, works out where things stand and decides the next step. That makes recovery the same as normal running. The model connection works with any OpenAI-style chat API that accepts requests from web pages. In the no-key demo, the model's answers are recorded and everything else runs live in the browser. 
## Architecture and setup
1. **Model.** Gets the task and every tool's contract, and returns a plan as JSON. It can be any OpenAI-style chat model.
2. **Check.** Refuses unknown tools, missing details and impossible orders before anything runs.
3. **Runtime loop.** Reads the journal, works out where things stand, decides one next step, writes it down, does it, and writes down the result.
4. **Tools.** Each one needs three functions: call, look up and undo.
5. **Person.** Approves steps that can't be undone, and answers when nobody can know what happened.

**Edge cases.** After a crash or a lost reply it looks up what happened. If the tool has no lookup, it repeats the step only if the tool takes a duplicate-prevention key, and otherwise asks. If a tool refuses, the model replans, and finished work is never repeated. A broken plan gets one correction and then stops.

**Run it.** You need Python 3 to serve the page, and Node 20 or newer for the tests. Nothing to install.
- `PORT=8000 sh run.sh`, then open http://127.0.0.1:8000
- `sh test.sh` runs the tests
- `node bench/crash.mjs` repeats the failure test

ARCHITECTURE.md has the full design.

**AI tools:** Claude (Anthropic) and OpenAI Codex wrote the code, prompts, tests and text. Codex is also the model whose plans we recorded. **Libraries:** none.

## Does it work?
We took 20 real plans from a model and broke every point of a normal run of each one. Failures during an undo were only tried in the random two-failure runs.

| One failure at every point | Broken runs | Did something twice | Reported wrongly | Asked a person |
|---|---|---|---|---|
| Retry, no keys | 658 | 282 (43%) | 0 | never |
| Checkpoints, retries and idempotency keys | 658 | 69 (10%) | 0 | never |
| The same, but only one try when a tool takes no key | 658 | 46 (7%) | 23 (3%) | never |
| **Point of No Return** | 966 | **0** | **0** | 102 (11%) |

Ours has more runs because it writes to its journal more often, so there are more places to break it.

With two random failures per run, over 4,000 runs, ours still did nothing twice and reported nothing wrongly. It asked a person in 14% of them.

The services are a sandbox, and we wrote the rival methods to stand for common patterns, not any product. If every tool accepted an idempotency key, the second row would do as well as ours. Many don't. After our first experiment we made plain email accept no key and no status check, and bulk email accept no key. That is where ours differs most.

A status check can also come too early. If a slow request arrives after it, a tool with no duplicate key can still act twice. The sandbox does not test this.

## Challenges we ran into
**Our first idea failed, and we dropped it.** We wanted to reorder an agent's plan to put risky steps last. We set a rule for giving up before testing it. Then we found that a model given the tools' contracts already chose the best order for its own plan in all 20 tasks. Its plans left behind an expected $7.25 on average, against $14.42 for our reordering of its plain plans. So we put the contracts in the prompt and built the part the model can't do: knowing what really happened.

## What we learned
Models can plan well when they get the facts. They can't know whether a lost message was delivered. That needs a journal, a way to check, and sometimes a person.

## What's next
Adapters for real payment, email and ticket services, a durable shared journal with one runner per run, and a trial with a team that runs agents today.

## Images
- docs/top.jpg: a plan with its point of no return
- docs/ask.jpg: the runtime asks when nobody can know
- docs/everywhere.jpg: every failure, four methods
- docs/mobile.jpg: on a phone
