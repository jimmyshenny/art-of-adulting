import { chromium } from '../modules.mjs'
const b = await chromium.launch(); const errs=[]
const open=async(q,vp={width:390,height:844},init)=>{ const c=await b.newContext({viewport:vp,deviceScaleFactor:2,...(init??{})}); const p=await c.newPage(); p.on('pageerror',e=>errs.push(q+' '+e.message)); await p.addInitScript(()=>localStorage.setItem('aoa.tour.v2.u-an','done')); await p.goto('http://localhost:8765/?'+q); await p.waitForTimeout(1500); return p }
const p=await open('mock=home&view=finances'); const d=p.locator('[role=dialog]').last()
const tab=async t=>{ await p.getByRole('radio',{name:t,exact:true}).filter({visible:true}).first().click(); await p.waitForTimeout(400) }
const k=async(s)=>{ for(const x of s) await d.getByRole('button',{name:x,exact:true}).click() }
const bal=async()=>{ await tab('資產庫'); const o={}; for(const id of ['a1','a2','a3','a4']) o[id]=(await p.locator(`[data-hit="accounts:${id}"]`).innerText()).match(/NT\$[\d,]+|-NT\$[\d,]+/)[0]; return JSON.stringify(o) }
const add=async()=>{ await tab('收支'); await p.getByLabel('記一筆').filter({visible:true}).click(); await p.waitForTimeout(500) }
const save=async()=>{ await d.getByRole('button',{name:'儲存',exact:true}).click(); await p.waitForTimeout(1100) }
console.log('起始',await bal())
await add(); await p.screenshot({path:'/tmp/pr1.png'})
await d.getByRole('button',{name:'套用「早餐」'}).click(); console.log('範本',await d.locator('#amount').inputValue(),await d.locator('[aria-pressed=true]').allInnerTexts()); await save(); console.log('早餐 130 錢包',await bal())
await add(); await d.getByRole('radio',{name:'只有我'}).click(); await p.waitForTimeout(200); console.log('只有我可選',await d.getByRole('group',{name:'用哪個帳戶付'}).locator('button').allInnerTexts()); await k('500'); await save(); console.log('個人 500 存款',await bal())
await add(); await d.getByRole('radio',{name:'收入'}).click(); await p.waitForTimeout(200); await k('1000'); await p.screenshot({path:'/tmp/pr2.png'}); await save(); console.log('收入 1000 共同',await bal())
await add(); await d.getByRole('radio',{name:'轉帳'}).click(); await p.waitForTimeout(200); await d.getByRole('group',{name:'從哪裡轉出'}).getByRole('button',{name:/共同帳戶/}).click(); await d.getByRole('group',{name:'轉到哪裡'}).getByRole('button',{name:/信用卡/}).click(); await p.waitForTimeout(200); await d.getByRole('button',{name:/全部繳清/}).click(); await p.screenshot({path:'/tmp/pr3.png'}); await save(); console.log('繳卡費',await bal())
await p.locator('[data-hit="accounts:a1"] button').click(); await p.waitForTimeout(700); await p.screenshot({path:'/tmp/pr4.png'})
await d.getByText('繳卡費').first().click(); await p.waitForTimeout(500); console.log('編輯標題',await d.locator('h2').innerText()); await d.getByRole('button',{name:'刪除'}).click(); await p.waitForTimeout(300); await d.getByRole('button',{name:'刪除'}).click(); await p.waitForTimeout(1200); console.log('層',await p.locator('[role=dialog]').count()); await p.keyboard.press('Escape'); await p.waitForTimeout(300); console.log('刪掉轉帳',await bal())
// 新增帳戶擋帳號
await p.getByRole('button',{name:'新增',exact:true}).filter({visible:true}).click(); await p.waitForTimeout(300); await d.getByLabel('名稱').fill('甲銀行 0123 4567 8901'); await d.getByRole('button',{name:'儲存',exact:true}).click(); await p.waitForTimeout(200); console.log(await d.getByRole('alert').innerText()); await d.getByLabel('名稱').fill('悠遊卡'); await d.getByRole('button',{name:'電子支付'}).click(); await d.getByLabel(/現在裡面/).fill('350'); await save(); console.log('新增後', (await p.locator('section[aria-label=資產庫]').innerText()).includes('悠遊卡'))
// 存範本
await add(); await k('45'); await d.getByRole('button',{name:'存成常用'}).click(); await d.getByLabel('範本名稱').fill('咖啡'); await d.getByRole('button',{name:'存',exact:true}).click(); await p.waitForTimeout(600); console.log('範本列',await d.getByRole('group',{name:'常用範本'}).innerText()); await p.keyboard.press('Escape'); await p.waitForTimeout(300)
// 清單
await tab('每日'); await p.waitForTimeout(200); await p.screenshot({path:'/tmp/pr5.png'}); console.log('清單列',await p.locator('section[aria-label="收支明細"] li').count(),'橫向',await p.evaluate(()=>document.documentElement.scrollWidth))
await tab('固定收支'); await p.locator('[data-hit^="fixed_expenses"] button').first().click(); await p.waitForTimeout(400); console.log('固定支出帳戶欄',await d.getByRole('group',{name:'從哪個帳戶扣'}).locator('button').allInnerTexts()); await p.keyboard.press('Escape')
// 還沒跑 SQL
const q=await open('mock=home&view=finances&no24'); console.log('沒跑SQL 收支', (await q.locator('section[aria-label=本月總覽]').innerText()).replace(/\n+/g,' ').slice(0,80)); await q.getByLabel('記一筆').filter({visible:true}).click(); await q.waitForTimeout(500); const qd=q.locator('[role=dialog]'); console.log('有沒有收入分頁',await qd.getByRole('radio',{name:'收入'}).count(),'帳戶',await qd.getByText('用哪個帳戶付').count()); for(const x of '88') await qd.getByRole('button',{name:x,exact:true}).click(); await qd.getByRole('button',{name:'儲存',exact:true}).click(); await q.waitForTimeout(900); console.log(await q.getByText(/已記下/).innerText().catch(()=>'x')); await q.getByRole('radio',{name:'資產庫'}).click(); await q.waitForTimeout(300); console.log((await q.locator('main').innerText()).replace(/\n+/g,' ').slice(-120))
const e=await open('mock=empty&view=finances'); await e.getByRole('radio',{name:'資產庫'}).click(); await e.waitForTimeout(300); await e.screenshot({path:'/tmp/pr6.png'})
const t=await open('mock=home&view=finances',{width:1180,height:820},{colorScheme:'dark'}); await t.evaluate(()=>{}); await t.screenshot({path:'/tmp/pr7.png'})
console.log('錯誤',errs); await b.close()
