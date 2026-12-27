import test from 'node:test'
import assert from 'node:assert/strict'
import {gameStats} from '../src/analytics.js'
import {hills} from '../src/physics.js'

const id='G-TEST123456'
function browser(){
  const scripts=[]
  return {location:new URL('https://example.org/ski/?test=1'),scripts,
    document:{createElement:()=>({}),head:{append:s=>scripts.push(s)}}}
}

test('Счётчик не загружается офлайн, без кода и без согласия',()=>{
  const win=browser()
  assert.equal(gameStats(undefined,win),null)
  assert.equal(gameStats(id,{location:new URL('file:///index.html')}),null)
  const stats=gameStats(id,win)
  const jump={h:{k:10}}
  stats.consent(false)
  stats.start(jump)
  stats.finish(jump)
  assert.equal(win.scripts.length,0)
  assert.equal(win.dataLayer,undefined)
})

test('Один старт и одно приземление на попытку, повторы и отзыв согласия не добавляют событий',()=>{
  const win=browser(),stats=gameStats(id,win)
  stats.consent(true)
  assert.equal(win.scripts.length,0)
  const expected=[]
  for(const k of hills){
    const j={h:{k},distance:k+.5}
    stats.start(j)
    stats.start(j)
    stats.finish({...j})
    stats.finish(j)
    stats.finish(j)
    expected.push('jump_start','start_k'+k,'jump_finish','finish_k'+k)
  }
  assert.equal(win.scripts.length,1)
  assert.equal(win.dataLayer[1][2].page_location,'https://example.org/ski/')
  assert.deepEqual(win.dataLayer.slice(2).map(args=>args[1]),expected)
  const j={h:{k:90}}
  stats.start(j)
  const count=win.dataLayer.length
  stats.consent(false)
  stats.finish(j)
  stats.start(j)
  assert.equal(win['ga-disable-'+id],true)
  assert.equal(win.dataLayer.length,count)
})
