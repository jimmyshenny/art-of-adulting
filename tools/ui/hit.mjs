import { chromium } from '../modules.mjs'
const b = await chromium.launch(); const errs=[]
const p = await b.newPage({ viewport:{width:390,height:844}, deviceScaleFactor:2 }); p.on('pageerror',e=>errs.push(e.message))
await p.addInitScript(()=>localStorage.setItem('aoa.tour.v2.u-an','done'))
await p.goto('http://localhost:8765/?mock=home'); await p.waitForTimeout(3500)
const S=()=>p.locator('[role=dialog][aria-label="搜尋"]')
const search=async(q)=>{ await p.getByRole('button',{name:'搜尋',exact:true}).filter({visible:true}).first().click(); await p.waitForTimeout(250); await S().getByRole('textbox').fill(q); await p.waitForTimeout(900) }
await search('雞蛋'); await p.screenshot({path:'/tmp/pr1.png'}); console.log('雞蛋→', (await S().innerText()).replace(/\n+/g,' | ').slice(0,600))
await S().getByRole('button').filter({hasText:'番茄炒蛋'}).first().click(); await p.waitForTimeout(1200); await p.screenshot({path:'/tmp/pr2.png'})
console.log('打開', await p.locator('[role=dialog] h2').allInnerTexts(), '標出來', (await p.locator('[role=dialog] li.bg-olive\\/12').allInnerTexts()).map(x=>x.replace(/\n/g,' '))); await p.keyboard.press('Escape'); await p.waitForTimeout(400); await p.screenshot({path:'/tmp/pr3.png'})
const cases=[['保險',null],['網路費','支出'],['網路費','固定支出'],['衛生紙','採買'],['衛生紙','待辦'],['北海道','筆記'],['研讀',null],['墾丁','回憶'],['生日','紀念日'],['耐心','特質'],['耐心','成長計畫'],['讀完 1 本書','目標'],['Costco','支出'],['燈泡','待辦']]
for(const [q,g] of cases){ await search(q); const secs=await S().locator('section').all(); let done=false
  for(const s of secs){ const name=(await s.locator('p.eyebrow').first().innerText()).split(' · ')[0]; if(g&&name!==g) continue; const n=(await s.locator('li button').first().innerText()).split('\n')[0]; await s.locator('li button').first().click(); await p.waitForTimeout(900)
    const f=await p.evaluate(()=>{const e=document.querySelector('.hit-flash'); if(!e) return null; const r=e.getBoundingClientRect(); return [e.innerText.replace(/\n+/g,' ').slice(0,40), r.top>40&&r.bottom<innerHeight-40]}); const dl=await p.locator('[role=dialog] h2').allInnerTexts()
    console.log(q,'/',name,'/',n,'→',JSON.stringify(f),dl.length?'開啟:'+dl.join():''); if(q==='Costco') await p.screenshot({path:'/tmp/pr4.png'}); if(q==='燈泡') await p.screenshot({path:'/tmp/pr5.png'}); done=true; break }
  if(!done){ console.log(q,g,'沒有這一類', (await S().innerText()).replace(/\n+/g,' | ').slice(0,120)); await p.keyboard.press('Escape') }
  await p.keyboard.press('Escape'); await p.waitForTimeout(350) }
await p.setViewportSize({width:1180,height:820}); await p.goto('http://localhost:8765/?mock=home&view=life'); let seen=false; for(let i=0;i<22&&!seen;i++){ await p.waitForTimeout(1000); seen=await p.evaluate(()=>[...document.querySelectorAll('.kiwi-out .kiwi-body')].some(e=>e.offsetParent&&e.getBoundingClientRect().left>300&&e.getBoundingClientRect().left<1100)) } console.log('平板橫放貓咪',seen); await p.screenshot({path:'/tmp/tab.png'})
console.log('錯誤',errs); await b.close()
