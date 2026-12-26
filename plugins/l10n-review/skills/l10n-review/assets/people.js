// The owner keeps the original decision fields. Unattributed v1 signals live in their own lane.
const OWNER='owner', LEGACY='legacy', ME='\u6211'
// Only an explicit project opt-in follows the legacy Codex lane. The saved
// selection is still the fallback, and the approved ID always stands alone.
function followsCodex(){
 return linked&&disk.config.followCodexRecommendation===true
}
function previewId(r){
 const id=r.codexRecommended
 if(!id||!followsCodex()||!r.versions.some(t=>t.id===id))return r.selected
 const pin=v.manualPreviews?.['row:'+r.id]
 return pin?.against===id&&pin.choice===r.selected?r.selected:id
}
function selectPreview(r,id){
 r.selected=id
 if(!followsCodex())return
 const key='row:'+r.id
 if(r.codexRecommended&&id!==r.codexRecommended){
  const pins=v.manualPreviews??={}
  pins[key]={choice:id,against:r.codexRecommended}
 }else if(v.manualPreviews)delete v.manualPreviews[key]
}
function approvePreview(r){
 const id=previewId(r),undoApproval=r.approved===id
 mutate(()=>{
  if(!undoApproval)selectPreview(r,id)
  r.approved=undoApproval?null:id
 },undoApproval?'已撤回认可':'已认可 '+titleOf(candidate(r,id)))
}
function previewBadge(r){
 if(!r.codexRecommended||!followsCodex())return ''
 const c=candidate(r)
 if(!c||!candidate(r,r.codexRecommended))return ''
 return '<small class="badge violet previewBadge">'+ '当前试读'+' '+esc(titleOf(c))+'</small>'
}

