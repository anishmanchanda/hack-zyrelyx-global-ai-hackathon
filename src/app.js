import { Crash, Timeout, run, problems, read, answer, same } from './runtime.js'
import { sandbox } from './sandbox.js'
import { recorded, chatModel } from './model.js'
import { TOOLS } from './contracts.js'
import { entry, outcome } from './words.js'
import { $, el, track, logs, ask, summary, studies, trials, faults } from './view.js'

const task=$('#task'), form=$('form'), start=$('#run'), test=$('#test')
const status=text=>$('#status').textContent=text
const names=['Return a kettle','Offboard Tom','Recall batch 7','Hire Ana','Use my own model']
let demo, planner, prompt, original=[], steps=[], box, worker, fast
const choices=new Map(), notes=[]
const active=()=>box ? read(box.journal) : {steps,state:{}}
function refresh() {
  const {steps:current,state}=active()
  track(current,state,choices,box ? null : {check,move},notes)
  logs(box,current)
}
function clearTests() {
  worker?.terminate()
  worker=null
  $('#progress').textContent=''
  $('#grid').replaceChildren()
}
function check() {
  clearTests()
  const bad=problems(steps)
  $('#issues').replaceChildren(...bad.map(msg=>el('div',msg)))
  start.disabled=test.disabled=!steps.length || !!bad.length
  status(bad.length?'Fix the plan':steps.length?'Ready to run':'No plan')
}
function move(i,delta) {
  const [s]=steps.splice(i,1)
  if(delta) steps.splice(i+delta,0,s)
  check()
  refresh()
  const next=document.querySelectorAll('details')[Math.min(i+delta,steps.length-1)]
  if(next) { next.open=true; next.querySelector('summary').focus() }
  else $('#reset').focus()
}
function lock(on) {
  for(const node of [task,$('#reset'),...form.elements]) node.disabled=on
}
function reset() {
  box=null
  notes.length=0
  choices.clear()
  steps=structuredClone(original)
  summary(null)
  start.hidden=false
  $('#skip').hidden=true
  lock(false)
  check()
  refresh()
}
function selectTask() {
  const data=demo[task.value]
  $('#source').hidden=$('#brief').hidden=!data
  form.hidden=!!data
  planner=data && recorded(data)
  prompt=data?.task||''
  $('#brief').textContent=prompt
  original=data?.steps||[]
  reset()
}
function modelError(e) {
  if(e.name==='TimeoutError') return 'The model took too long to answer.'
  if(e instanceof SyntaxError || e instanceof TypeError) return 'The model sent an unreadable plan. Check the model name and server address.'
  return e.message
}
function validate(plan) {
  if(!plan) return null
  for(const s of plan.steps) {
    if(typeof s.id!=='string'||s.id in Object.prototype||typeof s.tool!=='string'||!Object.hasOwn(TOOLS,s.tool)||
      !s.args||Array.isArray(s.args)||typeof s.args!=='object'||
      (s.needs!==undefined && (!Array.isArray(s.needs)||s.needs.some(id=>typeof id!=='string'))))
      throw Error('The model sent invalid step names, arguments or dependencies.')
  }
  return plan
}
form.oninput=event=>{
  if(event.target===$('#url')) $('#key').value=''
  original=[]
  reset()
}
form.onsubmit=async event=>{
  event.preventDefault()
  original=[]
  reset()
  lock(true)
  status('Asking the model…')
  try {
    const url=new URL($('#url').value)
    if(!['https:','http:'].includes(url.protocol)||url.username||url.password||url.search||url.hash)
      throw Error('Enter an HTTP or HTTPS server address without credentials, a query or a fragment.')
    planner=chatModel({url:url.href, model:$('#model').value,key:$('#key').value,
      fetch:async (address,options)=>{
        try { return await fetch(address,{...options,redirect:'error',credentials:'omit',referrerPolicy:'no-referrer'}) }
        catch(e) {
          if(e.name==='TimeoutError') throw e
          throw Error("Couldn't reach this server. It may be off, or it may not accept requests from web pages")
        }
      }})
    prompt=$('#prompt').value
    original=validate(await planner.plan(prompt)).steps
    reset()
  } catch(e) {
    status('No plan')
    $('#issues').textContent=modelError(e)
    lock(false)
  }
}

