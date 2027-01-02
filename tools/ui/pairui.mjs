import { chromium } from '../modules.mjs'
const b = await chromium.launch(); const errs=[]
const p = await b.newPage({ viewport:{width:390,height:844}, deviceScaleFactor:2 }); p.on('pageerror',e=>errs.push(e.message))
await p.addInitScript(()=>localStorage.setItem('aoa.tour.v2.u-an','done'))
await p.goto('http://localhost:8765/?mock=home&view=cooking'); await p.waitForTimeout(1500)
const menu=async()=>p.locator('p').filter({hasText:/^配(飯|麵)/,visible:true}).allInnerTexts()
console.log('菜單原本',await menu())
await p.getByText('食譜庫').filter({visible:true}).first().click(); await p.waitForTimeout(600)
const d=p.locator('[role=dialog]'); const g=d.getByRole('group',{name:'配飯還是配麵'}); const on=async()=>g.locator('[aria-pressed=true]').allInnerTexts()
const edit=async t=>{ await p.getByText(t,{exact:true}).filter({visible:true}).first().click(); await p.waitForTimeout(700); await d.getByRole('button',{name:'編輯'}).click(); await p.waitForTimeout(700) }
await edit('咖哩飯'); console.log('咖哩飯自動',await on()); await p.screenshot({path:'/tmp/pr1.png'})
await g.getByRole('button',{name:'配麵',exact:true}).click(); await p.waitForTimeout(200); console.log('改後',await on()); await g.scrollIntoViewIfNeeded(); await p.screenshot({path:'/tmp/pr2.png'})
await d.getByRole('button',{name:'儲存'}).click(); await p.waitForTimeout(1000)
await p.getByText('咖哩飯',{exact:true}).filter({visible:true}).first().click(); await p.waitForTimeout(700); console.log((await d.innerText()).match(/適合[^\n]*/)?.[0]); await p.screenshot({path:'/tmp/pr3.png'})
await d.getByRole('button',{name:'編輯'}).click(); await p.waitForTimeout(700); console.log('重開',await on()); await d.getByText('改回自動判斷').first().click(); console.log('改回',await on()); await g.getByRole('button',{name:'不用配'}).click(); await d.getByRole('button',{name:'儲存'}).click(); await p.waitForTimeout(900)
await p.getByText('本週菜單').filter({visible:true}).first().click(); await p.waitForTimeout(700); console.log('菜單改成不用配',await menu()); await p.screenshot({path:'/tmp/pr4.png'})
await p.getByText('食譜庫').filter({visible:true}).first().click(); await p.waitForTimeout(500); await edit('煎荷包蛋'); console.log('配菜有沒有這欄',await g.count()); await p.screenshot({path:'/tmp/pr5.png'})
console.log('錯誤',errs,'橫向',await p.evaluate(()=>document.documentElement.scrollWidth)); await b.close()
