import { checkpointed } from '../bench/rivals.mjs'
import { sandbox } from './sandbox.js'
import { run, Crash } from './runtime.js'

const kinds={
  'before-write':['crash'],'after-write':['crash'],
  'before-call':['crash','timeout','refuse'],'after-call':['crash','timeout'],
  lookup:['crash','timeout'],'before-undo':['crash','timeout'],'after-undo':['crash','timeout']
}
const ways={
  ours:async(b,steps)=>{
    if(!b.journal.length) await b.store.append({t:'plan',steps})
    return run({...b,run:'r'})
  },
  'retries, no keys':(b,steps)=>checkpointed({...b,steps,keys:false}),
  'checkpoints and keys':(b,steps)=>checkpointed({...b,steps,keys:true}),
  'checkpoints and keys, one try without a key':(b,steps)=>checkpointed({...b,steps,keys:true,once:true})
}
async function trial(way,steps,seen,index,kind) {
  let position=0
  const box=sandbox((where,about)=>{
    seen?.push({where,about})
    if(position++===index) return kind
  })
  let result
  for(;;) {
    try { result=await way(box,steps); break }
    catch(e) { if(!(e instanceof Crash)) throw e }
  }
  const done=new Set([...result.done,...(result.stranded||[])].map(s=>s.id))
  const unsure=new Set(result.unknown.map(s=>s.id))
  const flags=new Set()
  for(const s of steps) {
    const matches=x=>x.tool===s.tool && JSON.stringify(x.args)===JSON.stringify(s.args)
    const live=box.effects.filter(x=>!x.undone && matches(x)).length
    if(live>steps.filter(matches).length) flags.add('twice')
    if(!unsure.has(s.id) && (live>0)!==done.has(s.id)) flags.add('wrong')
  }
  if(unsure.size) flags.add('unknown')
  return flags.size?[...flags]:['fine']
}
self.onmessage=async({data:steps})=>{
  const results={}
  for(const [name,way] of Object.entries(ways)) {
    const seen=[], runs=[]
    await trial(way,steps,seen)
    for(const [i,{where,about}] of seen.entries()) {
      for(const kind of kinds[where]) runs.push({
        point:(i+1)+' · '+kind+' · '+where+' · '+about,
        keys:await trial(way,steps,null,i,kind)
      })
    }
    results[name]=runs
  }
  self.postMessage(results)
}
