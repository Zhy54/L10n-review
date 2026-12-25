// Project and target language are independent of interface locale.
const termStates={open:'待讨论',tentative:'暂定',final:'已定译',banned:'禁用'}
let termLanguage=''
const langKey=()=>termLanguage||v.dySide||doc.language||'und'
const sameLang=r=>!doc.joint||r.language===langKey()
function termBook(create=false){
 let book=doc.glossaries?.find(x=>x.projectId===doc.id&&x.language===langKey())
 if(!book&&create)(doc.glossaries??=[]).push(book={projectId:doc.id,language:langKey(),terms:[]})
 return book
}
const termKey=(word,scope='')=>JSON.stringify([fold(word),scope])
const fold=s=>s.normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ')
const matcher=word=>{
 const text=fold(word).replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
 return new RegExp((/^[a-z0-9]/.test(text)?'(?<![a-z0-9])':'')+text+(/[a-z0-9]$/.test(text)?'(?![a-z0-9])':''))
}
const termMatch=(t,r)=>sameLang(r)&&checkStatus(t,r)!=='excluded'&&r.id.startsWith(t.scope||'')&&(t.keys?.includes(r.id)||matcher(t.source).test(fold(r.en)))
const termValue=t=>t.status==='final'?'本人定译 · '+t.translation:(termStates[t.status]||'待讨论')+(t.translation?' · '+t.translation:'')
let termPage='',termQuery='',termFilter='',termLimit=40,termScroll=0
let referenceCache
function resetTerms(){
 termPage=termQuery=termFilter='';termLimit=40;termScroll=0;referenceCache=null
}
function references(){
 if(referenceCache?.id===doc.id&&referenceCache.lang===langKey())return referenceCache
 const data=linked?disk.termSources:null,byKey=new Map(),memory=[]
 if(data?.projectId===doc.id&&data.language===langKey()){
  for(const x of data.records){
   const key=termKey(x.source,x.scope)
   if(!byKey.has(key))byKey.set(key,{id:'ref:'+key,source:x.source,scope:x.scope,meaning:x.meaning,context:x.context,refs:[],keys:[]})
   const t=byKey.get(key)
   t.refs.push(x);t.keys.push(...x.keys)
  }
  memory.push(...data.examples)
 }
 const index=new Map(rows.map((r,i)=>[r.id,i]))
 return referenceCache={id:doc.id,lang:langKey(),seeds:[...byKey.values()],memory,index}
}
function catalogue(){
 const saved=termBook()?.terms||[],existing=new Set(saved.map(t=>t.id))
 return [...saved,...references().seeds.filter(t=>!existing.has(t.id))]
}
function personalTerm(id){
 return termBook()?.terms.find(t=>t.id===id)
}
function resolveTerm(id){
 return personalTerm(id)||references().seeds.find(t=>t.id===id)
}
function materialize(t){
 const saved=personalTerm(t.id)
 if(saved)return saved
 const item={id:t.id,source:t.source,scope:t.scope||'',meaning:t.meaning||'',context:t.context||'',keys:[...(t.keys||[])],refs:[...(t.refs||[])],status:'open',translation:'',history:[],comments:[],checks:[]}
 termBook(true).terms.push(item)
 return item
}
function oldExamples(){
 const {memory}=references()
 if(memory.length)return memory
 // Only explicit reference texts and owner approvals. No automatic first-candidate fallback.
 const items=[]
 for(const r of rows)if(sameLang(r))for(const x of r.versions){
  if(x.kind==='reference'||x.id===r.approved)items.push({source:r.en,key:r.id,text:x.text,area:x.id===r.approved?'已认可':'参考稿'})
 }
 return items
}
function affected(t){
 const tests=[t,...(t.history||[])].map(x=>({...x,re:matcher(x.source)}))
 return rows.filter(r=>sameLang(r)&&tests.some(x=>r.id.startsWith(x.scope||'')&&(x.keys?.includes(r.id)||x.re.test(fold(r.en)))))
}
function checkStatus(t,r){
 const check=t.checks?.find(c=>c.row===r.id)
 if(check?.excluded)return 'excluded'
 return check&&check.revision===t.history?.length&&check.approved===r.approved&&check.selected===previewId(r)?'checked':'pending'
}
function jumpTerm(key){
 const i=references().index.get(key)
 if(i==null)return
 v.sourceId=v.tag=v.q='';v.filter='all';search=false;tab='terms';jump(i,true)
}
function termEditor(id='',source='',translation='',origin=''){
 const t=resolveTerm(id)||{source,translation,origin},draft=!owner()
 popup(draft?'建议术语':id?'编辑术语':'收录术语',`<div class="yyform">
 <small>${initials(actor())} · ${esc(doc.joint&&typeof dySideName==="function"?dySideName(langKey()):langKey())} · ${esc(t.origin||t.refs?.[0]?.origin||'')}</small>
 <label>原文<input id="termWord" maxlength="160" value="${esc(t.source)}"></label>
 <label>译法<input id="termTarget" maxlength="300" value="${esc(t.translation||'')}"></label>
 <label>词义<input id="termMeaning" value="${esc(t.meaning||'')}"></label>
 <label>语境<input id="termContext" value="${esc(t.context||'')}"></label>
 <label>键名前缀<input id="termScope" placeholder="Actions." value="${esc(t.scope||'')}"></label>
 <small>留空适用全项目。不同前缀可分义，逐条例外在复核列表设置。</small>
 <label>状态<select id="termState" ${draft?'disabled':''}>${Object.entries(termStates).map(([k,n])=>`<option value="${k}" ${k===t.status?'selected':''}>${n}</option>`).join('')}</select></label>
 <small id="termError"></small><div class="flex">${id?b('forkTerm','','另存词义','bordered'):''}${b('storeTerm','',draft?'提交建议':'保存术语','primary',id)}</div></div>`)
 $('termWord').dataset.origin=t.origin||origin
}
function saveTerm(id){
 const get=k=>$('term'+k).value.trim(),changes={source:get('Word'),translation:get('Target'),scope:get('Scope'),meaning:get('Meaning'),context:get('Context'),status:get('State')}
 const error=s=>$('termError').textContent=s
 if(!changes.source||owner()&&changes.status!=='open'&&!changes.translation)return error('请填写原文和对应译法')
 const old=resolveTerm(id)
 if(catalogue().some(t=>t.id!==id&&termKey(t.source,t.scope)===termKey(changes.source,changes.scope)))return error('该范围已有同名术语，请修改原条目或更换前缀')
 const t=old||{...changes,id:uuid()},origin=$('termWord').dataset.origin||rows[v.pos]?.id||''
 modal.close();tab='terms';state.side=true;termPage=t.id;termScroll=0
 editBook(()=>{
  const item=materialize(t)
  item.origin||=origin
  if(owner()){
   if(item.source!==changes.source)item.keys=[]
   Object.assign(item,changes)
   item.history.push({...changes,keys:[...item.keys],at:now(),authorId:OWNER,origin})
  }else{
   item.comments.push({authorId:actor(),by:authorName(actor()),at:now(),kind:'suggest',text:[changes.source,changes.translation,changes.meaning,changes.context,changes.scope].filter(Boolean).join(' · '),origin})
  }
 },'已记录，正文和认可保持不变')
}
// Term-only changes leave the reading surface, scroll and focused row intact.
function editBook(fn,msg){
 undo.push(snapshot());if(undo.length>(doc.joint?(rows.length>5000?4:12):60))undo.shift()
 redo=[];fn();layout();top();side();save()
 if(msg)toast(msg)
}
function termNote(id){
 const text=$('termNote').value.trim(),kind=$('termKind').value
 if(!text)return
 editBook(()=>materialize(resolveTerm(id)).comments.push({authorId:actor(),by:authorName(actor()),at:now(),text,kind,origin:rows[v.pos]?.id||''}))
}
function termReplyValid(x,id){
 if(!('term' in x))return true
 const t=x.term
 return id!==LEGACY&&t&&typeof t.source==='string'&&!!t.source.trim()&&t.source.length<=160&&
 ['suggest','question','comment'].includes(t.kind)&&['scope','translation','meaning'].every(k=>t[k]==null||typeof t[k]==='string')
}
function addTermReply(x,id,eventId){
 termLanguage=doc.joint?rows.find(r=>r.id===x.id)?.language:''
 try{
 const {source,scope='',translation='',meaning='',kind}=x.term
 const found=catalogue().find(t=>termKey(t.source,t.scope)===termKey(source,scope))
 const item=materialize(found||{source,scope,id:uuid()})
 item.comments.push({authorId:id,by:authorName(id),eventId,origin:x.id,at:x.at||now(),kind,text:[translation,meaning,x.text].filter(Boolean).join(' · ')})
 }finally{termLanguage=''}
}
function termCount(r){
 if(!r)return ''
 const n=catalogue().filter(t=>termMatch(t,r)).length
 return n?' <em>'+n+'</em>':''
}
function termCard(t){
 return b('termDetail','',`<strong>${esc(t.source)}</strong> ${esc(t.scope||'')}<br>${esc(termValue(t))}<small>${esc(t.meaning||t.refs?.[0]?.usage||t.comments?.at(-1)?.text||'')}</small>`,'termCard',t.id)
}
function exampleCard(x){
 return `<div class="termExample"><b>${esc(x.source)}</b> · ${esc(x.text)}<small>${esc(x.area)} · ${esc(x.key)}</small><div class="flex">${b('termJump','','定位','',x.key)}${b('collectExample','','收录','',JSON.stringify([x.source,x.text,x.key]))}</div></div>`
}
function termResults(){
 const q=fold(termQuery),r=rows[v.pos],items=catalogue()
 const matches=items.filter(t=>(termFilter==='all'||!termFilter||termFilter===(t.status||'open'))&&
 (q?fold([t.source,t.translation,t.scope,t.context,t.meaning,t.origin,...(t.refs||[]).map(x=>x.usage),...(t.comments||[]).map(x=>x.text)].join(' ')).includes(q):termFilter||r&&termMatch(t,r)))
 const en=r?fold(r.en):''
 const examples=termFilter?[]:oldExamples().filter(x=>q?fold([x.source,x.text,x.key].join(' ')).includes(q):r&&(x.key===r.id||fold(x.source)===en||x.short&&x.source.trim().length>2&&en.includes(fold(x.source))&&matcher(x.source).test(en)))
 const more=matches.length>termLimit||examples.length>termLimit
 $('termResults').innerHTML=`<h4>${termFilter||q?'术语库':'原文命中'} · ${matches.length}</h4>${matches.slice(0,termLimit).map(termCard).join('')||'<small>暂无术语</small>'}
 ${termFilter?'':`<h4>历史用例 · ${examples.length}</h4><small>${references().memory.length?'本人旧译全表 · 术语索引':'参考稿与已认可版本'} · 仅供查阅</small>${examples.slice(0,termLimit).map(exampleCard).join('')}`}
 ${more?b('moreTerms','','显示更多','bordered'):''}`
}
function termsPanel(){
 const t=resolveTerm(termPage)
 $('side').insertAdjacentHTML('beforeend',`<div class="detail" id="terms"></div>`)
 const el=$('terms')
 if(t){termDetail(t);el.scrollTop=termScroll;return}
 el.innerHTML=`<div class="termHead"><div class="flex"><input type="search" id="termSearch" placeholder="查术语、旧译或键名" value="${esc(termQuery)}">${b('newTerm','','＋ 收录','bordered')}</div>
 <select id="termFilter">${Object.entries({'':'当前原文',all:'全部术语',...termStates}).map(([k,n])=>`<option value="${k}" ${termFilter===k?'selected':''}>${n}</option>`).join('')}</select> · ${esc(doc.joint&&typeof dySideName==="function"?dySideName(langKey()):langKey())}</div>
 ${linked&&disk.termSources?.error?'旧译资料暂不可用':''}<div id="termResults"></div>`
 termResults()
}
function termDetail(t){
 const lines=affected(t),re=matcher(t.source),history=t.history||[]
 const uses=oldExamples().filter(x=>x.key.startsWith(t.scope)&&(t.keys?.includes(x.key)||re.test(fold(x.source))))
 const labels={suggest:'建议',question:'质疑',comment:'评论'}
 const notes=(t.comments||[]).map(n=>`<p>${initials(n.authorId)} · ${labels[n.kind]}<br>${esc(n.text)}<small>${esc(n.origin)} · ${esc(n.at)}</small></p>`).join('')
 const pending=lines.filter(r=>checkStatus(t,r)==='pending')
 const next=pending.find(r=>references().index.get(r.id)>v.pos)||pending[0]
 $('terms').innerHTML=`<div class="flex">${b('termBack','','‹ 术语库','bordered')}${b('editTerm','',owner()?'编辑术语':'建议术语','bordered',t.id)}</div>
 <h3>${esc(t.source)} · ${esc(t.scope||'全项目')}</h3><b>${esc(termValue(t))}</b>
 <p>${esc(t.meaning)}<br>${esc(t.context===t.meaning?'':t.context)}<small>${esc(t.origin||'')}</small></p>
 ${(t.refs||[]).map(x=>`<p>${esc(x.group)} · ${esc(x.usage)}<br>${esc(x.context)}<small>${esc(x.origin)}</small></p>`).join('')}
 <details><summary>历史用例 · ${uses.length}</summary>${uses.map(exampleCard).join('')}</details>
 <details><summary>定译历史 · ${history.length}</summary>${history.slice().reverse().map(h=>`<p>${initials(h.authorId)} · ${esc(h.source)} · ${esc(termValue(h))}<br>${esc([h.scope,h.meaning,h.context].join(' · '))}<small>${esc(h.at)}</small></p>`).join('')}</details>
 <details open><summary>讨论 · ${t.comments?.length||0}</summary>${notes}${b('writeTerm','','添加意见','bordered',t.id)}</details>
 <h4>受影响条目 · ${lines.length}　待复核 · ${pending.length}</h4>
 ${pending.length?b('termJump','','下一条待复核','primary',next.id):''}
 ${lines.map(r=>{
  const state=checkStatus(t,r),excluded=state==='excluded'
  return `<div class="termExample ${rows[v.pos]===r?'active':''}">${b('termJump','',esc(r.id),'termLink',r.id)}
  ${r.approved?'已认可':'待认可'} · ${excluded?'例外':state==='checked'?'已复核':'待复核'}
  <small>${esc(r.en)}${r.approved?'<br>'+esc(candidate(r,r.approved).text):''}</small>
  ${owner()?'<div class="flex">'+(excluded?'':b('termCheck','',state==='checked'?'重新复核':'已复核','bordered',r.id))+b('termExclude','',excluded?'恢复':'排除例外','bordered',r.id)+'</div>':''}</div>`
 }).join('')}`
}
function termAction(a,k){
 switch(a){
 case 'terms':termPage=termQuery=termFilter='';termScroll=0;showSide('terms');break
 case 'termDetail':termPage=k;termScroll=0;side();break
 case 'termBack':termPage='';side();break
 case 'moreTerms':termLimit+=50;termResults();break
 case 'newTerm':termEditor('',rows[v.pos]?.en||'');break
 case 'collectExample':termEditor('',...JSON.parse(k));break
 case 'editTerm':termEditor(k);break
 case 'forkTerm':saveTerm('');break
 case 'storeTerm':saveTerm(k);break
 case 'writeTerm':
  popup('术语讨论',`<div class="yyform"><label>${initials(actor())}<select id="termKind"><option value="comment">评论</option><option value="question">质疑</option><option value="suggest">建议</option></select></label><textarea id="termNote" rows="4"></textarea>${b('termPost','','添加意见','primary',k)}</div>`);break
 case 'termPost':if($('termNote').value.trim()){modal.close();termNote(k)}break
 case 'termJump':termScroll=$('terms').scrollTop;jumpTerm(k);break
 case 'termCheck':case 'termExclude':{
  if(!owner())break
  termScroll=$('terms').scrollTop
  editBook(()=>{
   const t=materialize(resolveTerm(termPage)),r=rows[references().index.get(k)],status=checkStatus(t,r)
   t.checks=t.checks.filter(c=>c.row!==k)
   if(a==='termCheck'?status!=='checked':status!=='excluded')t.checks.push({row:k,revision:t.history.length,approved:r.approved,selected:previewId(r),excluded:a==='termExclude',authorId:OWNER,at:now()})
  })
  break
 }
 default:return false
 }
 return true
}
document.addEventListener('input',e=>{
 if(e.target.id==='termSearch'){termQuery=e.target.value;termLimit=40;termResults()}
})
document.addEventListener('change',e=>{
 if(e.target.id==='termFilter'){termFilter=e.target.value;termLimit=40;termResults()}
})
document.addEventListener('contextmenu',e=>{
 const el=e.target.closest('article .original,article .translated,article .comparison p')
 const selection=getSelection(),text=selection.toString().trim()
 if(!el||!text||!el.contains(selection.anchorNode)||!el.contains(selection.focusNode))return
 e.preventDefault()
 const r=rows[+el.closest('article').dataset.row]
 if(el.classList.contains('original'))termEditor('',text,'',r.id)
 else termEditor('',r.en,text,r.id)
})
