// Validate the whole append log before exposing any new identity or opinion.
function receive(data){
 const fail=()=>{throw Error('回复内容或条目标识无效')}
 if(data.id!==doc.id||data.format!=='yiyue/reply-1'||!Array.isArray(data.replies)||!data.replies.length)fail()
 const index=new Map(rows.map(r=>[r.id,r])),updates=[],known=new Map(people().map(p=>[p.id,p]))
 const register=p=>{
  if(!p||!validPersonId(p.id)||!['assistant','human'].includes(p.type)||typeof p.name!=='string'||!p.name.trim()||p.name.length>48)fail()
  if(known.has(p.id)&&known.get(p.id).type!==p.type)fail()
  for(const key of ['role','provider','model'])if(p[key]!=null&&(typeof p[key]!=='string'||p[key].length>100))fail()
  if(!known.has(p.id))known.set(p.id,{id:p.id,type:p.type,name:p.name,role:p.role||'',provider:p.provider||'',model:p.model||''})
 }
 if('participants' in data){
  if(!Array.isArray(data.participants))fail()
  data.participants.forEach(register)
 }
 for(const x of data.replies){
  const r=index.get(x?.id)
  if(!r||typeof x.text!=='string'||!x.text.trim()||(x.target!=null&&x.target!==''&&!candidate(r,x.target))||(x.candidate!=null&&(typeof x.candidate!=='string'||!x.candidate.trim())))fail()
  const name=x.displayName??x.candidateName??x.name
  if(name!=null&&(typeof name!=='string'||!name.trim()||name.length>40||!x.candidate))fail()
  if(x.recommended!=null&&(typeof x.recommended!=='boolean'||(x.recommended&&!x.candidate&&!x.target)))fail()
  if(x.doubtTarget!=null&&(!x.doubtTarget||!candidate(r,x.doubtTarget)))fail()
  for(const key of ['withdrawRecommendation','withdrawDoubt'])if(key in x&&(typeof x[key]!=='string'||!x[key].trim()||!candidate(r,x[key])))fail()
  if('author' in x)register(x.author)
  if('by' in x&&(typeof x.by!=='string'||!x.by.trim()||x.by===ME))fail()
  const signature=x.by&&x.by!=='Codex'?'by:'+x.by:LEGACY
  const id='authorId' in x?x.authorId:x.author?.id??signature
  if((x.author&&id!==x.author.id)||(id!==signature&&!known.has(id))||('authorId' in x&&!validPersonId(id)))fail()
  if('eventId' in x&&(typeof x.eventId!=='string'||!x.eventId.trim()||x.eventId.length>160))fail()
  if('vote' in x&&(![-1,0,1].includes(x.vote)||!(x.target||x.candidate)))fail()
  for(const k of ['request','doubt'])if(k in x&&typeof x[k]!=='boolean')fail()
  if('at' in x&&typeof x.at!=='string')fail()
  if(!termReplyValid(x,id))fail()
  updates.push({r,x,id,name})
 }
 modal.close()
 mutate(()=>{
  if(known.size>people().length)doc.participants=[...known.values()]
  let count=0,changed=0
  const marks=new Map(),isNewPick=newCodexPicks()
  for(const {r,x,id,name} of updates){
   const named=id!==LEGACY
   // A named event is immutable. Without an event id include the signal payload in its key.
   const eventId=x.eventId?'id:'+x.eventId:'auto:'+JSON.stringify([x.text,x.target,x.candidate,x.recommended,x.doubtTarget,x.withdrawRecommendation,x.withdrawDoubt,x.vote,x.doubt,x.request,x.term])
   if(named&&r.comments.some(n=>n.authorId===id&&n.eventId===eventId))continue
   let target=x.target||''
   if(x.candidate){
    let t=r.versions.find(t=>t.text===x.candidate)
    if(!t){
     const n=1+Math.max(0,...r.versions.map(t=>Number(/^v(\d+)$/i.exec(t.id)?.[1]||0)))
     t={id:'v'+n,name:'V'+n,text:x.candidate,source:named?authorName(id):'Codex \u56de\u590d',kind:'revision'}
     if(named)Object.assign(t,{authorId:id,at:x.at||now()})
     if(name)t.displayName=name.trim()
     r.versions.push(t)
    }
    target=t.id
   }
   if(x.recommended===true||x.doubtTarget||x.withdrawRecommendation||x.withdrawDoubt){
    const dest=marker(r,id,true),m=marks.get(dest)?.m||legacyValues(dest)
    if(x.withdrawRecommendation&&m.codexRecommended===x.withdrawRecommendation)m.codexRecommended=null
    if(x.withdrawDoubt&&m.codexDoubt===x.withdrawDoubt){m.codexDoubt=null;m.codexDoubtAlternative=null}
    if(x.recommended===true){
     m.codexRecommended=target
     if(!named&&isNewPick?.(x))delete v.manualPreviews['row:'+r.id]
    }
    if(x.doubtTarget){
     m.codexDoubt=x.doubtTarget
     m.codexDoubtAlternative=x.recommended===true&&target!==x.doubtTarget?target:null
    }
    marks.set(dest,{r,m})
   }
   for(const k of ['vote','request','doubt'])if(k in x)feedbackOf(r,target,id,true)[k]=x[k]
   if(named&&id.startsWith('by:')&&r.comments.some(n=>!n.eventId&&authorOf(n)===id&&n.text===x.text&&(n.target||'')===target))continue
   if(named||!r.comments.some(n=>authorOf(n)===id&&n.text===x.text&&(n.target||'')===target)){
    const note={by:x.by||authorName(id),text:x.text,target}
    if(named)Object.assign(note,{authorId:id,eventId,at:x.at||now()})
    else if(x.at)note.at=x.at
    if(x.term)addTermReply(x,id,eventId)
    r.comments.push(note);r.fresh=true;count++
   }
  }
  for(const [dest,{r,m}] of marks){
   if(dest===r&&v.manualPreviews&&m.codexRecommended!==r.codexRecommended)delete v.manualPreviews['row:'+r.id]
   // Reconstructing old signals from already-read comments must not reset reading progress.
   if(['codexRecommended','codexDoubt'].some(k=>(dest[k]??null)!==(m[k]??null)))changed++
   for(const k of Object.keys(m))if(m[k]!==undefined)dest[k]=m[k]
  }
  toast(changed?'已更新 '+changed+' 条版本标记':count?'已追加 '+count+' 条回复，保留原选择和认可':'这些回复已在文档中')
  if(!linked){tab='comments';state.side=true}
 })
}
