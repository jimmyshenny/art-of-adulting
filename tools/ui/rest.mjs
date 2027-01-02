import { chromium } from '../modules.mjs'
import fs from 'node:fs'
const b = await chromium.launch(); const errs=[]
const open=async(q)=>{ const c=await b.newContext({viewport:{width:390,height:844},acceptDownloads:true}); const p=await c.newPage(); p.on('pageerror',e=>errs.push(q+' '+e.message)); await p.addInitScript(()=>localStorage.setItem('aoa.tour.v2.u-an','done')); await p.goto('http://localhost:8765/?'+q); await p.waitForTimeout(1300); return p }
const p=await open('mock=home&view=settings')
const go=async(pg,t)=>{ await pg.evaluate((x)=>window.dispatchEvent(new CustomEvent('aoa:open-setting',{detail:x})),t); await pg.waitForTimeout(400) }
await go(p,'backup'); const [dl]=await Promise.all([p.waitForEvent('download'),p.getByRole('button',{name:/下載完整備份/}).click()]); await dl.saveAs('/tmp/bk.json')
const bk=JSON.parse(fs.readFileSync('/tmp/bk.json','utf8')); console.log('備份', ['accounts','incomes','fixed_incomes','transfers','money_templates','expenses','fixed_expenses'].map(t=>t+':'+bk.tables[t].length).join(' '))
const csvB=p.getByRole('button',{name:/CSV/}); if(await csvB.count()){ const [c]=await Promise.all([p.waitForEvent('download'),csvB.first().click()]); await c.saveAs('/tmp/x.csv'); console.log(fs.readFileSync('/tmp/x.csv','utf8').split('\n').slice(0,3).join(' | ')) }
const q=await open('mock=empty&view=settings'); await go(q,'restore'); await q.locator('input[type=file]').filter({}).last().setInputFiles('/tmp/bk.json'); await q.waitForTimeout(12000); const box=q.locator('[role=dialog]').or(q.locator('[data-tour=restore]')).last(); console.log((await q.locator('body').innerText()).replace(/\n+/g,' ').match(/(將新增|會新增|帳戶).{0,300}/)?.[0]); const btns=await q.getByRole('button',{name:/還原|補回|新增/}).filter({visible:true}).allInnerTexts(); console.log(btns)
await q.getByRole('button',{name:/^(開始還原|還原|補回).*/}).filter({visible:true}).last().click(); await q.waitForTimeout(800); await q.waitForTimeout(30000); console.log((await q.locator('[role=dialog]').last().innerText()).replace(/\n+/g,' ').slice(0,200)); 
await q.evaluate(()=>{ const b=[...document.querySelectorAll('nav button, nav a')].filter(x=>/財務/.test(x.innerText)&&x.offsetParent).pop(); b.click() }); await q.waitForTimeout(900); await q.evaluate(()=>{ window.dispatchEvent(new CustomEvent('aoa:money',{detail:Symbol('x')})); [...document.querySelectorAll('[role=radio]')].find(x=>x.innerText==='資產庫').click() }); await q.waitForTimeout(900); console.log((await q.locator('section[aria-label=資產庫]').innerText()).replace(/\n+/g,' '))
console.log('錯誤',errs); await b.close()
