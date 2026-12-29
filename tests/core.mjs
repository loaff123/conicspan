import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {solve,scale} from '../engine.mjs'
import {verify} from '../cli.mjs'
import {australia,north,islands} from '../examples.mjs'

const rejects=[
  null,[],1,{...australia,unknown:7}, {...australia,south:-90}, {...north,north:81},
  {...north,south:0}, {...north,south:-4}, {...north,south:77.01},
  ...[0,9,2.5,'3',undefined].map(bands=>({...north,bands})),
  ...[null,'GRS 80','constructor','__proto__',['WGS84']].map(ellipsoid=>({...north,ellipsoid})),
  ...[0,null,[1,1],[1,2,3],[-20,20],[-20,-19],[70,50],[50,50.09],['51',60]].map(reference=>({...north,reference})),
  ...[[],{},[41,41,42],[42,41,45],[41,42,78],[40.01,41,42],[40,44,60],['41',44,60],
    Array.from({length:301},(_,i)=>40.1+i/10)].map(seams=>({...north,seams})),
  ...[NaN,'134',-181,180.000001].map(lon=>({...north,lon}))
]
for(const input of rejects) assert.throws(()=>solve(input),RangeError)
const eps=1e-5
let zones=0
function audit(input) {
  const r=solve(input)
  assert.ok(verify(JSON.parse(JSON.stringify(r))))
  const frontier=r.frontier
  assert.equal(frontier.length,input.seams ? Math.min(8,input.seams.length+1) : 8)
  for(const [i,f] of frontier.entries()) {
    assert.ok(f.ppm>0 && f.ppm<f.baselinePpm+eps)
    if(i) assert.ok(f.ppm<frontier[i-1].ppm+eps)
  }
  for(const p of [r.optimal,r.baseline]) {
    assert.equal(p.zones.length,input.bands)
    let left=input.south
    for(const z of p.zones) {
      zones++
      assert.equal(z.south,left)
      assert.ok(left<z.parallels[0] && z.parallels[0]<z.minimum &&
        z.minimum<z.parallels[1] && z.parallels[1]<z.north)
      if(left!==input.south && input.seams) assert.ok(input.seams.includes(left))
      const at=d=>scale(d,z.parallels,input.ellipsoid)
      for(const v of z.parallels) assert.ok(Math.abs(at(v))<eps)
      for(let i=0;i<=100;i++) assert.ok(Math.abs(at(left+(z.north-left)*i/100))<=p.ppm+eps)
      if(p===r.optimal) {
        assert.ok(Math.abs(z.low+z.high)<eps)
        assert.ok(Math.abs(at(left)-at(z.north))<eps)
        if(!input.seams) assert.ok(Math.abs(z.ppm-p.ppm)<eps)
      }
      left=z.north
    }
    assert.equal(left,input.north)
  }
  return r
}
const demo=audit(australia)
assert.ok(demo.frontier[0].ppm<demo.frontier[0].baselinePpm)
assert.equal(demo.reference.ppm,solve({...australia,lon:-180}).reference.ppm)
assert.ok(Math.abs(demo.reference.ppm-32906.26227)<eps)
for(const bands of [1,2,3,4,5,6,7,8]) {
  audit({...islands,bands})
  audit({...north,bands})
}
for(const [south,northEdge] of [[1,80],[79,80],[1.3,2.3],[1,2]]) {
  const r=audit({...north,south,north:northEdge,bands:8,reference:[1,1.1]})
  const s=audit({...australia,south:-northEdge,north:-south,bands:8,ellipsoid:'WGS84',reference:[-1.1,-1]})
  assert.ok(Math.abs(r.optimal.ppm-s.optimal.ppm)<eps)
}
audit({...north,bands:1,seams:[]})
audit({...north,bands:8,seams:Array.from({length:300},(_,i)=>40.1+i/10)})
for(const reference of [[1,10],[79,80]]) {
  const z=audit({...north,reference}).reference
  assert.equal(z.minimum,reference[0]===1?40:78)
}
const split=audit({...north,south:1,north:80,seams:[30,51.1],bands:2})
assert.equal(split.baseline.zones[0].north,30)
assert.equal(split.optimal.zones[0].north,51.1)
const evaluate=zones=>Math.max(...zones.map(({south,north})=>
  solve({...split.input,south,north,seams:null,bands:1}).optimal.ppm))
const ablation={input:split.input,baseline:split.baseline.ppm,
  refitOnly:evaluate(split.baseline.zones),both:split.optimal.ppm}
assert.ok(ablation.both<ablation.refitOnly)
writeFileSync('dist/ablation.json',JSON.stringify(ablation,null,2)+'\n')
assert.ok(!verify(JSON.parse(readFileSync('tests/damaged.json'))))
for(const mutate of [r=>r.reference.ppm++,r=>r.optimal.zones.pop(),r=>r.optimal.zones[0].proj+=' +south',
  r=>r.frontier[0].bands++,r=>r.input.ellipsoid='WGS84']) {
  const copy=structuredClone(demo)
  mutate(copy)
  assert.ok(!verify(copy))
}
console.log(rejects.length,'invalid inputs,',zones,'zones, 6 corruptions rejected, ablation',ablation)
// One ulp in a frontier estimate is harmless. An extra field or a changed
// definition must fail even if the JSON otherwise has the expected shape.
const drift=structuredClone(demo)
drift.frontier[7].ppm+=1e-11
assert.ok(verify(drift))
drift.frontier[7].ppm+=0.001
assert.ok(!verify(drift))
assert.ok(!verify({...demo,other:true}))
const tie=solve({...north,south:1,north:80,bands:2,seams:[12,69]})
assert.equal(tie.baseline.zones[0].north,69)
