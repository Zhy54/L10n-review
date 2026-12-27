const $=id=>document.getElementById(id), app=$('app'), scrollArea=$('scroll'), modal=$('modal')
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const num=(i,w=3)=>String(i).padStart(w,'0')
const b=(a,icon,label='',cls='',k='',tip='',disabled=false)=>`<button class="${cls}" data-a="${a}" data-k="${esc(k)}" ${tip?'title="'+esc(tip)+'" aria-label="'+esc(tip)+'"':''} ${disabled?'disabled':''}>${ic(icon)}${label}</button>`
const icon=(a,i,t,k='',cls='')=>b(a,i,'','icon '+cls,k,t)
const storeKey="yiyue-demo-1"
const paperDefault=document.documentElement.classList.contains('paper')
let offline=false
function read(){try{return JSON.parse(localStorage.getItem(storeKey))}catch{return null}}
const init=(doc)=>({doc,pos:0,filter:'all',mode:'review',scroll:0,q:'',draft:{},edits:{},targets:{},edit:null})
let state=(!linked&&read())||{projects:structuredClone(examples).map(init),current:0,size:17,rail:true,side:innerWidth>=1090}
if(linked){
  const {seen:oldSeen,size,dark,paperMode,...ui}=disk.ui
  state.dark=dark===true
  if(typeof paperMode==='boolean')state.paperMode=paperMode
  seen=oldSeen||''
  Object.assign(state.projects[0],ui,{doc:structuredClone(disk.doc)})
  state.size=disk.ui.fontPref===pref.fontSize&&size?size:pref.fontSize
  startSync()
}
function usesPaper(){return state.paperMode??paperDefault}
function applyTheme(){
 refreshAppearance()
 const root=document.documentElement, paper=usesPaper()
 root.classList.toggle('paper',paper)
 root.classList.toggle('paperNight',paper&&!!state.dark)
 root.classList.toggle('dark',!paper&&!!state.dark)
 $('theme').title=paper?'日间浅米与夜间米黄':'日间浅色与夜间深色'
 $('theme').setAttribute('aria-checked',String(!!state.dark))
}
applyTheme()
state.projects.forEach((p,n)=>initTags(p.doc,n))
examples.forEach(initTags)
let v,doc,rows,tab='comments',search=false,popTimer,undo=[],redo=[],stale=false,optionsAt=-1
function save(){
 if(stale)return
 if(linked)return schedule()
 try{localStorage.setItem(storeKey,JSON.stringify(state));offline=false}catch{offline=true}
 let x=$('saved')
 if(x)x.textContent=offline?'未能写入浏览器，请导出':'已保存到本地'
}
window.addEventListener('storage',e=>{
 if(!linked&&e.key===storeKey&&e.newValue!==JSON.stringify(state)){
  stale=true
  $('saved').textContent='其他窗口已改动'
  toast('另一窗口已保存更改。此页暂停自动保存，请导出需要保留的修改后刷新。',15000)
 }
})
function toast(msg,t=2400){clearTimeout(popTimer);$('toast').textContent=msg;$('toast').classList.add('on');popTimer=setTimeout(()=>$('toast').classList.remove('on'),t)}
async function load(i){
 resetTerms();state.current=i;v=state.projects[i];doc=v.doc;rows=doc.rows
 document.title='__REVIEW_TITLE__ 0.1.2 · '+doc.name+' · '+labelName(doc.title)
 tab='comments';search=!!v.q;undo=[];redo=[];optionsAt=-1
 // Resolve pending replies before the first actionable preview.
 // Receiving submitted feedback and following a legacy recommendation are separate choices.
 if(linked)await poll()
 render(false);scrollArea.scrollTop=v.scroll;save()
}
const filters={all:'全部条目',open:'待认可',approved:'已认可',doubt:'存疑',fresh:'有新回复',request:'待改译',codexRecommended:'推荐',codexDoubt:'质疑'}
const modes={review:'审阅',book:'连读',diff:'对比'}
const candidate=(r,id=previewId(r))=>r.versions.find(t=>t.id===id)
const hit=(r,k)=>(!doc.joint||!v.dySide||r.language===v.dySide)&&hasSource(r)&&(!v.tag||r.tags.includes(v.tag))&&(k==='all'||(k==='open'?!r.approved:pending(r,k)))
const matches=()=>rows.map((r,i)=>i).filter(i=>hit(rows[i],v.filter)&&(!v.q||[num(doc.joint?Math.floor(i/2)+1:i+1),rows[i].id,rows[i].en,rows[i].context,...rows[i].tags,...rows[i].versions.map(c=>c.text),...rows[i].comments.map(c=>c.text)].join('\n').toLowerCase().includes(v.q.toLowerCase())))
// Keep a filtered-out active row on screen until explicit navigation.
function visible(){
 const list=matches()
 if(v.hold&&rows[v.pos]&&!list.includes(v.pos))list.splice(list.filter(i=>i<v.pos).length,0,v.pos)
 return list
}
function reference(c){
 if(c.kind)return c.kind==='reference'
 return /\u8bd5\u8bd1|\u73fe\u8b6f|\u73b0\u8bd1|\u539f\u8bd1|#\s*116|\u53c2\u8003\u7a3f|^116$|^(trial|current|original|pr[-_]?116|ref)(?:$|[-_ ])/i.test(c.name)||
 /^(?:trial|current|original|pr[-_]?116|ref|116)(?:$|[-_])/i.test(c.id)
}
function labelName(n){
 const m=/^(\u5907\u9009|\u6211\u7684\u4fee\u8ba2) (\d+)$/.exec(n)
 return m?builtin[m[1]]+' '+m[2]:builtin[n]&&Object.hasOwn(builtin,n)?builtin[n]:n
}
function titleOf(c){
 if(c.displayName)return c.displayName
 const n=/^v(\d+)$/i.exec(c.id)
 return labelName(c.name)
}
function origin(r,c){
 if(c.authorId)return authorName(c.authorId)+(c.from?' · '+(candidate(r,c.from)?titleOf(candidate(r,c.from)):c.from):'')
 if(typeof c.source==='string'&&c.source.trim())return labelName(c.source)
 if(reference(c))return /\u8bd5\u8bd1/.test(c.name)?'早期试译':c.name
 if(c.from)return '人工修订 · 基于 '+(candidate(r,c.from)?titleOf(candidate(r,c.from)):c.from)
 return r.comments.some(x=>isAssistant(authorOf(x))&&x.target===c.id)?'有助手讨论':'项目候选'
}
function groups(r){
 const revisions=r.versions.filter(c=>!reference(c)).reverse()
 const refs=r.versions.filter(reference)
 return [[revisions,'修订候选 · 后加入的在前'],[refs,'参考稿 · 不参与修订排序']]
}
function versionList(r,detail=false){
 return groups(r).map(([items,title])=>items.length?`<div class="versionsTitle">${title}</div>`+items.map((t,i)=>{
  const meta=esc((reference(t)?'参考 ':'第 '+(items.length-i)+' 稿 · ')+origin(r,t))
  return detail?b('choose','',esc(titleOf(t))+' · '+meta+'<br>'+esc(t.text),'ref',t.id):version(r,t,meta)
 }).join(''):'').join('')
}
function options(r,id){
 return groups(r).map(([items,title])=>items.length?`<optgroup label="${title}">${items.map(t=>`<option value="${esc(t.id)}" ${t.id===id?'selected':''}>${esc(titleOf(t))}</option>`).join('')}</optgroup>`:'').join('')
}
const badge=(r)=>`${r.fresh?'<small class="badge violet">新回复</small>':''}${r.request?'<small class="badge violet">待改译</small>':''}${r.doubt?'<small class="badge amber">存疑</small>':''}${r.approved?'<small class="badge green">'+ic('check',13)+'已认可 '+esc(titleOf(candidate(r,r.approved)))+'</small>':''}`
function layout(){
 app.classList.toggle('noRail',!state.rail)
 app.classList.toggle('noSide',!state.side)
 app.classList.toggle('story',doc.id==='story')
 app.style.setProperty('--size',state.size+'px')
 fitPanes()
}
function projectLogo(d){return `<span class="projectIcon ${esc(d.id)}">${ic('book',22)}</span>`}
function nav(){
 const total=rows.filter(r=>!v.dySide||v.dySide===r.language);let n=total.filter(r=>r.approved).length
 $('nav').innerHTML=`<button data-a="projects" class="project">${projectLogo(doc)}<strong>${esc(doc.name)}</strong>${ic('switch',16)}</button>
 <div class="progress"><div>审阅进度<span><b>${n}</b> / ${total.length}</span></div><div class="track"><div style="width:${n/total.length*100}%"></div></div></div>
 ${study.launch()}${sourcePicker()}<h4>审阅筛选</h4>${Object.entries(filters).map(([k,name])=>b('filter',k,name+(k==='fresh'&&rows.some(r=>r.fresh)?'<i class="dot"></i>':'')+'<em>'+rows.filter(r=>hit(r,k)).length+'</em>',v.filter===k?'current':'',k)).join('')}
 ${tagNav()}<hr><h4>文档目录</h4>${doc.sections.map((s,i)=>b('section','',`<span class="index">${num(i+1,2)}</span><span title="${esc(s)}">${esc(s)}</span>`,rows[v.pos]?.group===i?'here':'',i)).join('')}`
}
function top(){
 $('top').innerHTML=`${icon('rail','panel','文档目录','','showRail')}<div class="crumb">${ic('file')}<button data-a="projects">${esc(doc.name)}</button>${ic('right',14)}<strong>${esc(labelName(doc.title))}</strong><small>${!owner()?initials(actor()):linked?'项目':'DEMO'}</small></div>
 <div class="auto">${ic('cloud')}<span id="saved">${linked?status():stale?'其他窗口已改动':offline?'未能写入浏览器，请导出':'已保存到本地'}</span></div>
 <span class="sep"></span>${b('undo','undo','','icon','','撤销',!undo.length)}${b('redo','redo','','icon','','重做',!redo.length)}
 ${icon('font','type','阅读设置')}${b('exchange','','文档'+ic('down',14),'bordered')}
 ${icon('side','fresh','打开讨论','','showSide')}`
}
function tools(){
 $('tools').innerHTML=`<div class="mode">${Object.entries(modes).map(([k,name])=>b('mode',k,name,v.mode===k?'chosen':'',k)).join('')}</div>
 <span class="grow"></span>${v.tag?b('byTag','close',esc(v.tag),'rowTag lit',v.tag,'清除标签筛选'):''}${v.mode==='book'?b('source','',v.source?'隐藏原文':'显示原文','plain'):''}
 ${icon('search','search','搜索文档','',search?'lit':'')}${icon('jump','list','按编号定位')}
 ${search?`<div class="searchbox">${ic('search')}<input id="query" value="${esc(v.q)}" placeholder="搜索译文、原文、键名或意见" aria-label="搜索文档"><span id="hits"></span>${icon('search','close','关闭搜索')}</div>`:''}`
}
function actions(r,i){
 const target=previewId(r),chosen=r.approved===target,f=feedbackOf(r)
 return `<div class="actions">${b('approve','check',chosen?'撤回认可':r.approved?'改为认可此版':'认可',chosen?'ok':'bordered','','',!owner()||!candidate(r).text.trim())}
 ${b('edit','edit','修订','',target)}
 ${b('doubt','doubt',f.doubt?'取消存疑':'标疑',f.doubt?'flagged':'')}
 ${b('request','request',f.request?'取消改译':'请改译',f.request?'lit':'','','标记为等待 助手提供新译文')}
 <span class="grow"></span>${icon('info','help','查看条目资料')}</div>`
}
function editor(r,i){
 let draft=v.edits[i],source=candidate(r,draft.from)
 return `<div class="editor"><div class="flex">修订 ${esc(titleOf(source))}<span class="grow"></span>另存为新候选</div><textarea id="revision" aria-label="修订译文" rows="3">${esc(draft.text)}</textarea><div class="flex">${b('cancel','','放弃修订')}<span class="grow"></span>${b('saveEdit','','保存为候选','bordered')+b('saveApprove','check','保存并认可','primary','','',!owner())}</div></div>`
}
function feedback(c){
 const f=feedbackOf(rows[v.pos],c.id)
 return '<div class="feedback">'+[['upvote','＋','赞同',f.vote===1],['downvote','−','不赞同',f.vote===-1],['vdoubt','标疑','标疑',f.doubt],['vrequest','改译','请改译',f.request]].map(([a,label,tip,on])=>b(a,'',label,on?'marked':'',c.id,tip+' · '+titleOf(c)).replace('<button','<button aria-pressed="'+!!on+'"')).join('')+'</div>'
}
function version(r,c,meta){
 let on=previewId(r)===c.id
 return `<div class="variant ${on?'selected':''}">${feedback(c)}${b('approveVersion','check',c.id===r.approved?'已认可':'认可',c.id===r.approved?'direct ok':'direct',c.id,'认可 '+titleOf(c),c.id===r.approved||!owner()||!c.text.trim())}${b('choose','',`<i class="radio"></i><span class="versionBody"><span class="signals">${signals(r,c)}</span><span class="translated">${esc(c.text)}</span><span class="provenance">${meta}</span></span>`,'version',c.id,'选择 '+titleOf(c))}
 ${b('rename','',esc(titleOf(c)),'rename',c.id,'修改版本显示名 · '+labelName(c.name))}${icon('edit','edit','修订 '+titleOf(c),c.id)}${icon('respond','chat','评论 '+titleOf(c),c.id)}</div>`
}
function difference(r){
 let c=candidate(r),rev=groups(r)[0][0],a=candidate(r,v.base?.[v.pos]||'')||rev[rev.indexOf(c)+1]||rev.find(t=>t!==c)||r.versions.find(t=>t!==c)||c
 let left=Array.from(a.text),right=Array.from(c.text),start=0,end=0
 while(start<Math.min(left.length,right.length)&&left[start]===right[start])start++
 while(end<Math.min(left.length,right.length)-start&&left.at(-end-1)===right.at(-end-1))end++
 const highlight=(t,tag)=>esc(t.slice(0,start).join(''))+'<'+tag+'>'+esc(t.slice(start,t.length-end).join(''))+'</'+tag+'>'+esc(t.slice(t.length-end).join(''))
 const selector=(name,c)=>`<label>${name==='base'?'对比基准':'当前试读'} <select data-select="${name}" aria-label="${name==='base'?'对比基准':'当前候选'}">${options(r,c.id)}</select></label>`
 return `<div class="comparison"><div>${selector('base',a)}<div class="signals">${signals(r,a)}</div><p>${highlight(left,'del')}</p></div><div>${selector('chosen',c)}<div class="signals">${signals(r,c)}</div><p>${highlight(right,'ins')}</p></div></div>`
}
function article(i){
 const r=rows[i],active=i===v.pos,c=candidate(r),book=v.mode==='book',diff=v.mode==='diff',story=doc.id==='story'
 const comments=b('comment','chat',r.comments.length||'','count',i,'讨论此条目')
 return `<article id="r${i}" data-row="${i}" class="${active?'active':''} ${book?'reading':''}">
 <div class="meta"><span class="serial">${num(doc.joint?Math.floor(i/2)+1:i+1)}</span><span class="key" title="${esc(r.id)}">${esc(story?r.context.split(' · ')[0]:r.id)}</span>
 ${b('tags','tag',esc(r.tags.join(' · ')),'rowTag',i,'编辑条目标签')}<span class="grow"></span>${study.row(i)}${previewBadge(r)}${badge(r)}${comments}</div>
 ${(r.codexRecommended||r.codexDoubt||r.opinions?.length)?'<div class="signals summary">'+r.versions.filter(t=>signals(r,t)).map(t=>b('peek','',signals(r,t)+' '+esc(titleOf(t)),'',t.id)).join('')+'</div>':''}
 ${!book||v.source?`<div class="english"><div class="original" dir="auto">${esc(r.en)}</div>${icon('copyEnglish','copy','复制英文原文',i)}</div>`:''}
 ${active&&!book?(diff?difference(r):`<div class="variants">${versionList(r)}</div>`):`<div class="brief"><span class="translated">${esc(c.text)}</span>${book?'':'<span class="grow"></span>'}${book&&r.versions.length>1?b('swap','',esc(titleOf(c))+ic(active&&optionsAt===i?'up':'down',14),'swap',i,'切换候选译文'):''}${active?'':icon('approve','check',(r.approved===c.id?'撤回认可 ':'认可 ')+titleOf(c)+' · '+num(doc.joint?Math.floor(i/2)+1:i+1),i,r.approved===c.id?'accepted':'quick')}</div>`}
 ${book&&active&&optionsAt===i?`<div class="variants">${versionList(r)}</div>`:''}
 ${active?(v.edits[i]?editor(r,i):actions(r,i)):''}</article>`
}
// The dock keeps a fixed height, so showing it never pushes the original bar out of view.
function syncDock(){
 const pager=$('pager'),bar=$('paper').querySelector('article.active > .actions')
 const dock=pager.querySelector('.dock')
 let needed=false
 if(bar){
  const area=scrollArea.getBoundingClientRect(),rect=bar.getBoundingClientRect()
  const item=bar.parentElement.getBoundingClientRect()
  needed=item.top<area.bottom-1&&item.bottom>area.top+1&&(rect.bottom>area.bottom+0.5||rect.top<area.top-0.5)
 }
 if(needed&&!dock){
  const copy=bar.cloneNode(true)
  copy.classList.add('dock')
  copy.setAttribute('aria-label','当前条目 '+num(v.pos+1))
  pager.querySelector('[data-a=prev]').before(copy)
 }else if(!needed&&dock)dock.remove()
}
const dockObserver=new ResizeObserver(syncDock)
scrollArea.addEventListener('scroll',syncDock,{passive:true})
function paper(){
 const list=visible()
 let html='',prev=-1
 for(const i of list){
   let g=rows[i].group
   if(prev!==g){
     html+=`<div class="heading" id="sec${g}"><div class="title"><h1>${esc(doc.sections[g])}</h1><div>章节 ${num(g+1,2)} <span>·</span> ${list.filter(j=>rows[j].group===g&&(!v.hold||j!==v.pos)).length} 条${v.filter==='all'?'':' · '+filters[v.filter]}</div>${doc.summaries?.[g]?`<div class="summaryText" title="${esc(doc.summaries[g])}">${esc(doc.summaries[g])}</div>`:''}</div>${$(doc.id==='story'?'night':'landscape').innerHTML}</div>`
     prev=g
   }
   html+=article(i)
 }
 $('paper').innerHTML=html||`<div class="empty">${ic('search',30)}<h3>没有符合条件的条目</h3>${b('resetView','','查看全部','bordered')}</div>`
 if($('hits'))$('hits').textContent=list.length+' 条'
 const n=list.indexOf(v.pos)
 $('pager').innerHTML=`<span>${v.hold?'停留 #'+num(v.pos+1)+' · 匹配 '+(list.length-1)+' 条':(v.filter==='all'&&!v.q?'当前条目':filters[v.filter])+'　'+num(n+1)+' / '+num(list.length)}</span><span class="grow"></span>${b('prev','up','上一条','','','上一条',n<=0)}${b('next','down','下一条','','','下一条',n<0||n===list.length-1)}`
 dockObserver.disconnect()
 dockObserver.observe(scrollArea)
 dockObserver.observe($('paper'))
 const active=rowEl(v.pos)
 if(active)dockObserver.observe(active)
 syncDock()
}
function side(enter=false){
 const r=rows[v.pos],i=v.pos,focus=v.targets[i]||''
 const previous=$('posts')
 const position=!enter&&previous&&previous.dataset.item===doc.id+'/'+i?previous.scrollTop:null
 $('side').innerHTML=`<div class="sideTabs">${b('comments','',`讨论 <em>${r?.comments.length||0}</em>`,tab==='comments'?'chosen':'')+b('terms','','术语'+termCount(r),tab==='terms'?'chosen':'')+b('details','','条目资料',tab==='details'?'chosen':'')}<span class="grow"></span>${icon('side','close','收起侧栏')}</div>${peopleBar()}`
 if(tab==='terms'){termsPanel();return}
 if(!r)return
 $('side').insertAdjacentHTML('beforeend',`<div class="sideRef"><b>#${num(doc.joint?Math.floor(i/2)+1:i+1)}</b><span>${esc(r.id)}</span>${icon('copy','copy','复制定位信息')}</div>`)
 if(tab==='details'){
   $('side').insertAdjacentHTML('beforeend',`<div class="detail"><h4>上下文</h4><p>${esc(r.context)}</p><h4>原文</h4><p>${esc(r.en)}</p><h4>当前认可</h4><p>${r.approved?esc(titleOf(candidate(r,r.approved))+'　'+candidate(r,r.approved).text):'尚未认可'}</p><h4>全部候选</h4>${versionList(r,true)}<h4>来源</h4><p>${linked?esc(disk.config.reviews):'独立编写的演示数据，非项目原稿。'}</p></div>`)
   $('side').querySelector('.detail').insertAdjacentHTML('afterbegin',opinionHistory(r))
   return
 }
 const comments=r.comments.map((note,j)=>{
  const id=authorOf(note),ai=isAssistant(id),t=note.target&&candidate(r,note.target)
  if(!inScope(id))return ''
   return `<div class="post"><div class="flex"><span class="avatar ${ai?'ai':''}">${ai?ic('spark',18):esc(authorName(id).slice(0,1))}</span><strong>${initials(id)}</strong>${t?b('peek','',esc(titleOf(t)),'target',t.id,'查看此候选'):'<small>整个条目</small>'}<span class="grow"></span>${ai&&r.fresh&&j===r.comments.findLastIndex(x=>isAssistant(authorOf(x)))?'<i class="dot" title="新回复"></i>':''}</div><small>${personStamp(note)}</small><p>${esc(note.text)}</p></div>`
 }).join('')
 $('side').insertAdjacentHTML('beforeend',`<div id="posts">${comments||'<div class="empty">'+ic('chat',26)+'<p>还没有讨论</p></div>'}${r.fresh?'<div class="readActions">'+b('read','check','标为已读','read')+b('readNext','next','标为已读并跳到下一条','read')+'</div>':''}</div>
 <div class="compose"><div class="scope">${ic('chat',15)}<select id="target" aria-label="意见对象"><option value="">整个条目</option>${options(r,focus)}</select></div>
 <div id="ownMarkers">${ownMarkerButtons(r,focus)}</div><textarea id="opinion" rows="3" aria-label="我的意见" placeholder="写下你的意见或疑问…">${esc(v.draft[i]||'')}</textarea>
 <div class="flex"><small>Ctrl + Enter</small><span class="grow"></span>${b('post','send','添加意见','primary','','',!v.draft[i]?.trim())}</div></div>`)
 const posts=$('posts')
 posts.dataset.item=doc.id+'/'+i
 posts.scrollTop=position??posts.scrollHeight
}
function render(keep=true){
 if(doc.joint&&jointRender(keep))return
 let y=scrollArea.scrollTop
 app.classList.toggle('guest',!owner())
 layout();nav();top();tools();paper();side()
 if(doc.joint)mountBack()
 if(keep)scrollArea.scrollTop=y
}