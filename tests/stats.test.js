import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {statsServer} from '../scripts/stats-server.mjs'

test('В статистике видны только общие счётчики за два московских дня и последний трамплин онлайн',async t=>{
  let now=Date.parse('2026-12-27T23:59:25+03:00')
  const origin='https://example.github.io'
  const server=statsServer({clock:()=>now,origin})
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>server.close())
  const url='http://127.0.0.1:'+server.address().port+'/stats'
  const get=async()=>await (await fetch(url)).json()
  const send=async(k,token='a',site=origin)=>fetch(url,{
    method:'POST',headers:{origin:site,'content-type':'application/json'},
    body:JSON.stringify({k,id:token.repeat(32)})
  })
  assert.equal((await send(15)).status,400)
  assert.equal((await send(10,'z')).status,400)
  assert.equal((await send(10,'a','https://other.example')).status,403)
  const start=await send(10)
  assert.equal(start.status,204)
  assert.equal(start.headers.get('access-control-allow-origin'),origin)
  await send(10)
  await send(90)
  await send(10,'b')
  let data=await get()
  assert.deepEqual(data.total,{online:2,today:2,yesterday:0})
  assert.deepEqual(data[10],{online:1,today:2,yesterday:0})
  assert.deepEqual(data[90],{online:1,today:1,yesterday:0})
  assert.ok(!JSON.stringify(data).includes('a'.repeat(32)))
  now+=31000
  assert.deepEqual((await get()).total,{online:0,today:2,yesterday:0})
  now+=5000
  await send(50,'c')
  data=await get()
  assert.deepEqual(data.total,{online:1,today:1,yesterday:2})
  assert.deepEqual(data[10],{online:0,today:0,yesterday:2})
})
