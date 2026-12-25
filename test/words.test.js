import test from 'node:test'
import assert from 'node:assert/strict'
import {step,entry,tag,outcome} from '../src/words.js'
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
  assert.match(entry({t:'undone',id:'x'},[s]),/^Undone/)
  assert.match(entry({t:'undone',id:'y'},[{id:'y',tool:'get_order',args:{order:'O-1'}}]),/^Nothing to undo/)
  assert.equal(entry({t:'end',status:'undone'},[]),'Everything undone')
  assert.equal(outcome('needs a person'),'Waiting for a person')
})
