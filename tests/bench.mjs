import {solve} from '../engine.mjs'
import {australia,north} from '../examples.mjs'
import assert from 'node:assert/strict'
import {cpus,arch,platform} from 'node:os'
const workloads=[
  ['Australia',australia],
  ['fullFree',{...north,south:1,north:80,bands:8}],
  ['fullDiscrete',{...north,south:1,north:80,seams:Array.from({length:300},(_,i)=>1.25+i/4),bands:8}],
  ['narrow',{...north,south:79,north:80,bands:8,reference:[79.2,79.8]}]
]
const runs=[]
for(const [label,input] of workloads) {
  const first=solve(input)
  const ms=[]
  for(let i=0;i<11;i++) {
    const t=performance.now()
    const r=solve(input)
    ms.push(performance.now()-t)
    assert.deepEqual(r,first)
  }
  const median=ms.toSorted((a,b)=>a-b)[5]
  runs.push({label,ms,median,optimal:first.optimal.ppm,sixths:first.baseline.ppm})
  assert.ok(median<1000)
}
const peakMiB=process.resourceUsage().maxRSS/1024
console.log(JSON.stringify({node:process.version,os:platform(),arch:arch(),cpu:cpus()[0].model,peakMiB,runs},null,2))
assert.ok(peakMiB<256)
