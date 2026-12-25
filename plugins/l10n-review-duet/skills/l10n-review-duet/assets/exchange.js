function download(name,obj){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([JSON.stringify(obj,null,2)],{type:'application/json'}))
 a.download=name+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
function exchange(a){
 if(linked&&a==='exchange'){projectInfo();return}
 if(a==='export'){
   download(doc.name+'-L10n Review Duet', {...doc,replyGuide:'See ASSISTANT_PROTOCOL.md. Append replies only. Preserve all human decisions.',replyExample:{format:'yiyue/reply-1',id:doc.id,replies:[{id:rows[0].id,text:'回复正文',candidate:'新译文'}]}})
 }
}
if(innerWidth<850)state.rail=false
if(innerWidth<1090)state.side=false
await load(state.current)
