// Absolute local linear scale error in parts per million, relative to the ellipsoid.
const rad = Math.PI / 180
const ecc = {}
for (const [name, inverse] of [['GRS80',298.257222101],['WGS84',298.257223563]]) {
  const f = 1 / inverse
  ecc[name] = Math.sqrt(f * (2-f))
}
function requireThat(ok, message) {
  if (!ok) throw new RangeError(message)
}
function latitude(x) {
  return Number.isFinite(x) && Math.abs(x)>=1 && Math.abs(x)<=80
}
function separated(a,b) {
  // The decimal gap 0.1 can round down on subtraction.
  return b-a >= 0.1-2e-14
}
function checkPair(p) {
  requireThat(Array.isArray(p) && p.length===2 && latitude(p[0]) && latitude(p[1]) &&
    p[0]*p[1]>0 && separated(p[0],p[1]), 'Expected two ordered parallels in one hemisphere, at least 0.1° apart.')
}
function validate(input) {
  requireThat(input && typeof input==='object' && Object.keys(input).sort().join(',')===
    'bands,ellipsoid,lon,north,reference,seams,south','Expected exactly seven design fields.')
  const {south,north,lon,bands,ellipsoid,reference,seams}=input
  requireThat(latitude(south) && latitude(north) && south*north>0 && north-south>=1-2e-14,
    'Use a single hemisphere from 1° to 80° absolute latitude, spanning at least 1°.')
  requireThat(Number.isFinite(lon) && Math.abs(lon)<=180, 'Longitude must be between −180° and 180°.')
  requireThat(typeof ellipsoid==='string' && Object.hasOwn(ecc,ellipsoid),'Use WGS84 or GRS80.')
  checkPair(reference)
  requireThat(reference[0]*north>0,'Reference must be in the design hemisphere.')
  requireThat(Number.isInteger(bands) && bands>=1 && bands<=8,'Use 1 to 8 bands.')
  if (seams!==null) {
    requireThat(Array.isArray(seams) && seams.length<=300 && seams.length>=bands-1,
      'Supply enough cuts for the bands, up to 300, or choose free cuts.')
    let prev=south
    for(const s of [...seams,north]) {
      requireThat(Number.isFinite(s) && separated(prev,s),'Order cuts inside the envelope, with gaps of at least 0.1°.')
      prev=s
    }
  }
}

// x = ellipsoidal isometric latitude. y = -log(m). dy/dx = sin(phi).
function point(deg,e) {
  const s=Math.sin(deg*rad)
  return {deg,x:Math.atanh(s)-e*Math.atanh(e*s),
    y:0.5*(Math.log1p(-e*e*s*s)-Math.log1p(-s*s))}
}
function line(a,b) {
  return (b.y-a.y)/(b.x-a.x)
}
function residual(z,a,n) {
  return (z.y-a.y)-n*(z.x-a.x)
}
function ppm(logScale) {
  return 1e6*Math.expm1(logScale)
}
// Evaluation primitive also accepts the closer parallels of narrow output bands.
export function scale(latitudeDeg,parallels,ellipsoid) {
  const e=ecc[ellipsoid]
  const [a,b]=parallels.map(p=>point(p,e))
  return ppm(residual(point(latitudeDeg,e),a,line(a,b)))
}

// Lift the secant residual until the two edge errors equal minus the interior error.
function fit(a,b,e) {
  const n=line(a,b)
  const mid=point(Math.asin(n)/rad,e)
  const error=Math.tanh(-residual(mid,a,n)/2)
  return {n,mid,error}
}
function cost(a,b,e) {
  return fit(a,b,e).error*1e6
}
export function definition(input,{south,north,parallels}) {
  // Never emit exponential notation. Distinct false origins belong to distinct grids.
  return '+proj=lcc +lat_1='+parallels[0].toFixed(12)+' +lat_2='+parallels[1].toFixed(12)+
    ' +lat_0='+((south+north)/2).toFixed(12)+' +lon_0='+input.lon.toFixed(12)+
    ' +ellps='+input.ellipsoid+' +units=m +no_defs +type=crs'
}
function describe(a,b,input,parallels) {
  const e=ecc[input.ellipsoid]
  const [p,q]=parallels.map(d=>point(d,e))
  const n=line(p,q)
  const minimum=Math.max(a.deg,Math.min(b.deg,Math.asin(n)/rad))
  const low=ppm(residual(point(minimum,e),p,n))
  const high=ppm(Math.max(residual(a,p,n),residual(b,p,n)))
  const proj=definition(input,{south:a.deg,north:b.deg,parallels})
  return {south:a.deg,north:b.deg,parallels,minimum,low,high,ppm:Math.max(Math.abs(low),Math.abs(high)),proj}
}
function optimise(a,b,input) {
  const e=ecc[input.ellipsoid]
  const {n,mid,error}=fit(a,b,e)
  const lift=Math.log1p(error)
  function root(edge) {
    let out=edge.deg, inside=mid.deg
    for(let step=0;step<50;step++) {
      const m=(out+inside)/2
      if(residual(point(m,e),a,n)+lift>0) out=m
      else inside=m
    }
    return (out+inside)/2
  }
  return describe(a,b,input,[root(a),root(b)])
}
function sixths(a,b,input) {
  const inset=(b.deg-a.deg)/6
  return describe(a,b,input,[a.deg+inset,b.deg-inset])
}
function plan(points,input,method) {
  const zones=points.slice(1).map((b,i)=>method(points[i],b,input))
  return {ppm:Math.max(...zones.map(z=>z.ppm)),zones}
}

