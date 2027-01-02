import { chromium } from '../modules.mjs'
const b = await chromium.launch(); const errs=[]
const p = await b.newPage({ viewport:{width:390,height:844}, deviceScaleFactor:2 }); p.on('pageerror',e=>errs.push(e.message))
await p.addInitScript(()=>localStorage.setItem('aoa.tour.v2.u-an','done'))
await p.goto('http://localhost:8765/?mock=home&view=cooking'); await p.waitForTimeout(1500)
await p.getByRole('button',{name:'依預算排菜單'}).click(); await p.waitForTimeout(500); const d=p.locator('[role=dialog]'); await d.getByText('午餐',{exact:true}).click(); await d.locator('input').first().fill('7000')
await d.getByRole('button',{name:'幫我排'}).click(); await p.waitForTimeout(900); console.log('排菜單配：', [...new Set((await d.innerText()).match(/＋配[^\n]+/g)??[])]); await p.screenshot({path:'/tmp/pr1.png'})
await d.getByRole('button',{name:'排進菜單'}).click(); await p.waitForTimeout(2200)
const lines=await p.locator('p:has-text("可以順便切")').filter({visible:true}).allInnerTexts(); console.log('順便切',lines.length,lines); console.log('配',await p.locator('p').filter({hasText:/^配(飯|麵)/,visible:true}).allInnerTexts())
const el=p.locator('p:has-text("可以順便切")').filter({visible:true}).first(); await el.scrollIntoViewIfNeeded(); await p.waitForTimeout(3000); await p.screenshot({path:'/tmp/pr2.png'})
const row=await el.evaluate(e=>{const box=e.closest('li'); const all=[...box.querySelectorAll('button.truncate')].map(x=>x.innerText); return all}); console.log(row)
for(const t of row){ await p.locator('li').filter({has:p.locator('p:has-text("可以順便切")')}).first().getByRole('button',{name:t,exact:true}).first().click(); await p.waitForTimeout(800); const n=p.getByText('可以順便多切一點').filter({visible:true}); if(await n.count()){ await n.first().scrollIntoViewIfNeeded(); await p.waitForTimeout(200); await p.screenshot({path:'/tmp/pr3.png'}); console.log(t,(await n.first().locator('..').innerText()).replace(/\n/g,' ')); await p.keyboard.press('Escape'); break } await p.keyboard.press('Escape'); await p.waitForTimeout(400) }
console.log('錯誤',errs,'橫向',await p.evaluate(()=>document.documentElement.scrollWidth)); await b.close()