$('#skip').onclick=()=>{fast=true; $('#skip').hidden=true}
const pause=()=>fast ? Promise.resolve() : new Promise(resolve=>setTimeout(resolve,600))
async function replan(rep) {
  status('Asking for another plan…')
  const failed=rep.failed.at(-1)
  const saved=demo[task.value]?.replans.find(r=>same(r.failed)===same(failed))
  if(demo[task.value] && (!saved || JSON.stringify(steps)!==JSON.stringify(original))) {
    notes.push({text:'No model was asked. The recorded answers only fit the original plan, and this one was changed. Undoing what can be undone.'})
    return null
  }
  try {
    const next=validate(await planner.replan(prompt,rep))
    if(next) {
      const s=active()
      if(next.steps.some(x=>Object.hasOwn(s.state,'r'+s.revisions+x.id)))
        throw Error('The new plan reused an existing step ID.')
      notes.push({pending:true,text:'New plan. '+(typeof next.why==='string'?next.why:'')})
      return next
    }
    notes.push({text:'The model gave up. '+(saved?.why||'Undoing what can be undone.')})
  } catch(e) {
    notes.push({text:modelError(e)+' Undoing what can be undone.'})
  }
  return null
}
async function approve(list) {
  status('Waiting for approval')
  return ask("From here on, some things can't be undone",list,'Go ahead','Stop and undo')
}
async function execute() {
  lock(true)
  start.hidden=true
  fast=matchMedia('(prefers-reduced-motion: reduce)').matches
  $('#skip').hidden=fast
  const pending=new Map(choices)
  let current
  box=sandbox(where=>{
    const fault=faults[pending.get(current)]
    if(fault && where===fault[0]) {
      pending.delete(current)
      return fault[1]
    }
  })
  const world={...box.world,call:async(tool,args,key)=>{
    current=key.slice('run/'.length)
    try { await box.world.call(tool,args,key) }
    catch(e) {
      logs(box,active().steps)
      if(e instanceof Timeout) {
        status('No reply from '+tool+'. Checking whether it is safe to continue…')
        await pause()
      }
      throw e
    }
  }}
  const store={list:box.store.list,append:async e=>{
    await box.store.append(e)
    const last=notes.at(-1)
    if(last?.pending) {
      last.pending=false
      if(e.t==='plan') last.before=e.steps[0]?.id
      else last.text='The replacement plan was invalid. Undoing what can be undone.'
    }
    refresh()
    status(entry(e,active().steps))
    if(['start','failed','undone','undo-unknown','stays','undo-all'].includes(e.t)) await pause()
  }}
  await store.append({t:'plan',steps})
  for(;;) {
    try {
      const rep=await run({store,world,approve,replan})
      summary(rep)
      status(outcome(rep.status))
      if(rep.status!=='needs a person') break
      const happened=await ask('Did this happen? The reply was lost, and this tool can’t tell us.',rep.unknown,'Yes, it happened',"No, it didn't")
      summary(null)
      await answer(store,rep.unknown[0].id,happened)
    } catch(e) {
      if(!(e instanceof Crash)) throw e
      $('.split').classList.add('crashed')
      status('The program crashed')
      await ask('The program crashed',active().steps.filter(s=>s.id===current),'Restart from the journal')
      $('.split').classList.remove('crashed')
      status('Restarting from the journal…')
    }
  }
  $('#skip').hidden=true
  $('#reset').disabled=task.disabled=false
  $('#report').focus()
}
start.onclick=()=>execute().catch(e=>{
  status('Run interrupted')
  $('#issues').textContent=modelError(e)
  lock(false)
  $('#skip').hidden=true
})
$('#raw').onchange=()=>logs(box,active().steps)
$('#reset').onclick=reset
task.onchange=selectTask
test.onclick=()=>{
  clearTests()
  test.disabled=true
  $('#progress').textContent='Running trials…'
  worker=new Worker(new URL('./crash-worker.js',import.meta.url),{type:'module'})
  worker.onmessage=({data})=>{
    trials(data)
    $('#progress').textContent='Trials complete for the starting plan.'
    worker.terminate()
    test.disabled=false
  }
  worker.onerror=()=>{ $('#progress').textContent='The trials could not finish. Try again.'; test.disabled=false }
  worker.postMessage(steps)
}
try {
  const [data,crash,kill]=await Promise.all(['demo','crash','kill'].map(async file=>(await fetch('./results/'+file+'.json')).json()))
  demo=data.demo
  names.forEach((name,i)=>task.add(new Option(name,i)))
  selectTask()
  studies(crash,kill)
} catch {
  status('Could not load the saved plans. Start the page with sh run.sh.')
}
