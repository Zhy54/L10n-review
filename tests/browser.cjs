// Optional headless smoke test. REVIEW_BROWSER points at a Chromium executable.
const {chromium}=require('playwright')
const fs=require('node:fs'),assert=require('node:assert/strict')
const url=fs.readFileSync(0,'utf8'),project=process.argv[2],paired=project.endsWith('.duiye')
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.REVIEW_BROWSER,headless:true})
 try{
  const p=await browser.newPage()
  p.setDefaultTimeout(5500)
  p.on('pageerror',e=>console.error(e.message))
  await p.addInitScript(()=>{
   window.flash=false
   new MutationObserver(()=>{if(document.querySelector('#app')?.offsetWidth)window.flash=true})
    .observe(document,{subtree:true,childList:true,attributes:true})
  })
  const click=(name,value)=>p.locator('[data-dy="'+name+'"]'+(value?'[data-value="'+value+'"]':'')).first().click()
  const download=async action=>{
   const [d]=await Promise.all([p.waitForEvent('download'),action()])
   return fs.readFileSync(await d.path(),'utf8').replace(/^\uFEFF/,'')
  }
  await p.goto(url)
  if(process.argv[3]==='bulk'){
   assert.equal(await p.locator('[data-dy=edit][data-value="1"] .dy-current').textContent(),'開啟 menu.item0')
   assert.equal(await p.locator('[data-dy=scope][data-value=changes] span').textContent(),'986')
   assert.equal(await p.locator('.dy-markers').count(),0)
   await click('export')
   assert(await p.locator('[data-dy=download][data-value=final]').isDisabled())
   return
  }
  if(process.argv[3]==='history'){
   assert.equal(await p.locator('#r4 .translated').first().textContent(),'本人原句')
   await p.locator('#r4 .translated').first().click()
   assert.equal(await p.locator('#r4 .variant.selected .translated').textContent(),'本人原句')
   assert.equal(await p.locator('#r4 .variant.selected [data-a=approveVersion]').textContent(),'已认可')
   return
  }
  async function saved(check){
   for(let i=0;i<50;i++){
    const doc=(await (await fetch(url+'state')).json()).doc
    if(check(doc.rows))return doc
    await new Promise(resolve=>setTimeout(resolve,150))
   }
   throw Error('Save timeout: '+await p.locator('#saved, #dyStatus').allTextContents())
  }
  // Opening the brief immediately used to postpone the initial receive until it was closed.
  await p.locator('.preLaunch:visible').first().click()
  await saved(rows=>rows[paired?1:8].versions.length===2)
  await p.locator('#researchPanel [data-pre=close]').click()
  if(paired){
   assert.equal(await p.evaluate(()=>window.flash),false)
   const current=p.locator('[data-dy=edit][data-value="1"] .dy-current')
   assert.equal(await current.textContent(),'確定')
   assert.equal(await p.locator('[data-dy=scope][data-value=changes] span').textContent(),'1')
   await click('edit','1')
   await click('pick','v1')
   await click('close')
   assert.equal(await current.textContent(),'〔缺译〕')
   await p.waitForTimeout(500)
   await p.reload()
   assert.equal(await current.textContent(),'〔缺译〕')
   await click('edit','1')
   await click('pick','v2')
   await click('close')
   await click('export')
   assert(await p.locator('[data-dy=download][data-value=final]').isDisabled())
   await click('close')
   await click('edit','1')
   await click('agree','v2')
   await click('close')
   await click('export')
   const md=await download(()=>click('download','final'))
   for(const label of ['台湾繁中','確定','确定','001'])assert(md.includes(label))
   await saved(rows=>rows[1].approved==='v2')
   for(const status of [409,422]){
    const q=await browser.newPage()
    q.setDefaultTimeout(4000)
    await q.goto(url)
    await q.waitForSelector('#dyStatus')
    await q.route('**/save',route=>{
     const body=route.request().postDataJSON()
     if(status===409)body.rev='stale'
     else body.doc.rows[1].versions[0].text='invalid'
     return route.continue({postData:JSON.stringify(body)})
    })
    await q.locator('[data-dy=edit][data-value="1"]').click()
    await q.locator('[data-dy=agree][data-value=v2]').click()
    await q.locator('#rescue').waitFor()
    assert((await q.locator('#dyStatus').textContent()).includes(status===409?'冲突':'422'))
    await q.close()
   }
   assert.equal(await p.evaluate(async()=>{
    const {rev}=await (await fetch('state')).json()
    return (await fetch('rounds',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op:'exit',rev})})).status
   }),200)
   await p.waitForTimeout(1000)
   await assert.rejects(fetch(url+'state'))
   await click('edit','1')
   await click('agree','v2')
   await click('close')
   const backup=JSON.parse(await download(()=>p.locator('#rescue').click()))
   assert.equal(backup.rows[1].approved,null)
   assert.equal(backup.rows[1].versions[1].text,'確定')
  }else{
   await p.locator('[data-a=section][data-k="4"]').first().click()
   const summary=p.locator('#sec4 .summaryText')
   await summary.waitFor()
   assert(await summary.evaluate(e=>e.scrollHeight<=e.clientHeight+1&&e.scrollWidth<=e.clientWidth+1))
   const state=await p.evaluate(async()=> (await (await fetch('state')).json()).doc)
   for(const i of [8,36]){
    await p.locator('[data-a=section][data-k="'+state.rows[i].group+'"]').first().click()
    for(const cls of ['original','translated']){
     const el=p.locator('#r'+i+' .'+cls).first()
     await el.waitFor()
     assert(await el.evaluate(e=>e.textContent.includes('\n')&&getComputedStyle(e).whiteSpace==='pre-wrap'))
    }
    assert.equal(state.rows[i].en.split('\n').length,2)
    assert.equal(state.rows[i].versions[0].text.split('\n').length,2)
    if(i===8)assert.equal(await p.locator('#r8 .translated').first().textContent(),'确认\n下一步')
   }
   assert.equal(state.rows[0].approved,'v2')
   assert(state.rows[0].comments.some(c=>c.text==='保留本人用语'))
   assert(!state.rows.some(r=>r.fresh&&!r.comments.length))
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e.message.replaceAll(url,'[local]'));process.exitCode=1})
