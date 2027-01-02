import { chromium } from '../modules.mjs'
const b = await chromium.launch(); const ctx=await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch:true }); const p = await ctx.newPage()
const errs=[]; p.on('pageerror', e=>errs.push(e.message)); p.on('console', m=>m.type()==='error'&&errs.push('console: '+m.text().slice(0,200)))
const go=async(v='home',q='')=>{await p.goto(`http://localhost:8765/?mock=home&view=${v}${q}`); await p.waitForTimeout(1500)}
await p.goto('http://localhost:8765/?mock=home'); await p.evaluate(()=>localStorage.setItem('aoa.tour.v2.u-an','done'))
await go(); await p.screenshot({path:'/tmp/cat/k1.png'})
// 每次回首頁在做什麼
const seen={}; for(let i=0;i<40;i++){ await p.evaluate(()=>{document.querySelector('[data-tour=nav-finances]:not([hidden])')}); await p.locator('nav.fixed [data-tour=nav-finances]').click(); await p.waitForTimeout(60); await p.locator('nav.fixed [data-tour=nav-home]').click(); await p.waitForTimeout(120); const s=await p.locator('section[aria-label="今日料理"] [data-cat=body]').getAttribute('data-pose'); seen[s]=(seen[s]??0)+1 } console.log('回到首頁 30 次看到', seen)
// 完成待辦 → 跳出獲得
await p.getByRole('button',{name:/^完成「繳十二月水電費/}).first().click(); await p.waitForTimeout(1000); await p.screenshot({path:'/tmp/cat/k2.png'}); console.log('跳出', await p.locator('.kiwi-pop').innerText().catch(()=>'沒有'))
await p.waitForTimeout(2600); console.log('消失', await p.locator('.kiwi-pop').count()===0)
// 連續買好兩樣
for (const n of ['雞蛋','洗碗精']) { await p.getByRole('button',{name:`買好「${n}」`}).first().click(); await p.waitForTimeout(450) } await p.waitForTimeout(500); console.log('連續兩件', await p.locator('.kiwi-pop').innerText().catch(()=>'沒有'))
await p.waitForTimeout(3000); await p.evaluate(()=>scrollTo(0,0))
// 打開家
await p.locator('section[aria-label="今日料理"] [data-cat=body]').click({force:true}); await p.waitForTimeout(700); await p.screenshot({path:'/tmp/cat/k3.png'})
const st=p.locator('[role=dialog] .kiwi'); const info=async()=>({pose:await st.locator('[data-cat=body]').getAttribute('data-pose'),mood:await st.getAttribute('data-mood'),cls:(await st.getAttribute('class')).match(/r-\w+|puff/g),say:await st.locator('.kiwi-bubble').innerText()})
console.log('打開', await info())
const cat=async()=>st.locator('[data-cat=walker]').boundingBox()
const tap=async(fx,fy)=>{const c=await cat(); await p.mouse.move(c.x+c.width*fx,c.y+c.height*fy); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(250)}
await tap(.5,.3); console.log('摸頭', await info()); await p.waitForTimeout(2600)
await tap(.5,.56); console.log('下巴', await info()); await p.waitForTimeout(2300)
await tap(.5,.8); console.log('身體', await info()); await p.waitForTimeout(3200)
{const c=await cat(); await p.mouse.move(c.x+60,c.y+30); await p.mouse.down(); for(let i=0;i<60;i++){await p.mouse.move(c.x+50+(i%2?60:0),c.y+40); await p.waitForTimeout(40)} console.log('順毛很久', await info()); await p.screenshot({path:'/tmp/cat/k4.png'}); await p.mouse.up()} await p.waitForTimeout(3600)
{const c=await cat(); await p.mouse.move(c.x+c.width/2,c.y+40); await p.mouse.down(); await p.waitForTimeout(900); console.log('長按', await info()); await p.mouse.up()} await p.waitForTimeout(3200)
const eat=[]; for(let i=0;i<4;i++){ await p.getByRole('button',{name:/^餵點心/}).click(); await p.waitForTimeout(500); eat.push((await info()).say); if(i===0) await p.screenshot({path:'/tmp/cat/k5.png'}); await p.waitForTimeout(2300); eat.push('→'+(await info()).say); await p.waitForTimeout(1200) } console.log('餵 4 次', eat.join(' / '), '剩', await p.getByRole('button',{name:/^餵點心/}).innerText())
await p.getByRole('button',{name:'逗貓棒'}).click(); const r=await st.boundingBox(); for(let i=0;i<50;i++){ await p.mouse.move(r.x+r.width*(.5+.38*Math.sin(i/7)), r.y+170); await p.waitForTimeout(60) } console.log('逗貓棒', await info()); await p.screenshot({path:'/tmp/cat/k6.png'}); await p.waitForTimeout(3500); console.log('追到', await info()); await p.getByRole('button',{name:'收起來'}).click()
await p.waitForTimeout(600); await p.locator('[role=dialog]').getByRole('button',{name:'紙箱'}).click(); await p.waitForTimeout(1200); console.log('紙箱', await info()); await p.screenshot({path:'/tmp/cat/k7.png'}); await p.waitForTimeout(5200)
await p.locator('[role=dialog]').getByRole('button',{name:'毛線球',exact:true}).click(); await p.waitForTimeout(1500); console.log('球', await info()); await p.waitForTimeout(9000)
const says=new Set(); for(let i=0;i<14;i++){ const x=await info(); says.add(x.pose+':'+x.say); await p.waitForTimeout(2500)} console.log('自己玩 35 秒', [...says].join(' | '))
await p.getByRole('button',{name:/公斤/}).click(); await p.getByLabel('貓咪的名字').fill('奇異果'); await p.getByRole('button',{name:'儲存'}).click(); await p.waitForTimeout(500); console.log('改名', await p.locator('[role=dialog] h2').innerText())
console.log('錯誤', errs); await b.close()