// The v1 log is replayed as a whole. An appended, distinct recommendation
// can reaffirm a target. Polling, a duplicate event or another author cannot.
function newCodexPicks(){
 if(!v.manualPreviews||!followsCodex()||!seen)return null
 let old
 try{old=JSON.parse(seen.slice(seen.indexOf(':')+1))}catch{return null}
 if(!Array.isArray(old.replies))return null
 const signature=x=>JSON.stringify([x.id,x.eventId||null,x.candidate||x.target,x.text])
 const known=new Set(old.replies.filter(x=>x.recommended===true&&!x.authorId&&!x.author&&(!x.by||x.by==='Codex')).map(signature))
 return x=>!known.has(signature(x))
}
const now=()=>new Date().toISOString()
const actor=()=>v.actorId||OWNER
const owner=()=>actor()===OWNER
const people=()=>doc.participants||[]
const person=id=>people().find(p=>p.id===id)
const authorOf=n=>n.authorId||(n.by===ME?OWNER:n.by==='Codex'?LEGACY:'by:'+String(n.by||'?'))
const authorName=id=>person(id)?.name||(id===OWNER?'我':id===LEGACY?'Codex':id.startsWith('by:')?id.slice(3):id)
const initials=id=>esc(authorName(id)+(people().some(p=>p.id!==id&&p.name===authorName(id))||id!==OWNER&&authorName(id)===authorName(OWNER)?' · '+id:''))
const isAssistant=id=>id===LEGACY||person(id)?.type==='assistant'
const inScope=id=>!v.sourceId||v.sourceId===id
const validPersonId=id=>typeof id==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,79}$/.test(id)&&![OWNER,LEGACY].includes(id)
function roster(){
 const ids=new Set([OWNER,LEGACY,...people().map(p=>p.id)])
 for(const r of rows)for(const n of r.comments)ids.add(authorOf(n))
 return [...ids]
}
function pickPeople(ids,current){
 return ids.map(id=>`<option value="${esc(id)}" ${id===current?'selected':''}>${initials(id)} · ${esc(id===OWNER?'本人':id===LEGACY?'旧署名':person(id)?.role||id)}</option>`).join('')
}
function peopleBar(){
 return `<div class="peoplebar"><label>当前身份<select id="actor">${pickPeople([OWNER,...people().map(p=>p.id)],actor())}</select></label>${b('people','','管理','bordered')}</div>`
}
function sourcePicker(){
 return `<label class="sourcePick">意见来源<select id="sourceId"><option value="">全部来源</option>${pickPeople(roster(),v.sourceId)}</select></label>`
}
function managePerson(id=actor()){
 const p=person(id)||{}, main=id===OWNER
 popup('参与者',`<div class="yyform"><label>编辑身份<select id="editPerson">${pickPeople([OWNER,...people().map(x=>x.id)],id)}<option value="" ${id?'':'selected'}>＋ 新增参与者</option></select></label>
 <small>${esc(id)} · 仅用于本地署名，只有本人可认可或定译。</small>
 <label>显示名<input maxlength="48" id="personName" value="${esc(p.name||(main?authorName(OWNER):''))}"></label>
 <label>类型<select id="personType" ${id?'disabled':''}><option value="human">人类</option><option value="assistant" ${isAssistant(id)?'selected':''}>助手</option></select></label>
 <label>项目角色<input maxlength="48" id="role" value="${esc(p.role||(main?'本人':'审阅者'))}"></label>
 <label>来源<input maxlength="100" id="provider" value="${esc(p.provider||'')}"></label>
 <label>模型（选填）<input maxlength="100" id="model" value="${esc(p.model||'')}"></label>
 <div class="flex">${b('newPerson','','新增参与者','bordered')}${b('storePerson','','保存身份','primary',id)}</div></div>`)
}
function storePerson(id){
 const name=$('personName').value.trim()
 if(!name||roster().some(k=>k!==id&&authorName(k)===name)){
  $('personName').setCustomValidity('请使用不同的非空显示名');$('personName').reportValidity();$('personName').setCustomValidity('');return
 }
 const p={id:id||uuid(),type:$('personType').value,name,role:$('role').value.trim(),provider:$('provider').value.trim(),model:$('model').value.trim()}
 modal.close()
 if(person(id))Object.assign(person(id),p)
 else (doc.participants??=[]).push(p)
 switchActor(p.id)
}
function switchActor(id){
 if(id!==OWNER&&!person(id))return
 // Each signature has independent private drafts; old top-level drafts belong to the active signature.
 if(id!==actor()){
  const caches=v.privateByActor??=[]
  const take=caches.findIndex(c=>c.id===id)
  const next=take<0?{draft:{},targets:{},edits:{},edit:null}:caches.splice(take,1)[0].ui
  const {draft,targets,edits,edit}=v
  caches.push({id:actor(),ui:{draft,targets,edits,edit}})
  Object.assign(v,next,{actorId:id})
 }
 undo=[];redo=[];render();save()
}
function feedbackOf(r,target='',id=actor(),create=false){
 if(id===OWNER)return target?candidate(r,target):r
 let x=r.feedback?.find(x=>x.authorId===id&&x.target===target)
 if(!x&&create)(r.feedback??=[]).push(x={authorId:id,target})
 return x||{}
}
function marker(r,id,create=false){
 if(id===LEGACY)return r
 let m=r.opinions?.find(m=>m.authorId===id)
 if(!m&&create)(r.opinions??=[]).push(m={authorId:id})
 return m||{}
}
function markedBy(r){
 const list=r.opinions||[]
 return r.codexRecommended||r.codexDoubt?[{authorId:LEGACY,...legacyValues(r)},...list]:list
}
function legacyValues(r){
 const {codexRecommended,codexDoubt,codexDoubtAlternative}=r
 return {codexRecommended,codexDoubt,codexDoubtAlternative}
}
function unresolved(r,m,key){
 if(!m[key])return false
 if(r.approved===m[key])return key==='codexDoubt'
 return key==='codexRecommended'||!(r.approved&&m.codexDoubtAlternative&&[m.codexDoubtAlternative,m.codexRecommended].includes(r.approved))
}
function hasSource(r){
 const id=v.sourceId
 if(!id)return true
 return (id===OWNER&&(r.approved||r.doubt||r.request||r.versions.some(t=>t.vote||t.doubt||t.request)))||
 r.comments.some(n=>authorOf(n)===id)||r.versions.some(t=>t.authorId===id)||
 r.feedback?.some(x=>x.authorId===id&&(x.vote||x.doubt||x.request))||markedBy(r).some(m=>m.authorId===id&&(m.codexRecommended||m.codexDoubt))
}
function pending(r,key){
 if(key==='codexRecommended'||key==='codexDoubt')return markedBy(r).some(m=>inScope(m.authorId)&&unresolved(r,m,key))
 if(key==='request'||key==='doubt')return (inScope(OWNER)&&(r[key]||r.versions.some(t=>t[key])))||r.feedback?.some(x=>inScope(x.authorId)&&x[key])
 return !!r[key]
}
function signals(r,c){
 return markedBy(r).filter(m=>inScope(m.authorId)).map(m=>
 (m.codexRecommended===c.id&&unresolved(r,m,'codexRecommended')?'<span class="rec">★ '+initials(m.authorId)+' · 推荐</span>':'')+
 (m.codexDoubt===c.id&&unresolved(r,m,'codexDoubt')?'<span class="skeptic">? '+initials(m.authorId)+' · 质疑</span>':'')).join('')
}
function opinionHistory(r){
 const items=[]
 for(const m of markedBy(r))for(const key of ['codexRecommended','codexDoubt']){
  const t=candidate(r,m[key]||'')
  if(t)items.push(initials(m.authorId)+' · '+filters[key]+' · '+esc(titleOf(t))+' · '+(unresolved(r,m,key)?'待处理':key==='codexRecommended'?'已认可':'已采纳替代稿'))
 }
 for(const x of [r,...r.versions,...(r.feedback||[])]){
  const target=x===r?'':x.authorId&&r.feedback?.includes(x)?x.target:x.id
  const who=r.feedback?.includes(x)?x.authorId:OWNER
  const flags=[x.vote===1?'＋':x.vote===-1?'−':'',x.doubt?'存疑':'',x.request?'请改译':''].filter(Boolean)
  if(flags.length)items.push(initials(who)+' · '+(target?esc(titleOf(candidate(r,target))):'整个条目')+' · '+flags.join(' '))
 }
 return items.length?'<h4>参与者意见</h4><p>'+items.join('</p><p>')+'</p>':''
}
function ownMarkerButtons(r,target){
 if(!target)return ''
 const m=marker(r,actor())
 return '<div class="flex opinionBtns">'+b('recommend','',m.codexRecommended===target?'撤回推荐':'推荐','bordered',target)+b('question','',m.codexDoubt===target?'撤回质疑':'质疑','bordered',target)+'</div>'
}
function changeSignal(r,a,target){
 if(!candidate(r,target))return
 mutate(()=>{
  const m=marker(r,actor(),true),key=a==='recommend'?'codexRecommended':'codexDoubt'
  m[key]=m[key]===target?null:target
  if(a==='question')m.codexDoubtAlternative=null
  m.at=now()
 })
}
function addComment(r,text,target){
 r.comments.push({...(owner()?{ownerRef:uuid()}:{}),by:owner()?ME:authorName(actor()),authorId:actor(),at:now(),target,text})
}
function personStamp(n){
 const id=authorOf(n),p=person(id)
 return esc([p?.role,p?.provider,p?.model,n.at||n.time||n.timestamp,n.by!==authorName(id)?n.by:''].filter(Boolean).join(' · '))
}
function peopleAction(a,k){
 switch(a){
 case 'people':managePerson();break
 case 'newPerson':managePerson('');break
 case 'storePerson':storePerson(k);break
 case 'recommend':case 'question':changeSignal(rows[v.pos],a,k);break
 default:return false
 }
 return true
}
document.addEventListener('change',e=>{
 const {id,value}=e.target
 if(id==='actor')switchActor(value)
 if(id==='editPerson')managePerson(value)
 if(id==='sourceId'){v.sourceId=value;filter(v.filter)}
})
