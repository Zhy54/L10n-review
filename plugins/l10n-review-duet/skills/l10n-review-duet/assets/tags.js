const sampleTags=[
 {'开关':[1,2,3,11],'提示语':[5,14,18],'占位符':[13,14],'术语':[6,7,16,17]},
 {'前后呼应':[1,7,9,11],'旁白':[6,10,12],'时间线':[1,2,3,4,5]}
]
function cleanTags(tags){
 if(!Array.isArray(tags)||!tags.every(t=>typeof t==='string'&&t.trim()&&!/[,，\r\n]/.test(t)))throw Error('标签格式有误')
 return [...new Set(tags.map(t=>t.trim()))]
}
function initTags(d,n){
 d.rows.forEach((r,i)=>r.tags??=linked?[]:Object.keys(sampleTags[n]).filter(t=>sampleTags[n][t].includes(i+1)))
}
function tagNav(){
 const counts=new Map()
 for(const r of rows)if(!v.dySide||r.language===v.dySide)for(const tag of r.tags)counts.set(tag,(counts.get(tag)||0)+1)
 return `<hr><h4>条目标签 · 跨章节</h4><div class="chips">${[...counts].map(([t,n])=>b('byTag','',esc(t)+' <em>'+n+'</em>',v.tag===t?'current':'',t,'筛选 '+t)).join('')||'点击条目旁的标签图标添加'}</div>`
}
function editTags(i){
 let r=rows[i]
 const tags=[...new Set(rows.flatMap(x=>x.tags))]
 popup('条目标签 · '+num(i+1),`<p>可多选，也可以输入新标签，用逗号分隔。</p>
 <div class="chips">${tags.map(t=>b('toggleTag','',esc(t),r.tags.includes(t)?'current':'',t)).join('')}</div>
 <input id="tagText" value="${esc(r.tags.join('，'))}" placeholder="例如　术语，待实机" aria-label="条目标签">
 ${b('saveTags','check','保存标签','primary',i)}`)
 $('tagText').focus()
}
function tagInput(){return cleanTags($('tagText').value.split(/[,，]/).filter(t=>t.trim()))}
function changeTags(i){
 let tags=tagInput()
 modal.close()
 mutate(()=>{rows[i].tags=tags;},'标签已保存')
}
