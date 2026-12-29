import {readFileSync} from 'node:fs'
import {isDeepStrictEqual} from 'node:util'
import {solve,definition} from './engine.mjs'
import {australia} from './examples.mjs'

// Different JS engines round elementary functions differently. Compare the
// numerical solution within tight tolerances and reconstruct every PROJ string
// exactly from the reported latitudes and original input.
export function verify(report) {
  const expected=solve(report.input)
  function match(actual,ref,key) {
    if(typeof ref==='number') {
      const tol=['low','high','ppm','baselinePpm'].includes(key) ? 1e-5 : key==='bands' ? 0 : 1e-8
      return typeof actual==='number' && Math.abs(actual-ref)<=tol
    }
    if(!ref || typeof ref!=='object') return actual===ref
    if(!actual || typeof actual!=='object' || Array.isArray(actual)!==Array.isArray(ref) ||
      !isDeepStrictEqual(Object.keys(actual).sort(),Object.keys(ref).sort())) return false
    return Object.keys(ref).every(k=>k==='proj' ?
      actual.proj===definition(report.input,actual) : match(actual[k],ref[k],k))
  }
  return match(report,expected)
}
if(import.meta.main) {
  try {
    const [arg,file,...extra]=process.argv.slice(2)
    const read=path=>JSON.parse(readFileSync(path,'utf8'))
    if(extra.length || (file && arg!=='--verify') || (arg==='--verify' && !file))
      throw Error('Usage: node cli.mjs [input.json | --batch | --verify report.json]')
    if(arg==='--verify') {
      if(!verify(read(file))) throw Error('Report differs from replay')
      console.log('Verified')
    } else if(arg==='--batch') console.log(JSON.stringify(read(0).map(solve)))
    else console.log(JSON.stringify(solve(arg?read(arg):australia),null,2))
  } catch(error) {
    console.error(error.message)
    process.exitCode=1
  }
}
