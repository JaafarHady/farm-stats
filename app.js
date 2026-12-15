const $=q=>document.querySelector(q), $$=q=>[...document.querySelectorAll(q)]
const icons={info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v5m0-9v.3',calendar:'M4 5h16v16H4zM4 10h16M8 3v4m8-4v4',down:'m6 9 6 6 6-6',refresh:'M20 11a8 8 0 1 0-2 6M20 5v6h-6',phone:'M8 2h8q3 0 3 3v14q0 3-3 3H8q-3 0-3-3V5q0-3 3-3M10 18h4',search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',download:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',up:'M6 18 18 6M6 6h12v12',x:'M6 6l12 12M6 18 18 6',right:'m9 6 6 6-6 6',view:'M2 12Q12-3 22 12 12 27 2 12M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',heart:'M12 21 3 12C-2 4 8 0 12 7c4-7 14-3 9 5Z',save:'M5 3h14v18l-7-5-7 5z',share:'M3 19q0-12 11-12V3l8 8-8 7v-4Q7 13 3 19Z'}
const ico=k=>'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" aria-hidden="true"><path d="'+icons[k]+'"/></svg>'
$$('[data-icon]').forEach(e=>e.outerHTML=ico(e.dataset.icon))
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const num=n=>n==null?'—':n.toLocaleString('en-US',{maximumFractionDigits:1})
const pct=n=>n==null?'—':(100*n).toFixed(1)+'%'
const day=t=>new Date(t).toISOString().slice(0,10)
const date=(t,time=false)=>new Date(t).toLocaleString('en-US',{timeZone:'UTC',month:'short',day:'numeric',...(time?{hour:'2-digit',minute:'2-digit',hourCycle:'h23'}:{})})
const pretty=s=>s[0].toUpperCase()+s.slice(1).toLowerCase().replaceAll('-',' ')
const fmt=s=>({'not-to-do-pro-tip':'Pro tip','roast-study':'Roast + study','healthy-snack-inspo':'Snack inspo','habit-grid':'Habit grid'}[s]||pretty(s))
const sum=(a,k)=>a.reduce((s,p)=>s+(p[k]??0),0)
const metric=(a,k)=>a.length&&a.every(p=>p[k]!=null)?sum(a,k):null
const med=a=>{const v=a.map(p=>p.views).sort((a,b)=>a-b);return v.length?(v[Math.floor(v.length/2)]+v[Math.ceil(v.length/2)-1])/2:null}
const rate=a=>sum(a,'views')&&a.every(p=>[p.likes,p.comments,p.shares].every(x=>x!=null))?(sum(a,'likes')+sum(a,'comments')+sum(a,'shares'))/sum(a,'views'):null
const group=(a,k)=>Object.entries(Object.groupBy(a,x=>x[k]))
const phoneTag=p=>'<span class="phone '+p+'"><b></b>'+pretty(p)+'</span>'
let data,tab='Posts',sort='views',dir=-1,limit=8,filter=null,csv=[],metricKey='views'
let current=[],scope=[]
const keys={views:['Views','view'],likes:['Likes','heart'],saves:['Saves','save'],shares:['Shares','share']}
const source=p=>p.conflict?'Counters differ':p.stale?'Last known':p.via==='both'?'Both providers':p.via==='sft'?'Free provider only':'Full provider only'
const cover=p=>p.cover?'<img loading="lazy" alt="" src="'+p.id+'.webp">':'<div class="placeholder">'+ico('phone')+'</div>'
const title=p=>p.hook||fmt(p.format)
function render(){
 const days=+$('#period').value,start=days?Date.parse(day(Date.now()))-(days-1)*86400000:0
 scope=data.rows.filter(p=>p.at>=start)
 const ago=Date.now()-data.asOf
 $('#fresh').textContent=(ago>43200000?'Snapshot · ':'Updated ')+date(data.asOf,true)+' UTC'
 $('.dot').classList.toggle('old',ago>43200000)
 $('#summary').textContent=scope.length?group(scope,'phone').length+' iPhones · '+group(scope,'handle').length+' TikTok accounts · '+scope.length+' published posts':'No tracked posts published in this period.'
 const stale=scope.filter(p=>p.stale||p.conflict).length,missing=data.expected-data.rows.length
 const warnings=[missing?missing+' logged posts awaiting a match':'',stale?stale+' posts with older or conflicting counts':'',ago>43200000?'Last snapshot is over 12 hours old':''].filter(Boolean)
 $('#warning').hidden=!warnings.length
 $('#warning').textContent=warnings.join(' · ')
 $('#kpis').innerHTML=Object.entries(keys).map(([k,[label,icon]])=>'<button data-metric="'+k+'" aria-pressed="'+(k===metricKey)+'"><small>'+ico(icon)+label+'</small><strong>'+num(metric(scope,k))+'</strong></button>').join('')
 $$('[data-metric]').forEach(b=>b.onclick=()=>{metricKey=b.dataset.metric;render()})
 drawChart()
 const phones=['BRAVO','CHARLIE']
 const stats=phones.map(h=>scope.filter(x=>x.phone===h))
 const total=sum(scope,'views')
 $('.split').innerHTML='<div class="shareline">'+stats.map(a=>'<span>'+pct(total?sum(a,'views')/total:null)+'</span>').join('')+'</div><div class="track">'+stats.map((a,i)=>'<span class="'+phones[i]+'" style="width:'+(total?100*sum(a,'views')/total:0)+'%"></span>').join('')+'</div><small>Share of total views</small>'
 $('#deviceDetails').innerHTML=stats.map((a,i)=>'<button data-ph="'+phones[i]+'"><div class="deviceicon '+phones[i]+'">'+ico('phone')+'</div><div><strong>'+pretty(phones[i])+'</strong><small>'+a.length+' posts · '+group(a,'handle').length+' accounts</small></div><div class="devicevalue"><strong>'+num(sum(a,'views'))+'</strong><small>'+num(med(a))+' median</small></div>'+ico('right')+'</button>').join('')
 $$('[data-ph]').forEach(b=>b.onclick=()=>{$('#device').value=b.dataset.ph;setTab('Accounts');$('#explore').scrollIntoView()})
 drawTable()
}
function drawChart(){
 const k=metricKey
 $('#graph-title strong').textContent=keys[k][0]+' per post'
 $('#legend').innerHTML=phoneTag('BRAVO')+phoneTag('CHARLIE')
 const max=Math.max(...scope.map(p=>p[k]||0),1)
 const step=10**Math.floor(Math.log10(max/4)),gap=Math.max(1,Math.ceil(max/4/step)*step),top=gap*4
 const a=scope.slice(-70)
 $('#chart').innerHTML=a.length?'<div class="grid">'+[4,3,2,1,0].map(i=>'<div><span>'+num(gap*i)+'</span></div>').join('')+'</div><div class="bars">'+a.map(p=>'<button class="bar '+p.phone+'" data-id="'+p.id+'" aria-label="@'+esc(p.handle)+' '+num(p[k])+' '+k+'"><span style="height:'+(p[k]==null?0:p[k]*100/top)+'%"></span></button>').join('')+'</div><div class="dates">'+group(a.map(p=>({...p,day:day(p.at)})),'day').map(([d,g])=>'<span style="flex:'+g.length+'">'+(g.length/a.length>.10||a.length<6?date(d):'')+'</span>').join('')+'</div>':'<p>No posts in this window</p>'
 $('#chart-caption').innerHTML='<span>'+num(med(scope))+' median views</span><span>'+scope.filter(p=>p.views>=1000).length+' hit 1K+</span><span>'+pct(rate(scope))+' engagement</span>'+(a.length<scope.length?'<span>Latest 70 shown</span>':'')
 $$('.bar').forEach(b=>{
   const p=a.find(x=>x.id===b.dataset.id)
   b.onfocus=b.onmouseenter=()=>{
     const r=b.getBoundingClientRect(),t=$('#tip')
     t.innerHTML='<strong>@'+esc(p.handle)+'</strong><br>'+date(p.at,true)+' UTC<br>'+num(p[k])+' '+k
     t.style.left=Math.min(innerWidth-190,Math.max(8,r.left-72))+'px'
     t.style.top=Math.max(6,r.top-76)+'px'
     t.hidden=false
   }
   b.onblur=b.onmouseleave=()=>$('#tip').hidden=true
   b.onclick=()=>showPost(p)
 })
}
function setTab(name){
 tab=name;filter=null;limit=8;dir=-1;sort='views';$('#search').value='';drawTable()
}
function drawTable(){
 $$('#tabs button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.tab===tab))
 const q=$('#search').value.toLowerCase().trim().replace(/^@/,'')
 current=scope.filter(p=>(!$('#device').value||p.phone===$('#device').value)&&(!filter||p[filter.key]===filter.val)&&[p.handle,title(p),fmt(p.format)].some(x=>x.toLowerCase().includes(q)))
 $('#filter').innerHTML=filter?'<button id="reset">'+esc(filter.key==='format'?fmt(filter.val):'@'+filter.val)+' '+ico('x')+'</button>':''
 if(filter)$('#reset').onclick=()=>{filter=null;drawTable()}
 const single=tab==='Posts',key=tab==='Accounts'?'handle':'format'
 const items=(single?current.map(p=>[p.id,[p]]):group(current,key)).map(([name,a])=>({name,a,views:sum(a,'views'),median:med(a),count:a.length,likes:metric(a,'likes'),saves:metric(a,'saves'),shares:metric(a,'shares'),rate:rate(a),at:Math.max(...a.map(p=>p.at))}))
 items.sort((x,y)=>x[sort]==null?1:y[sort]==null?-1:dir*(x[sort]-y[sort]))
 $('#resultcount').textContent=items.length
 const cols=single?{at:'Posted',views:'Views',likes:'Likes',saves:'Saves',shares:'Shares',rate:'Eng. rate'}:{count:'Posts',views:'Views',median:'Median',likes:'Likes',saves:'Saves',rate:'Eng. rate'}
 const max=Math.max(1,...items.map(x=>x.views))
 const cell=(o,k)=>k==='rate'?pct(o[k]):k==='at'?date(o[k]):num(o[k])
 csv=[['Group','Account','Format','Phone','TikTok ID',...Object.values(cols)],...items.map(o=>[single?title(o.a[0]):o.name,single?o.a[0].handle:'',single?fmt(o.a[0].format):'',single?o.a[0].phone:'',single?o.name:'',...Object.keys(cols).map(k=>k==='at'?new Date(o[k]).toISOString():k==='rate'?pct(o.rate):o[k])])]
 $('#table').innerHTML=items.length?'<table><thead><tr><th>'+tab.slice(0,-1)+'</th>'+Object.entries(cols).map(([k,v])=>'<th class="col-'+k+'"><button data-key="'+k+'">'+v+(sort===k?(dir<0?' ↓':' ↑'):'')+'</button></th>').join('')+'<th></th></tr></thead><tbody>'+items.slice(0,limit).map((o,i)=>{
  const p=o.a[0]
  const heading=single?title(p):key==='format'?fmt(o.name):'@'+o.name
  const sub=single?'@'+p.handle+' · '+fmt(p.format):key==='handle'?pretty(p.phone):group(o.a,'handle').length+' accounts'
  return '<tr data-index="'+i+'"><td><button class="entry">'+(single?cover(p):'<span class="rank">'+String(i+1).padStart(2,'0')+'</span>')+'<span><strong>'+esc(heading)+'</strong><small>'+esc(sub)+(o.a.some(x=>x.stale||x.conflict)?' · Check data':'')+'</small></span></button></td>'+Object.keys(cols).map(k=>'<td class="col-'+k+'">'+cell(o,k)+(k==='views'?'<div class="meter"><span style="width:'+100*o.views/max+'%"></span></div>':'')+'</td>').join('')+'<td>'+ico('right')+'</td></tr>'
 }).join('')+'</tbody></table>':'<p class="empty">No matches. Try a different date, device or search.</p>'
 $$('[data-key]').forEach(b=>b.onclick=()=>{dir=sort===b.dataset.key?-dir:-1;sort=b.dataset.key;drawTable()})
 $$('[data-index]').forEach(tr=>tr.onclick=()=>{
   const o=items[+tr.dataset.index]
   if(single)return showPost(o.a[0])
   filter={key,val:o.name};tab='Posts';sort='views';dir=-1;limit=8;drawTable()
 })
 $('#more').innerHTML=items.length>limit?'<button>Show '+Math.min(10,items.length-limit)+' more '+tab.toLowerCase()+' '+ico('down')+'</button>':''
 if($('#more button'))$('#more button').onclick=()=>{limit+=10;drawTable()}
}
function dialog(content){
 $('#tip').hidden=true
 const el=$('#detail')
 el.innerHTML='<button id="close" aria-label="Close">'+ico('x')+'</button>'+content
 $('#close').onclick=()=>el.close()
 el.showModal()
 el.scrollTop=0
 el.onclick=e=>{if(e.target===el&&e.offsetX<0)el.close()}
}
function showPost(p){
 const m=[['Views',num(p.views)],['Likes',num(p.likes)],['Saves',num(p.saves)],['Comments',num(p.comments)],['Shares',num(p.shares)],['Engagement',pct(rate([p]))]]
 dialog('<div class="detailhead">'+phoneTag(p.phone)+' · '+date(p.at,true)+' UTC</div><h2>'+esc(title(p))+'</h2><p>@'+esc(p.handle)+' · '+esc(fmt(p.format))+'</p><div class="detailbody">'+(p.cover?cover(p):'')+'<div>'+m.map(([label,n])=>'<div><small>'+label+'</small><strong>'+n+'</strong></div>').join('')+'</div></div><p>'+source(p)+' · '+date(p.observed,true)+' UTC</p><a class="cta" target="_blank" rel="noopener noreferrer" href="https://www.tiktok.com/@'+encodeURIComponent(p.handle)+'/photo/'+p.id+'">See original on TikTok '+ico('up')+'</a>')
}
function about(){
 const r=data.rows
 dialog('<h2>About the data</h2><p>Tracking began December 10, 2026. Only posts matched to a phone run by TikTok ID or a unique publication time within ten minutes count. Older account traffic stays out.</p><h3>Coverage</h3><p>'+r.length+' of '+data.expected+' logged posts matched. '+r.filter(p=>p.via==='both'&&!p.stale).length+' appeared in both Monid feeds on the last check. '+r.filter(p=>p.stale).length+' use older readings. '+r.filter(p=>p.conflict).length+' have a counter discrepancy.</p><p>We check all accounts through Crawl4AI and cross-check recent posts through SFT. Both run on Monid. Each TikTok ID counts once. We prefer the full feed. If a post disappears, we keep its previous reading and mark it. Missing saves stay blank.</p><h3>Reading the chart</h3><p>Each bar is one post, ordered by publication time in UTC. Select a bar to inspect it. Date filters select posts by publication date. Counts are cumulative as of the latest reading, so older posts have had more time to grow.</p><p>Engagement is likes, comments and shares divided by views. Median is the middle post by views. Views are plays, not unique viewers. Device share is each phone’s fraction of views.</p><h3>App activity</h3><p>PostHog counts distinct people who started production onboarding and later reached a paywall. RevenueCat reports app-wide revenue when available. These numbers include every acquisition channel.</p>')
}
function outcomes(){
 const {onboarding:a,revenue:r}=data.app
 $('#outcomes').innerHTML='<div><h2>App activity</h2><p>All channels since Dec 10, 2026 · separate from TikTok attribution</p></div><article>'+(a?'<div><small>Started onboarding</small><strong>'+num(a.starts)+'</strong><small>PostHog · '+date(a.at)+'</small></div><div><small>Reached paywall</small><strong>'+num(a.reached)+'</strong><small>'+pct(a.starts?a.reached/a.starts:null)+' of starters</small></div>':'')+(r?'<div><small>Gross revenue</small><strong>$'+r.usd.toFixed(2)+'</strong><small>RevenueCat · '+date(r.at)+'</small></div>':'')+'</article>'
}
function toast(text){
 $('#toast').textContent=text;$('#toast').hidden=false;setTimeout(()=>$('#toast').hidden=true,3600)
}
async function fetchData(){
 try{
  const r=await fetch('data.json',{cache:'no-store'})
  if(!r.ok)throw Error()
  const next=await r.json(),last=data?.asOf
  if(!Array.isArray(next.rows)||!next.rows.length)throw Error()
  data=next;render();outcomes()
  if(last)toast(last===data.asOf?'Already showing the latest published snapshot':'Snapshot updated')
 }catch{if(data)toast('Could not refresh. Showing saved readings.');else $('#summary').textContent='Could not load data. Please retry.'}
}
$('#method').onclick=$('#info').onclick=about
$('#period').onchange=()=>{render();setTab(tab)}
$('#refresh').onclick=fetchData
$('#search').oninput=$('#device').onchange=()=>{limit=8;drawTable()}
$$('[data-tab]').forEach(b=>b.onclick=()=>setTab(b.dataset.tab))
$('#export').onclick=()=>{
 const quote=x=>'"'+String(x??'').replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"'
 const link=document.createElement('a')
 link.href=URL.createObjectURL(new Blob([csv.map(row=>row.map(quote).join(',')).join('\r\n')],{type:'text/csv'}))
 link.download='farm-'+tab.toLowerCase()+'.csv';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}
fetchData()
