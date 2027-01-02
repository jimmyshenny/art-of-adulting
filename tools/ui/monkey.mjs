import { chromium } from '../modules.mjs'
const port=process.argv[2]||'8765', rounds=+(process.argv[3]||5), steps=+(process.argv[4]||120)
const b = await chromium.launch(); let stuck=0, total=0; const errs=new Set(), seen=[]
for(let r=0;r<rounds;r++){ let s=1000+r; const rnd=()=>(s=(s*16807)%2147483647)/2147483647
 const c=await b.newContext({viewport:{width:390,height:844},timezoneId:'Asia/Taipei',hasTouch:true,isMobile:true}); const p=await c.newPage(); p.on('pageerror',e=>errs.add(e.message)); p.on('dialog',d=>d.dismiss()); await p.addInitScript(()=>localStorage.setItem('aoa.tour.v2.u-an','done'))
 await p.goto(`http://localhost:${port}/?mock=home&view=finances`); await p.waitForTimeout(3200); const log=[]
 for(let i=0;i<steps;i++){ total++
  const a=await p.evaluate(([x,y,k])=>{ const vis=e=>{const q=e.getBoundingClientRect(); return q.width>0&&q.top<innerHeight&&q.bottom>0}; const ds=[...document.querySelectorAll('[role=dialog]')].filter(e=>e.getClientRects().length); const root=ds.at(-1)||document
   const bs=[...root.querySelectorAll('button')].filter(vis).filter(e=>!e.disabled&&!/登出|匯出|下載|備份|還原|加到/.test(e.textContent)); const close=root!==document&&root.querySelector('[aria-label^=關閉]'); if(close&&k<.3){close.click();return '關閉'} if(!bs.length)return '-'; const e=bs[Math.floor(x*bs.length)]; e.click(); return (e.getAttribute('aria-label')||e.textContent).trim().slice(0,14) },[rnd(),rnd(),rnd()]); log.push(a)
  await p.waitForTimeout(60)
  if(i%4===3){ const q=await p.evaluate(()=>({lock:document.body.style.overflow==='hidden',vis:[...document.querySelectorAll('[role=dialog]')].filter(e=>e.getClientRects().length).length})); if(q.lock&&!q.vis){ await p.waitForTimeout(400); const again=await p.evaluate(()=>document.body.style.overflow==='hidden'&&![...document.querySelectorAll('[role=dialog]')].some(e=>e.getClientRects().length)); if(again){ stuck++; if(seen.length<6) seen.push(`第${i}步：`+log.slice(-7).join(' → ')); await p.evaluate(()=>document.body.style.overflow='') } } }
 } await c.close() }
console.log(`port ${port}：點了 ${total} 下，卡住 ${stuck} 次`); seen.forEach(x=>console.log('  ',x)); console.log('錯誤',[...errs]); await b.close()
