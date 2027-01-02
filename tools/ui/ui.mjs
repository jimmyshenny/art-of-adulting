import { chromium } from '../modules.mjs'
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1.5 })
const errs=[]; p.on('pageerror', e=>errs.push(e.message)); p.on('console', m=>m.type()==='error'&&errs.push('console: '+m.text().slice(0,150)))
const go=async v=>{await p.goto('http://localhost:8765/?mock=home&view='+v); await p.waitForTimeout(1200)}
const shot=(n,full=false)=>p.screenshot({path:`/tmp/u-${n}.png`,fullPage:full})
await p.goto('http://localhost:8765/?mock=home'); await p.evaluate(()=>localStorage.setItem('aoa.tour.v2.u-an','done'))
await go('home'); console.log('首頁高度',await p.evaluate(()=>document.documentElement.scrollHeight), '看全部',await p.getByText(/件，全部顯示/).count())
// 勾選圈：點在圈外 8px 也要有反應
const c=p.getByRole('button',{name:/^完成「買衛生紙和洗衣精」/}).first(); const bx=await c.boundingBox(); await p.mouse.click(bx.x+bx.width/2,bx.y-7+0); await p.waitForTimeout(500); console.log('圈外可點', await p.getByRole('button',{name:/^完成「買衛生紙和洗衣精」/}).count()===0 || '沒反應')
await go('home'); await p.getByText('看全部').first().click(); await p.waitForTimeout(500); console.log('看全部→', await p.locator('[role=radio][aria-checked=true],[aria-pressed=true],[role=tab][aria-selected=true]').allInnerTexts())
// 重要資訊
await go('life'); await p.getByText('重要資訊',{exact:true}).click(); await p.waitForTimeout(700); await shot('info')
await p.getByRole('button',{name:'新增家電與保固'}).click(); await p.waitForTimeout(400); await p.getByLabel('名稱').fill('冰箱'); await p.getByLabel(/購買日/).fill('2026-12-01'); await p.getByLabel(/保固到/).fill('2025-12-01'); await p.getByRole('button',{name:'儲存'}).click(); await p.waitForTimeout(300); console.log('擋住錯日期', await p.getByRole('alert').first().innerText()); await shot('infoform')
await p.getByLabel(/保固到/).fill('2029-12-01'); await p.getByRole('button',{name:'儲存'}).click(); await p.waitForTimeout(600); console.log('新增冰箱', await p.getByText('冰箱',{exact:true}).count())
await p.getByRole('button',{name:'編輯「冰箱」'}).click(); await p.waitForTimeout(300); await p.getByRole('button',{name:/刪除/}).click(); await p.getByRole('button',{name:/確定刪除/}).click(); await p.waitForTimeout(500); console.log('刪除冰箱', await p.getByText('冰箱',{exact:true}).count()===0)
console.log('電話', await p.locator('a[href^="tel:"]').evaluateAll(a=>a.map(x=>x.getAttribute('href'))), '橫向捲動', await p.evaluate(()=>document.documentElement.scrollWidth))
// 健康
await go('insurance'); await p.getByText('健康紀錄').first().click(); await p.waitForTimeout(700); await shot('health',true)
// 料理
await go('cooking'); await p.getByText('依預算排菜單').click(); await p.waitForTimeout(500); await p.getByText('3 天',{exact:true}).click(); console.log('3 天預算', await p.getByLabel(/天的食物預算/).inputValue()); await p.getByText('7 天',{exact:true}).last().click(); console.log('回 7 天', await p.getByLabel(/天的食物預算/).inputValue()); await p.getByText('5 天',{exact:true}).click(); await p.waitForTimeout(200); await shot('plan'); await p.getByRole('button',{name:'幫我排'}).click(); await p.waitForTimeout(1200); await shot('plan2')
await go('cooking'); await p.getByText('整理購買清單').click(); await p.waitForTimeout(900); await shot('grocery')
await go('cooking'); await p.getByText(/食譜庫/).click(); await p.waitForTimeout(500); await p.getByPlaceholder(/搜尋/).fill('雞蛋'); await p.waitForTimeout(800); await shot('search'); console.log('搜雞蛋', (await p.locator('main').innerText()).match(/番茄炒蛋|家常漢堡排|三杯雞/g))
await p.locator('button:visible,[role=button]:visible').filter({hasText:'番茄炒蛋'}).last().click(); await p.waitForTimeout(700); const y=p.getByRole('link',{name:/找做法影片|參考來源/}); await shot('detail'); console.log('影片連結', decodeURIComponent(await y.getAttribute('href')))
await p.getByRole('button',{name:/編輯/}).last().click(); await p.waitForTimeout(700); const st=p.getByText('風格和口味'); await st.scrollIntoViewIfNeeded(); await shot('style'); console.log('風格自動', await p.locator('[aria-label="料理風格"] [aria-pressed=true]').allInnerTexts()); await p.locator('[aria-label="料理風格"]').getByText('日式').click(); console.log('改成', await p.locator('[aria-label="料理風格"] [aria-pressed=true]').allInnerTexts(), await p.getByText('改回自動判斷').count())
// 設定
await go('settings'); await p.getByRole('button',{name:/^外觀/}).click(); await p.getByRole('button',{name:/^通知/}).click(); await p.waitForTimeout(400); await shot('settings',true)
await go('home'); const bk=p.getByText(/花 10 秒下載/); if(await bk.count()){ await bk.click(); await p.waitForTimeout(700); console.log('備份區打開', await p.getByRole('button',{name:/匯出與備份/}).getAttribute('aria-expanded')) } else console.log('沒有備份提醒')
await go('settings'); await p.getByRole('button',{name:/使用導覽/}).click(); await p.waitForTimeout(600)
let steps=[]; for(let i=0;i<60;i++){ const d=p.getByRole('dialog').last(); if(!await d.count())break; const t=(await d.innerText()).split('\n').slice(0,2).join('/'); if(steps.at(-1)!==t) steps.push(t); const n=d.getByRole('button',{name:/下一步|下一頁|開始|完成|知道/}).last(); if(!await n.count())break; await n.click(); await p.waitForTimeout(650) }
console.log('導覽',steps.length,steps.join(' | ')); console.log('錯誤',errs); await b.close()
