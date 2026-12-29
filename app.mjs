import {solve, scale} from './engine.mjs'
import {australia, north, islands} from './examples.mjs'

const $ = id => document.getElementById(id)
const examples = {australia,northExample:north,islands}
const copy = {
  sub:['Lambert conformal conic planner','兰伯特等角圆锥投影设计'],
  download:['Save JSON','保存 JSON'], design:['Design area','设计范围'],
  australia:['Australia','澳大利亚'], northExample:['Northern','北半球'], islands:['Islands','群岛'],
  source:['EPSG 3112 latitude bounds and projection parameters. Band count is illustrative.','纬度范围和投影参数取自 EPSG 3112。分带数仅作示例。'],
  sample:['Hypothetical example. Edit the parameters to design your own map sheets.','假设示例。可修改参数来设计自己的分幅地图。'],
  custom:['Custom design. Enter signed decimal degrees, negative for south and west.','自定义设计。请用十进制度数，南纬和西经为负。'],
  south:['South limit (°)','南界 (°)'], north:['North limit (°)','北界 (°)'], lon:['Central meridian (°)','中央经线 (°)'],
  ellipsoid:['Ellipsoid','椭球'], limits:['One hemisphere, 1° to 80° from the equator. Span at least 1°. South and west are negative.','同一半球，纬度绝对值在 1° 至 80° 之间，跨度至少 1°。南纬和西经为负。'],
  bands:['Latitude bands (1–8)','纬度分带数 (1–8)'], seams:['Allowed boundaries (°)','可选分界纬度 (°)'],
  free:['Blank for free placement','留空可自由分带'], seamHint:['Up to 300 interior latitudes, comma-separated from south to north. Leave gaps of at least 0.1° including the limits.','最多 300 个内部纬度，按从南到北排列，用逗号分隔。各点和边界之间至少相隔 0.1°。'],
  reference:['Reference standard parallels (°)','参考标准纬线 (°)'], refHint:['Two latitudes in the same hemisphere, south first, at least 0.1° apart.','同半球的两条纬线，由南向北，相隔至少 0.1°。'],
  solve:['Optimise bands','优化分带'], dirty:['Recalculate to see the updated design.','请重新计算以查看新方案。'],
  worst:['Worst absolute scale error','最大绝对比例尺误差'], baseline:['Sixths rule','六分法'], refMetric:['Single reference','单带参考'],
  less:['% below the sixths rule','%（低于六分法）'], more:['% above the sixths rule','%（高于六分法）'],
  tie:['Equal to sixths within 0.01 ppm','与六分法的差异小于 0.01 ppm'],
  schematic:['Band layout · schematic','分带示意图'], curve:['Scale error by latitude','不同纬度的比例尺误差'],
  optimal:['Optimised','优化方案'], probe:['Latitude','纬度'], units:['Positive values indicate enlargement. 1 ppm = 1 mm/km. At shared boundaries the readout uses the southern band.','正值表示放大。1 ppm = 每公里 1 毫米。分界处显示南侧分带的读数。'],
  frontier:['How many bands?','分带数比较'], count:['Bands','带数'],
  frontHint:['Select a row to recalculate. Values show worst absolute error in ppm. The sixths rule places parallels one sixth of the band width from each edge, using equal widths or the permitted cuts with the smallest sum of squared widths.','点选任意行可重新计算。数值为最大绝对误差（ppm）。六分法将标准纬线设在距两端各六分之一带宽的位置，采用等宽分带，或从可选分界中选取带宽平方和最小的方案。'],
  zones:['Band definitions','分带参数'],zoneHint:['Open each optimised band for its standard parallels and PROJ string. Each sheet uses its own custom grid.','展开优化后的分带可查看标准纬线和 PROJ 定义。每幅地图使用独立的自定义坐标网。'],
  parallels:['Standard parallels','标准纬线'], min:['Minimum scale at','比例尺最小处'], range:['Signed error (ppm)','有符号误差 (ppm)'], band:['Band','分带'],
  note:['Point scale on the ellipsoid only. No elevation correction. These designs are custom projections without official CRS codes.','仅计算相对于椭球面的点比例尺，不含高程改正。设计结果为自定义投影，无官方坐标参考系代码。'], license:['licence','许可证'],
  numbers:['Use comma-separated decimal numbers.','请填写用逗号分隔的十进制数。'],
  solved:['Calculated. Worst absolute error','计算完成。最大绝对误差'],
  chart:['Signed scale error in ppm from south to north. Use the latitude slider to inspect values.','从南到北的有符号比例尺误差，单位 ppm。可用纬度滑块查看具体数值。']
}
const errors = {
  'Use a single':'请从南到北填写同一半球的纬度，绝对值在 1° 至 80° 之间，跨度至少 1°。',
  'Longitude':'中央经线须在 −180° 至 180° 之间。',
  'Use WGS':'请选择 WGS84 或 GRS80。', 'Use 1 to':'分带数须为 1 至 8 的整数。',
  'Expected two':'请按从南到北的顺序填写两条同半球的参考纬线，纬度绝对值在 1° 至 80° 之间，间隔至少 0.1°。',
  'Reference':'参考纬线须与设计范围位于同一半球。',
  'Supply':'可选分界数须至少为分带数减一，最多 300 个。留空可自由分带。',
  'Order':'分界纬度须在设计范围内，从南到北排列，含边界的间隔至少为 0.1°。'
}
let zh=false, preset='australia', report=null, failure=''
const t = key => copy[key][Number(zh)]
const fmt = (value, decimals=2) => value.toLocaleString('en-US',{minimumFractionDigits:decimals,maximumFractionDigits:decimals})
const degree = value => value.toFixed(6)+'°'
function node(parent,tag,value) {
  const el=document.createElement(tag)
  el.textContent=value??''
  parent.append(el)
  return el
}
function translate() {
  document.documentElement.lang=zh?'zh-Hans':'en'
  document.title='ConicSpan · '+t('sub')
  $('language').textContent=zh?'English':'简体中文'
  $('language').lang=zh?'en':'zh-Hans'
  $('seams').placeholder=t('free')
  document.querySelectorAll('[data-t]').forEach(el=>el.textContent=t(el.dataset.t))
  render()
}
function list(id) {
  return $(id).value.split(/[,，]/).map(item=>{
    item=item.trim().replace('−','-')
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(item)) throw Error(id)
    return Number(item)
  })
}
function recalculate() {
  failure=''
  report=null
  try {
    report=solve({
      south:$('south').valueAsNumber,north:$('north').valueAsNumber,
      lon:$('lon').valueAsNumber,bands:$('bands').valueAsNumber,ellipsoid:$('ellipsoid').value,
      seams:$('seams').value.trim()?list('seams'):null,reference:list('reference')
    })
  } catch(error) { failure=error.message }
  render()
}
function load(id) {
  preset=id
  for(const [key,value] of Object.entries(examples[id]))
    $(key).value=Array.isArray(value)?value.join(', '):value??''
  $('probe').value=5000
  $('showRef').checked=false
  recalculate()
}
function render() {
  for(const id in examples) $(id).setAttribute('aria-pressed',String(id===preset))
  $('context').textContent=t(preset==='australia'?'source':preset?'sample':'custom')
  $('results').hidden=!report
  $('download').disabled=!report
  $('error').textContent=['seams','reference'].includes(failure)
    ? t(failure)+' · '+t('numbers')
    : zh&&failure ? errors[Object.keys(errors).find(k=>failure.startsWith(k))]||'无法计算，请检查输入。' : failure
  $('status').textContent=report?'':t('dirty')
  if(!report) return
  const {optimal,baseline,reference}=report
  $('opt').textContent=fmt(optimal.ppm)
  $('base').textContent=fmt(baseline.ppm)+' ppm'
  $('ref').textContent=fmt(reference.ppm)+' ppm'
  const diff=baseline.ppm-optimal.ppm
  $('change').textContent=Math.abs(diff)<.01?t('tie'):fmt(Math.abs(diff)*100/baseline.ppm,1)+t(diff>0?'less':'more')
  drawAtlas()
  drawPlot()
  tables()
}

