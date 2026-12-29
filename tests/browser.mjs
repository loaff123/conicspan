import {chromium} from 'playwright'
import {createServer} from 'node:http'
import {readFileSync,mkdirSync} from 'node:fs'
import {resolve} from 'node:path'
import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
import {verify} from '../cli.mjs'
import {australia,north,islands} from '../examples.mjs'

const root=resolve(process.env.STATIC_ROOT||'.')
const files={'index.html':'text/html','style.css':'text/css','app.mjs':'text/javascript',
  'examples.mjs':'text/javascript','engine.mjs':'text/javascript','LICENSE':'text/plain'}
const dir=resolve(process.env.CAPTURE||'dist/shots')
mkdirSync(dir,{recursive:true})
const disk=f=>readFileSync(resolve(root,f))
let server,url=process.argv[2]
if(!url) {
  server=createServer((req,res)=>{
    const file=req.url.slice('/conicspan/'.length)||'index.html'
    if(!req.url.startsWith('/conicspan/') || !Object.hasOwn(files,file))
      return res.writeHead(404).end()
    res.writeHead(200,{'content-type':files[file]+';charset=utf-8'})
    res.end(disk(file))
  })
  await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
  url='http://127.0.0.1:'+server.address().port+'/conicspan/'
}
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'})
console.log('Chromium',browser.version(),process.argv[2]||'local /conicspan/')
try {
 for(const width of [1280,390,320]){
  const page=await browser.newPage({viewport:{width,height:width===1280?960:850},
    isMobile:width<500,hasTouch:width<500,acceptDownloads:true})
  page.setDefaultTimeout(8000)
  const errors=[],seen=new Set(),checks=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(['warning','error'].includes(m.type())) errors.push(m.text())})
  page.on('requestfailed',r=>{if(!r.url().endsWith('/LICENSE')) errors.push(r.url())})
  page.on('response',r=>{
    if(!r.url().startsWith(url)||!r.ok()) errors.push([r.url(),r.status()])
    const f=r.url().slice(url.length)||'index.html'
    seen.add(f)
    if(f!=='LICENSE') checks.push(r.body().then(b=>b.equals(disk(f))).catch(()=>false))
  })
  const el=s=>page.locator('#'+s)
  const fit=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),String(width))
  async function download(button){
    const next=page.waitForEvent('download')
    await button.click()
    return await next
  }
  async function scan(){
    const v=await page.evaluate(async()=>(await window.axe.run()).violations.map(v=>[v.id,v.nodes.map(n=>n.target).slice(0,4)]))
    assert.deepEqual(v,[])
    await fit()
  }
  await page.goto(url)
  assert.equal(await el('opt').textContent(),'2,414.50')
  assert.ok((await Promise.all(checks)).every(Boolean))
  await page.reload()
  await page.addScriptTag({path:createRequire(import.meta.url).resolve('axe-core')})
  async function save(label,input){
    const path=dir+'/'+width+'-'+label+'.json'
    await (await download(el('download'))).saveAs(path)
    const data=JSON.parse(readFileSync(path))
    assert.deepEqual(data.input,input)
    assert.ok(verify(data))
    return data
  }
  await page.screenshot({path:dir+'/'+width+'-demo.png',fullPage:true})
  await scan()
  assert.equal(await page.locator('#plot polyline').count(),6)
  const demo=await save('demo',australia)
  await page.locator('#zones summary').first().press('Enter')
  assert.equal(await page.locator('#zones code:visible').first().textContent(),demo.optimal.zones[0].proj)
  // Exercise a resize callback with no layout box, as during initial load.
  await el('plot').evaluate(svg=>{svg.style.display='none'})
  await page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))))
  await el('showRef').check()
  await el('plot').evaluate(svg=>{svg.style.removeProperty('display')})
  await page.waitForFunction(()=>document.querySelectorAll('#plot polyline').length===7)
  assert.equal(await page.locator('#plot polyline').count(),7)
  await el('probe').press('Home')
  assert.match(await el('readout').textContent(),/-43.700/)
  await el('probe').press('ArrowRight')
  assert.equal(await el('probe').inputValue(),'1')
  await el('plot').click()
  assert.ok(+await el('probe').inputValue()>1)
  await page.locator('#frontier button[data-k="1"]').press('Enter')
  assert.equal(await el('opt').textContent(),'22,066.18')
  await save('single',{...australia,bands:1})
  await el('language').click()
  assert.equal(await page.locator('html').getAttribute('lang'),'zh-Hans')
  await el('islands').click()
  await page.locator('#zones summary').first().press('Enter')
  await scan()
  await page.screenshot({path:dir+'/'+width+'-zh.png',fullPage:true})
  await save('islands',islands)
  await el('seams').fill('-30，-40')
  assert.ok(await el('results').isHidden() && await el('download').isDisabled())
  await el('solve').click()
  assert.match(await el('error').textContent(),/分界/)
  await el('language').click()
  assert.match(await el('error').textContent(),/Order/)
  await el('northExample').click()
  await save('north',north)
  await el('south').fill('1.3')
  await el('north').fill('2.3')
  await el('reference').fill('1,1.1')
  await el('bands').fill('8')
  await el('solve').press('Enter')
  await scan()
  await save('short',{...north,south:1.3,north:2.3,reference:[1,1.1],bands:8})
  await el("south").fill("1.1")
  await el("north").fill("31.6")
  await el("seams").fill("19.4")
  await el("reference").fill("20,30")
  await el("bands").fill("2")
  await el("solve").press("Enter")
  await el("probe").fill("6000")
  assert.match(await el("readout").textContent(),/6,362\.62/)
  const license=page.locator('footer a')
  assert.equal(await license.getAttribute('href'),'./LICENSE')
  const bytes=await license.evaluate(async link=>{
    const response=await fetch(link.href)
    if(!response.ok) throw Error('License HTTP '+response.status)
    return Array.from(new Uint8Array(await response.arrayBuffer()))
  })
  assert.deepEqual(Buffer.from(bytes),disk('LICENSE'))
  assert.deepEqual(errors,[])
  assert.ok((await Promise.all(checks)).every(Boolean))
  for(const f of Object.keys(files)) if(f!=='LICENSE') assert.ok(seen.has(f))
  console.log(width,'reload, EN/ZH, three axe scans, keyboard, point scale, free and discrete zones, custom input, error recovery, 5 downloads, assets, clean console')
  await page.close()
 }
} finally {
 await browser.close()
 server?.close()
}