// A longer interval cannot have a lower optimal cost. At a trial budget,
// jumping as far as possible at each step therefore dominates every other prefix.
function freePoints(a,b,k,e) {
  if(k===1) return [a,b]
  function walk(limit) {
    const points=[a]
    let left=a
    for(let i=1;i<k;i++) {
      if(cost(left,b,e)<=limit) return null  // already feasible with fewer zones
      let lo=left,hi=b
      for(let j=0;j<43;j++) {
        const m=point((lo.deg+hi.deg)/2,e)
        if(cost(left,m,e)<=limit) lo=m
        else hi=m
      }
      points.push(lo)
      left=lo
    }
    return {points:[...points,b],tail:cost(left,b,e)}
  }
  let lo=0,hi=cost(a,b,e),lastInfeasible
  for(let step=0;step<44;step++) {
    const m=(lo+hi)/2, trial=walk(m)
    if(!trial || trial.tail<=m) hi=m
    else {
      lo=m
      lastInfeasible=trial.points
    }
  }
  // Retain a nonempty tail. The returned plan is evaluated afresh from its roots.
  return lastInfeasible
}

function discrete(points,e,input) {
  const size=points.length, end=size-1
  const costs=new Float64Array(size*size)
  for(let i=0;i<end;i++) for(let j=i+1;j<size;j++)
    costs[i*size+j]=cost(points[i],points[j],e)
  const sixthCost=new Float64Array(size*size)
  function sixthError(i,j) {
    return sixthCost[i*size+j] ||= sixths(points[i],points[j],input).ppm
  }
  // Each row tracks exact band count. The baseline minimises width variance
  // at fixed count. Resolve near ties in favour of the stronger baseline.
  // Compute secondary costs lazily on ties and once per winning prefix.
  function paths(useScale) {
    const paths=[], parents=[]
    let previous=new Float64Array(size).fill(Infinity)
    let priorPeak=new Float64Array(size)
    previous[0]=0
    for(let k=1;k<=Math.min(8,end);k++) {
      const row=new Float64Array(size).fill(Infinity)
      parents[k]=new Uint16Array(size)
      for(let j=k;j<=end;j++) for(let i=k-1;i<j;i++) {
        const value=useScale ? Math.max(previous[i],costs[i*size+j]) :
          previous[i]+(points[j].deg-points[i].deg)**2
        if(!Number.isFinite(value)) continue
        let take=value<row[j]
        if(!useScale && Math.abs(value-row[j])<=1e-10) {
          const old=parents[k][j]
          take=Math.max(priorPeak[i],sixthError(i,j))<Math.max(priorPeak[old],sixthError(old,j))
        }
        if(take) {
          row[j]=value
          parents[k][j]=i
        }
      }
      if(!useScale) {
        const peak=new Float64Array(size)
        for(let j=k;j<=end;j++) {
          const i=parents[k][j]
          peak[j]=Math.max(priorPeak[i],sixthError(i,j))
        }
        priorPeak=peak
      }
      const path=[points[end]]
      for(let t=k,j=end;t>0;t--) {
        j=parents[t][j]
        path.unshift(points[j])
      }
      paths.push(path)
      previous=row
    }
    return paths
  }
  return [paths(true),paths(false)]
}
export function solve(input) {
  validate(input)
  const {south,north,ellipsoid,bands,seams,reference}=input
  const e=ecc[ellipsoid],a=point(south,e),b=point(north,e)
  const paths=seams===null ? null : discrete([a,...seams.map(v=>point(v,e)),b],e,input)
  const result={input:structuredClone(input),reference:describe(a,b,input,reference.slice()),frontier:[]}
  for(let k=1;k<=(paths ? paths[0].length : 8);k++) {
    const best=paths ? paths[0][k-1] : freePoints(a,b,k,e)
    const even=paths ? paths[1][k-1] : [a,...Array.from({length:k-1},(_,i)=>
      point(south+(north-south)*(i+1)/k,e)),b]
    const optimal=plan(best,input,optimise),baseline=plan(even,input,sixths)
    result.frontier.push({bands:k,ppm:optimal.ppm,baselinePpm:baseline.ppm})
    if(k===bands) Object.assign(result,{optimal,baseline})
  }
  return result
}
