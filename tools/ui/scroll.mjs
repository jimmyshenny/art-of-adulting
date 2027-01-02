import { chromium } from '../modules.mjs'
const b = await chromium.launch(); const errs=[]
const c=await b.newContext({viewport:{width:390,height:844},timezoneId:'Asia/Taipei',hasTouch:true,isMobile:true}); const p=await c.newPage(); p.on('pageerror',e=>errs.push(e.message)); await p.addInitScript(()=>localStorage.setItem('aoa.tour.v2.u-an','done'))
const fresh=async()=>{ await p.goto('http://localhost:8765/?mock=home&view=finances&t='+Math.random()); await p.waitForTimeout(3500) }
const d=()=>p.locator('[role=dialog]').last(); const btn=(n,exact=true)=>d().getByRole('button',{name:n,exact}); const tab=async t=>{ await p.getByRole('radio',{name:t,exact:true}).filter({visible:true}).first().click(); await p.waitForTimeout(300) }
const state=async(l)=>{ await p.waitForTimeout(700); const s=await p.evaluate(()=>({dialogs:document.querySelectorAll('[role=dialog]').length,lock:document.body.style.overflow})); console.log(s.dialogs===0&&s.lock?'✗ 卡住':s.dialogs?'(還有視窗)':'✓',l,JSON.stringify(s)) }
const flows={
 '記一筆存檔':async()=>{ await p.getByLabel('記一筆').filter({visible:true}).click(); await p.waitForTimeout(400); await btn('5').click(); await btn('儲存').click() },
 '記一筆後叉掉':async()=>{ await p.getByLabel('記一筆').filter({visible:true}).click(); await p.waitForTimeout(400); await btn('5').click(); await d().getByLabel('關閉').click() },
 '編輯支出後刪除':async()=>{ await p.locator('section[aria-label=收支明細]').scrollIntoViewIfNeeded(); await tab('每日'); await p.locator('[data-hit^="expenses:"] button').first().click(); await p.waitForTimeout(300); await btn('刪除').click(); await p.waitForTimeout(200); await d().getByRole('button',{name:/^(刪除|只刪這筆)$/}).last().click() },
 '帳戶→記一筆→存→關':async()=>{ await tab('資產庫'); await p.locator('[data-hit="accounts:a1"] button').click(); await p.waitForTimeout(400); await btn('記一筆').click(); await p.waitForTimeout(400); await btn('7').click(); await btn('儲存').click(); await p.waitForTimeout(900); await d().getByLabel('關閉').click() },
 '帳戶→調整餘額→關':async()=>{ await tab('資產庫'); await p.locator('[data-hit="accounts:a2"] button').click(); await p.waitForTimeout(400); await btn('調整餘額').click(); await p.waitForTimeout(400); await btn('7').click(); await btn('調整').click(); await p.waitForTimeout(900); await d().getByLabel('關閉').click() },
 '帳戶→編輯→存→關':async()=>{ await tab('資產庫'); await p.locator('[data-hit="accounts:a2"] button').click(); await p.waitForTimeout(400); await btn('編輯').click(); await p.waitForTimeout(400); await btn('儲存').click(); await p.waitForTimeout(900); await d().getByLabel('關閉').click() },
 '預定→編輯→存':async()=>{ await tab('每日'); await p.getByText('兼職收入').filter({visible:true}).first().click(); await p.waitForTimeout(300); await btn('編輯').click(); await p.waitForTimeout(400); await btn('儲存').click() },
 '預定→只刪一次':async()=>{ await tab('每日'); await p.getByText('兼職收入').filter({visible:true}).first().click(); await p.waitForTimeout(300); await btn('刪除').click(); await d().getByRole('button',{name:/只刪/}).click() },
 '食譜→怎麼煮→關兩層':async()=>{ await p.locator('nav').getByText('料理').filter({visible:true}).last().click(); await p.waitForTimeout(500); await p.getByText('食譜庫').filter({visible:true}).first().click(); await p.waitForTimeout(400); await p.getByText('香菇豆干肉燥',{exact:true}).filter({visible:true}).first().click(); await p.waitForTimeout(600); await btn('飯怎麼煮').click(); await p.waitForTimeout(500); await d().getByLabel('關閉').click(); await p.waitForTimeout(300); await d().getByLabel('關閉').click() },
}
for(const [l,f] of Object.entries(flows)){ await fresh(); try{ await f(); await state(l) }catch(e){ console.log('?',l,e.message.split('\n')[0]) } }
console.log('錯誤',errs); await b.close()
