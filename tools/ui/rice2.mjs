import { chromium } from '../modules.mjs'
const b = await chromium.launch(); const errs=[]
const p = await b.newPage({ viewport:{width:390,height:844}, deviceScaleFactor:2 }); p.on('pageerror',e=>errs.push(e.message))
await p.addInitScript(()=>localStorage.setItem('aoa.tour.v2.u-an','done'))
await p.goto('http://localhost:8765/?mock=home&view=cooking'); await p.waitForTimeout(1500)
await p.getByText('食譜庫').filter({visible:true}).first().click(); await p.waitForTimeout(600)
const open=async t=>{ await p.getByText(t,{exact:true}).filter({visible:true}).first().click(); await p.waitForTimeout(800) }
await open('香菇豆干肉燥'); const d=p.locator('[role=dialog]')
console.log('按鈕', await d.getByRole('button',{name:/怎麼煮/}).allInnerTexts()); await p.screenshot({path:'/tmp/pr1.png'})
await d.getByRole('button',{name:'飯怎麼煮'}).click(); await p.waitForTimeout(700); console.log('層數',await d.count(),await d.last().locator('h2').innerText()); await p.screenshot({path:'/tmp/pr2.png'})
await d.last().evaluate(e=>e.querySelector('.overflow-y-auto').scrollTo(0,560)); await p.waitForTimeout(300); await p.screenshot({path:'/tmp/pr3.png'})
await d.last().getByLabel('關閉').click(); await p.waitForTimeout(400); console.log('關掉後',await d.count(),await d.locator('h2').innerText())
await d.getByRole('button',{name:'麵怎麼煮'}).click(); await p.waitForTimeout(600); console.log(await d.last().locator('h2').innerText()); await p.keyboard.press('Escape'); await p.waitForTimeout(300); console.log('Esc 後',await d.count()); await p.keyboard.press('Escape'); await p.waitForTimeout(300); console.log('再 Esc',await d.count())
await open('煎荷包蛋'); await p.screenshot({path:'/tmp/pr4.png'}); console.log(await d.getByRole('button',{name:/怎麼煮/}).count())
console.log('錯誤',errs,'橫向',await p.evaluate(()=>document.documentElement.scrollWidth)); await b.close()
