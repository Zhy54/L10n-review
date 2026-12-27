let rejected='',failure=''
let roundStopped=false
const linked=true
const api=async(name,opts)=>{
 const response=await fetch(name,opts)
 if(!response.ok)throw Error(String(response.status))
 return response.json()
}
let lastDoc='',disk=null,writing=false,dirty=false,delay,last='',seen='',warning='',busy=false
if(linked){
 try{disk=await api('state')}catch{document.body.textContent='无法读取审阅项目，请重新启动项目。';return}
 examples.splice(0,examples.length,disk.doc)
}
function status(){
 return rejected|| (stale?'保存冲突 · 请备份':offline?failure+' · '+'未写入 · 重试中':dirty||writing?'保存中…':warning||'已保存到项目')
}
function paintStatus(){
 let backup=$('rescue')
 if(!backup&&(offline||stale)){
  backup=document.createElement('button')
  backup.id='rescue';backup.textContent='备份审阅记录（不含草稿）'
  backup.style.cssText='position:fixed;right:16px;bottom:58px;z-index:99999;background:#702237;color:white;padding:12px'
  backup.onclick=()=>exchange('export')
  document.body.append(backup)
 }
 if(backup)backup.hidden=!(offline||stale)
 if($('dyStatus'))$('dyStatus').textContent=status()
 if($('saved'))$('saved').textContent=status()
}
function schedule(){
 if(roundStopped)return
 dirty=true;paintStatus()
 clearTimeout(delay)
 delay=setTimeout(flush,120)
}
async function flush(){
 if(writing||!dirty||stale)return
 dirty=false
 const serialized=JSON.stringify(doc)
 const same=doc.joint&&serialized===lastDoc
 const body=JSON.stringify({doc:same?undefined:doc,ui:{...v,doc:undefined,fontPref:pref.fontSize,size:state.size,dark:!!state.dark,paperMode:state.paperMode,seen}})
 if(last===body&&!offline){paintStatus();return}
 writing=true;paintStatus()
 try{
  const result=await api('save',{method:'POST',headers:{'Content-Type':'application/json'},body:'{"rev":"'+disk.rev+'",'+body.slice(1),keepalive:body.length<15000})
  disk.rev=result.rev;last=body;lastDoc=serialized;offline=false
 }catch(e){
  if(e.message==='409'){stale=true;toast('另一窗口或文件已更新，暂停写入。请先从文档导出备份，再刷新。',15000)}
  else{
   const denied=/^4\d\d$/.test(e.message)
   if(denied){stale=true;rejected='服务拒绝写入'+' ('+e.message+')'}
   else{dirty=true}
   failure=denied?rejected:/^5\d\d$/.test(e.message)?'服务错误':'连接中断'
   if(!offline||denied)toast(failure+' · '+'请保留本页并立即备份。草稿请另存，重启后请核对记录。',15000)
   offline=true
  }
 }finally{
  writing=false;paintStatus()
  if(dirty&&!stale)setTimeout(flush,offline?2000:50)
 }
}
async function poll(){
 if(roundStopped)return
 if($('researchPanel')?.open||document.getElementById('roundPanel')?.open||busy||stale||writing||dirty||modal.open||$('dyDialog')?.open||document.activeElement.matches('input,textarea,select'))return
 busy=true
 try{
  const data=await api('replies')
  if(data.id!==doc.id||data.format!=='yiyue/reply-1'||!Array.isArray(data.replies))throw Error()
  const withdrawals=data.replies.some(x=>'withdrawRecommendation' in x||'withdrawDoubt' in x)
  const key=(withdrawals?'signals3:':'signals2:')+JSON.stringify(data)
  if(key!==seen&&data.replies.length&&!$('researchPanel')?.open&&!dirty&&!writing&&!modal.open&&!$('dyDialog')?.open&&!document.activeElement.matches('input,textarea,select')){
   receive(data)
   undo=[];redo=[];if(!doc.joint||classic)top();else jointRender()
   seen=key;schedule()
  }
  warning=''
 }catch(e){warning='回复读取失败'}
 finally{busy=false;paintStatus()}
}
function startSync(){
 document.body.classList.add('linked')
 window.addEventListener('beforeunload',e=>{
  if(roundStopped)return
  if(v.scroll!==scrollArea.scrollTop){v.scroll=scrollArea.scrollTop;schedule()}
  if(dirty||writing||stale){flush();e.preventDefault();e.returnValue=true}
 })
 setInterval(poll,1800)
}
function projectInfo(){
 popup('本地审阅项目','<p class="copy">'+esc(disk.folder)+'</p><p>认可、修订和已提交意见自动写入 '+esc(disk.config.reviews)+'. 草稿与位置另存到 '+esc(disk.config.progress)+'.</p><p>请助手按项目 README.md 处理。回复写入 '+esc(disk.config.replies)+' 后，离开输入框即可自动读入。</p>'+b('export','download','导出额外备份','bordered'))
}
