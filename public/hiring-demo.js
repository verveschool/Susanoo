const $=id=>document.getElementById(id), key='susanoo-case-v3', hour=3600000
const roles=[['Orchid','Sales associate',3,40000],['Northwind','Client support',2,30000],['Cedar','Account executive',2,50000]]
const owners=['Asha','Dev','Maya'], names=['Riya Mehta','Kabir Rao','Mira Shah','Anil Das','Ira Pal','Sara Ali','Aman Roy','Jai Singh','Tara Bose']
const steps=['Screen candidate','Review shortlist','Share profile','Get partner decision','Schedule interview','Confirm attendance','Collect feedback','Confirm selection','Collect offer','Check offer response','Verify joining','Verify fee eligibility','Issue invoice','Record payment','Paid']
const yes=['Passed screening','Internally shortlisted','Profile sent','Client shortlisted','Interview scheduled','Interview held','Advanced','Selected','Offer issued','Offer accepted','Joined','Fee verified','Invoice issued','Payment received']
const no=['Did not pass screening','Not shortlisted','Sending failed','Client declined','','Interview missed','Did not advance','Not selected','Offer not issued','Offer declined','Did not join','Ineligible under agreement']
const tabs=['Today','Pipeline','Roles','Activity','Finance','History']
const fmt=t=>new Date(t).toLocaleString('en-IN',{day:'numeric',month:'short',hour:'numeric',minute:'2-digit',timeZone:'Asia/Kolkata'})
const money=n=>'₹'+n.toLocaleString('en-IN')
function make(person,role,owner,s,delay){
 const due=Date.now()+delay*hour
 return {person,role,owner,s,due,round:1,events:yes.slice(0,s).map((event,i)=>({event,owner,time:Date.now()-(s-i)*24*hour})).reverse()}
}
function seed(){
 const rows=[[0,0,0,6,-30],[1,1,1,10,-2],[2,2,0,3,-6],[3,0,1,0,1],[4,1,0,5,3],[5,2,1,9,6],[6,0,2,11,3],[7,1,2,13,-24],[8,2,0,1,2],[0,1,0,2,4]].map(a=>make(...a))
 rows[0].block='Partner missed the feedback deadline'
 rows[2].block='Awaiting shortlist from partner'
 rows[7].paid=10000;rows[7].events.unshift({event:'Payment received · ₹10,000',owner:2,time:Date.now()-hour})
 rows[8].closed='Candidate withdrew'
 return rows
}
let db=JSON.parse(localStorage.getItem(key)||'null')||seed(),tab=0,selected=-1,filter='',owner='',role='',query=''
const state=c=>c.closed||steps[c.s],active=c=>!c.closed&&c.s<14,late=c=>active(c)&&c.due<Date.now()
const count=(r)=>db.filter(c=>c.role===r&&c.s>=11).length
function btn(text,action,style=''){return '<button class="'+style+'" data-do="'+action+'">'+text+'</button>'}
function pick(label,id,options,value=''){return '<select aria-label="'+label+'" id="'+id+'">'+options.map(([v,n])=>'<option value="'+v+'" '+(String(v)===String(value)?'selected':'')+'>'+n+'</option>').join('')+'</select>'}
const who=owners.map((o,i)=>[i,o]),jobs=roles.map((r,i)=>[i,r[0]+' · '+r[1]])
function go(n,f='',r=''){tab=n;filter=f;role=r;owner=query='';selected=-1;render();scrollTo(0,0)}
function save(c,event,actor=c.owner){
 c.events.unshift({event,owner:actor,time:Date.now()})
 localStorage.setItem(key,JSON.stringify(db));render();$('msg').textContent='Saved · '+event
}
function row(c){
 return btn('<span><b>'+names[c.person]+'</b><small>'+jobs[c.role][1]+' · '+owners[c.owner]+'</small></span><span><em>'+state(c)+'</em><small class="'+(late(c)?'warn':'')+'">'+(c.block&&active(c)?c.block+' · ':'')+(active(c)?(late(c)?'Overdue · ':'Due ')+fmt(c.due):'Closed')+'</small></span>','open:'+db.indexOf(c),'row')
}
function list(rows){return rows.map(row).join('')||'<p>No matching cases.</p>'}
function log(rows){
 return rows.flatMap(c=>c.events.map(e=>({...e,c}))).sort((a,b)=>b.time-a.time).map(({event,owner,time,c})=>btn('<span><b>'+owners[owner]+' · '+event+'</b><small>'+names[c.person]+' · '+jobs[c.role][1]+'</small></span><time>'+fmt(time)+'</time>','open:'+db.indexOf(c),'row')).join('')||'<p>No activity yet.</p>'
}
function results(){
 let rows=db.filter(c=>(owner===''||c.owner==owner)&&(role===''||c.role==role)&&[names[c.person],...roles[c.role].slice(0,2),state(c)].join(' ').toLowerCase().includes(query.toLowerCase()))
 if(tab===3)return log(rows)
 if(tab===4){
 rows=rows.filter(c=>c.s>=11)
 const total=fn=>money(rows.reduce((n,c)=>n+fn(c,roles[c.role][3]),0))
 return '<div class=box>Verified fees · '+total((c,v)=>c.s>=12?v:0)+'<p>Outstanding invoices · '+total((c,v)=>c.s===13?v-(c.paid||0):0)+'<br>Collected · '+total(c=>c.paid||0)+'</p>Illustrative fixed fees. Only verified placements can be invoiced.</div>'+list(rows)
 }
 rows=rows.filter(c=>tab===5?!active(c):active(c)&&(tab!==0||c.due<=Date.now()+24*hour))
 if(filter)rows=rows.filter(c=>filter==='late'?late(c):filter==='blocked'?c.block:filter==='interview'?c.s>=4&&c.s<=6:c.s===10)
 return list(rows.sort((a,b)=>a.due-b.due))
}
function home(){
 if(tab===2)return '<h1>Roles</h1><p>Confirmed joinings against each hiring target.</p>'+roles.map(([partner,title,target],i)=>'<div class=box><h2>'+partner+'</h2>'+title+' · '+count(i)+' of '+target+' joined<progress value="'+count(i)+'" max="'+target+'"></progress><div class=tools>'+btn('Active cases ('+db.filter(c=>active(c)&&c.role===i).length+')','role:'+i)+btn('Activity','events:'+i)+'</div></div>').join('')
 let cases=db.filter(active)
 const metric=(f,label,fn)=>btn('<strong>'+cases.filter(fn).length+'</strong>'+label,'metric:'+f)
 return '<h1>'+tabs[tab]+'</h1><p>'+['Overdue and due in the next 24 hours.','All open applications across roles.','','Updates across applications, newest first.','From joining to collection.','Closed applications and settled placements.'][tab]+'</p>'+
 (tab===0?'<div class=stats>'+metric('late','Overdue',late)+metric('blocked','Blocked',c=>c.block)+metric('interview','Interviews',c=>c.s>=4&&c.s<=6)+metric('joining','Joining due',c=>c.s===10)+'</div>':'')+
 '<div class=tools><input type=search id=q aria-label="Search" placeholder="Candidate, role or task">'+pick('Owner','owner',[['','All owners'],...who],owner)+pick('Role','role',[['','All roles'],...jobs],role)+'</div>'+
 (filter?btn('Clear '+filter+' filter ×','clear','link'):'')+'<div id=results>'+results()+'</div>'
}
function detail(c){
 const r=roles[c.role],s=c.s,other=db.filter(x=>x.person===c.person&&x!==c)
 const options=jobs.filter(([i])=>!db.some(x=>x.person===c.person&&x.role===i&&active(x))&&count(i)<roles[i][2])
 return btn('← '+tabs[tab],'back','link')+'<h1>'+names[c.person]+'</h1><p>'+jobs[c.role][1]+' · '+owners[c.owner]+'</p><div class=box><h2>'+state(c)+'</h2>'+
 (active(c)?'<p class="'+(late(c)?'warn':'')+'">'+(c.block?c.block+' · ':'')+(late(c)?'Overdue · ':'Due ')+fmt(c.due)+(s>=4&&s<=6?' · Round '+c.round:'')+'</p>'+
 (s>=11?'<p>Demo agreement · '+r[0]+' · Fixed fee '+money(r[3])+'<br>Received '+money(c.paid||0)+' · '+(s===11?'Eligibility unverified':s===12?'Ready to invoice':'Balance '+money(r[3]-(c.paid||0)))+'</p>':'')+
 (s===4?'<label>Interview time in India<input id=slot type=datetime-local></label>':'')+
 (s===13?'<label>Receipt amount in rupees<input type=number id=amount min=1 value="'+(r[3]-(c.paid||0))+'"></label>':'')+
 '<div class=tools>'+btn(yes[s],'yes','primary')+(no[s]?btn(no[s],'no'):'')+(s===6?btn('Another round','round'):'')+(s===0?btn('No answer','miss'):'')+'</div>'+
 '<details><summary>Change owner, deadline or blocker</summary><form id=assign>'+pick('New owner','newowner',who,c.owner)+pick('Due in','delay',[[1,'In one hour'],[4,'In four hours'],[24,'Tomorrow'],[48,'In two days']])+pick('Dependency','block',[['','No blocker'],['Waiting on partner','Waiting on partner'],['Waiting on candidate','Waiting on candidate'],['Needs manager','Needs manager'],...(c.block?[[c.block,c.block]]:[])],c.block||'')+'<button>Update task</button></form></details>':'<p>'+ (s===14?'Collected '+money(c.paid):'Closed for this role')+'</p>')+'</div>'+
 (options.length?'<details><summary>Consider another role</summary><form id=move>'+pick('Role','job',options)+pick('Current application','mode',[[0,'Keep current case'],...(s<11&&active(c)?[[1,'Close current case']]:[])])+'<button>Start screening</button></form></details>':'')+
 (other.length?'<h2>Other applications</h2>'+list(other):'')+'<h2>Case history</h2>'+c.events.map(e=>'<article><b>'+e.event+'</b><p>'+owners[e.owner]+' · '+fmt(e.time)+'</p></article>').join('')
}
function render(){
 $('msg').textContent=''
 $('nav').innerHTML=tabs.map((t,i)=>btn(t,'tab:'+i,tab===i?'active':'')).join('')
 $('panel').innerHTML=selected<0?home():detail(db[selected])
 if($('q')){$('q').value=query;$('q').oninput=e=>{query=e.target.value;$('results').innerHTML=results()};$('owner').onchange=e=>{owner=e.target.value;render()};$('role').onchange=e=>{role=e.target.value;render()}}
}
document.onsubmit=e=>{
 e.preventDefault()
 const c=db[selected]
 if(e.target.id==='assign'){
 const old=c.owner;c.owner=+$('newowner').value;c.due=Date.now()+hour*Number($('delay').value);c.block=$('block').value
 save(c,'Assigned to '+owners[c.owner]+' · '+(c.block||'Unblocked')+' · Due '+fmt(c.due),old)
 }else{
 const n=make(c.person,+$('job').value,c.owner,0,2)
 if($('mode').value==='1')c.closed='Moved to '+roles[n.role][0]
 c.events.unshift({event:'Started application at '+roles[n.role][0],time:Date.now(),owner:c.owner})
 selected=db.push(n)-1;save(n,'Screening opened from '+roles[c.role][0])
 }
}
document.onclick=e=>{
 const cmd=e.target.closest('[data-do]')?.dataset.do;if(!cmd)return
 const [a,id]=cmd.split(':'),i=Number(id)
 if(a==='tab')return go(i)
 if(a==='metric'||a==='clear')return go(1,id)
 if(a==='role'||a==='events')return go(a==='role'?1:3,'',i)
 if(a==='open'||a==='back'){selected=a==='back'?-1:i;render();scrollTo(0,0);return}
 const c=db[selected],s=c.s,r=roles[c.role]
 if(!active(c))return
 let event=yes[s],due=Date.now()+24*hour
 if(a==='miss'){event='No answer · Retry in two hours';due=Date.now()+2*hour}
 if(a==='round'){c.round++;c.s=4;event='Requested round '+c.round}
 if(a==='no'){
 event=no[s]
 if(s===5)c.s=4
 else if(s!==2){if(!confirm(event+' — close this application?'))return;c.closed=event}
 }
 if(a==='yes'){
 if(s===4){due=Date.parse($('slot').value+':00+05:30');if(!(due>Date.now()))return alert('Choose a future interview time.');c.slot=due;event+=' · '+fmt(due)}
 if(s===5&&c.slot>Date.now())return alert('Attendance can be recorded after the scheduled time.')
 if(s===10&&count(c.role)>=r[2])return alert('This role is filled. Review the hiring target first.')
 if(s===13){const v=+$('amount').value;if(!Number.isSafeInteger(v)||v<=0||v>r[3]-(c.paid||0))return alert('Enter an amount up to the outstanding balance.');c.paid=(c.paid||0)+v;event+=' · '+money(v);if(c.paid===r[3])c.s++}
 else c.s++
 }
 c.due=due;c.block='';const actor=c.owner
 if(c.s===11&&s===10){c.owner=2;event+=' · Fee review assigned to Maya'}
 save(c,event,actor)
}
$('reset').onclick=()=>{if(confirm('Reset fictional cases in this browser?')){localStorage.removeItem(key);db=seed();go(0)}}
window.onstorage=e=>{if(e.key===key){db=e.newValue?JSON.parse(e.newValue):seed();if(!db[selected])selected=-1;render()}}
render()
