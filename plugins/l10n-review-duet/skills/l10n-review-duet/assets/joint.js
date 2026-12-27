// The paired index is kept separate from the two independent YiYue rows.
let classic=false,dyReady=false,dyHits=[],dyStats,dyTimer,dyScroll,dyModal=null,dyComposing=false
// A project can name its source and targets independently of the UI locale.
const dyColumns=()=>disk.config.columns
const dyNames=()=>dyColumns()?.map(c=>c.label)??['英文原文','简体中文','繁體中文']
const dySides=()=>dyColumns()?dyNames().slice(1):['简中','繁中']
const dySideName=slot=>dySides()[slot==='zh-TW'?1:0]
const dyLang=i=>dyColumns()?.[i].tag??['en','zh-CN','zh-TW'][i]
const dyPageSize=40
const dy=()=>v.duiye
const dyItems=()=>doc.joint.entries
const dyRows=m=>m.indices.map(i=>rows[i])
const dyChanged=r=>candidate(r).text!==r.versions[0].text
const dyApproved=r=>r.approved&&candidate(r,r.approved)
const dyChangeSet=m=>dyRows(m).map((r,i)=>dyChanged(r)?['S','T'][i]:'').join('')
const dyOpen=r=>pending(r,'codexRecommended')||!!r.versions.some(t=>t.text!==r.versions[0].text)&&(!r.approved||previewId(r)!==r.approved)
const dyIssue=m=>m.flag??!!m.issue
const dyUnresolved=m=>dyIssue(m)||dyRows(m).some(r=>pending(r,'doubt')||pending(r,'request')||pending(r,'codexDoubt'))
const dyDone=m=>dyRows(m).every(r=>r.approved)&&!dyRows(m).some(dyOpen)&&!dyUnresolved(m)
const dyRead=m=>m.read?.[actor()]===dyRevision(m)
const dyRevision=m=>dyRows(m).map(r=>previewId(r)+'/'+r.versions.length).join('|')
const dyBtn=(name,label,icon='',k='',cl='',tip='',disabled=false)=>`<button type="button" data-dy="${name}" data-value="${esc(k)}" class="${cl}" aria-label="${esc(tip||label)}" title="${esc(tip||label)}" ${disabled?'disabled':''}>${ic(icon,16)}${esc(label)}</button>`
const dyOption=(id,label,current)=>`<option value="${esc(id)}" ${current===id?'selected':''}>${esc(label)}</option>`
const dyMark=(val,cl='')=>val?`<span class="dy-tag ${cl}">${esc(val)}</span>`:''
const dyTag=m=>m.round?dyMark(m.round===1?'第一轮新增':'第二轮新增')+(m.ref?dyMark('首轮参照'):''):'' 
const dyLevel=m=>dyMark(Object.hasOwn(builtin,m.level)?builtin[m.level]:m.level,['\u660e\u786e','\u5e94\u6539','\u5f85\u6838','\u7a0b\u5e8f'].includes(m.level)?'warn':'')
const dyScopeNames={all:'全部条目',priority:'优先核对',changes:'拟改条目',todo:'待决定',issues:'疑问与待核',read:'已阅',done:'两侧已定',final:'写入预览',notes:'讨论与回复',unread:'未读'}
const dyFilters={any:'全部范围',onlycn:'只改简中',onlytw:'只改繁中',both:'两侧都改',none:'两侧未改',hascn:'含简中改动',hastw:'含繁中改动',first:'第一轮新增',second:'第二轮新增',ref:'首轮参照',extra:'二轮补改',revised:'二轮修订',old:'首轮两侧未改',fresh:'新回复',review:'有复核意见'}
dyFilters.delta='二稿相对首稿有改动'
function dyFacts(m){
 const pair=dyRows(m),changes=dyChangeSet(m),issue=dyUnresolved(m),read=dyRead(m)
 return {all:true,changes:!!changes,priority:!!m.priority,todo:pair.some(dyOpen)||issue,issues:issue,read,unread:!read,
  done:dyDone(m),final:pair.some(r=>r.approved&&dyApproved(r).text!==r.versions[0].text),
  notes:!!m.notes?.length||pair.some(r=>r.comments.length),onlycn:changes==='S',onlytw:changes==='T',both:changes=== 'ST' ,
  hascn:changes.includes('S'),hastw:changes.includes('T'),none:!changes,any:true,first:m.round===1,second:m.round===2,
  ref:!!m.ref,extra:!!m.extra,revised:!!m.revised,delta:!!m.delta,old:m.first==='',fresh:pair.some(r=>r.fresh),review:!!m.level}
}
function dyQuery(m){
 return [m.code,m.key,m.uid,m.en,m.why,m.initial,m.info,m.level,m.section,...(m.tags||[]),...(m.scenes||[]),...(m.notes||[]).map(n=>n.text),
 ...dyRows(m).flatMap(r=>[...r.tags,...r.versions.map(t=>t.text),...r.comments.map(c=>c.text)])].join('\n').toLocaleLowerCase()
}
function dyCollect(){
 const a=dy(),terms=a.q.trim().toLocaleLowerCase(),totals={},sections=new Map(),topics=new Map(),langs=[0,0]
 const groups=new Set(),hits=[]
 const exact=terms&&dyItems().some(m=>m.code.toLowerCase()===terms||m.key.toLowerCase()===terms)
 for(const [i,m] of dyItems().entries()){
  const f=dyFacts(m)
  for(const k in f)if(f[k])totals[k]=(totals[k]||0)+1
  for(let j=0;j<2;j++)if(rows[m.indices[j]].approved)langs[j]++
  for(const name of m.scenes||[])topics.set(name,(topics.get(name)||0)+1)
  if(!f[a.scope]||!f[a.filter])continue
  if(terms&&(exact?m.code.toLowerCase()!==terms&&m.key.toLowerCase()!==terms:!dyQuery(m).includes(terms)))continue
  if(a.scene&&!(m.scenes||[]).includes(a.scene))continue
  if(a.related&&!a.related.includes(m.code))continue
  sections.set(m.section,(sections.get(m.section)||0)+1)
  if(a.section&&m.section!==a.section)continue
  hits.push(i)
  if(m.scenes?.length)groups.add(m.scenes[0])
 }
 if(a.grouped)hits.sort((i,j)=>(dyItems()[i].scenes?.[0]||'～').localeCompare(dyItems()[j].scenes?.[0]||'～','zh-CN'))
 dyHits=hits;dyStats={totals,sections,topics,langs,groups}
 a.page=Math.min(Math.max(0,a.page||0),Math.max(0,Math.ceil(hits.length/dyPageSize)-1))
}
function dyShell(){
 if(dyColumns()){
  const [left,right]=dySides()
  Object.assign(dyFilters,{onlycn:'仅改动'+' · '+left,onlytw:'仅改动'+' · '+right,
   hascn:'含改动'+' · '+left,hastw:'含改动'+' · '+right})
 }
 $('dy').innerHTML=`<div class="dy-rail">
 <div class="dy-brand"><svg width="36" height="36" viewBox="0 0 40 40" aria-hidden="true"><rect x="1" y="1" width="38" height="38" rx="11" fill="#235d51"/><path d="M8 10Q14 10 18.5 14V31Q14 27 8 27Z" fill="#fff8e9"/><path d="M21.5 14Q26 10 32 10V27Q26 27 21.5 31Z" fill="#a7dac1"/><path d="M21.5 14L27 5V23L21.5 31Z" fill="#e9bb72"/></svg><strong>__REVIEW_BRAND__</strong>${dyBtn('rail','','close','','dy-mobile','收起侧栏')}</div>
 <div id="dyCounts"></div><div id="dyNav"></div><div class="dy-bottom">${dyBtn('help','使用说明','help')}<span>0.1.2</span></div></div>
 <div class="dy-main"><div class="dy-toolbar">${dyBtn('rail','','panel','','','目录与筛选')}<b class="dy-name">${esc(doc.name)}</b><span class="dy-divider"></span><span class="dy-subtitle">三语联审${doc.joint.snapshot?' · 试阅副本':''}</span>
 <div class="grow"></div><label class="dy-find">${ic('search',16)}<input id="dySearch" type="search" autocomplete="off" placeholder="搜索全部译文、键和意见" aria-label="搜索全部条目"><kbd>Ctrl F</kbd></label>
 <div id="dyTools"></div>${dyBtn('export','导出','download','','dy-primary','导出审阅清单')}</div>
 <div class="dy-head" id="dyHead"></div>
 <div id="dyLabels" class="dy-grid">${dyNames().map((label,i)=>`<span title="${esc(label)}" data-tag="${esc(dyLang(i)==='und'?'':dyLang(i))}">${esc(label)}</span>`).join('')}</div>
 <div id="dyList" tabindex="0"></div><div id="dyPager"></div></div><div class="dy-scrim" data-dy="rail"></div><dialog id="dyDialog"></dialog>`
 $('dy').addEventListener('click',dyClick)
 $('dy').addEventListener('change',dySelect)
 $('dy').addEventListener('input',dyInput)
 $('dyDialog').addEventListener('close',()=>{dyModal=null})
 $('dySearch').addEventListener('compositionstart',()=>{dyComposing=true})
 $('dySearch').addEventListener('compositionend',()=>{dyComposing=false;dySearchNow()})
 $('dyList').addEventListener('scroll',()=>{
   if(classic||!v?.duiye)return
   dy().y=$('dyList').scrollTop
   clearTimeout(dyScroll);dyScroll=setTimeout(save,480)
 },{passive:true})
 document.addEventListener('keydown',dyKeys)
 dyReady=true
}
function jointRender(keep=true){
 if(classic){$('dy').hidden=true;app.style.display='';return false}
 const first=!dyReady
 if(first)dyShell()
 const a=v.duiye??={scope:doc.joint.default||'all',filter:'any',page:0,q:'',section:'',scene:'',y:0,selected:-1}
 const y=first||$('dy').hidden?a.y:keep?$('dyList').scrollTop:0,railY=$('dyNav').scrollTop
 app.style.display='none';$('dy').hidden=false
 $('dy').classList.toggle('dy-dark',!!state.dark)
 $('dy').classList.toggle('dy-hide',!!a.hide)
 $('dy').classList.toggle('dy-rail-open',!!a.mobile)
 $('dy').style.setProperty('--dy-font',(a.font||16)+'px')
 $('dySearch').value=a.q
 dyCollect()
 const {totals:c,langs,sections,topics,groups}=dyStats,n=dyItems().length
 const locale=dySides()
 $('dyCounts').innerHTML=`<div class="dy-label">已认可译文</div>${locale.map((name,i)=>`<div class="dy-num"><b>${esc(name)}</b><div><i style="width:${langs[i]/n*100}%"></i></div><span>${langs[i]} / ${n}</span></div>`).join('')}`
 const filters=[['all','all'],['priority','spark'],['changes','edit'],['todo','open'],['issues','doubt'],['notes','chat'],['read','book'],['done','approved'],['final','doc']]
 const sideButton=(key,sym)=>`<button class="${a.scope===key?'dy-on':''}" data-dy="scope" data-value="${key}">${ic(sym,16)}${dyScopeNames[key]}<span>${c[key]||0}</span></button>`
 $('dyNav').innerHTML=`${study.launch()}<div class="dy-label">审阅</div>${filters.filter(([k])=>k!=='priority'||c.priority).map(x=>sideButton(...x)).join('')}
 <div class="dy-label dy-rule">按章节浏览</div>${doc.sections.map((s,j)=>`<button class="dy-sec ${a.section===s?'dy-on':''}" data-dy="section" data-value="${esc(s)}" title="${esc(s)}"><i>${num(j+1,2)}</i><b>${esc(s)}</b><span>${sections.get(s)||0}</span></button>`).join('')}`
 $('dyNav').scrollTop=railY
 $('dyTools').innerHTML=dyBtn('undo','','undo','','','撤销',!undo.length)+dyBtn('redo','','redo','','','重做',!redo.length)+dyBtn('prefs','','type','','','阅读设置')+dyBtn('night','','','','dy-moon',state.dark?'日间模式':'夜间模式')
 $('dyTools').lastElementChild.textContent=state.dark?'☀':'☾'
 const tips=a.scene||a.section||(a.related?'关联条目':dyScopeNames[a.scope])
 const options=Object.keys(dyFilters).filter(k=>k==='any'||c[k]||a.filter===k)
 const reset=!!(a.section||a.scene||a.related||a.q||a.filter!=='any')
 $('dyHead').innerHTML=`<div class="dy-meta">${a.back?dyBtn('back','返回','left'):""}<h1 title="${esc(tips)}">${esc(tips)}</h1><span>${dyHits.length.toLocaleString()} 条${groups.size?' · '+groups.size+' 组':''}</span>${reset?dyBtn('reset','','close','','','清除筛选'):''}</div>
 <div class="dy-settings">${topics.size?`<select id="dyScenes" aria-label="功能联查">${dyOption('','功能联查',a.scene)}${[...topics].map(([k,count])=>dyOption(k,k+' · '+count,a.scene)).join('')}</select>`:''}
 <select id="dyFilter" aria-label="按改动筛选">${options.map(k=>dyOption(k,dyFilters[k],a.filter)).join('')}</select>
 ${dyBtn('history','','diff','',a.layers?'dy-lit':'',a.layers?'收起历次候选':'展开历次候选')}${dyBtn('condense',a.simple?'完整':'精简',a.simple?'list':'book','','',a.simple?'显示原译、依据和分组':'仅看原文与两侧译文')}
 ${topics.size?dyBtn('group','','switch','',''+(a.grouped?'dy-lit':''),a.grouped?'恢复资源顺序':'按功能分组排序'):''}</div>`
 const start=a.page*dyPageSize,slice=dyHits.slice(start,start+dyPageSize)
 if(!slice.includes(a.selected))a.selected=-1
 let group=''
 $('dyList').innerHTML=slice.map(i=>{
  const m=dyItems()[i]
  let head=''
  const title=a.grouped?m.scenes?.[0]||'未分组':m.section
  if(title!==group){group=title;head=`<div class="dy-chapter">${esc(title)}<span></span></div>`}
  return head+dyEntry(m,i)
 }).join('')||`<div class="dy-empty">${ic('book',34)}<h2>这里暂时没有条目</h2><p>${a.scope==='final'?'认可有改动的译文后，即可在这里核对。':'可以清除筛选，回到全部条目。'}</p>${dyBtn('reset','查看全部','all')}</div>`
 const pages=Math.max(1,Math.ceil(dyHits.length/dyPageSize))
 $('dyPager').innerHTML=`<span id="dyStatus" aria-live="polite">${esc(status())}</span><span class="dy-reader">${esc(authorName(actor()))} · ${dyBtn('classic','单语审阅','book','','','进入单语审阅、讨论、术语和参与者管理')}</span>
 <div class="grow"></div>${dyBtn('readPage','本页已阅','check','','','只记录本页阅读进度，不认可译文',!slice.length)}<span class="dy-divider"></span>${dyBtn('prev','','left','','','上一页',!a.page)}
 <select id="dyPage" aria-label="跳到页码">${Array.from({length:pages},(_,i)=>dyOption(i,'第 '+(i+1)+' / '+pages+' 页',a.page)).join('')}</select>${dyBtn('next','','right','','','下一页',a.page>=pages-1)}`
 $('dyList').scrollTop=y||0
 return true
}
function dyCell(r,idx,j,final){
 const base=r.versions[0],accepted=dyApproved(r),cur=final?(accepted||base):candidate(r)
 const changed=base.text!==cur.text, ok=accepted&&accepted.id===cur.id
 const lang=dySides()[j],label=ok?(changed?'已认可':'已沿用'):accepted?'另有认可':''
 return `<div lang="${esc(dyLang(r.language==='zh-TW'?2:1))}" class="dy-cell ${changed?'dy-change':''} ${ok?'dy-ok':''}"><div class="dy-cell-text" data-dy="edit" data-value="${idx}" title="查看${esc(lang)}版本、修订与讨论">
 <span class="dy-lang">${esc(lang)}</span>${!dy().simple&&changed&&base.text?`<del>${esc(base.text)}</del>`:''}
 ${dy().layers&&!final?r.versions.filter(t=>t!==base&&t!==cur).map(t=>`<div class="dy-prior"><small>${esc(titleOf(t))}</small> ${esc(t.text)}</div>`).join(''):''}<div class="dy-current">${esc(cur.text)||(r.en?'〔缺译〕':'〔空〕')}</div>
 ${label||r.fresh||pending(r,'doubt')||pending(r,'request')||pending(r,'codexDoubt')||r.comments.length||pending(r,'codexRecommended')?`<div class="dy-markers">${dyMark(label,ok?'ok':'warn')}${dyMark(r.fresh?'新回复':r.comments.length?r.comments.length+' 条讨论':'')}${dyMark(pending(r,'doubt')||pending(r,'codexDoubt')?'存疑':pending(r,'request')?'待改译':'','warn')}${dyMark(pending(r,'codexRecommended')?'推荐':'','ok')}</div>`:''}
 </div>${final?'':dyBtn('approve','','check',idx,'dy-check',ok?'撤回认可'+' · '+lang:(accepted?'改为认可当前':'认可')+' · '+lang+(changed?'译文':'原译'),!owner()||!cur.text.trim())}</div>`
}
function dyEntry(m,i){
 const a=dy(),pair=dyRows(m),selected=a.selected===i,notes=m.notes||[]
 const scenes=m.scenes||[],final=a.scope==='final'
 const reason=m.why||m.initial
 const tags=[dyRead(m)?dyMark('已阅','ok'):'',dyIssue(m)?dyMark('待讨论','warn'):'',dyLevel(m),dyTag(m),m.extra?dyMark('补改 '+m.extra):'',m.revised?dyMark('修订 '+m.revised):''].join('')
 return `<div class="dy-entry ${selected?'dy-selected':''}" data-index="${i}" id="dyRow${i}">
 <div class="dy-id"><button data-dy="inspect" data-value="${i}" title="定位与证据">${esc(m.code)}</button><span title="${esc(m.key)}">${esc(m.key)}</span>${a.simple?'':`<div class="dy-tags">${tags}</div>`}
 <div class="grow"></div>${study.row(m.indices[0],true)}${dyBtn('mark','','book',i,dyRead(m)?'dy-lit':'',dyRead(m)?'取消已阅':'标为已阅')}${dyBtn('flag','','doubt',i,dyIssue(m)?'dy-flag':'',dyIssue(m)?'关闭共享疑问':'标记共享疑问',!owner())}
 ${dyBtn('note',notes.length?String(notes.length):'','chat',i,'','讨论该键或记录组内决定')}${dyBtn('inspect','','more',i,'','来源、截图及关联条目')}</div>
 <div class="dy-grid"><div class="dy-en" data-dy="inspect" data-value="${i}" lang="${esc(dyLang(0))}"><span class="dy-lang">${esc(dyNames()[0])}</span>${esc(m.en)||'〔空键保留〕'}</div>${pair.map((r,j)=>dyCell(r,m.indices[j],j,final)).join('')}</div>
 ${!a.simple&&(reason||scenes.length||m.see?.length||m.shots?.length||notes.length)?`<div class="dy-basis">${reason?`<div data-dy="inspect" data-value="${i}">${esc(reason)}</div>`:''}
 ${scenes.map(t=>dyBtn('scene',t,'',t,'dy-link','联查 · '+t)).join('')}${m.see?.length?dyBtn('related','相关 '+m.see.length+' 条','',i,'dy-link'):''}${m.shots?.length?dyBtn('inspect','界面截图','',i,'dy-link'):''}
 ${notes.length?`<div class="dy-note">${esc(authorName(notes.at(-1).authorId)+' · '+notes.at(-1).text)}</div>`:''}</div>`:''}
 </div>`
}
function dyPopup(title,html,which,idx){
 dyModal={which,idx}
 const el=$('dyDialog')
 el.innerHTML=`<div class="dy-dialog-title"><h2>${esc(title)}</h2>${dyBtn('close','','close','','','关闭')}</div><div class="dy-content">${html}</div>`
 if(!el.open)el.showModal()
 el.scrollTop=0
}
const dyOriginal=m=>`<div class="dy-quote"><small>${esc(m.code+' · '+m.key)}</small><p>${esc(m.en)}</p></div>`
function dyVersionSignals(r,t){
 return markedBy(r).map(m=>{
  const who=authorName(m.authorId)+' · '
  return dyMark(m.codexRecommended===t.id?who+'推荐':'','ok')+
         dyMark(m.codexDoubt===t.id?who+'质疑':'','warn')
 }).join('')
}
function dyEdit(n){
 const r=rows[n],m=dyItems()[n>>1],cur=candidate(r),noteId='e/'+actor()+'/'+n+'/'+cur.id
 const show=r.versions.slice().reverse().map(t=>`<div class="dy-ver ${t.id===cur.id?'dy-ver-now':''}"><div>${dyBtn('pick',titleOf(t),'',t.id,'','试读该版本')}
 ${dyMark(t.id===cur.id?'试读':'','ok')}${dyMark(t.id===r.approved?'已认可':'','ok')}${dyVersionSignals(r,t)}
 <div class="grow"></div>${dyBtn('agree',t.id===r.approved?'撤回认可':t.kind==='reference'?'沿用原译':'认可','check',t.id,'','',!owner()||!t.text.trim())}</div>
 <p lang="${esc(dyLang(r.language==='zh-TW'?2:1))}">${esc(t.text)||'〔缺译〕'}</p></div>`).join('')
 const comments=r.comments.map(c=>`<div class="dy-msg"><small>${initials(authorOf(c))} · ${esc(c.target?titleOf(candidate(r,c.target)):'整条')}</small><p>${esc(c.text)}</p></div>`).join('')
 dyPopup(dyNames()[1+n%2]+' · 版本与修订',dyOriginal(m)+show+`
 <label class="dy-box">另存修订<textarea id="dyText" rows="3" data-draft="${esc(noteId)}">${esc(v.dyDraft?.[noteId]??cur.text)}</textarea></label>
 <div class="dy-line">${dyBtn('classic','完整审阅','book',n)}${dyBtn('terms','术语','tag',n)}<div class="grow"></div>${dyBtn('revision','仅存候选')}${dyBtn('revisionOk','保存并认可','check','','dy-primary','',!owner())}</div>
 <div class="dy-line">${dyBtn('doubt',feedbackOf(r).doubt?'取消存疑':'存疑','doubt',n)}${dyBtn('request',feedbackOf(r).request?'取消改译':'请改译','review',n)}${r.fresh?dyBtn('fresh','回复已读','check',n):''}</div>
 ${m.why?`<p class="dy-reason">${esc(m.why)}</p>`:''}${comments}
 <label class="dy-box">${initials(actor())} · 讨论当前试读版<textarea rows="2" id="dyComment" data-draft="${esc(noteId+'/'+cur.id)}">${esc(v.dyDraft?.[noteId+'/'+cur.id]||'')}</textarea></label>
 <div class="dy-line"><div class="grow"></div>${dyBtn('sendComment','添加意见','send',n,'dy-primary')}</div>`,'edit',n)
}
function dyInspect(i){
 const m=dyItems()[i]
 dyPopup('条目资料',dyOriginal(m)+`<div class="dy-line">${dyBtn('edit',dySides()[0]+' · '+'版本','review',i*2)}${dyBtn('edit',dySides()[1]+' · '+'版本','review',i*2+1)}${dyBtn('note','共同讨论','chat',i)}${dyBtn('copy','复制定位','copy',i)}</div>
 ${[...new Set([...(m.tags||[]),...dyRows(m).flatMap(r=>r.tags)])].map(t=>dyMark(t)).join('')}
 ${[['首轮说明',m.initial],['审校依据',m.why],['资源及调用',m.info]].filter(x=>x[1]).map(([k,s])=>`<h3>${k}</h3><p>${esc(s)}</p>`).join('')}
 <div class="dy-line">${(m.scenes||[]).map(t=>dyBtn('scene',t,'',t,'dy-link')).join('')}${m.see?.length?dyBtn('related','查看关联条目','list',i):''}</div>
 ${Object.entries(m.snips||{}).map(([k,t])=>`<details><summary>${esc(k)}</summary><pre>${esc(t)}</pre></details>`).join('')}
 ${(m.shots||[]).map(([id,name])=>`<details><summary>${esc(name)}</summary><a href="shots/${Number(id)}.png" target="_blank" rel="noopener"><img loading="lazy" src="shots/${Number(id)}.png" alt="${esc(name)}"></a></details>`).join('')}`,'inspect',i)
}
function dyNote(i){
 const m=dyItems()[i],id='n/'+actor()+'/'+i
 dyPopup('共同讨论',dyOriginal(m)+(m.notes||[]).map(x=>`<div class="dy-msg"><small>${initials(x.authorId)} · ${esc(x.scene||'此条')} · ${esc(x.at.slice(0,10))}</small><p>${esc(x.text)}</p></div>`).join('')+`
 <label class="dy-box">${initials(actor())} · 记录意见或共同用词<textarea id="dyNote" rows="4" data-draft="${esc(id)}">${esc(v.dyDraft?.[id]||'')}</textarea></label>
 <div class="dy-line"><select id="dyTarget">${dyOption('','仅此条','')}${(m.scenes||[]).map(s=>dyOption(s,s+' · '+dyStats.topics.get(s)+' 条','')).join('')}</select>
 <div class="grow"></div>${dyBtn('sendNote','保存意见','send',i,'dy-primary')}</div><p class="dy-reason">组内意见同步显示在相关条目下，保留各条原有的译文和认可。</p>`,'note',i)
}
function dyExport(){
 const count=dyStats.totals
 dyPopup('导出审阅清单',`<p>按全库原顺序导出。当前筛选只影响当前列表。</p><div class="dy-exports">
 ${dyBtn('download','终审清单 · '+(count.final||0)+' 条','check','final','','',!count.final)}
 <p>只加粗已认可、相对原译有改动的文字。另一侧没有明确认可时沿用原译作参照。未解决的问题另列。</p>
 ${dyBtn('download','剩余待审 · '+(count.todo||0)+' 条','open','todo')}
 ${dyBtn('download','共同疑问与待核 · '+(count.issues||0)+' 条','doubt','issues')}
 ${dyBtn('download','当前列表 · '+dyHits.length+' 条','list','list')}
 ${dyBtn('json','完整审阅记录 · JSON','doc')}</div><p class="dy-reason">不会写回语言资源。完整记录不含私人进度、草稿及截图文件。</p>`,'export')
}
function dyDownload(kind){
 const title={final:'终审清单',todo:'剩余待审',issues:'疑问与待核',list:'当前列表'}[kind],final=kind==='final'
 const list=kind==='list'?dyHits.map(i=>dyItems()[i]):dyItems().filter(m=>dyFacts(m)[kind])
 const fmt=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replace(/([\\|*_~\x60\[\]])/g,'\\$1').replace(/\r\n|\n|\r/g,'<br>')
 const lines=['# '+fmt(doc.name)+' · '+title,'',list.length+' 个键。'+(final?'加粗为本人认可的改动。未认可的一侧显示原译，待核问题见表后。':'以下为审阅中的试读文本，未认可内容仅供对照。'),'']
 if(!list.length&&dyColumns())lines.push(dyNames().map(fmt).join(' · '),'')
 const issues=[]
 let last=''
 for(const m of list){
  if(last!==m.section){
   last=m.section;lines.push('','## '+fmt(last),'','| 键 | '+(dyColumns()?dyNames().map(fmt).join(' | '):'英文 | 简中 | 繁中')+' |'+(final?'':' 依据与讨论 |'),'|---|---|---|---|'+(final?'':'---|'))
  }
  const pair=dyRows(m),notes=[m.why||m.initial,...(m.notes||[]).map(x=>x.text),...pair.flatMap((r,j)=>r.comments.map(c=>dySides()[j]+' · '+c.text))].filter(Boolean)
  const vals=pair.map(r=>{
   const b=r.versions[0],t=final?dyApproved(r)||b:candidate(r)
   return b.text===t.text?fmt(t.text):(final?'':(b.text?fmt(b.text)+' → ':''))+'**'+fmt(t.text)+'**'
  })
  const key=(doc.joint.snapshot?m.code+' · ':m.info?m.info+' · ':'')+m.key
  lines.push('| '+[fmt(key),fmt(m.en),...vals,...(final?[]:[fmt(notes.join('\n'))])].join(' | ')+' |')
  if(dyUnresolved(m)||pair.some(r=>r.approved&&previewId(r)!==r.approved))issues.push('- '+fmt(m.code+' · '+m.key+'　'+(dyUnresolved(m)?'尚有疑问':'试读与认可不同')+'　'+notes.join(' ')))
 }
 if(issues.length)lines.push('','## 仍需核对','',...issues)
 const link=document.createElement('a')
 link.href=URL.createObjectURL(new Blob([lines.join('\n')+'\n'],{type:'text/markdown;charset=utf-8'}))
 link.download=doc.name+'-'+title+'.md';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),5000)
}
function dyGoClassic(n,terms=false){
 $('dyDialog').close();classic=true
 v.pos=n;v.dySide=rows[n].language;v.tag=v.sourceId=v.q='';v.filter='all';v.hold=false;v.mode='review'
 search=false;resetTerms();tab=terms?'terms':'comments';state.side=terms||innerWidth>=1090
 if(innerWidth<850)state.rail=false
 render(false);reveal(n,true);save()
}
function mountBack(){
 if($('dyBack'))return
 const btn=document.createElement('button')
 btn.id='dyBack';btn.textContent='‹ 联审 · '+dySideName(v.dySide)
 btn.onclick=()=>{classic=false;v.sourceId='';resetTerms();jointRender();save()}
 $('app').prepend(btn)
}
function dyReset(scope='all',back=false){
 const a=dy()
 Object.assign(a,{page:0,y:0,scope,section:'',filter:'any',q:'',selected:-1,scene:'',related:null,back:back?a.back:null,mobile:false})
}
function dyLink(key,idx){
 const a=dy()
 const {back,...rest}=a
 a.back=back||rest
 dyReset('all',true)
 if(key==='scene')a.scene=idx
 else a.related=[dyItems()[idx].code,...dyItems()[idx].see]
}
function dyReload(reset=false){
 if(reset)dy().page=0
 jointRender(false);save()
}
function dySelect(e){
 const t=e.target,a=dy()
 if(t.id==='dyPage'){a.page=+t.value;dyReload()}
 if(t.id==='dyScenes'){
  if(t.value)dyLink('scene',t.value)
  else if(a.back){Object.assign(a,a.back,{back:null});jointRender(false);$('dyList').scrollTop=a.y;save();return}
  else a.scene=''
  dyReload(true)
 }
 if(t.id==='dyFilter'){a.filter=t.value;dyReload(true)}
}
function dyInput(e){
 const t=e.target
 if(t.id==='dySearch'&&!dyComposing)dySearchNow()
 if(t.dataset.draft){(v.dyDraft??={})[t.dataset.draft]=t.value;save()}
}
function dySearchNow(){
 clearTimeout(dyTimer)
 const q=$('dySearch').value
 dyTimer=setTimeout(()=>{
   if(classic||$('dyDialog').open)return
   const a=dy()
   if(q&&!a.q){const {back,...other}=a;a.back=back||other;dyReset('all',true)}
   if(!q&&a.back&&a.q){dyBack();return}
   a.q=q;dyReload(true)
 },160)
}
function dyBack(){
 const a=dy()
 const target=a.back
 if(target){Object.assign(a,target,{back:null});const y=a.y;jointRender(false);$('dyList').scrollTop=y;save()}
}
function dyApprove(r,id){
 if(!owner()||!candidate(r,id)?.text.trim())return
 const ok=r.approved===id
 mutate(()=>{selectPreview(r,id);r.approved=ok?null:id},ok?'已撤回这一侧的认可':'已认可'+' · '+dySideName(r.language)+' · '+titleOf(candidate(r,id)))
}
function dyClick(e){
 const btn=e.target.closest('[data-dy]'),block=e.target.closest('.dy-entry')
 if(getSelection().toString()&&block&&!e.target.closest('button'))return
 if(block)dy().selected=+block.dataset.index
 if(!btn||btn.disabled)return
 clearTimeout(dyTimer)
 const op=btn.dataset.dy,k=btn.dataset.value??'',i=+k,a=dy(),m=dyItems()[i],dlg=$('dyDialog'),index=dyModal?.idx
 const close=()=>dlg.close()
 const r=rows[index]
 switch(op){
 case 'edit':dyEdit(i);return
 case 'inspect':dyInspect(i);return
 case 'pick':mutate(()=>selectPreview(r,k));dyEdit(index);return
 case 'agree':dyApprove(r,k);dyEdit(index);return
 case 'approve':dyApprove(rows[i],previewId(rows[i]));return
 case 'note':dyNote(i);return
 case 'sendNote':{
  const box=$('dyNote'),text=box.value.trim(),scene=$('dyTarget').value
  if(!text){box.focus();return}
  const targets=scene?dyItems().filter(x=>x.scenes?.includes(scene)):[m]
  const note={id:uuid(),at:now(),authorId:actor(),text,scene}
  if(owner())note.ownerRef=note.id
  close()
  mutate(()=>{for(const x of targets)(x.notes??=[]).push(note);delete (v.dyDraft||{})[box.dataset.draft]},'意见已保存在 '+targets.length+' 条记录中')
  flush()
  return
 }
 case 'sendComment':{
  const box=$('dyComment'),text=box.value.trim()
  if(!text){box.focus();return}
  mutate(()=>{addComment(r,text,previewId(r));delete (v.dyDraft||{})[box.dataset.draft]})
  flush();dyEdit(index);return
 }
 case 'request':case 'doubt':{
  mutate(()=>{const f=feedbackOf(r,'',actor(),true);f[op]=!f[op]})
  dyEdit(index);return
 }
 case 'fresh':mutate(()=>{r.fresh=false});dyEdit(index);return
 case 'revision':case 'revisionOk':{
  const box=$('dyText'),text=box.value
  if(!text.trim()){box.focus();return}
  if(op==='revisionOk'&&!owner())return
  mutate(()=>{
   let t=r.versions.find(x=>x.text===text)
   if(!t){t={id:uuid(),text,from:previewId(r),kind:'revision',authorId:actor(),at:now(),name:'修订 '+(r.versions.length+1)};r.versions.push(t)}
   selectPreview(r,t.id);if(op==='revisionOk')r.approved=t.id
   delete (v.dyDraft||{})[box.dataset.draft]
  })
  close();return
 }
 case 'flag':if(owner())mutate(()=>{m.flag=!dyIssue(m)});return
 case 'mark':case 'readPage':{
  const group=op==='mark'?[m]:dyHits.slice(a.page*dyPageSize,(a.page+1)*dyPageSize).map(n=>dyItems()[n])
  mutate(()=>{for(const item of group){const read=item.read??={};if(group.length===1&&op==='mark'&&dyRead(item))delete read[actor()];else read[actor()]=dyRevision(item)}},op==='mark'?'已更新阅读进度':'已阅 '+group.length+' 条，认可未变')
  return
 }
 case 'scope':dyReset(k);dyReload();return
 case 'section':a.section=a.section===k?'':k;a.mobile=false;dyReload(true);return
 case 'scene':case 'related':close();dyLink(op,k);dyReload(true);return
 case 'back':dyBack();return
 case 'reset':dyReset();dyReload();return
 case 'prev':case 'next':a.page+=op==='next'?1:-1;dyReload();return
 case 'rail':if(innerWidth<=900)a.mobile=!a.mobile;else a.hide=!a.hide;break
 case 'group':a.grouped=!a.grouped;dyReload(true);return
 case 'history':a.layers=!a.layers;if(a.layers)a.simple=false;break
 case 'condense':a.simple=!a.simple;if(a.simple)a.layers=false;break
 case 'classic':case 'terms':{
  const n=k?i:2*(a.selected>=0?a.selected:dyHits[a.page*dyPageSize]||0)
  dyGoClassic(n,op==='terms');return
 }
 case 'undo':historyStep(undo,redo);return
 case 'redo':historyStep(redo,undo);return
 case 'night':state.dark=!state.dark;applyTheme();break
 case 'copy':navigator.clipboard.writeText(doc.name+' · '+m.code+' · '+m.key).then(()=>{btn.textContent='已复制'}).catch(()=>{btn.textContent='复制失败'});return
 case 'close':close();return
 case 'export':dyExport();return
 case 'download':dyDownload(k);close();return
 case 'json':download(doc.name+'-L10n Review Duet',dyColumns()?{...doc,columns:dyColumns()}:doc);close();return
 case 'prefs':dyPopup('阅读设置',`<label>界面语言<select id="dyLanguage" aria-label="界面语言">${language.innerHTML}</select></label><h3>译文字号</h3><div class="dy-line">${[15,16,17,19,22].map(n=>dyBtn('size',n+' px','',n,n===(a.font||16)?'dy-primary':'')).join('')}</div><h3>单语功能</h3><div class="dy-line">${dyBtn('classic',dySides()[0]+' · '+'审阅','book',2*(a.selected>=0?a.selected:dyHits[a.page*dyPageSize]||0))}${dyBtn('classic',dySides()[1]+' · '+'审阅','book',2*(a.selected>=0?a.selected:dyHits[a.page*dyPageSize]||0)+1)}</div><p class="dy-reason">单语页可管理参与者、术语、版本和意见。点左上角「联审」返回。</p>`,'prefs')
  $('dyLanguage').value=language.value
  $('dyLanguage').onchange=async e=>{language.value=e.target.value;await language.onchange();e.target.value=language.value}
  return
 case 'size':a.font=i;close();break
 case 'help':dyPopup('__REVIEW_TITLE__ · 0.1.2',`<h3>读一组，分别定稿</h3><p>绿色为相对原译有改动的试读文字，删除线表示原译。点击任一译文可以切换版本、修订、讨论或进入单语页。勾选只认可这一侧。已阅只记录阅读位置和当时的试读版本。</p><h3>查上下文</h3><p>点原文查看依据和截图。点击功能名联查，点返回恢复原位置。点气泡可给当前条目或整个功能组写意见。旗帜单独管理待讨论事项。</p><h3>键盘</h3><p>Ctrl + F 搜索全库　J / K 移动　← / → 翻页　1 / 2 打开两侧版本　Ctrl + Z / Y 撤销和重做　Esc 返回</p><h3>本地审阅</h3><p>保存后再关闭页面和启动窗口。终审清单只列已认可的修改，导出不会更改语言资源。</p>${doc.joint.snapshot?`<h3>本地试阅副本</h3><p>本页进度独立计算。材料来自 ${esc(doc.joint.source)}，不继承原项目的阅读与审定记录，也不与其同步。</p>`:''}<p class="dy-reason">${esc(disk.folder)}</p>`,'help');return
 default:return
 }
 jointRender();save()
}
function dyKeys(e){
 if(classic||e.isComposing||e.altKey||$('dyDialog').open)return
 if((e.ctrlKey||e.metaKey)&&e.key==='f'){e.preventDefault();$('dySearch').select();return}
 if(e.target.closest('input,textarea,select')&&e.key!=='Escape')return
 const a=dy(),p=a.page*dyPageSize
 if(e.key==='Escape'){
  clearTimeout(dyTimer)
  if(a.mobile){a.mobile=false;jointRender();return}
  if(a.back)dyBack();else if(a.q){dyReset();dyReload()}
  return
 }
 const click=k=>$('dy').querySelector('[data-dy="'+k+'"]')?.click()
 if(e.ctrlKey||e.metaKey){if(e.key==='z'||e.key==='y'){e.preventDefault();click(e.key==='z'?'undo':'redo')}return}
 if(e.key==='ArrowLeft'||e.key==='ArrowRight'){click(e.key==='ArrowLeft'?'prev':'next');return}
 if(!dyHits.length)return
 if(['1','2'].includes(e.key)){dyEdit((a.selected>=0?a.selected:dyHits[p])*2+Number(e.key)-1);return}
 if(!['j','k'].includes(e.key.toLowerCase()))return
 const next=a.selected<0?p:dyHits.indexOf(a.selected)+(e.key.toLowerCase()==='j'?1:-1)
 if(!dyItems()[dyHits[next]])return
 a.selected=dyHits[next];a.page=Math.floor(next/dyPageSize);jointRender();$('dyRow'+a.selected).scrollIntoView({block:'nearest'});save()
}
