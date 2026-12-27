// Reusable project prompts are reference text only. The browser never sends them to an assistant.
function promptBook({tr,word,badge,button,found,sameSide,slotName,panel,redraw}){
 const defaults=[
  ['产品与使用场景|產品與使用情境|Product context',
   '阅读允许使用的官方介绍、帮助和教程，核对功能实际行为、版本和目标用户。按场景说明哪些证据影响译法，区分已核实、推断和待查问题。|閱讀允許使用的官方介紹、說明和教學，核對功能實際行為、版本和目標使用者。按情境說明哪些依據影響譯法，區分已核實、推斷和待查問題。|Check the product version, audience and actual behavior against permitted official descriptions, help and tutorials. Link translation choices to evidence and distinguish facts, inferences and open questions.'],
  ['整理术语与用例|整理術語與用例|Build the glossary',
   '结合旧译和实际调用点整理反复出现的术语、专名与地区用语。用原始键标明具体语境，区分不同词义，保留已有人工决定。|結合舊譯和實際呼叫位置整理反覆出現的術語、專名與地區用語。用原始鍵標明具體情境，區分不同詞義，保留既有人工決定。|Use existing translations and call sites to identify recurring terms, names and regional forms. Keep distinct senses scoped to actual keys and preserve human decisions.'],
  ['按语境审译|按語境審譯|Review in context',
   '按上下文连读，核对动作、对象、语气和格式。只给确实缺译的条目补初译。修改已有译文时说明具体问题与依据，合理原译保留，认可留给我。|按上下文連讀，核對動作、對象、語氣和格式。只為確實缺譯的條目補初譯。修改既有譯文時說明具體問題與依據，合理原譯保留，認可留給我。|Read adjacent strings together. Check actions, objects, voice and formatting. Supply initial translations only for gaps. Explain each change to existing text and leave acceptance to me.'],
  ['接续初筛讨论|接續初篩討論|Continue a first review',
   '在这份工程里读已有讨论，按当前术语复核指定条目。用你自己的署名接着说，注明针对哪一版、建议怎么译和理由。有新译法再加候选，保留原译和人工决定。简报条目和接收状态。|在這份專案裡讀已有討論，依最新術語複核指定條目。用你自己的署名接續討論，註明針對哪一版、建議譯法和理由。有新譯法再加候選，保留原譯和人工決定。簡報條目與接收狀態。|Continue in this project. Read the discussion and current terminology for the requested entries. Comment under your own name, identify the version, and explain your suggestion. Add a candidate only for new wording. Keep originals and human decisions. Report the rows and receipt status briefly.']
 ].map(([title,text])=>({title:tr(title),text:tr(text)}))
 const edit=document.createElement('dialog')
 edit.id='prePromptEdit'
 edit.setAttribute('aria-labelledby','preEditTitle')
 document.body.append(edit)
 const project=()=>doc.translationPrompts||[]
 const items=()=>[
  ...project().map((item,i)=>({item,i,origin:tr('项目|專案|Project')})),
  ...(disk.research.report.notes||[]).filter(x=>x.kind==='prompt').map(item=>({item,origin:word('report')})),
  ...defaults.map(item=>({item,origin:tr('内置|內建|Built in')}))
 ]
 const archived=()=>tr('已停用|已停用|Inactive')
 let editing
 function render(){
  const instruction=tr('按需复制提示文字。项目提示随工程保存，停用后仍可恢复。不会自动执行或发送。|按需複製提示文字。專案提示隨專案儲存，停用後仍可復原。不會自動執行或傳送。|Copy a prompt when needed. Project prompts are saved locally and can be deactivated or restored. Nothing runs or sends automatically.')
  const newButton=owner()?button('writePrompt',tr('新增提示|新增提示|New prompt'),'','prePrimary'):''
  return `<div class="preTitle"><strong>${word('prompts')}</strong>${newButton}</div><small>${instruction}</small><div class="preNotice" role="status"></div>`+
   items().map(({item:x,origin,i},n)=>{
    if(!sameSide(x.side)||!found(x.title,x.text,x.scope,x.keys))return ''
    const change=i!==undefined?tr('编辑|編輯|Edit'):tr('另存到项目|另存到專案|Save a copy')
    const toggle=x.disabled?tr('恢复|復原|Restore'):tr('停用|停用|Deactivate')
    return `<section class="preCard prePrompt">
     <div class="preTags">${badge(origin)}${x.disabled?badge(archived(),'pending'):''}${doc.joint&&x.side?badge(slotName(x.side)):''}${x.scope?badge(x.scope):''}${x.keys?.length?badge(x.keys.join(' · ')):''}</div>
     <h3>${esc(x.title)}</h3><p>${esc(x.text)}</p>
     <div class="preTags">${button('copyPrompt',tr('复制文字|複製文字|Copy text'),n,'prePrimary')}
     ${owner()?button('writePrompt',change,n):''}${owner()&&i!==undefined?button('togglePrompt',toggle,i):''}</div>
    </section>`
   }).join('')
 }
 function composer(ref){
  if(!owner())return
  const from=ref===''?null:items()[+ref]
  const x=from?.item||{}
  editing={i:from?.i,keys:x.keys}
  const title=tr('项目提示|專案提示|Project prompt')
  const sides=doc.joint?`<label>${word('target')}<select id="preEditSide"><option value="0">${word('all')}</option>${[1,2].map(s=>`<option value="${s}" ${s===x.side?'selected':''}>${esc(slotName(s))}</option>`).join('')}</select></label>`:''
  edit.classList.toggle('preDark',!!state.dark)
  edit.innerHTML=`<h2 id="preEditTitle">${title}</h2>
   <label>${tr('名称|名稱|Name')}<input id="preEditName" maxlength="160" value="${esc(x.title||'')}"></label>
   <label>${tr('提示正文|提示內文|Text')}<textarea id="preEditText" maxlength="12000" rows="6">${esc(x.text||'')}</textarea></label>
   ${sides}
   ${editing.keys?.length?`<small>${esc(editing.keys.join(' · '))}</small>`:''}
   <label>${word('scope')}<input id="preEditScope" maxlength="500" value="${esc(x.scope||'')}"></label>
   <small role="alert"></small><div class="flex">${button('cancel',tr('取消|取消|Cancel'))}${button('store',tr('保存提示|儲存提示|Save prompt'),'','primary')}</div>`
  edit.showModal()
 }
 function change(fn){
  mutate(fn)
  redraw()
 }
 function savePrompt(){
  if(!owner())return
  const title=$('preEditName').value.trim(),text=$('preEditText').value.trim(),scope=$('preEditScope').value
  const side=Number($('preEditSide')?.value||0)
  const error=edit.querySelector('[role=alert]')
  if(!title||!text||title.length>160||text.length>12000){
   error.textContent=tr('填写名称和提示正文。名称限 160 字。|填寫名稱和提示內文。名稱限 160 字。|Enter a name up to 160 characters and the prompt text.')
   return
  }
  const keys=doc.joint?doc.joint.entries.map(e=>e.uid):rows.map(r=>r.id)
  if(scope&&(!keys.some(k=>k.startsWith(scope))||editing.keys?.some(k=>!k.startsWith(scope)))){
   error.textContent=tr('检查键名前缀与适用条目。|檢查鍵名前綴與適用條目。|Check the prefix against the applicable keys.')
   return
  }
  const item={title,text,scope}
  if(side)item.side=side
  if(editing.keys?.length)item.keys=[...editing.keys]
  if(editing.i!==undefined&&project()[editing.i].disabled)item.disabled=true
  edit.close()
  change(()=>{
   const records=doc.translationPrompts??=[]
   records[editing.i??records.length]=item
  })
 }
 for(const event of ['input','change','keydown'])edit.addEventListener(event,e=>e.stopPropagation())
 edit.addEventListener('click',e=>{
  e.stopPropagation()
  const act=e.target.closest('button')?.dataset.pre
  if(act==='cancel')edit.close()
  if(act==='store')savePrompt()
 })
 async function action(act,ref,el){
  if(act==='writePrompt')composer(ref)
  if(act==='togglePrompt'&&owner())change(()=>{
   const x=project()[+ref]
   x.disabled=!x.disabled
  })
  if(act==='copyPrompt'){
   const node=el.closest('.prePrompt').querySelector('p')
   try{
    await navigator.clipboard.writeText(node.textContent)
    el.textContent=tr('已复制|已複製|Copied')
   }catch{
    const range=document.createRange()
    range.selectNodeContents(node);getSelection().removeAllRanges();getSelection().addRange(range)
    panel.querySelector('.preNotice').textContent=tr('已选中文字，按 Ctrl+C 复制。|已選取文字，按 Ctrl+C 複製。|Press Ctrl+C to copy the selected text.')
   }
  }
 }
 return {render,action}
}