function svg(parent,name,attrs,content='') {
  const el=document.createElementNS('http://www.w3.org/2000/svg',name)
  for(const key in attrs) el.setAttribute(key,attrs[key])
  el.textContent=content
  parent.append(el)
  return el
}
function drawAtlas() {
  const root=$('atlas')
  root.replaceChildren()
  const {input,optimal}=report
  const {north,south}=input
  // A schematic conic graticule. Radius varies linearly with absolute latitude.
  const sign=Math.sign(north)
  const radius=lat=>325-114*(Math.abs(lat)-Math.min(Math.abs(south),Math.abs(north)))/(north-south)
  const xy=(r,i)=>[170+r*Math.sin(i*.048),102+sign*(r*Math.cos(i*.048)-253)]
  const arc=(r,reverse=false)=>[xy(r,reverse?9:-9),'A',r,r,0,0,Number(reverse===(sign>0)),xy(r,reverse?-9:9)].join(' ')
  for(const [i,z] of optimal.zones.entries()) {
    svg(root,'path',{d:'M'+arc(radius(z.south))+'L'+arc(radius(z.north),true)+'Z',
      stroke:'#aeeadb',fill:i%2?'#1e706c':'#184b55'})
  }
  for(let j=-9;j<=9;j++) svg(root,'path',{d:'M'+xy(211,j)+'L'+xy(325,j),stroke:'#a0cfc9','stroke-opacity':.55})
  for(const z of optimal.zones) for(const p of z.parallels)
    svg(root,'path',{d:'M'+arc(radius(p)),stroke:'#ffc079','stroke-width':1.4,'stroke-dasharray':'5 2',fill:'none'})
  for(const lat of [south,north]) svg(root,'text',{x:170,y:lat===south?193:13,fill:'#ffffff','text-anchor':'middle','font-size':13},lat+'°')
  $('caption').textContent=t('schematic')+' · '+input.ellipsoid
}

