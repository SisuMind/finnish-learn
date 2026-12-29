// CHANGELOG.md is the release source. Keep the latest entry in the local
// HTML too, so file://, the offline cache and Pages need no startup request.
import {readFileSync, writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'

export function parseReleases(markdown) {
  const entries = markdown.trim().split(/^## /m).slice(1)
  assert(entries.length, 'Missing release heading')
  let previous
  return entries.map(entry => {
    const [heading, ...lines] = entry.split('\n')
    const match = /^v((?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)) · (\d{4}-\d\d-\d\d)$/.exec(heading)
    assert(match, 'Expected vMAJOR.MINOR.PATCH · YYYY-MM-DD')
    const [,version,date] = match
    assert.equal(new Date(date).toISOString().slice(0,10),date)
    const parts = version.split('.').map(Number)
    assert(parts.every(Number.isSafeInteger))
    if (previous) {
      const diff = parts.findIndex((n,i)=>n!==previous.parts[i])
      assert(diff>=0 && parts[diff]<previous.parts[diff] && date<=previous.date,'Releases must be newest first')
    }
    previous = {parts,date}
    const sections = lines.join('\n').trim().split(/^### /m)
    assert.equal(sections.length,3,'Each release needs Chinese and English notes')
    function bullets(section,language) {
      const [title,...rows] = section.trim().split('\n').filter(Boolean)
      assert(title===language && rows.length && rows.every(row=>/^- \S/.test(row)),heading+' needs '+language+' bullets')
      return rows.map(row=>row.slice(2))
    }
    return {version,date,zh:bullets(sections[1],'中文'),en:bullets(sections[2],'English')}
  })
}
export const current = parseReleases(readFileSync('CHANGELOG.md','utf8'))[0]

// Escape '<' even in inert JSON to prevent a note from ending its script tag.
export function stampHtml(html,release) {
  const marker = /<script id="app-release" type="application\/json">.*?<\/script>/
  assert(marker.test(html),'Missing release metadata slot')
  const json = JSON.stringify(release).replaceAll('<','\\u003c')
  return html.replace(marker,()=>`<script id="app-release" type="application/json">${json}</script>`)
}
export function stampWorker(source,release) {
  assert(source.includes('/* RELEASE_METADATA */ null'))
  return source.replace('BUILD_REVISION',release.revision)
    .replace('/* RELEASE_METADATA */ null',()=>JSON.stringify(release))
}

if (process.argv[1]===fileURLToPath(import.meta.url)) {
  const html = readFileSync('index.html','utf8')
  const next = stampHtml(html,current)
  if (process.argv.includes('--write')) writeFileSync('index.html',next)
  else assert(html===next,'Run node scripts/release.mjs --write after editing CHANGELOG.md')
  console.log('Finnish Learn v'+current.version, current.date)
}
