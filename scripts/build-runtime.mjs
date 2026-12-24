// Generate the smaller Pages scripts without altering the editable bundle
// consumed by the offline zip, authoring tools and domain tests. No third-party
// decoder or asynchronous request is required to open a word card.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {runInNewContext} from 'node:vm'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'

const read = file => readFileSync(file,'utf8')
const original = read('app/data.js')
const bundle = JSON.parse(original.split('window.FI_DATA = ')[1].trim().replace(/;$/,''))
const {words,...rest} = bundle.pack

// Repeated field names and constant labels dominate the morphology tables.
// Encode object layouts once per chunk. An array starts with a negative tag
// and a record starts with a non-negative layout ID. An unboxed integer
// always points into the repeated string table, including at index zero.
function compress(rows) {
  const strings = new Map(), shapes = new Map()
  function visit(value) {
    if (typeof value === 'string') strings.set(value,1+(strings.get(value)??0))
    else if (value && typeof value === 'object') Object.values(value).forEach(visit)
  }
  visit(rows)
  const pool = [...strings].filter(([s,n])=>n>2 && s.length>1)
    .sort((a,b)=>b[1]-a[1]).map(([s])=>s)
  const codes = new Map(pool.map((s,i)=>[s,i]))
  function encode(v) {
    if (typeof v==='number') return [-2,v]
    if (typeof v==='string') return codes.get(v) ?? v
    if (Array.isArray(v)) return [-1,...v.map(encode)]
    if (!v || typeof v!=='object') return v
    const shape = JSON.stringify(Object.keys(v))
    if (!shapes.has(shape)) shapes.set(shape,shapes.size)
    return [shapes.get(shape),...Object.values(v).map(encode)]
  }
  const records = rows.map(encode)
  return JSON.stringify([pool,[...shapes.keys()].map(s=>JSON.parse(s)),records])
}

// The function is embedded verbatim in the generated classic script. Word
// order is part of the pack contract; never regroup items by level here.
function unpack(parts) {
  return parts.flatMap(([pool,keys,rows])=>{
    function decode(v) {
      if (typeof v==='number') return pool[v]
      if (!Array.isArray(v)) return v
      if (v[0]===-2) return v[1]
      if (v[0]===-1) return v.slice(1).map(decode)
      const obj = {}
      keys[v[0]].forEach((key,i)=>{ obj[key]=decode(v[i+1]) })
      return obj
    }
    return rows.map(decode)
  })
}

const files = new Map()
for (let i=0;i<words.length;i+=175) {
  const part = compress(words.slice(i,i+175))
  files.set('app/vocabulary-'+i+'.js',';(window.FI_PARTS ??= []).push('+part+')\n')
}
files.set('app/catalogue.js',`if (!document.documentElement.dataset.loadError) {
  window.FI_DATA = ${JSON.stringify({...bundle,pack:rest})}
  window.FI_DATA.pack.words = (${unpack.toString()})(window.FI_PARTS)
  delete window.FI_PARTS
}\n`)
// Round-trip through an isolated browser-like global before shipping. This
// catches a missing chunk, a changed field type or a changed group order.
const context = {window:{},document:{documentElement:{dataset:{}}}}
for (const script of files.values()) runInNewContext(script,context)
assert.deepEqual(JSON.parse(JSON.stringify(context.window.FI_DATA)),bundle)
const size = [...files.values()].reduce((n,js)=>n+Buffer.byteLength(js),0)
console.log('Catalogue raw bytes',Buffer.byteLength(original),'→',size,'in',files.size,'scripts')
assert(size<Buffer.byteLength(original))
const html = read('index.html')
const tag = '<script defer src="app/data.js"></script>'
assert(html.includes(tag))
files.set('index.html',html.replace(tag,[...files.keys()].map(s=>tag.replace('app/data.js',s)).join('\n')))
export {files}
if (process.argv[1] === fileURLToPath(import.meta.url) && process.argv[2]) {
  const destination = resolve(process.argv[2])
  assert.notEqual(destination,resolve('.'),'Build into a staging directory')
  mkdirSync(join(destination,'app'),{recursive:true})
  for (const [name,source] of files) writeFileSync(join(destination,name),source)
}
