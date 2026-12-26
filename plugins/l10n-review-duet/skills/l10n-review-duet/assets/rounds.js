{
 const lang=['zh-CN','zh-TW','en'].indexOf(document.documentElement.lang)
 const tr=s=>s.split('|')[lang]
 const name=tr('本轮任务|本輪任務|Round tasks')
 const words={
  pending:'待执行|待執行|Ready',running:'执行中|執行中|In progress',done:'已完成|已完成|Done',
  blocked:'未完成|未完成|Blocked',sent:'已转交|已轉交|Handed off',ignored:'已忽略|已忽略|Ignored',
  deferred:'暂缓|暫緩|Deferred',awaiting:'等待整理|等待整理|Awaiting review',
  proposed:'待确认|待確認|Review proposals',confirmed:'已确认|已確認|Reviewed'
 }
 const button=(action,text,key='')=>'<button type="button" data-round="'+action+'" data-key="'+esc(key)+'">'+esc(text)+'</button>'
 const launcher=button('open',name)
 document.querySelector('#rail .language').insertAdjacentHTML('beforebegin',launcher)
 document.querySelector('.dy-bottom')?.insertAdjacentHTML('beforebegin',launcher)
 const box=document.createElement('dialog')
 box.id='roundPanel'
 document.body.append(box)
 let panel,current,plans,locked=false
 const send=data=>api('rounds',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}).then(x=>x.result)
 const rowName=r=>{
  if(!r.startsWith('row:'))return r.slice(5)+' · '+tr('共同讨论|共同討論|Shared')
  const id=r.slice(4),index=rows.findIndex(x=>x.id===id)
  if(!doc.joint||index<0)return id
  const pair=doc.joint.entries.find(x=>x.indices.includes(index))
  const side=pair.indices.indexOf(index)
  return pair.uid+' · '+(disk.config.columns?.[side+1]?.label||rows[index].language)
 }
 const source=x=>'<small>'+esc(x.refs.map(rowName).join(' · '))+' '+esc(x.note.target||'')+'</small><div class="rqText">'+esc(x.note.text)+'</div>'
 const title=n=>tr('第 |第 |Round ')+num(n)+tr(' 轮| 輪|')
 function draw(body){
  box.innerHTML='<div class="rqLine"><strong>'+name+'</strong>'+button('close','×')+'</div>'+body
  box.scrollTop=0
 }
 async function show(){
  current=null
  panel=await send({op:'panel'})
  let body='<section class="rqLine"><b>'+tr('本轮意见|本輪意見|Current comments')+' · '+panel.count+'</b>'+
    (panel.count?button('textOnly',tr('仅存为讨论|僅存為討論|Discussion only'))+button('seal',tr('提交本轮|提交本輪|Submit round')):'')+'</section><p>'+
    tr('提交后意见将封存，仍可继续审阅。只有你确认的任务才交给助手执行。|提交後意見將封存，仍可繼續審閱。只有你確認的任務才交給助理執行。|Submitting freezes the comments and starts a new round. Only tasks you confirm go to your assistant.')+'</p>'
  for(const file of panel.bad)body+='<p>'+esc(file)+' · '+tr('文件异常，已隔离|檔案異常，已隔離|Unreadable file quarantined')+'</p>'
  for(const [k,x] of Object.entries(panel.fixed)){
   body+='<section><b>'+tr('待复核的历史意见|待複核的歷史意見|Recovered comment · verify first')+'</b> · '+esc(x.file)+source(x)+
    '<div class="rqLine">'+button('discussion',tr('仅恢复讨论|僅還原討論|Restore as discussion'),k)+button('resubmit',tr('纳入本轮|納入本輪|Add to current round'),k)+'</div></section>'
  }
  body+='<div class="rqLine"><b>'+tr('已提交|已提交|Submitted')+'</b>'+button('refresh',tr('刷新|重新整理|Refresh'))+'</div>'
  for(const r of panel.rounds){
   const count=r.tasks.filter(t=>['done','sent'].includes(t.status)).length
   body+='<section class="rqLine"><div><b>'+title(r.n)+'</b> · '+r.items.length+tr(' 条意见| 則意見| comments')+'<br><small>'+tr(words[r.stage])+' · '+count+'/'+r.tasks.length+'</small></div>'+button('detail',tr('查看|查看|View'),r.n)+'</section>'
  }
  body+='<section>'+button('exit',tr('提交并退出服务|提交並結束服務|Submit and stop server'))+'</section>'
  draw(body)
 }
 function detail(){
  const r=current,editable=r.stage!=='confirmed'
  let body='<div class="rqLine">'+button('back',tr('返回|返回|Back'))+'<b>'+title(r.n)+'</b></div>'
  if(editable)body+='<p>'+tr('可请助手整理本轮后刷新，也可手动添加任务。未勾选的任务将忽略，需保留的请选择暂缓。|可請助理整理本輪後重新整理，也可手動新增任務。未勾選的任務將忽略，需保留的請選擇暫緩。|Ask your assistant to summarize this round and refresh, or add tasks manually. Unchecked tasks will be ignored unless deferred.')+'</p>'
  if(!r.live&&r.stage==='awaiting')body+=button('reopen',tr('允许助手整理此轮|允許助理整理此輪|Allow assistant review'))
  body+='<details '+(!plans.length?'open':'')+'><summary>'+tr('全部意见|全部意見|All comments')+' · '+r.items.length+'</summary>'
  r.items.forEach((x,i)=>body+='<section>'+source(x)+(editable?button('add',tr('添加为任务|新增為任務|Add task'),i):'')+'</section>')
  body+='</details>'
  plans.forEach((p,i)=>{
   body+='<section>'
   if(editable){
    body+='<div class="rqLine"><label><input type="checkbox" data-select="'+i+'" '+(p.status==='pending'?'checked':'')+'> '+tr('执行|執行|Run')+'</label><label><input type="checkbox" data-later="'+i+'" '+(p.status==='deferred'?'checked':'')+'> '+tr(words.deferred)+'</label>'+button('split',tr('拆分|拆分|Split'),i)+button('remove',tr('移除|移除|Remove'),i)+'</div>'+
     '<textarea rows="2" data-plan="'+i+'">'+esc(p.action)+'</textarea>'
   }else{
    body+='<b>'+tr(words[p.status])+'</b><div class="rqText">'+esc(p.action)+'</div>'
    if(p.result)body+='<p>'+esc(p.result)+'</p>'
    if(['deferred','blocked','pending'].includes(p.status)){
     if(!r.authorized.includes(p.id))body+=button('resume',tr('确认继续|確認繼續|Authorize'),p.id)
     body+=button('cancel',tr('取消任务|取消任務|Cancel task'),p.id)
    }
    if(p.status==='running'&&!r.authorized.includes(p.id))body+='<p>'+tr('执行曾中断，请核实结果，勿重复执行。|執行曾中斷，請核實結果，勿重複執行。|Interrupted. Check the result before any retry.')+'</p>'+button('resolve',tr('记录中断情况|記錄中斷情況|Record interruption'),p.id)
   }
   for(const x of r.items)if(p.ids.includes(x.id))body+=source(x)
   body+='</section>'
  })
  if(editable)body+='<div class="rqLine">'+button('merge',tr('合并勾选项|合併勾選項|Merge selected'))+button('confirm',tr('确认本轮选择|確認本輪選擇|Confirm selection'))+'</div>'
  else body+='<p>'+tr('请让助手领取已确认的任务。|請讓助理領取已確認的任務。|Ask your assistant to pick up the confirmed tasks.')+'</p>'
  draw(body)
 }
 box.oninput=e=>{
  const el=e.target,d=el.dataset
  if(d.plan!=null)plans[d.plan].action=el.value
  if(d.select!=null||d.later!=null){
   plans[d.select??d.later].status=el.checked?(d.select!=null?'pending':'deferred'):'ignored'
   if(el.checked)el.closest('section').querySelector(el.dataset.select!=null?'[data-later]':'[data-select]').checked=false
  }
 }
 async function act(op,k){
  if(op==='close'){box.close();return}
  if(op==='open'){
   if(!owner())return toast(tr('仅限项目本人|僅限專案本人|Owner only'))
   await flush()
   if(writing||offline||dirty||stale)throw Error()
   await show();box.showModal();return
  }
  if(op==='back'||op==='refresh')return show()
  if(op==='exit'){
   if(!confirm(tr('封存已保存的本人意见并退出服务？草稿不会提交。|封存已儲存的本人意見並結束服務？草稿不會提交。|Submit saved comments and stop the server? Drafts stay private.')))return
   await flush()
   if(writing||dirty||stale||offline)throw Error()
   await send({op,rev:disk.rev})
   roundStopped=true
   // Keep the application DOM intact for outstanding render and toast callbacks.
   box.oncancel=e=>e.preventDefault()
   box.textContent=tr('服务已退出。可以请助手离线整理已提交的意见。|服務已結束。可請助理離線整理已提交的意見。|Server stopped. Your assistant can review submitted comments offline.')
   return
  }
  if(op==='seal'||op==='textOnly'){
   await send({op,rev:disk.rev})
   undo=[];redo=[]
   return show()
  }
  if(op==='discussion'||op==='resubmit'){
   if(op==='resubmit'&&!confirm(tr('已核实这条意见来自本人，纳入本轮？|已核實這則意見來自本人，納入本輪？|Verified this is your comment and ready to include it?')))return
   await send({op:'recover',key:k,mode:op,rev:disk.rev})
   location.reload();return
  }
  if(op==='detail'){
   current=panel.rounds.find(r=>r.n===+k)
   plans=current.tasks.map(p=>({...p,status:p.status==='candidate'?'ignored':p.status}))
   detail();return
  }
  const {n,rev}=current
  if(op==='add'){
   const x=current.items[k]
   plans.push({ids:[x.id],action:x.note.text,status:'ignored'})
  }
  if(op==='remove')plans.splice(+k,1)
  if(op==='split')plans.splice(+k+1,0,{...plans[k],status:'ignored'})
  if(op==='merge'){
   const a=plans.filter(t=>t.status==='pending')
   if(a.length<2)return
   plans=plans.filter(t=>t.status!=='pending')
   plans.push({ids:[...new Set(a.flatMap(t=>t.ids))],action:a.map(t=>t.action).join('\n'),status:'ignored'})
  }
  if(['confirm','resume','cancel','reopen','resolve'].includes(op)){
   const result=op==='resolve'?prompt(tr('核实后填写执行情况|核實後填寫執行情況|Describe the verified outcome')):null
   if(op==='resolve'&&!result?.trim())return
   if(op==='confirm'&&!confirm(tr('确认执行勾选的任务？未勾选且未暂缓的任务将忽略。执行数量：|確認執行勾選的任務？未勾選且未暫緩的任務將忽略。執行數量：|Authorize checked tasks and ignore unchecked tasks unless deferred? Selected: ')+plans.filter(p=>p.status==='pending').length))return
   await send({op,n,rev,key:k,tasks:plans,result})
   return show()
  }
  detail()
 }
 document.addEventListener('click',async e=>{
  const btn=e.target.closest('button[data-round]')
  if(!btn)return
  e.stopPropagation()
  if(locked)return
  locked=true
  try{await act(btn.dataset.round,btn.dataset.key)}
  catch{alert(tr('内容已变化或保存失败。请核对保存状态、任务内容并刷新。|內容已變更或儲存失敗。請核對儲存狀態、任務內容並重新整理。|Save failed or data changed. Check the task text and save status, then refresh.'))}
  finally{locked=false}
 },true)
 box.addEventListener('keydown',e=>e.stopPropagation())
}
