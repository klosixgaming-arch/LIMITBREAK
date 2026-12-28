import {resolve} from 'node:path'
import assert from 'node:assert/strict'
process.env.PLAYWRIGHT_BROWSERS_PATH=resolve('test-results/browsers')
const {chromium,webkit}=await import('playwright-core')
for(const engine of [chromium,webkit]){
 const b=await engine.launch(engine===chromium?{channel:'chrome'}:{})
 const name=engine.name()
 try{
 const p=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
 p.setDefaultTimeout(5500)
 p.on('pageerror',e=>console.log(e.message))
 await p.goto('http://127.0.0.1:4499/')
 await p.evaluate(()=>document.fonts.ready)
 const state=()=>p.evaluate(()=>{const v=document.querySelector('video');return [v.currentTime,v.duration,v.readyState,v.error?.message,location.hash]})
 console.log(name,await state())
 for(const [width,height] of [[1440,900],[320,568],[844,390],[360,894],[390,844]]){
 await p.setViewportSize({width,height})
 const w=await p.evaluate(()=>[document.body.scrollWidth,innerWidth])
 assert.ok(w[0]<=w[1],w.toString())
 }
 await p.screenshot({path:'test-results/'+name+'-guide.png'})
 assert.equal(await p.locator('#list button').count(),10)
 await p.locator('#list button').nth(2).click()
 await p.waitForFunction(()=>location.hash==='#chapter-3')
 if(await p.evaluate(()=>slides)){
 await p.waitForFunction(()=>position>.2)
 await p.click('#play')
 await p.click('#transcript')
 await p.fill('#search','flashcard')
 await p.locator('#list button').first().click()
 await p.waitForFunction(()=>index===4&&position>89.3&&still.complete&&still.naturalWidth>0)
 await p.screenshot({path:'test-results/webkit-slides.png'})
 await p.evaluate(()=>seek(chapters[index].duration-.3))
 await p.waitForFunction(()=>index===5&&position>.1)
 console.log(name,'timed slide fallback passed')
 continue
 }
 if(await p.evaluate(()=>!document.querySelector('video').canPlayType('video/mp4'))){console.log('no codec');continue}
 await p.waitForFunction(()=>document.querySelector('video').currentTime>.3)
 await p.click('#play')
 await p.click('#transcript')
 await p.fill('#search','flashcard')
 await p.locator('#list button').first().click()
 await p.waitForFunction(()=>document.querySelector('video').readyState>=2&&document.querySelector('video').currentTime>2)
 console.log('flashcards',await state())
 await p.waitForTimeout(550)
 await p.reload()
 await p.waitForFunction(()=>document.querySelector('video').readyState>=1&&document.querySelector('video').currentTime>2)
 console.log('resume',await state())
 await p.click('#overlay')
 await p.evaluate(()=>{const v=document.querySelector('video');v.currentTime=v.duration-.25})
 await p.waitForFunction(()=>location.hash==='#chapter-6'&&document.querySelector('video').currentTime>.15)
 await p.click('#prev')
 await p.waitForFunction(()=>location.hash==='#chapter-5')
 await p.click('#next')
 await p.waitForFunction(()=>location.hash==='#chapter-6')
 for(let i=0;i<10;i++){
 await p.locator('#list button').nth(i).click()
 await p.waitForFunction(()=>document.querySelector('video').readyState>=2&&!document.querySelector('video').paused)
 }
 console.log(name,'passed')
 }catch(e){console.log(name,e.message);process.exitCode=1}finally{await b.close()}
}
