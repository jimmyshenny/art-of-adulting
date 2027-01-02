import { chromium } from '../modules.mjs'
const b = await chromium.launch(); const errs=[]; let bad=0; const ok=(l,c,x='')=>{ if(!c) bad++; console.log(c?'✓':'✗',l,x) }
const mk=async q=>{ const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,timezoneId:'Asia/Taipei',hasTouch:true,isMobile:true}); const p=await c.newPage(); p.on('pageerror',e=>errs.push(e.message)); await p.addInitScript(()=>localStorage.setItem('aoa.tour.v2.u-an','done')); await p.goto('http://localhost:8765/?mock=home'+q); await p.waitForTimeout(3300); return p }
let p=await mk(''); const hero=()=>p.locator('section[aria-label=我們]').innerText(); const d=()=>p.locator('[role=dialog]').last()
ok('快到的生日有倒數',/\d 天後/.test(await hero()))
await p.evaluate(()=>{ const x=window.__db.anniversaries.find(a=>a.id==='an2'); const t=new Date(Date.now()+11*864e5); x.event_date=x.event_date.slice(0,4)+'-'+String(t.getMonth()+1).padStart(2,'0')+'-'+String(t.getDate()).padStart(2,'0') }); await p.waitForTimeout(900); ok('11 天後的還不倒數',!(await hero()).includes('天後'))
await p.evaluate(()=>{ const x=window.__db.anniversaries.find(a=>a.id==='an2'); const t=new Date(Date.now()+10*864e5); x.event_date=x.event_date.slice(0,4)+'-'+String(t.getMonth()+1).padStart(2,'0')+'-'+String(t.getDate()).padStart(2,'0') }); await p.waitForTimeout(900); ok('剛好 10 天就出現',(await hero()).includes('10 天後'))
await p.locator('section[aria-label=我們] button').last().click(); await p.waitForTimeout(700); await p.locator('[data-hit="anniversaries:an2"] button').click(); await p.waitForTimeout(400); await d().getByLabel('不提醒').check(); await p.waitForTimeout(200); await p.screenshot({path:'/tmp/ann.png'}); await d().getByRole('button',{name:'儲存'}).click(); await p.waitForTimeout(900); ok('清單寫著不提醒',(await p.locator('[data-hit="anniversaries:an2"]').innerText()).includes('不提醒'))
await p.locator('nav').getByText('首頁').filter({visible:true}).last().click(); await p.waitForTimeout(900); ok('首頁馬上不倒數',!(await hero()).includes('天後'))
// 注音
await p.evaluate(()=>document.querySelector('.note-cloud').click()); await p.waitForTimeout(400); const left=async v=>{ await d().getByLabel('跟小樂說一句').fill(v); return +(await d().innerText()).match(/還可以打 (\d+) 個字/)[1] }
for(const [v,n] of [['ㄨ',1],['ㄨㄛ',1],['ㄨㄛˇ',1],['我',1],['我ㄞ',2],['我ㄞˋㄋㄧˇ',3],['我愛你',3],['ㄊㄚ ㄕㄨㄛ',2],['ㄏㄏ',2],['ㄓㄨㄤˋ',1],['ㄦˊㄗ˙',2],['今天ok',4]]) ok(`「${v}」算 ${n} 個字`,20-await left(v)===n,20-await left(v))
await p.context().close(); console.log(bad?`有 ${bad} 項沒過`:'全部通過',errs); await b.close()
