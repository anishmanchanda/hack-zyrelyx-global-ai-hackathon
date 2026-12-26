import { TOOLS } from './contracts.js'

export const value = x => typeof x === 'string' ? x : JSON.stringify(x)
export function step({tool, args}) {
  const a = Object.fromEntries(Object.entries(args).map(([k,v]) => [k,value(v)]))
  const {customer,order,item,person,system,amount,to,about,subject,list,supplier,party,setting} = a
  const money = /^\d+(\.\d+)?$/.test(amount) ? '$'+amount : amount
  return ({
    get_customer: 'Look up customer '+customer,
    get_order: 'Look up order '+order,
    check_stock: 'Check stock for '+item,
    create_ticket: 'Open a ticket — '+subject,
    refund_payment: 'Refund '+money+' to '+customer,
    charge_card: 'Charge '+money+' to '+customer,
    send_email: 'Email '+to+' — '+about,
    send_bulk_email: 'Email '+list+' — '+about,
    post_public: 'Publish '+about,
    revoke_access: 'Remove '+person+'’s access to '+system,
    grant_access: 'Give '+person+' access to '+system,
    wipe_device: 'Wipe the laptop assigned to '+person,
    change_config: 'Change '+system+' — '+setting,
    create_account: 'Create an account for '+person,
    pay_supplier: 'Pay '+supplier+' '+money,
    sign_contract: 'Sign the contract with '+party
  })[tool] ?? TOOLS[tool].does+' — '+Object.entries(a).map(([k,v])=>k+' '+v).join(', ')
}
// A lookup changes nothing, so there is nothing to undo.
export const looksOnly = tool => !TOOLS[tool].writes.length
export function tag(tool) {
  if (looksOnly(tool)) return 'Only looks'
  const u = TOOLS[tool].undo
  return u === null ? "Can't be undone" : u === 'exact' ? 'Can be undone' : 'Can be made up for: '+u
}
// What an undo really did. A refund can't be taken back, only made up for.
export const undid = tool => looksOnly(tool) ? 'Nothing to undo' : TOOLS[tool].undo === 'exact' ? 'Undone' : 'Made up for'
// A step that left something behind, with the cost its contract gives.
export function leftBehind(s, madeUp) {
  const {undo,stranded} = TOOLS[s.tool]
  const notes = [madeUp && undo, stranded && '$'+stranded+' left behind, by its contract'].filter(Boolean)
  return step(s)+(notes.length ? ' ('+notes.join(', ')+')' : '')
}
export function outcome(status) {
  return ({finished:'Finished', undone:'Everything undone or made up for','needs a person':'Waiting for a person',
    'stopped, some effects stay':'Stopped, these stay','stopped, some undos unknown':'Stopped, nobody knows if everything was undone'})[status] ?? 'Interrupted'
}
export function entry(e, steps) {
  if (e.t === 'plan') return 'Saved plan · '+e.steps.length+' steps'
  if (e.t === 'approve') return 'Approved '+e.what.length+' irreversible '+(e.what.length===1?'step':'steps')
  if (e.t === 'deny') return 'Approval declined'
  if (e.t === 'undo-all') return 'Undoing in reverse order'
  if (e.t === 'end') return outcome(e.status)
  const s = steps.find(x=>x.id===e.id)
  if (s && e.t === 'undone') return undid(s.tool)+' · '+step(s)
  const verb = {start:'Started',done:'Done',failed:'Failed',unknown:'Nobody knows',undone:'Undone','undo-unknown':'Nobody knows if this was undone',stays:'Stays',retry:'Checked by a person, did not happen'}[e.t]
  return verb+' · '+(s ? step(s) : e.id)+(e.why?' — '+e.why:'')
}
