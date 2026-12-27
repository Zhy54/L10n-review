// Evidence is immutable. The glossary, row exclusions and approvals come from the current review.
const study=(()=>{
 const locale=['zh-CN','zh-TW','en'].indexOf(document.documentElement.lang)
 const tr=s=>s.split('|')[locale]
 const labels={
  product:'产品与用户|產品與使用者|Product and audience',context:'使用场景|使用情境|Context',
  style:'语气与文风|語氣與文風|Voice and style',constraint:'翻译限制|翻譯限制|Constraints',
  issue:'旧译疑点|舊譯疑點|Translation questions',prompt:'翻译提示|翻譯提示|Translation prompts',
  observed:'有据可查|有據可查|Documented',inferred:'推断|推斷|Inferred',pending:'待核实|待核實|Unverified',
  changed:'原文有变|原文有變|Source changed',placeholder:'占位符不同|預留位置不同|Placeholder difference',
  breaks:'换行数不同|換行數不同|Line breaks differ',identical:'原译与原文相同|原譯與原文相同|Same as source',
  variants:'同文异译|同文異譯|Different translations',history:'与历史用例不同|與歷史用例不同|Differs from past usage',
  term:'未见参考译法|未見參考譯法|Term rendering absent',banned:'含禁用译法|含禁用譯法|Contains banned wording',
  current:'本条依据|本條依據|This entry',report:'调研报告|調研報告|Research',terms:'术语库|術語庫|Glossary',
  checks:'原译核对|原譯核對|Original checks',sources:'资料出处|資料出處|Sources',
  empty:'暂无匹配内容|暫無符合的內容|No matches',go:'定位|定位|Go to',close:'关闭|關閉|Close',
  target:'译文|譯文|Target',scope:'键名前缀|鍵名前綴|Key prefix',original:'原译|原譯|Original translation',
  preview:'当前试读|目前試讀|Preview',previous:'旧原文|舊原文|Previous source',source:'原文|原文|Source text',
  prompts:'提示管理|提示管理|Prompts',projectPrompt:'项目提示|專案提示|Project prompt',
  candidate:'译前建议|譯前建議|Initial proposal',past:'历史用例|歷史用例|Past usage',
  project:'译前资料|譯前資料|Preparation',all:'全部|全部|All',more:'显示更多|顯示更多|Show more',
  unmatched:'未关联|未關聯|Unmatched',alias:'别名|別名|Aliases',
  unavailable:'调研资料缺失或校验失败。已隐藏这些资料，仍可查阅工程内的术语及原稿。|調研資料缺失或驗證失敗。已隱藏這些資料，仍可查閱專案內的術語及原稿。|Research is missing or failed verification. Only the saved glossary and manuscript checks are available.',
  frequency:'重复出现的词组|重複出現的詞組|Repeated words and phrases',
  matched:'关联条目|關聯條目|Related entries',missing:'原译缺失|原譯缺失|Missing original',
  unknown:'未标明原译|未標明原譯|Original unspecified',compared:'已对照旧原文|已對照舊原文|Compared to previous source',
  removed:'旧表独有的键|舊表獨有的鍵|Keys only in earlier file',open:'查看与裁决|檢視與裁決|Review term'
 }
 const word=k=>tr(labels[k])
 const button=(act,label,value='',cls='')=>`<button type="button" data-pre="${act}" data-ref="${esc(value)}" class="${cls}">${esc(label)}</button>`
 const line=(label,text)=>`<div class="preLine"><small>${esc(label)}</small><div dir="auto">${esc(text)}</div></div>`
 const badge=(text,cls='')=>`<span class="prePill ${cls}">${esc(text)}</span>`
 const heading=(title,n='')=>`<h3>${esc(title)} ${n===''?'':`<span>${n}</span>`}</h3>`
 const empty=label=>`<p class="preEmpty">${esc(label||word('empty'))}</p>`
 const panel=document.createElement('dialog')
 panel.id='researchPanel'
 panel.setAttribute('aria-labelledby','preHeading')
 document.body.append(panel)
 const report=()=>disk.research.report
 const scan=()=>disk.research.scan
 const sideOf=i=>doc.joint?i%2+1:1
 const sideName=n=>doc.joint?dySides()[n-1]:doc.targetLabel||word('target')
 const slot=n=>doc.joint?rows[n-1].language:doc.language||'und'
 const sideNumber=lang=>doc.joint&&lang===slot(2)?2:1
 const keyOf=i=>doc.joint?doc.joint.entries[Math.floor(i/2)].uid:rows[i].id
 const original=r=>r.versions[0].kind==='reference'?r.versions[0].text:null
 const inJoint=()=>doc.joint&&!classic
 const indices=(i,both)=>both?[i-i%2,i-i%2+1]:[i]
 const positioned=(x,i)=>(!x.side||x.side===sideOf(i))&&(!x.keys?.length||x.keys.includes(keyOf(i)))&&keyOf(i).startsWith(x.scope||'')
 const history=lang=>(report().memory||[]).filter(x=>(x.side||1)===sideNumber(lang)).map(x=>({
    source:x.source,key:x.key,text:x.translation,area:x.origin,archive:true,short:true
 }))
 const historyLabel=()=>tr('历史用例、参考稿与已认可版本|歷史用例、參考稿與已認可版本|Past usage, references and approved versions')
 let cache
 function index(){
  if(cache?.doc===doc)return cache
  const ids=new Map(rows.map((r,i)=>[r.id,i]))
  const items=rows.map((r,i)=>({terms:[],notes:[],checks:Object.hasOwn(scan().flags,r.id)?[...scan().flags[r.id]]:[],text:fold(r.en)}))
  const terms=[]
  for(const [n,x] of (report().notes||[]).entries()){
   if(x.keys?.length||x.scope)for(let i=0;i<items.length;i++)if(positioned(x,i))items[i].notes.push(n)
  }
  for(const side of doc.joint?[1,2]:[1]){
   const book=doc.glossaries?.find(b=>b.projectId===doc.id&&b.language===slot(side))
   for(const term of book?.terms||[]){
    const re=termPattern(term),keys=new Set(term.keys||[]),target=fold(term.translation||'')
    const exclusions=new Set((term.checks||[]).filter(c=>c.excluded).map(c=>c.row))
    const entry={term,side,matched:[],n:terms.length}
    terms.push(entry)
    for(let i=side-1;i<rows.length;i+=doc.joint?2:1){
     const r=rows[i]
     if(!keyOf(i).startsWith(term.scope||'')||exclusions.has(r.id)||!(keys.has(r.id)||re.test(items[i].text)))continue
     entry.matched.push(i)
     items[i].terms.push(entry.n)
     const ref=original(r)
     if(target&&ref?.trim()&&fold(ref).includes(target)===(term.status==='banned'))
        items[i].checks.push({kind:term.status==='banned'?'banned':'term',n:entry.n})
    }
   }
  }
  return cache={doc,ids,items,terms}
 }
 function launch(){
  const name=word('project')+(disk.research.unavailable?' ⚠':'')
  return `<button type="button" class="preLaunch" data-study="report" title="${name}">${ic('book',16)}${name}<span>${index().terms.length} ${tr('词|詞|terms')}</span></button>`
 }
 function row(i,both=false){
  const subset=indices(i,both).map(j=>index().items[j])
  const notes=new Set(subset.flatMap(x=>x.notes)).size,terms=subset.reduce((s,x)=>s+x.terms.length,0)
  const checks=subset.reduce((s,x)=>s+x.checks.length,0),n=notes+terms+checks
  const hint=word('current')+' · '+word('terms')+' '+terms+' · '+word('report')+' '+notes+' · '+word('checks')+' '+checks
  return `<button type="button" data-study="current" data-row-index="${i}" data-both="${+both}" class="preBadge${n?' hit':''}" title="${esc(hint)}">${ic('book',14)}${tr('依据|依據|Brief')}${n?' · '+n:''}</button>`
 }
 function refresh(){
  cache=null
  for(const el of document.querySelectorAll('[data-study="current"]'))el.outerHTML=row(+el.dataset.rowIndex,!!+el.dataset.both)
  for(const el of document.querySelectorAll('.preLaunch'))el.outerHTML=launch()
 }
 const proposals=(t,side)=>(report().terms||[]).filter(x=>(x.side||1)===side&&[t,t.importedFrom].some(y=>y&&termKey(x.source,x.scope)===termKey(y.source,y.scope)))
 function evidence(t,lang){
  const side=sideNumber(lang),items=proposals(t,side)
  if(!items.length)return ''
  const n=index().terms.findIndex(e=>e.side===side&&e.term.id===t.id)
  return `<div class="preOrigin">${items.map(x=>`<small>${esc([word('candidate'),x.translation,...(x.sources||[]).map(k=>sourceOf(k)?.title)].filter(Boolean).join(' · '))}</small>`).join('')}<button type="button" data-study="terms" data-term-index="${n}">${word('sources')} ›</button></div>`
 }
 const sourceOf=id=>report().sources?.find(x=>x.id===id)
 let page,focusRows,filterText,sideFilter,kindFilter,limit,termFocus
 const found=(...parts)=>!filterText||fold(parts.flat(2).join('\n')).includes(filterText)
 const sameSide=n=>!sideFilter||!n||sideFilter===n
 const limited=(list,render)=>list.slice(0,limit).map(render).join('')+(list.length>limit?button('more',word('more')+' · '+(list.length-limit),'','preMore'):'')
 const link=i=>button('go',keyOf(i),i,'preKey')
 const links=matches=>matches.length?`<details class="preLinks"><summary>${word('matched')} · ${matches.length}</summary><div>${matches.slice(0,limit).map(link).join('')}${matches.length>limit?button('expand',word('more')):''}</div></details>`:''
 function referencesFor(item){
  return (item.sources||[]).map(id=>{
   const src=sourceOf(id)
   return `<details class="preRef"><summary>${esc(src.title)}</summary><span>${esc(src.location)}</span><p>${esc(src.summary)}</p></details>`
  }).join('')
 }
 function finding(x,withKeys=true){
  const scoped=x.keys?.length||x.scope
  const matches=[]
  if(withKeys&&scoped)for(let i=0;i<rows.length;i++)if(positioned(x,i)&&(x.side||sideOf(i)===1))matches.push(i)
  return `<section class="preCard preNote">
    <div class="preTags">${badge(word(x.kind))}${x.basis?badge(word(x.basis),x.basis):''}${x.side?badge(sideName(x.side)):''}${x.scope?badge(x.scope):''}</div>
    <h3>${esc(x.title)}</h3><p dir="auto">${esc(x.text)}</p>
    ${referencesFor(x)}${links(matches)}</section>`
 }
 function reportView(){
  const data=report(),notes=data.notes||[]
  const matches=notes.filter(x=>sameSide(x.side)&&(!kindFilter||x.kind===kindFilter)&&found(x.title,x.text,x.keys,x.scope,word(x.kind),x.sources?.map(k=>sourceOf(k).title)))
  const overview=`<div class="preIntro"><strong>${esc(data.product||doc.name)}</strong>${data.version?badge(data.version):''}
  <div>${button('sources',word('sources')+' · '+(data.sources?.length||0))}${button('terms',word('terms')+' · '+index().terms.length)}${button('checks',word('checks')+' · '+index().items.filter(x=>x.checks.length).length)}</div></div>`
  return overview+(!notes.length?empty(tr('目前只有资源和已导入的资料，尚无产品调研结论。请用随包工具补入调研报告。|目前只有資源和已匯入的資料，尚無產品調研結論。請用隨附工具補入調研報告。|No product findings yet. Attach a research report with the bundled tool.')):matches.length?limited(matches,x=>finding(x)):empty())
 }
 function termCard(entry,full=true){
  const {term:t,side,n,matched}=entry
  const refs=proposals(t,side)
  const current=focusRows.find(i=>matched.includes(i)),preview=current!=null?candidate(rows[current])?.text:''
  const differs=!!(preview&&t.translation&&fold(preview).includes(fold(t.translation))===(t.status==='banned'))
  return `<section class="preCard preTerm">
   <div class="preTags">${doc.joint?badge(sideName(side)):''}${badge(termStates[t.status]||termStates.open,t.status)}${t.scope?badge(t.scope):''}${!full&&differs?badge(word('preview')+' · '+word(t.status==='banned'?'banned':'term'),'pending'):''}</div>
   ${t.aliases?.length?line(word('alias'),t.aliases.join(' · ')):''}
   <div class="preTitle"><strong dir="auto">${esc(t.source)}${t.translation?' → '+esc(t.translation):''}</strong>${button('term',word('open'),n,'prePrimary')}</div>
   ${t.meaning?`<p>${esc(t.meaning)}</p>`:''}${t.context&&t.context!==t.meaning?`<p>${esc(t.context)}</p>`:''}
   ${refs.map(x=>`${x.source!==t.source?line(word('source'),x.source):''}${x.translation&&x.translation!==t.translation?line(word('candidate'),x.translation):''}${x.meaning&&x.meaning!==t.meaning?line(word('candidate'),x.meaning):''}${x.context&&x.context!==t.context?line(word('candidate'),x.context):''}${referencesFor(x)}`).join('')}
   ${full?links(matched):''}</section>`
 }
 function termsView(){
  const matches=index().terms.filter(({term:t,side,matched})=>sameSide(side)&&(!kindFilter||(kindFilter==='unmatched'?!matched.length:t.status===kindFilter))&&
    found(t.source,t.aliases,t.translation,t.meaning,t.scope,t.context,matched.map(keyOf),proposals(t,side).map(x=>x.translation)))
  if(termFocus!=null&&index().terms[termFocus])return button('terms','‹ '+word('terms'))+termCard(index().terms[termFocus])
  const frequent=scan().frequent.filter(x=>found(x.source))
  const list=heading(word('terms'),matches.length)+(matches.length?limited(matches,e=>termCard(e)):empty())
  const chips=frequent.map((x,i)=>button('collect',x.source+' · '+x.count,scan().frequent.indexOf(x),'preKey')).join('')
  const intro=tr('按条目统计，仅供筛选。选择词组可核对语境并提议收录。|按條目統計，僅供篩選。選擇詞組可核對語境並提議收錄。|Counts are by entry. Choose a phrase to inspect examples and propose a term.')
  return (!kindFilter&&chips?`<details class="preCard preFreq" ${matches.length?'':'open'}><summary>${word('frequency')} · ${frequent.length}</summary><small>${intro}</small><div>${chips}</div></details>`:'')+list
 }

 const examplesFor=i=>(report().memory||[]).filter(x=>(x.side||1)===sideOf(i)&&(x.key===keyOf(i)||x.source===rows[i].en))
 const pastCard=x=>line(x.origin+' · '+x.key,x.source+' → '+x.translation)
 function compare(i,full){
  const r=rows[i],item=index().items[i],checks=item.checks
  const prev=checks.find(x=>x.kind==='changed'),variants=checks.find(x=>x.kind==='variants')
  const variantIds=variants?scan().variants[variants.group]:[]
  const ref=original(r),main=candidate(r)?.text
  const memory=examplesFor(i)
  const parts=checks.map(x=>x.n==null?badge(word(x.kind),'pending'):button('focusTerm',word(x.kind)+' · '+index().terms[x.n].term.source+' → '+index().terms[x.n].term.translation,x.n,'preKey')).join('')
  return `<section class="preCard preCheck">
   <div class="preTitle"><strong>${esc(keyOf(i))}</strong>${button('go',word('go'),i,'prePrimary')}</div>
   <div class="preTags">${doc.joint?badge(sideName(sideOf(i))):''}${parts}</div>
   ${prev?line(word('previous'),prev.previous):''}
   ${line(word('source'),r.en)}
   ${ref==null?badge(word('unknown')):ref.trim()?line(word('original'),ref):badge(word('missing'))}
   ${main&&main!==ref?line(word('preview'),main):''}
   ${variantIds.length?`<details class="preVariants" ${full?'':'open'}><summary>${word('variants')} · ${variantIds.length}</summary>${variantIds.map(id=>index().ids.get(id)).filter(j=>j!==i).slice(0,limit).map(j=>`<div>${link(j)}${esc(original(rows[j]))}</div>`).join('')}${variantIds.length>limit+1?button('expand',word('more')):''}</details>`:''}
   ${memory.length?`<details ${full?'':'open'}><summary>${word('past')} · ${memory.length}</summary>${memory.slice(0,limit).map(pastCard).join('')}${memory.length>limit?button('expand',word('more')):''}</details>`:''}
   </section>`
 }
 function checksView(){
  const matches=[]
  index().items.forEach((x,i)=>{
   if(!sameSide(sideOf(i))||!x.checks.length||kindFilter&&!x.checks.some(c=>c.kind===kindFilter))return
   if(found(keyOf(i),rows[i].en,original(rows[i]),x.checks.map(c=>[word(c.kind),c.previous,c.n!=null?index().terms[c.n].term.source:''])))matches.push(i)
  })
  const totals=scan().coverage.filter(x=>sameSide(x.side)).map(x=>`<div class="preCoverage"><strong>${esc(sideName(x.side))}</strong>${badge(word('original')+' · '+x.original)}${badge(word('missing')+' · '+x.missing)}${x.unclassified?badge(word('unknown')+' · '+x.unclassified):''}</div>`).join('')
  const caution=tr('仅检查导入的原译。字面差异、译法变化与缺少某个词不能单独判定为错译。|僅檢查匯入的原譯。字面差異、譯法變化與缺少某個詞不能單獨判定為錯譯。|Checks use original translations only. Differences and missing literal terms are leads for review.')
  return `<div class="preCard">${totals}<small>${word('compared')} · ${scan().compared} / ${scan().entries}</small>
   ${scan().removed.length?`<details><summary>${word('removed')} · ${scan().removed.length}</summary><p>${esc(scan().removed.join('\n'))}</p></details>`:''}
   <p>${caution}</p></div>`+heading(word('checks'),matches.length)+(matches.length?limited(matches,i=>compare(i,true)):empty())
 }
 function currentView(){
  const selected=focusRows.filter(i=>sameSide(sideOf(i))),related=selected.map(i=>index().items[i])
  const terms=related.flatMap(x=>x.terms).map(n=>index().terms[n]).filter(x=>found(x.term.source,x.term.translation,x.term.context,x.term.meaning))
  const notes=(report().notes||[]).filter(x=>selected.some(i=>positioned(x,i))&&found(x.title,x.text,x.scope)).sort((a,b)=>Number(!!(b.keys?.length||b.scope))-Number(!!(a.keys?.length||a.scope)))
  const prompts=(doc.translationPrompts||[]).filter(x=>!x.disabled&&selected.some(i=>positioned(x,i))&&found(x.title,x.text))
  const noMatch=!terms.length&&!notes.length&&!prompts.length
  return selected.map(i=>compare(i,false)).join('')+
    (terms.length?heading(word('terms'),terms.length)+limited(terms,x=>termCard(x,false)):'')+
    (notes.length?heading(word('report'),notes.length)+limited(notes,x=>finding(x,false)):'')+
    (prompts.length?heading(word('projectPrompt'),prompts.length)+limited(prompts,x=>finding({...x,kind:'prompt',basis:null},false)):'')+
    (noMatch?empty(tr('没有匹配的术语或调研记录。|沒有符合的術語或調研記錄。|No matching terms or findings.')):'')
 }
 function sourcesView(){
  const data=report(),sources=(data.sources||[]).filter(x=>found(x.title,x.location,x.summary,x.id))
  const past=(data.memory||[]).filter(x=>sameSide(x.side)&&found(x.source,x.translation,x.key,x.origin))
  return heading(word('sources'),sources.length)+(sources.length?limited(sources,x=>`<section class="preCard"><div class="preTags">${badge(x.id)}</div><h3>${esc(x.title)}</h3><small>${esc(x.location)}</small><p>${esc(x.summary)}</p></section>`):empty())+
   (past.length?heading(word('past'),past.length)+limited(past,x=>`<section class="preCard">${doc.joint?badge(sideName(x.side)):''}${pastCard(x)}</section>`):'')
 }
 const prompts=promptBook({tr,word,badge,button,found,sameSide,slotName:sideName,panel,redraw:()=>{sideFilter=0;draw('prompts')}})
 const views={current:currentView,report:reportView,terms:termsView,checks:checksView,sources:sourcesView,prompts:prompts.render}
 function results(hold=false){
  const body=$('preBody'),y=body.scrollTop
  body.innerHTML=(disk.research.unavailable?empty(word('unavailable')):'')+views[page]()
  body.scrollTop=hold?y:0
 }
 function draw(next,term=null){
  page=next
  if(page==='current'&&focusRows.length===1)sideFilter=doc.joint?sideOf(focusRows[0]):0
  termFocus=term
  filterText=kindFilter=''
  limit=32
  const sections=Object.keys(views).filter(k=>k!=='current'||focusRows.length)
  const kinds=page==='report'?['product','context','style','constraint','issue','prompt']:page==='terms'?['unmatched',...Object.keys(termStates)]:page==='checks'?['changed','placeholder','breaks','identical','variants','history','term','banned']:[]
  const choose=tr('筛选|篩選|Filter')
  const searchLabel=tr('在本页搜索|在本頁搜尋|Search this section')
  const title=page==='current'?keyOf(focusRows[0]):doc.name
  const sides=doc.joint&&!(page==='current'&&focusRows.length===1)
  panel.innerHTML=`<div class="preHead"><h2 id="preHeading">${word('project')}</h2><span>${esc(title)}</span><button type="button" data-pre="close" title="${word('close')}" aria-label="${word('close')}">${ic('close')}</button></div>
   <div class="preTabs">${sections.map(k=>button(k,word(k),'',k===page?'preOn':'')).join('')}</div>
   <div class="preTools"><label>${ic('search',16)}<input type="search" id="preQuery" aria-label="${searchLabel}" placeholder="${searchLabel}"></label>
    ${sides?`<select id="preSide" aria-label="${word('target')}"><option value="0">${tr('两侧|兩側|Both targets')}</option>${[1,2].map(n=>`<option value="${n}" ${sideFilter===n?'selected':''}>${esc(sideName(n))}</option>`).join('')}</select>`:''}
    ${kinds.length?`<select id="preKind" aria-label="${choose}"><option value="">${word('all')}</option>${kinds.map(k=>`<option value="${k}">${page==='terms'&&k!=='unmatched'?esc(termStates[k]):word(k)}</option>`).join('')}</select>`:''}</div>
   <div id="preBody" tabindex="0"></div>`
  results()
 }
 function go(i,term=false){
  panel.close()
  if(term&&doc.joint){
   dyGoClassic(i,true)
   const btn=$('dyBack')
   if(btn)btn.textContent='‹ '+tr('联审|聯審|Joint')+' · '+dySideName(v.dySide)
   return
  }
  if(inJoint()){
   const pair=Math.floor(i/2),a=dy()
   let pos=dyHits.indexOf(pair)
   if(pos<0){
    const {back,...view}=a
    a.back=back||view
    dyReset('all',true)
    dyCollect()
    pos=dyHits.indexOf(pair)
   }
   a.mobile=false;a.selected=pair;a.page=Math.floor(pos/dyPageSize)
   dyReload()
   $('dyRow'+pair)?.scrollIntoView({block:'center'})
  }else{
   if(doc.joint&&v.dySide!==rows[i].language){dyGoClassic(i);return}
   if(!matches().includes(i)){v.sourceId=v.tag=v.q='';v.filter='all';search=false}
   if(innerWidth<850)state.rail=false
   if(!term&&innerWidth<1090)state.side=false
   jump(i,true)
  }
 }
 function toTerm(n){
  const {term:t,side,matched}=index().terms[n]
  const i=focusRows.find(j=>matched.includes(j))??matched[0]??(side-1)
  go(i,true)
  termPage=t.id;termScroll=0;showSide('terms')
 }
 function inspectPhrase(n){
  const x=scan().frequent[n],re=matcher(x.source),body=$('preBody')
  const matches=[]
  rows.forEach((r,i)=>{if(sameSide(sideOf(i))&&re.test(fold(r.en)))matches.push(i)})
  const examples=scan().phraseExamples[n].map((entry,j)=>sameSide(entry.side)?
   button('useExample',[sideName(entry.side),word(entry.kind),entry.translation,'× '+entry.count].join(' · '),n+':'+j,'preKey'):'').join('')
  body.innerHTML=button('terms','‹ '+word('terms'))+heading(x.source,matches.length)+
   (examples?'<div class="preCard"><small>'+tr('完整原文的已有译法。选择一项可带入术语编辑器。|完整原文的既有譯法。選擇一項可帶入術語編輯器。|Observed translations of this full phrase. Select one to draft a term.')+'</small><div class="preTags">'+examples+'</div></div>':'')+
   (doc.joint?[1,2]:[1]).filter(sameSide).map(s=>button('newTerm',tr('收录到|收錄到|Add to')+' · '+sideName(s),n+':'+s,'prePrimary')).join('')+
   matches.slice(0,limit).map(i=>compare(i,true)).join('')+(matches.length>limit?button('phraseMore',word('more'),n):'')
  body.scrollTop=0
 }
 function open(el){
  if(panel.open)return
  const i=+el.dataset.rowIndex
  focusRows=Number.isInteger(i)?indices(i,!!+el.dataset.both):[]
  sideFilter=doc.joint&&!inJoint()?sideNumber(v.dySide):0
  panel.classList.toggle('preDark',!!state.dark)
  panel.classList.toggle('preDuet',!!doc.joint)
  draw(el.dataset.study,el.dataset.termIndex==null?null:+el.dataset.termIndex)
  panel.showModal()
 }
 document.addEventListener('click',e=>{
  const el=e.target.closest('[data-study]')
  if(!el)return
  e.preventDefault();e.stopPropagation()
  open(el)
 },true)
 panel.addEventListener('keydown',e=>e.stopPropagation())
 panel.addEventListener('click',e=>{
  e.stopPropagation()
  const el=e.target.closest('[data-pre]')
  if(!el)return
  const {pre:act,ref}=el.dataset
  if(Object.hasOwn(views,act))draw(act)
  if(act.endsWith('Prompt'))prompts.action(act,ref,el)
  if(act==='close')panel.close()
  if(act==='go')go(+ref)
  if(act==='term')toTerm(+ref)
  if(act==='focusTerm')draw('terms',+ref)
  if(act==='more'){limit+=40;results(true)}
  if(act==='expand'){
   const expanded=[...panel.querySelectorAll('details')].map(x=>x.open)
   limit+=40;results(true)
   panel.querySelectorAll('details').forEach((x,n)=>{if(expanded[n])x.open=true})
  }
  if(act==='collect'||act==='phraseMore'){
   if(act==='phraseMore')limit+=40
   inspectPhrase(+ref)
  }
  if(act==='newTerm'||act==='useExample'){
   const [n,j]=ref.split(':').map(Number),x=scan().frequent[n],re=matcher(x.source)
   const example=act==='useExample'?scan().phraseExamples[n][j]:null,s=example?.side||j
   const i=rows.findIndex((r,j)=>sideOf(j)===s&&re.test(fold(r.en)))
   go(i<0?s-1:i,true);showSide('terms');termEditor('',x.source,example?.translation||'')
  }
 })
 panel.addEventListener('input',e=>{
  e.stopPropagation()
  if(e.target.id==='preQuery'){termFocus=null;filterText=fold(e.target.value);limit=32;results()}
 })
 panel.addEventListener('change',e=>{
  e.stopPropagation()
  // Leaving the search field fires change before the click on its first result.
  // Keep that node in place so the first click opens the intended evidence.
  if(e.target.id!=='preSide'&&e.target.id!=='preKind')return
  if(e.target.id==='preSide')sideFilter=+e.target.value
  if(e.target.id==='preKind')kindFilter=e.target.value
  termFocus=null;limit=32;results()
 })
 return {launch,row,evidence,history,historyLabel,refresh,invalidate:()=>{cache=null}}
})()

