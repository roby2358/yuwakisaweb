const $=q=>document.querySelector(q)
const icon=name=>`<i><img src="icons/${name}.svg" alt="" draggable="false"></i>`
const pictures={
 Hand:`<path fill="#f6b66d" d="M20 53Q15 49 7 32Q6 26 12 26L20 34L14 15Q13 9 19 10L27 27L24 7Q25 2 31 5L36 25L36 8Q39 3 43 8L44 27L48 15Q52 11 55 16L52 39Q51 49 44 54Z"/>
 <path fill="#ffe1a6" stroke="none" d="M22 38L17 15L28 32L28 10L36 30L40 13L42 33L51 19L47 39L40 48L29 47Z"/><path fill="#ad6334" d="M19 51L45 47L46 56L22 60Z"/>`,
 Axe:`<path d="M11 52L38 13L46 18L19 57Q11 60 11 52" fill="#ac5726"/><path stroke="#f7b960" d="M15 52L38 20"/><path fill="#718697" d="M20 16L34 6L44 11L43 16L57 22Q55 37 42 40L32 26L23 24Z"/><path fill="#d4f4ff" d="M55 20L60 22Q58 38 42 44L39 37Q52 31 55 20"/><path fill="#aec8cc" stroke="none" d="M24 17L34 10L42 13L38 18L50 23L34 21Z"/><path d="M27 27L37 31M25 30L34 35" stroke="#ffe09a" stroke-width="4"/>`,
 Pickaxe:`<path d="M9 52L41 9L48 14L17 57Q9 60 9 52" fill="#a8592b"/><path d="M15 51L37 21" stroke="#ffbe67"/><path d="M8 10Q43 3 57 47L39 29L27 20Z" fill="#7797a8"/><path d="M8 10Q42 0 57 47L39 22Z" fill="#d2eaf1"/><path d="M26 20L36 10L45 17L36 29Z" fill="#587383"/><path d="M24 29L32 35M27 25L35 31" stroke="#f9d68c" stroke-width="4"/>`,
 'Fishing rod':`<path d="M9 55Q31 2 54 8L56 38" fill="none" stroke="#f6eed1" stroke-width="2"/><path d="M9 55Q31 2 54 8Q32 10 14 57Z" fill="#eb9f4b"/><path d="M11 56L21 36" stroke="#8d4320" stroke-width="8"/><path d="M13 54L20 40" stroke="#da8c3d"/><circle cx="26" cy="41" r="7" fill="#96acad"/><circle cx="26" cy="41" r="2" fill="#644734"/><ellipse cx="53" cy="40" rx="6" ry="9" fill="#ff5336"/><path d="M47 41H59Q53 57 47 41" fill="#faf5d9"/>`,
 berry:`<path fill="#7fc338" d="M30 28Q9 26 7 10Q25 8 30 20Q32 4 53 5Q52 22 35 23L42 35Z"/><path stroke="#bce960" d="M16 15L29 23M35 18L47 10"/>${[[20,34],[41,30],[33,46]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="12" fill="#c41f31"/><circle cx="${x-2}" cy="${y-3}" r="8.5" stroke="none" fill="#ff4940"/><circle cx="${x-5}" cy="${y-6}" r="3" fill="#ffa77a" stroke="none"/>`).join('')}`,
 wood:`<path fill="#a6562a" d="M6 37L40 8Q60 7 59 27L25 56Z"/><path d="M18 35L46 12M27 41L53 21" stroke="#e68d44" stroke-width="5"/><ellipse transform="rotate(-38 16 46)" cx="16" cy="46" rx="11" ry="14" fill="#ffcd83"/><ellipse cx="16" cy="46" rx="4" ry="6" fill="#cc7631"/>`,
 stone:`<path fill="#788494" d="M4 38L14 20L34 11L51 19L61 41L43 53L16 52Z"/><path fill="#c7d0da" d="M4 38L14 20L34 11L51 19L31 25L19 41Z"/><path fill="#99acb7" d="M19 41L31 25L51 19L43 43L16 52Z"/>`,
 fiber:`<path fill="#89c835" d="M24 56Q15 17 55 6Q51 46 24 56M24 53Q-1 41 7 14Q29 27 24 53"/><path d="M17 58L43 23" stroke="#f2e897"/>`,
 fish:`<path fill="#52c8cf" d="M5 30Q25 7 46 27L59 18L57 49L45 38Q22 54 5 30"/><circle cx="18" cy="28" r="3"/>`,
 crystal:`<path fill="#996bef" d="M21 56L12 23L36 4L50 27L33 57Z"/><path fill="#80ecfb" d="M12 23L36 4L26 24L33 57Z"/>`,
 shell:`<path d="M27 55Q-6 31 9 21Q9 9 21 13Q31 1 41 13Q54 10 55 23Q66 32 36 55Z" fill="#ff9476"/><path stroke="#ffe2a7" d="M29 48L15 24M32 48V15M35 48L49 24"/>`
}
function picture(k){
 return `<svg viewBox="0 0 64 64" stroke="#472f29" stroke-linejoin="round" stroke-linecap="round" stroke-width="2.6">${pictures[k]}</svg>`
}
const tasks=[
 ['Island Beginnings',{wood:5,stone:3},'Collect fallen logs and loose stones, or equip the axe and pickaxe to harvest palms and boulders.'],
 ['Set Up Camp',{bench:1},'Craft a workbench. Camp projects appear around your tent.'],
 ['Put Down Roots',{garden:1,rack:1},'Gather leafy plants and fish at the shoals. Your garden and rack will produce supplies while you’re away.'],
 ['Glass & Fire',{kiln:1},'Find pink shells along the waterline to build a glass kiln.'],
 ['Light the Way',{beacon:1},'Mine violet crystals inland or collect them from the kiln. Build the beacon to open trade.']
]
const hints={wood:'Logs or palms',stone:'Pebbles or boulders',fiber:'Leafy plants or garden',shell:'Along the beach',crystal:'Inland gems or kiln',fish:'Coastal shoals or rack',berry:'Red berry bushes · speed boost'}
const dialog=$('dialog'),panel=$('main')
function journal(){
 while(s.step<tasks.length&&Object.entries(tasks[s.step][1]).every(([k,v])=>(s.bag[k]??s.made[k])>=v))s.step++
 return tasks[s.step]??[`Voyage ${s.voyages+1}`,order(s),'Supply the merchant ship. Every third voyage permanently adds one to every wild harvest.']
}
function objective(){
 const [name,requirements]=journal()
 const rows=Object.entries(requirements).map(([k,v])=>{
  const count=min(s.bag[k]??s.made[k],v)
  const label=recipes[k]?`Build ${recipes[k][0]}`:`Gather ${k}`
  return `<div class="task">${pictures[k]?picture(k):icon('hammer')}<span>${label}</span><b>${count} / ${v}</b></div>`
 }).join('')
 $('#quest').innerHTML=`<div class="title"><em><b>!</b></em>${name}${icon('chevron-right')}</div>${rows}`
}
function toolbar(){
 $('#hotbar').innerHTML=tools.map((tool,i)=>`<button class="glass ${i===s.slot?'active':''}" title="${tool}" aria-label="${tool}" data-slot="${i}"><small>${i+1}</small>${picture(i===4?'berry':tool)}${i===4?`<b>${s.bag.berry}</b>`:''}</button>`).join('')
 objective()
}
function costList(cost){
 return `<div class="cost">${Object.entries(cost).map(([item,v])=>`<span class="${s.bag[item]<v?'short':''}" title="${item}">${picture(item)}${s.bag[item]}/${v} ${item}</span>`).join('')}</div>`
}
function projects(){
 return Object.keys(recipes).map(k=>{
  const p=plan(s,k)
  return `<article><div><h3>${p.name}${p.level?` · Lv ${p.level}`:''}</h3><p>${p.text}</p>${p.lock==='Complete'?'':costList(p.cost)}</div>
  <button data-plan="${k}" ${p.ok?'':'disabled'}>${p.lock||(p.level?'Upgrade':'Craft')}</button></article>`
 }).join('')
}
function bag(){
 const pip=s.made.garden
 const tip=pip?'Choose Find and follow Pip to the closest ready source.':'Build a garden to meet Pip, your island scout.'
 return `<p>${tip}</p>`+items.map(k=>`<article>${picture(k)}<div><h3>${k}</h3><p>${hints[k]}</p></div><strong>${s.bag[k]}</strong>${pip?`<button data-track="${k}">${s.track===k?'Stop':'Find'}</button>`:''}</article>`).join('')
}
function guide(){
 const [name,cost,text]=journal()
 return `<h3>${name}</h3><p>${text}</p>${s.step===tasks.length?costList(cost):''}
 <button data-page="Crafting">Open crafting</button>
 <h3>Merchant voyages · ${s.voyages} sent</h3><p>Complete three voyages for +1 to all wild harvests. Current bonus: +${floor(s.voyages/3)}.</p>
 ${costList(order(s))}<button id="ship" ${s.made.beacon&&funded(s,order(s))?'':'disabled'}>${s.made.beacon?'Send shipment':'Build the beacon to trade'}</button>
 <h3>Island rhythms</h3><p>Gathered resources return in 90 seconds. Visit your garden, fish rack and glass kiln to collect up to ten minutes of production per visit. Upgrade them for more per minute.</p>`
}
function settings(){
 return `<h3>Sunwake</h3><p>Walk with WASD or the arrow keys. Hold Shift to run. Drag to turn, scroll to zoom. On touchscreens use the joystick and drag the landscape.</p>
 <p>Use 1–4 to equip tools and 5 to eat berries for speed. Press E or tap the prompt to gather. You can also click the ground to walk there.</p>
 <p>C · Crafting &nbsp; B · Backpack &nbsp; M · Map &nbsp; J · Journal<br>Esc · Close menu</p>
 <button id="home">Return to camp</button>
 <h3>Progress</h3><p>${save()?'Autosaved in this browser.':'Local storage unavailable. Keep this tab open.'}</p>`
}
function mapView(){
 let land=''
 for(let z=-41;z<26;z++)for(let x=-37;x<10;x++)if(inland(x,z)>0)land+=`<rect x="${x}" y="${z}" width="1.1" height="1.1" fill="${green(x,z)?'#84bd58':'#ffdf99'}"/>`
 const dots=nodes.filter(n=>['crystal','fish','berry'].includes(n.kind)&&offer(s,n,Date.now()).wait<=0).map(n=>`<circle cx="${n.x}" cy="${n.z}" r=".55" fill="${{crystal:'#864ada',fish:'#06638e',berry:'#dc3144'}[n.kind]}"/>`).join('')
 return `<svg viewBox="-45 -44 60 71" class="map">${land}${dots}<path d="M-6 -6L-4 -10L-2 -6Z" fill="#c73e12"/><text x="0" y="-10" font-size="2.5" fill="#523527">Camp</text><path transform="translate(${s.x} ${s.z}) rotate(${-s.yaw*360/TAU})" d="M0 -2L1.5 1.6L0 1L-1.5 1.6Z" fill="white" stroke="#142e37" stroke-width=".35"/></svg>
 <p>White arrow: you · Red: berries · Violet: crystals · Blue: fish</p><button id="home">Return to camp</button>`
}
const pages={Crafting:projects,Backpack:bag,'Island journal':guide,Settings:settings,'Island map':mapView}
function openPage(name){
 const scroll=$('h2').textContent===name?panel.scrollTop:0
 $('h2').textContent=name
 panel.innerHTML=pages[name]()
 if(!dialog.open)dialog.showModal()
 panel.scrollTop=scroll
}
function setupHUD(){
 $('nav').innerHTML=[['map','Island map'],['volume','Sound'],['settings','Settings']].map(([k,name])=>`<button title="${name}" aria-label="${name}" class="glass" data-page="${name}">${icon(k)}</button>`).join('')
 $('#actions').innerHTML=`<button class="glass" title="Backpack" aria-label="Backpack" data-page="Backpack">${icon('backpack')}<kbd>B</kbd></button><button data-page="Crafting">${icon('hammer')}Craft<kbd>C</kbd></button>`
 $('#close').innerHTML=icon('x')
 $('#quest').onclick=()=>openPage('Island journal')
 $('#close').onclick=()=>dialog.close()
 dialog.onclick=e=>{if(e.target===dialog)dialog.close()}
 toolbar()
}
