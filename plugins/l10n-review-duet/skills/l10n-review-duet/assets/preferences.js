let pref=await api('appearance')
function refreshAppearance(){
 const root=document.documentElement
 const mode=state.dark?pref.night:pref.day
 for(const key of ['sheet','panel','ink','accent']){
  const variable='--'+(key==='accent'?'violet':key)
  if(usesPaper())root.style.setProperty(variable,mode[key])
  else root.style.removeProperty(variable)
 }
 root.style.setProperty('--measure',pref.maxWidth+'px')
 root.style.setProperty('--leading',String(pref.lineHeight))
}
setInterval(async()=>{
 try{
  const next=await api('appearance')
  if(JSON.stringify(next)===JSON.stringify(pref))return
  if(next.locale!==document.documentElement.lang){
   if(!dirty&&!writing&&!offline&&!busy&&!stale&&!modal.open&&!document.activeElement.matches('input,textarea,select'))location.reload()
   return
  }
  if(next.fontSize!==pref.fontSize)state.size=next.fontSize
  pref=next
  refreshAppearance()
  layout()
  toast('外观和快捷键已更新')
 }catch{}
},2100)
