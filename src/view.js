import { TOOLS } from './contracts.js'
import { step, entry, value, tag, outcome, looksOnly, undid, leftBehind } from './words.js'

export const $ = selector => document.querySelector(selector)
export function el(type,text,cls) {
  const node = document.createElement(type)
  if(text != null) node.textContent = text
  if(cls) node.className = cls
  return node
}
function button(label,click,title=label) {
  const b=el('button',label)
  b.onclick=click
  b.setAttribute('aria-label',title)
  return b
}
export const faults = {
  refuse:['before-call','refuse','Tool refuses'],
  reply:['after-call','timeout','Reply gets lost after it happened'],
  request:['before-call','timeout','Request gets lost before it happened'],
  crash:['after-call','crash','Program crashes just after']
}
const states={start:'Running',done:'Done',failed:'Failed',unknown:'Nobody knows','undo-unknown':'Nobody knows if undone',stays:'Stays'}
export function track(steps,state,choices,edit,notes=[]) {
  $('#count').textContent=' / '+steps.length+' steps'
  const root=$('#track')
  root.replaceChildren()
  const boundary=steps.findIndex(s=>TOOLS[s.tool].undo===null)
  steps.forEach((s,i)=>{
    for(const n of notes.filter(n=>n.before===s.id)) root.append(el('p',n.text,'note'))
    if(i===boundary) root.append(el('div','Point of no return','boundary'))
    const status=state[s.id] || 'waiting'
    const row=el('div',null,'row '+status)
    const info=el('div'), top=el('div',null,'top')
    top.append(el('strong',s.tool),el('small',tag(s.tool),TOOLS[s.tool].undo===null?'red tag':'tag'))
    const description=el('div',step(s),'description')
    info.append(top,description)
    const side=el('div',null,'side')
    side.append(el('small',status==='undone' ? undid(s.tool) : states[status] || 'Waiting','state'))
    if(edit) {
      const menu=el('select')
      menu.setAttribute('aria-label','Break it at '+s.id+' '+s.tool)
      menu.add(new Option('Break it',''))
      for(const [k,f] of Object.entries(faults)) menu.add(new Option(f[2],k))
      menu.value=choices.get(s.id)||''
      menu.onchange=()=>{
        choices.set(s.id,menu.value)
        menu.title=menu.selectedOptions[0].text
        menu.classList.toggle('selected',!!menu.value)
        hint.textContent=faults[menu.value]?.[2]||''
      }
      const hint=el('small',null,'hint')
      menu.onchange()
      const details=el('details'), summary=el('summary','Edit')
      summary.setAttribute('aria-label','Edit '+s.id+' '+s.tool)
      details.append(summary)
      for(const [k,v] of Object.entries(s.args)) {
        const field=el('input'), label=el('label',k)
        field.value=value(v)
        field.oninput=()=>{
          let next=field.value
          if(typeof v!=='string') {
            try { next=JSON.parse(next) } catch {}
          }
          s.args[k]=next
          description.textContent=step(s)
          edit.check()
        }
        label.append(field)
        details.append(label)
      }
      const up=button('↑ Up',()=>edit.move(i,-1)), down=button('↓ Down',()=>edit.move(i,1))
      up.disabled=!i
      down.disabled=i===steps.length-1
      details.append(up,down,button('Remove',()=>edit.move(i,0)))
      info.append(hint,details)
      side.append(menu)
    } else if(choices.get(s.id)) info.append(el('small',faults[choices.get(s.id)][2],'hint'))
    row.append(el('span',s.id,'marker'),info,side)
    root.append(row)
  })
  for(const n of notes.filter(n=>!n.before)) root.append(el('p',n.text,'note'))
}

export function logs(box,steps) {
  const log=$('#log'), effects=$('#effects')
  log.replaceChildren()
  effects.replaceChildren()
  if(!box?.journal.length) log.append(el('p','No entries yet. Run the plan to start.'))
  for(const e of box?.journal||[]) {
    const line=el('div')
    line.append(el('span',String(e.at).padStart(2,'0')),el('div',$('#raw').checked ? JSON.stringify(e) : entry(e,steps)))
    log.append(line)
  }
  log.scrollTop=log.scrollHeight
  const all=box?.effects||[]
  $('#total').textContent=all.filter(e=>!e.undone&&!looksOnly(e.tool)).length+' in place'
  if(!all.length) effects.append(el('p','No tools have run yet.'))
  for(const e of all) {
    const line=el('div')
    line.append(el('strong',looksOnly(e.tool)?'Looked':e.undone?undid(e.tool):'Done',e.undone||looksOnly(e.tool)?'':'done'),el('span',step(e)))
    effects.append(line)
  }
}

