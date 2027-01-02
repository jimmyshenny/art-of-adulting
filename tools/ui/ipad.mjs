import { chromium } from '../modules.mjs'
const port=process.argv[2]||'8765'; const b = await chromium.launch()
for(const [name,w,h] of [['手機',390,844],['直放',820,1180],['橫放',1180,820]]){
 const c=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:2,timezoneId:'Asia/Taipei',hasTouch:true,isMobile:true}); const p=await c.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); await p.addInitScript(()=>localStorage.setItem('aoa.tour.v2.u-an','done'))
 const cdp=await c.newCDPSession(p); const out=[]
 const swipe=async(d,x=w*0.6,y=h*0.6)=>{ if(y+d<5)d=-(y-5); const s0=await p.evaluate(()=>scrollY); if(d>0&&y+d>h-5)y=h-5-d; await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]}); for(let i=1;i<=10;i++){ await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y+d*i/10}]}); await p.waitForTimeout(12) } await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]}); await p.waitForTimeout(450); return Math.round((await p.evaluate(()=>scrollY))-s0) }
 const room=()=>p.evaluate(()=>document.documentElement.scrollHeight-innerHeight)
 await p.goto(`http://localhost:${port}/?mock=home&view=finances`); await p.waitForTimeout(3500)
 console.log(`== ${port} iPad ${name}`)
 for(const t of ['收支','資產庫','固定收支']){ await p.getByRole('radio',{name:t,exact:true}).filter({visible:true}).first().click(); await p.waitForTimeout(400); await p.evaluate(()=>scrollTo(0,0)); console.log(t,'可滑',await room(),'｜內容區',await swipe(-250),await swipe(250),'｜左邊',await swipe(-250,100),await swipe(250,100),'｜最下面',await swipe(-250,w*0.6,h-30),await swipe(250,w*0.6,h-30)) }
 await p.getByRole('radio',{name:'資產庫',exact:true}).filter({visible:true}).first().click()
 const d=()=>p.locator('[role=dialog]').last()
 await p.locator('[data-hit="accounts:a1"] button').click(); await p.waitForTimeout(400); await d().getByRole('button',{name:'編輯',exact:true}).click(); await p.waitForTimeout(400); await d().getByRole('button',{name:'儲存',exact:true}).click(); await p.waitForTimeout(900); if(await p.locator('[role=dialog]').count()) await d().getByLabel('關閉').click(); await p.waitForTimeout(400)
 await p.evaluate(()=>scrollTo(0,0)); console.log('帳戶編輯關掉後',await swipe(-250),await swipe(250),'鎖',JSON.stringify(await p.evaluate(()=>document.body.style.overflow)))
 await p.evaluate(()=>{document.body.style.overflow='hidden'}); console.log('硬鎖住：第一下',await swipe(-250),'第二下',await swipe(-250)); await p.evaluate(()=>{document.body.style.overflow='';scrollTo(0,0)})
 let ok=false; for(let i=0;i<60&&!ok;i++){ ok=await p.evaluate(()=>[...document.querySelectorAll('.kiwi-out .kiwi-walker')].some(e=>e.getClientRects().length)); await p.waitForTimeout(400) }
 await cdp.send('Emulation.setCPUThrottlingRate',{rate:4}); await cdp.send('Performance.enable'); const m=async()=>Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(x=>[x.name,x.value])); const pos=()=>p.evaluate(()=>Math.round([...document.querySelectorAll('.kiwi-out .kiwi-walker')].find(e=>e.getClientRects().length)?.getBoundingClientRect().x??-999))
 const m0=await m(), x0=await pos(); await p.waitForTimeout(3000); const x1=await pos(), m1=await m()
 console.log('Kiwi',ok,x0,'→',x1,'3 秒排版次數',m1.LayoutCount-m0.LayoutCount,'排版ms',((m1.LayoutDuration-m0.LayoutDuration)*1000).toFixed(0),'樣式ms',((m1.RecalcStyleDuration-m0.RecalcStyleDuration)*1000).toFixed(0),'｜這時滑',await swipe(-250),await swipe(250)); await p.screenshot({path:`/tmp/ipad-${port}-${w}.png`})
 if(errs.length) console.log('錯誤',errs); await c.close() }
await b.close()
