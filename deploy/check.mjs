// Local-only verification. Route the Neon driver HTTP payloads into PostgreSQL in memory.
import {neonConfig} from '@neondatabase/serverless'
import {PGlite} from '@electric-sql/pglite'
import endpoint from './api/stats.js'
import assert from 'node:assert/strict'
const db=new PGlite()
delete process.env.DATABASE_URL
const url='https://game.example/api/stats'
const get=async()=>await (await endpoint.fetch(new Request(url))).json()
assert.deepEqual(await get(),{error:'database_not_connected'})
process.env.DATABASE_URL='postgresql://test:test@local.example/test'
const execute=async(client,{query,params})=>{
  const result=await client.query(query,params,{rowMode:'array'})
  return {...result,rows:result.rows.map(row=>row.map(v=>v==null?null:String(v))),rowCount:result.rows.length}
}
neonConfig.fetchFunction=async(url,{body})=>{
  const payload=JSON.parse(body)
  try{
    if(payload.queries){
      const results=await db.transaction(async tx=>{
        const out=[]
        for(const q of payload.queries) out.push(await execute(tx,q))
        return out
      })
      return Response.json({results})
    }
    return Response.json(await execute(db,payload))
  }catch(e){console.log(e.message,payload);throw e}
}
const post=async(k,id='a',origin='https://game.example')=>endpoint.fetch(new Request(url,{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({k,id:id.repeat(32)})}))
assert.equal((await post(13)).status,400)
assert.equal((await post(10,'a','https://other.example')).status,403)
assert.deepEqual((await get()).total,{online:0,today:0,yesterday:0})
for(const k of [10,10,90])assert.equal((await post(k)).status,204)
assert.equal((await post(10,'b')).status,204)
const data=await get()
assert.equal(Object.keys(data).length,7)
assert.deepEqual(data.total,{online:2,today:2,yesterday:0})
assert.deepEqual(data[10],{online:1,today:2,yesterday:0})
assert.deepEqual(data[90],{online:1,today:1,yesterday:0})
await db.exec("update skyjump_players set day=day-1,seen=seen-interval '31 seconds'")
assert.deepEqual((await get()).total,{online:0,today:0,yesterday:2})
await db.close()
