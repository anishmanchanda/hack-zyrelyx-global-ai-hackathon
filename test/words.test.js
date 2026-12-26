import test from 'node:test'
import assert from 'node:assert/strict'
import {step,entry,tag,outcome,undid,leftBehind} from '../src/words.js'
import {TOOLS} from '../src/contracts.js'
const s = {id:'x', tool:'refund_payment',args:{customer:'Ada',amount:45}}
test('describes arguments and compensation',()=>{
  assert.equal(step(s),'Refund $45 to Ada')
  assert.equal(tag(s.tool),'Can be made up for: recharge')
  assert.equal(tag('get_order'),'Only looks')
  assert.equal(tag('create_ticket'),'Can be undone')
  assert.equal(tag('send_email'),"Can't be undone")
  for(const [tool,c] of Object.entries(TOOLS))
    assert.doesNotMatch(step({tool,args:Object.fromEntries(c.args.map(k=>[k,'sample']))}),/undefined/)
})
test('journal distinguishes uncertainty, failure and rollback',()=>{
  assert.equal(entry({t:'unknown',id:'x'},[s]),'Nobody knows · Refund $45 to Ada')
  assert.match(entry({t:'failed',id:'x',why:'refused'},[s]),/Failed .*refused/)
  assert.equal(entry({t:'undone',id:'x'},[s]),'Made up for · Refund $45 to Ada')
  assert.match(entry({t:'undone',id:'z'},[{id:'z',tool:'create_ticket',args:{subject:'kettle'}}]),/^Undone/)
  assert.match(entry({t:'undo-unknown',id:'x'},[s]),/^Nobody knows if this was undone/)
  assert.match(entry({t:'undone',id:'y'},[{id:'y',tool:'get_order',args:{order:'O-1'}}]),/^Nothing to undo/)
  assert.equal(entry({t:'end',status:'undone'},[]),'Everything undone or made up for')
  assert.match(outcome('stopped, some undos unknown'),/nobody knows/)
  assert.equal(outcome('needs a person'),'Waiting for a person')
})
test('says what was left behind and what it cost',()=>{
  assert.equal(undid('refund_payment'),'Made up for')
  assert.equal(undid('create_ticket'),'Undone')
  assert.equal(leftBehind(s,true),'Refund $45 to Ada (recharge, $25 left behind, by its contract)')
  assert.equal(leftBehind({tool:'send_email',args:{to:'Ada',about:'kettle'}}),'Email Ada — kettle ($20 left behind, by its contract)')
  assert.equal(leftBehind({tool:'create_ticket',args:{subject:'kettle'}}),'Open a ticket — kettle')
})
