import { preview } from 'vite'
import {chromium} from 'playwright-core'
import fs from 'node:fs'
import {resolve} from 'node:path'
import {day,shift} from '../src/engine.ts'
const root='test-results/guide'
fs.mkdirSync(root,{recursive:true})
const server=await preview({preview:{host:'127.0.0.2',port:4491,strictPort:true}})
const browser=await chromium.launch({channel:'chrome'})
const url='http://127.0.0.2:4491/'
const start=Number(process.argv[2]||1), end=Number(process.argv[3]||10)
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
let p,dialog,n,scene,rows,idx
const b=(name,scope=p)=>scope.getByRole('button',{name,exact:typeof name==='string'}).first()
const l=(name,scope=p)=>['Preferred units','Routine','Repeat','Linked activity','Knowledge skill','Entry type','Review period','Activity'].includes(name)?scope.getByRole('combobox',{name,exact:true}).first():scope.getByLabel(name,{exact:false}).first()
const t=(name,scope=p)=>scope.getByText(name,{exact:typeof name==='string'}).first()
const item=name=>p.locator('.questrow').filter({hasText:name}).first()
const field=async(name,value,scope=dialog)=>l(name,scope).fill(value)
const click=async(name,scope)=>b(name,scope).click()
const hide=async()=>dialog.waitFor({state:'detached'})
const close=async()=>{await click('Close',dialog);await hide()}
const saved=async()=>{await click('Save entry',dialog);await hide()}
const go=async name=>{await click(name);await sleep(120)}
const home=()=>go('Home')
const file=()=>n+'-'+String(idx++).padStart(3,'0')+'.png'
const snap=async()=>{const f=file();if(process.env.REUSE&&fs.existsSync(root+'/'+f))return f;await p.screenshot({path:root+'/'+f,animations:'disabled',caret:'hide'});return f}
async function focus(loc){
 await loc.waitFor()
 await loc.evaluate(el=>{
 const r=el.getBoundingClientRect()
 const d=el.closest('dialog')
 const bottom=d?innerHeight-15:innerHeight-85
 const top=d?Math.max(50,d.getBoundingClientRect().top+60):65
 if(r.top<top||r.bottom>bottom)el.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'})
 })
 await sleep(95)
}
const row=(text,sec,extra={})=>{let time=sec||Math.max(3.2,Math.min(8,0.9+text.split(/\s+/).length*.34)); rows.push({text,time,...extra});console.log(n,rows.length,text)}
async function take(target,text,sec,tap=false,options={}){
 const loc=typeof target==='string'?b(target):target
 await sleep(135)
 if(!options.toast && await p.locator('.toast').count()) await p.locator('.toast').first().waitFor({state:'hidden',timeout:6500})
 if(loc)await focus(loc)
 const rect=loc?await loc.boundingBox():undefined
 if(rect&&(rect.y<0||rect.y+rect.height>665))console.log('NOTICE',rect)
 row(text,sec,{image:await snap(),rect,tap,...options})
 if(tap){await loc.click();await sleep(130)}
}
const tap=(target,text,sec)=>take(target,text,sec,true)
const show=(target,text,sec)=>take(target,text,sec,false)
const toast=(text,sec)=>take(null,text,sec,false,{toast:true})
async function type(name,value,caption,scope=dialog){
 const el=l(name,scope)
 await focus(el)
 const frames=[await snap()]
 for(let i=1;i<=Math.min(7,value.length);i++){
  await el.fill(value.slice(0,Math.ceil(i*value.length/Math.min(7,value.length))))
  frames.push(await snap())
 }
 await el.blur()
 row(caption,undefined,{image:await snap(),frames,rect:await el.boundingBox()})
}
const card=(title,text,art='ascent',sec=5)=>row(text,sec,{title,art})
const chapters={
11:async()=>{
 await go('Quests')
 await tap('New commitment','For a shorter promise, try New commitment. Pick an activity and deadline.')
 await l('Activity',dialog).selectOption('plan')
 await dialog.getByLabel('Make this commitment required').check()
 await tap('Accept commitment','Read the maximum loss and grace period before accepting required work.')
 await hide()
 await tap(p.locator('.activity .line').filter({hasText:'Plan tomorrow'}).first(),'Open the commitment by tapping its title. The checkmark logs completion.')
 await tap('Excuse without penalty','Reschedule work you can move. If it no longer makes sense, excuse it without a penalty.')
},
12:async()=>{
 await go('Quests')
 await item('Release Buck Savage Demo').click()
 await tap(b(/^Create Concept/i,dialog),'When you finish a subtask, check it off. The next dependent step becomes available.')
 await show(b(/^Develop Game/i,dialog),'Notice the unlocked second step. You can edit objectives or inspect Progress history below.')
 await close()
 await click('Map')
 await show(t('Testing and Debugging'),'Each flag is a milestone. Use the dates to pick one next step for the week.')
},
13:async()=>{
 await p.locator('button.training-link').first().click()
 await click('Progress')
 await show(p.locator('svg[role=img]').first(),'Here’s the first data point. More sessions let you compare performance over time.')
},
14:async()=>{
 await p.locator('.library-link').first().click()
 await click('Stats')
 await show(t('Cards recalled'),'Study and reading time are separate. Cards recalled shows how often you chose Got it.')
 await go('Quests')
 await tap('History','Open quest History after a linked session to confirm which objective it completed.')
 await show(item('Read the next chapter'),'The activity earned its normal XP once. The five extra points came from the quest bonus.')
},
}
try{
 for(n=start;n<=end;n++){
  if(!chapters[n])break
  rows=[];idx=0
  const before=root+'/state'+(n-9)+'.json'
  const ctx=await browser.newContext({viewport:{width:400,height:664},deviceScaleFactor:2.25,isMobile:true,hasTouch:true,reducedMotion:'reduce',locale:'en-US',...(n>1?{storageState:JSON.parse(fs.readFileSync(before,"utf8").replaceAll(":4486",":4491"))}:{})})
  p=await ctx.newPage()
  p.setDefaultTimeout(3800)
  p.on('pageerror',e=>console.log('PAGE ERROR',e.message))
  dialog=p.locator('dialog').last()
  await p.goto(url)
  await b('Settings').waitFor()
  await p.evaluate(()=>document.fonts.ready)
  await chapters[n]()
  await sleep(220)
  fs.writeFileSync(root+'/'+n+'.json',JSON.stringify(rows,null,2))
  if(n<10){
   if(n===3)await p.evaluate(()=>new Promise(ok=>{const q=indexedDB.deleteDatabase('limitbreak-model');q.onsuccess=q.onblocked=()=>ok()}))
   const state=await ctx.storageState({indexedDB:true})
   for(const origin of state.origins)origin.indexedDB=origin.indexedDB?.filter(x=>x.name==='limitbreak')
   fs.writeFileSync(root+'/state'+n+'.json',JSON.stringify(state))
  }
  await ctx.close()
 }
}catch(e){if(p&&!p.isClosed()){console.log((await p.locator('body').innerText()).slice(-1140));await p.screenshot({path:root+'/error-extra.png'})}throw e}
finally{await browser.close();await server.close()}