export function ask(title,steps,yes,no) {
  return new Promise(resolve=>{
    const panel=$('#decision')
    panel.replaceChildren(el('h3',title))
    for(const s of steps) panel.append(el('p',step(s)+' ('+s.tool+': '+Object.entries(s.args).map(([k,v])=>k+' = '+value(v)).join(', ')+')','exact'))
    function choose(answer) {
      panel.hidden=true
      resolve(answer)
    }
    panel.append(button(yes,()=>choose(true)))
    if(no) panel.append(button(no,()=>choose(false)))
    panel.hidden=false
    panel.focus()
  })
}

export function summary(rep) {
  const panel=$('#report')
  panel.hidden=!rep
  if(!rep) return
  panel.replaceChildren(el('h3',outcome(rep.status)))
  for(const [key,label] of Object.entries({stranded:'Stays',madeUp:'Made up for, not undone',
    unknown:rep.status==='needs a person'?'Nobody knows':'Nobody knows if these were undone',done:'Done',undone:'Undone',failed:'Failed',notStarted:'Not started'})) {
    const items=rep[key].filter(s=>key!=='undone'||undid(s.tool)==='Undone')
    if(!items.length) continue
    const list=el('ul')
    for(const s of items) list.append(el('li',key==='stranded'||key==='madeUp' ? leftBehind(s,key==='madeUp') : step(s)))
    panel.append(el('strong',label),list)
  }
}

const signs={twice:['×','Did something twice'],wrong:['!','Reported wrongly'],unknown:['?','Asked a person'],fine:['✓','Fine']}
function square(key) {return el('span',signs[key][0],'square '+key)}
export function trials(results) {
  const grid=$('#grid')
  grid.replaceChildren()
  for(const [way,runs] of Object.entries(results)) {
    const counts=Object.keys(signs).map(k=>runs.filter(r=>r.keys.includes(k)).length+' '+signs[k][1].toLowerCase())
    grid.append(el('h3',way),el('small',counts.join(' · ')))
    const strip=el('div',null,'strip')
    for(const r of runs) {
      const cell=square(r.keys[0])
      cell.title=r.point+' — '+r.keys.map(k=>signs[k][1]).join(', ')
      cell.setAttribute('aria-label',cell.title)
      strip.append(cell)
    }
    grid.append(strip)
  }
}
export function studies(crash,kill) {
  for(const [k,[,name]] of Object.entries(signs)) {
    const label=el('span')
    label.append(square(k),name)
    $('#legend').append(label)
  }
  $('#saved').append(el('h3','Saved results across '+crash.plans+' plans'))
  for(const [kind,title] of [['oneFault','Single faults'],['twoFaults','Random pairs of faults']]) {
    const table=el('table')
    table.append(el('caption',title))
    const header=el('tr')
    for(const h of ['Method','Runs','Twice','Wrong','Asked']) header.append(el('th',h))
    table.append(header)
    for(const [name,data] of Object.entries(crash.results)) {
      const row=el('tr'), r=data[kind]
      for(const v of [name,r.runs,r.twice,r.wrong,r.unknown]) row.append(el('td',v))
      table.append(row)
    }
    $('#saved').append(table)
  }
  const bars=$('#bars'), keys=['plain','plainRule','ours','careful','informed'], names={plain:'Plain plan',plainRule:'Can’t-undo steps last',ours:'Our best order',careful:'Told to be careful',informed:'Given the contracts'}
  bars.append(el('h3','Expected cost left behind per run, counting runs that work, across '+kill.tasks+' tasks'))
  const max=Math.max(...keys.map(k=>kill.average[k]))
  for(const k of keys) {
    const row=el('div'), bar=el('span')
    bar.style.width=kill.average[k]/max*100+'%'
    row.append(el('span',names[k]),bar,el('strong','$'+kill.average[k].toFixed(2)))
    bars.append(row)
  }
  bars.append(el('p','The first three are the same plan in different orders. The last two are new plans from the same model, so they can use different steps.'))
  const c=TOOLS.send_email
  $('#contract').textContent='send_email('+c.args.join(', ')+') sends a message that cannot be recalled. The service accepts no duplicate-prevention key and offers no status lookup. If its reply goes missing, the runtime asks a person before continuing.'
}
