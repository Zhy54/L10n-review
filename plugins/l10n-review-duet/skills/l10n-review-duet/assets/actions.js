const rowEl=i=>$('r'+i)
function reveal(j=v.pos,force=false){
 const el=rowEl(j)
 if(!el)return
 const rect=el.getBoundingClientRect(),area=scrollArea.getBoundingClientRect()
 if(force||rect.top<area.top-2||rect.bottom>area.bottom+2){
   const h=el.previousElementSibling?.classList.contains('heading')?el.previousElementSibling.offsetHeight:0
   scrollArea.scrollTop+=rect.top-area.top-(h&&rect.height+h+15<area.height?h+10:2)
 }
}
function syncList(reset=false){
 const list=matches()
 v.hold=!reset&&!!rows[v.pos]&&!list.includes(v.pos)
 if(v.hold)return
 if(reset||!list.includes(v.pos))v.pos=list.find(i=>i>=v.pos&&!reset)??list[0]??-1
}
function jump(i,force=false){
 if(!rows[i])return
 if(i!==v.pos){if(tab!=='terms')tab='comments';else if(!termPage){termQuery=termFilter=''};optionsAt=-1}
 if(i!==v.pos)v.hold=false
 v.pos=i
 render()
 reveal(i,force)
 save()
}
function go(d){
 const list=visible(),i=list[list.indexOf(v.pos)+d]
 if(i!==undefined)jump(i)
}
function filter(k,g){
 v.filter=k;v.q='';search=false;tab='comments'
 if(innerWidth<850)state.rail=false
 syncList(true)
 if(g!=null)v.pos=rows.findIndex(r=>r.group===g&&(!v.dySide||v.dySide===r.language))
 render();scrollArea.scrollTop=g==null?0:Math.max(0,$('sec'+g).getBoundingClientRect().top-scrollArea.getBoundingClientRect().top);save()
}
function snapshot(){return structuredClone(v)}
function mutate(fn,msg,follow=false){
 const prev=v.pos
 undo.push(snapshot());if(undo.length>(doc.joint?(rows.length>5000?4:12):60))undo.shift()
 redo=[];fn();if(!doc.joint||classic)syncList()
 render()
 if(!doc.joint||classic){if(follow||prev!==v.pos)reveal()}
 if(msg)toast(msg)
 save()
}
function historyStep(from,to){
 if(!from.length)return
 to.push(snapshot())
 let old=from.pop()
 v=state.projects[state.current]=old;doc=v.doc;rows=doc.rows
 search=!!v.q
 if(doc.joint)resetTerms()
 render();if(!doc.joint||classic){scrollArea.scrollTop=v.scroll;reveal()}save()
}
function showSide(t,writing=false){
 const enter=!state.side||tab!==t
 tab=t;state.side=true;layout();side(enter)
 if(writing)$('opinion')?.focus()
}
function focusRevision(){
 let x=$('revision')
 if(x){x.focus({preventScroll:true});x.setSelectionRange(x.value.length,x.value.length);x.parentElement.scrollIntoView({block:'nearest'})}
}
function popup(title,body){
 modal.innerHTML=`<div class="dialogTitle"><h2>${esc(title)}</h2><span class="grow"></span>${icon('close','close','关闭')}</div>${body}`
 modal.showModal()
}
function uuid(){return crypto.randomUUID()}
function choose(k){
 let r=rows[v.pos]
 if(!candidate(r,k))return
 if(previewId(r)===k&&v.manualPreviews?.['row:'+r.id])return
 mutate(()=>selectPreview(r,k),r.approved&&r.approved!==k?'已切换试读，原认可仍保留':'')
}
function saveRevision(approve){
 const i=v.pos,r=rows[i],text=v.edits[i].text
 if(!text.trim()){toast('译文不能为空');return}
 const match=r.versions.find(t=>t.text===text)
 const item=match||{id:uuid(),authorId:actor(),at:now(),name:owner()?'\u6211\u7684\u4fee\u8ba2 '+(1+r.versions.filter(t=>t.id.length>10).length):authorName(actor())+" · "+(r.versions.length+1),text,from:v.edits[i].from}
 mutate(()=>{
  if(!match)r.versions.push(item)
  selectPreview(r,item.id)
  if(approve)r.approved=item.id
  v.edit=null;delete v.edits[i]
 },approve?'已认可 '+titleOf(item):match?'已选用相同译文':'已另存为新候选',true)
}
function post(){
 const i=v.pos,r=rows[i],text=v.draft[i]?.trim()
 if(!text)return
 mutate(()=>{addComment(r,text,v.targets[i]||'');delete v.draft[i]},'意见已保存在本地')
 if(linked)flush()
 $('posts').scrollTop=$('posts').scrollHeight
}
const language=$('language')
language.value=document.documentElement.lang
language.onchange=async()=>{
 const current=document.documentElement.lang
 if(stale||dirty||writing||offline||busy){language.value=current;toast('已保存后切换语言');return}
 try{
   await api('locale',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({locale:language.value})})
   if(!stale&&!writing&&!dirty&&!offline&&!busy)location.reload()
   else toast('已保存后刷新页面')
 }catch{language.value=current;toast('语言切换失败')}
}
function help(){
 popup('使用指南',`<div class="guide">
 <h3>从一条译文开始</h3>
 <p>点击正文展开候选，点某版试读。点「认可」才会记入进度。已认可的版本标有对勾，切换试读不会替换它。修订会另存为新候选。</p>
 <h3>用不同方式读同一篇稿</h3>
 <p>连读模式展示所选译文，可隐藏原文。「对比」可分别选择基准和当前版本。点击左上角项目名，查看文件位置。</p>
 <h3>留下意见</h3>
 <p>气泡可以针对条目或具体译文。存疑、请改译、认可互相独立。输入的草稿自动暂存，点击「添加意见」后才纳入讨论。</p>
 <h3>本地保存</h3>
 <p>等页面显示已保存再关闭启动窗口。想改配色和按键，可让助手按项目说明 preferences.md 调整。程序不直接调用模型。</p></div>${b('exchange','file','文档与助手交接','bordered')}`)
}
function act(a,k='',idx){
 const i=idx??v.pos,r=rows[i]
 if(['approve','approveVersion'].includes(a)&&!candidate(r,a==='approve'?previewId(r):k)?.text.trim()){toast('空译文不能认可');return}
 if(!owner()&&['approve','approveVersion','saveApprove'].includes(a)){toast('仅本人可认可');return}
 if(peopleAction(a,k)||termAction(a,k))return
 switch(a){
 case 'close':modal.close();break
 case 'rail':state.rail=!state.rail;layout();break
 case 'theme':state.dark=!state.dark;applyTheme();break
 case 'veil':if(innerWidth<850&&state.rail)state.rail=false;else state.side=false;layout();break
 case 'side':state.side=!state.side;layout();if(state.side)side(true);break
 case 'tags':editTags(i);break
 case 'toggleTag':{
   let tags=tagInput()
   $('tagText').value=(tags.includes(k)?tags.filter(t=>t!==k):[...tags,k]).join('，')
   for(let el of modal.querySelectorAll('[data-a=toggleTag]'))el.classList.toggle('current',tagInput().includes(el.dataset.k))
   break
 }
 case 'saveTags':changeTags(+k);break
 case 'byTag':v.tag=v.tag===k?'':k;filter(v.filter);break
 case 'filter':filter(k);break
 case 'resetView':v.sourceId='';v.tag='';filter('all');break
 case 'section':v.sourceId='';v.tag='';filter('all',+k);break
 case 'next':go(1);break
 case 'prev':go(-1);break
 case 'mode':v.mode=k;optionsAt=-1;render();reveal();break
 case 'swap':
   if(i!==v.pos)jump(i)
   optionsAt=optionsAt===i?-1:i;paper();reveal();break
 case 'source':v.source=!v.source;paper();reveal();break
 case 'jump':
   popup('跳转到条目',`<div class="flex"><input placeholder="1 – ${doc.joint?rows.length/2:rows.length}" id="number" type="number" min="1" max="${doc.joint?rows.length/2:rows.length}" autofocus>${b('goto','','跳转','primary')}</div>`);$('number').focus();break
 case 'goto':{
   const n=Number($('number').value)-1,j=doc.joint?2*n+(v.dySide==='zh-TW'?1:0):n
   if(!rows[j]){toast('请输入有效编号');return}
   modal.close();v.sourceId='';v.tag='';v.filter='all';v.q='';search=false;if(doc.joint){v.dySide=rows[j].language;resetTerms()}jump(j,true);break
 }
 case 'search':search=!search
   if(!search){v.q='';syncList();render();reveal()}else{tools();$('query').focus()}
   break
 case 'projects':
   if(linked){projectInfo();break}
   popup('切换审阅文档',state.projects.map(({doc:d},n)=>b('load','',projectLogo(d)+`<span><strong>${esc(d.name)}</strong><br><small>${esc(labelName(d.title))} · ${d.rows.length} 条</small></span><span class="grow"></span>${n===state.current?ic('check'):''}`,'choice',n)).join(''));break
 case 'load':modal.close();if(innerWidth<850)state.rail=false;if(+k!==state.current)load(+k);layout();break
 case 'undo':historyStep(undo,redo);break
 case 'redo':historyStep(redo,undo);break
 case 'choose':optionsAt=-1;choose(k);paper();reveal();break
 case 'approve':
   approvePreview(r);break
 case 'doubt':case 'request':
   mutate(()=>{const f=feedbackOf(r,'',actor(),true);f[a]=!f[a]},feedbackOf(r)[a]?'已取消标记':a==='doubt'?'已标记存疑':'已列入待改译，交接后由 助手处理');break
 case 'copyEnglish':navigator.clipboard.writeText(r.en).then(()=>toast('已复制英文原文')).catch(()=>toast('请允许浏览器写入剪贴板'));break
 case 'upvote':case 'downvote':case 'vdoubt':case 'vrequest':{
   mutate(()=>{
    const t=feedbackOf(r,k,actor(),true)
    if(a==='upvote'||a==='downvote'){
     const value=a==='upvote'?1:-1
     t.vote=t.vote===value?0:value
    }else{
     const key=a==='vdoubt'?'doubt':'request'
     t[key]=!t[key]
    }
   })
   break
 }
 case 'approveVersion':
   if(candidate(r,k)&&r.approved!==k)mutate(()=>{selectPreview(r,k);r.approved=k},'已认可 '+titleOf(candidate(r,k)))
   break
 case 'rename':{
   let t=candidate(r,k)
   popup('版本显示名',`<p>原始名称　${esc(labelName(t.name))} · ${esc(t.id)}</p><input id="alias" maxlength="40" value="${esc(titleOf(t))}" aria-label="版本显示名"><p>留空恢复默认名称。认可与批注保持不变。</p>${b('setAlias','','保存名称','primary',k)}`)
   $('alias').select();break
 }
 case 'setAlias':{
   const name=$('alias').value.trim(),t=candidate(r,k)
   if(name&&r.versions.some(x=>x!==t&&titleOf(x)===name)){$('alias').setCustomValidity('本条已有同名候选');$('alias').reportValidity();break}
   modal.close()
   mutate(()=>{if(name)t.displayName=name;else delete t.displayName},'已更新版本显示名')
   break
 }
 case 'readNext':{
   const list=visible(),next=list[list.indexOf(i)+1]
   mutate(()=>r.fresh=false,'已标为已读')
   if(next!==undefined)jump(next,true)
   else if(v.hold&&matches().length)jump(matches()[0],true)
   else toast('已标为已读，已到末条')
   break
 }
 case 'read':mutate(()=>r.fresh=false,'已标为已读');break
 case 'edit':
   if(v.edits[i]&&v.edits[i].from!==k){toast('先完成或放弃原来的修订');v.edit=i;paper();focusRevision();break}
   v.edits[i]??={from:k,text:candidate(r,k).text};v.edit=i;paper();focusRevision();break
 case 'cancel':v.edit=null;delete v.edits[i];paper();break
 case 'saveEdit':case 'saveApprove':saveRevision(a==='saveApprove');break
 case 'respond':case 'comment':
   if(i!==v.pos)jump(i)
   {let target=a==='respond'?k:''
    if(v.draft[i]&&(v.targets[i]||'')!==target)toast('保留了草稿原来的意见对象，可在输入框上方切换')
    else v.targets[i]=target}
   showSide('comments',true);break
 case 'post':post();break
 case 'comments':case 'details':showSide(a);break
 case 'info':showSide('details');break
 case 'peek':{
   if(i!==v.pos)jump(i)
   let t=candidate(r,k)
   popup('译文 · '+titleOf(t),`<p class="copy">${esc(t.text)}</p>${b('use','','选用这版试读','primary',k)}`);break
 }
 case 'use':modal.close();choose(k);break
 case 'copy':navigator.clipboard.writeText(doc.name+' / '+num(doc.joint?Math.floor(i/2)+1:i+1)+' / '+r.id).then(()=>toast('已复制条目定位')).catch(()=>toast('剪贴板不可用'));break
 case 'palette':state.paperMode=k==='paper';applyTheme();modal.close();break
 case 'font':
   popup('阅读设置',`<h3>译文字号</h3><div class="flex">${[15,17,19,22].map(s=>b('size','',s+' px',s===state.size?'primary':'bordered',s)).join('')}</div>
   <h3>日夜配色</h3><div class="palettes">${['paper','classic'].map((key,i)=>`<button class="bordered" data-a="palette" data-k="${key}" aria-pressed="${usesPaper()===(i===0)}"><span aria-hidden="true"></span>${i?'原版':'纸色'}<small>${i?'浅色 / 深色':'浅米 / 米黄'}</small></button>`).join('')}</div>
   <h3>版面</h3><div class="flex">${b('normal','panel','常规','bordered')+b('focus','book','专注阅读','bordered')}</div>`);break
 case 'size':state.size=+k;layout();modal.close();break
 case 'normal':case 'focus':state.rail=a==='normal'&&innerWidth>=850;state.side=a==='normal'&&innerWidth>=1090;layout();modal.close();break
 case 'help':help();break
 case 'keys':popup('键盘快捷键',Object.entries({'上一条 / 下一条':pref.keys.prev+' / '+pref.keys.next,'认可 / 撤回认可':pref.keys.approve,'切换日夜':pref.keys.theme,'搜索':'Ctrl + F','提交意见':'Ctrl + Enter','撤销 / 重做':'Ctrl + Z / Y','关闭弹窗或搜索':'Esc'}).map(([name,key])=>`<p class="flex">${name}<span class="grow"></span><kbd>${key}</kbd></p>`).join(''));break
 default:exchange(a,k)
 }
 save()
}
document.addEventListener('click',e=>{
 if(e.target.closest('#dy'))return
 const btn=e.target.closest('[data-a]'),row=e.target.closest('article')
 if(btn?.dataset.a==='choose'&&getSelection().toString()&&btn.contains(getSelection().anchorNode))return
 if(btn){
   if(!btn.disabled)act(btn.dataset.a,btn.dataset.k,row?+row.dataset.row:undefined)
 }else if(row&&!e.target.closest('textarea,select,.editor')&&!window.getSelection().toString()&&+row.dataset.row!==v.pos)jump(+row.dataset.row)
})
document.addEventListener('input',e=>{
 if(e.target.closest('#dy')||e.target.id==="language")return
 let input=e.target
 if(input.id==='opinion'){v.draft[v.pos]=input.value;document.querySelector('[data-a="post"]').disabled=!input.value.trim()}
 if(input.id==='revision')v.edits[v.pos].text=input.value
 if(input.id==='query'){v.q=input.value;syncList(true);nav();paper();side();scrollArea.scrollTop=0}
 save()
})
document.addEventListener('change',e=>{
 if(e.target.closest('#dy'))return
 if(e.target.id==="language")return
 let el=e.target
 if(el.id==='target'){v.targets[v.pos]=el.value;$('ownMarkers').innerHTML=ownMarkerButtons(rows[v.pos],el.value)}
 if(el.dataset.select==='chosen')choose(el.value)
 if(el.dataset.select==='base'){v.base??={};v.base[v.pos]=el.value;paper()}
 save()
})
document.addEventListener('keydown',e=>{
 if(doc?.joint&&!classic)return
 if(e.isComposing||e.altKey)return
 if(modal.open){if(e.target.id==='alias'&&e.key==='Enter')modal.querySelector('[data-a=setAlias]').click();if(e.target.id==='number'&&e.key==='Enter')act('goto');return}
 if(e.target.id==='opinion'&&e.key==='Enter'&&e.ctrlKey){e.preventDefault();post();return}
 if(e.key==='Escape'&&search){act('search');return}
 if(e.target.closest('textarea,input,select'))return
 let action=(e.ctrlKey||e.metaKey)?({z:'undo',y:'redo',f:'search'}[e.key]):Object.keys(pref.keys).find(k=>pref.keys[k]===e.key)
 if(action&&!(e.repeat&&['approve','theme'].includes(action))&&!(action==='approve'&&(v.pos===-1||e.target.closest('button')||v.edits[v.pos]))){
  e.preventDefault();if(action==='search'&&search)$('query').focus();else act(action)
 }
})
let timer
scrollArea.addEventListener('scroll',()=>{
 if(doc?.joint&&!classic)return
 if(linked){v.scroll=scrollArea.scrollTop;save();return}
 v.scroll=scrollArea.scrollTop
 clearTimeout(timer);timer=setTimeout(save,200)
})
window.addEventListener('pagehide',save)
function fitPanes(){
 const left=state.rail?Math.min(v.leftWidth||$('rail').offsetWidth,Math.max(205,innerWidth-850)):0
 const right=Math.min(v.rightWidth||0,Math.max(280,innerWidth-left-535))
 app.style.setProperty('--leftWidth',v.leftWidth?left+'px':'')
 app.style.setProperty('--rightWidth',v.rightWidth?right+'px':'')
}
for(const [id,key,dir] of [['rail','leftWidth',1],['side','rightWidth',-1]]){
 const bar=document.createElement('div'),pane=$(id)
 bar.className='grip '+id+'Grip'
 bar.title='拖动调整栏宽，双击恢复默认'
 bar.setAttribute('role','separator')
 bar.setAttribute('aria-orientation','vertical')
 pane.insertAdjacentElement(dir===1?'afterend':'beforebegin',bar)
 bar.onpointerdown=e=>{
  if(e.button!==0)return
  const start=e.clientX,width=pane.offsetWidth
  bar.setPointerCapture(e.pointerId)
  bar.onpointermove=m=>{
   v[key]=Math.max(dir===1?205:280,Math.min(dir===1?420:650,width+dir*(m.clientX-start)))
   fitPanes()
  }
  bar.onlostpointercapture=()=>{bar.onpointermove=null;save()}
 }
 bar.ondblclick=()=>{delete v[key];fitPanes();save()}
}
window.addEventListener('resize',fitPanes)
for(const [limit,field] of [[1090,'side'],[850,'rail']]){
 matchMedia('(max-width:'+(limit-1)+'px)').addEventListener('change',e=>{
   if(e.matches){state[field]=false;layout();save()}
 })
}