const colours=['#007264','#b23e16','#7258aa']
function drawPlot() {
  if(!report) return
  const root=$('plot')
  root.replaceChildren()
  root.setAttribute('aria-label',t('chart'))
  const {input,optimal,baseline,reference}=report
  const {south,north,ellipsoid}=input
  const series=[optimal,baseline]
  if($('showRef').checked) series.push({zones:[reference],ppm:reference.ppm})
  const bound=Math.max(...series.map(s=>s.ppm))
  const w=root.clientWidth, left=bound>1e5?78:58,right=w-24
  // A hidden panel has no drawable area. ResizeObserver redraws on reveal.
  if(right<=left) return
  const x=d=>left+(right-left)*(d-south)/(north-south)
  const y=v=>110-v*86/bound
  const text=(x,y,s,anchor='middle')=>svg(root,'text',{x,y,fill:'#425960','text-anchor':anchor,'font-size':12},s)
  const line=(x1,y1,x2,y2,stroke='#d4dfdf')=>svg(root,'line',{x1,y1,x2,y2,stroke})
  for(const [i,z] of optimal.zones.entries()) {
    if(!(i%2)) svg(root,'rect',{x:x(z.south),width:x(z.north)-x(z.south),y:20,height:180,fill:'#eff7f5'})
    if(i) line(x(z.south),20,x(z.south),200,'#9cb8b6').setAttribute('stroke-dasharray','3 3')
  }
  text(left-8,12,'ppm','end')
  for(const f of [-1,-.5,0,.5,1]) {
    line(left,y(f*bound),right,y(f*bound),f?'#ceddda':'#778f95')
    text(left-8,y(f*bound)+4,fmt(f*bound,bound<10?2:0),'end')
  }
  const ticks=Math.max(2,Math.floor((right-left)/68))
  for(let i=0;i<=ticks;i++) {
    const lat=south+i*(north-south)/ticks
    text(x(lat),222,+lat.toFixed(2)+'°')
  }
  series.forEach(({zones},i)=>{
    for(const z of zones) {
      const points=[]
      for(let j=0;j<=120;j++) {
        const d=z.south+(z.north-z.south)*j/120
        points.push([x(d),y(scale(d,z.parallels,ellipsoid))])
      }
      svg(root,'polyline',{points:points.join(' '),fill:'none',stroke:colours[i],
        'stroke-width':i?2:2.7,'stroke-dasharray':['none','7 4','2 3'][i]})
    }
  })
  const cursor=svg(root,'g',{})
  function readProbe() {
    cursor.replaceChildren()
    const d=Math.min(north,south+(north-south)*$('probe').valueAsNumber/10000)
    lineCursor(d)
    const values=series.map(({zones},i)=>{
      const z=zones.find(z=>d<=z.north+1e-12)
      const v=scale(d,z.parallels,ellipsoid)
      svg(cursor,'circle',{cx:x(d),cy:y(v),r:4,fill:colours[i],stroke:'white'})
      return t(['optimal','baseline','refMetric'][i])+' '+fmt(v)
    })
    $('probe').setAttribute('aria-valuetext',degree(d))
    $('readout').textContent=fmt(d,3)+'° · '+values.join(' · ')+' ppm'
  }
  function lineCursor(d) {
    svg(cursor,'path',{d:'M'+x(d)+' 18v184',stroke:'#153442'})
  }
  root.onpointermove=root.onpointerdown=event=>{
    const ratio=(event.clientX-root.getBoundingClientRect().left-left)/(right-left)
    $('probe').value=Math.round(10000*ratio)
    readProbe()
  }
  $('probe').oninput=readProbe
  readProbe()
}
function tables() {
  const {frontier,optimal,input}=report
  const root=$('frontier')
  root.replaceChildren()
  const head=node(root,'div')
  for(const name of ['count','optimal','baseline']) node(head,'span',t(name))
  const limit=Math.max(...frontier.map(row=>Math.max(row.ppm,row.baselinePpm)))
  for(const row of frontier) {
    const button=node(root,'button')
    button.dataset.k=row.bands
    button.setAttribute('aria-pressed',String(row.bands===input.bands))
    node(button,'span',row.bands)
    for(const val of [row.ppm,row.baselinePpm])
      node(button,'b',fmt(val)).style.setProperty('--value',100*val/limit+'%')
    button.onclick=()=>{
      $('bands').value=row.bands
      preset=null
      recalculate()
      root.querySelector('[aria-pressed=true]').focus({preventScroll:true})
    }
  }
  $('zones').replaceChildren()
  for(const [i,z] of optimal.zones.entries()) {
    const details=node($('zones'),'details')
    const summary=node(node(details,'summary'),'b',t('band')+' '+(i+1)+' · '+degree(z.south)+' → '+degree(z.north))
    node(summary,'span',fmt(z.ppm)+' ppm')
    const dl=node(details,'dl')
    for(const [label,value] of [
      ['parallels',z.parallels.map(degree).join(', ')],
      ['min',degree(z.minimum)],['range',fmt(z.low)+' … '+fmt(z.high)]
    ]) {
      node(dl,'dt',t(label))
      node(dl,'dd',value)
    }
    node(details,'strong','PROJ')
    node(details,'code',z.proj)
  }
}

$('language').onclick=()=>{ zh=!zh; translate() }
for(const id in examples) $(id).onclick=()=>load(id)
$('planner').oninput=()=>{
  report=null
  preset=null
  failure=''
  render()
}
$('planner').onsubmit=event=>{
  event.preventDefault()
  recalculate()
  if(report) $('results').scrollIntoView({block:'start'})
}
$('download').onclick=()=>{
  if(!report) return
  const link=document.createElement('a')
  link.download='report.json'
  link.href=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)+'\n'],{type:'application/json'}))
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),10000)
}
$('showRef').onchange=drawPlot
new ResizeObserver(drawPlot).observe($('plot'))
translate()
load('australia')
