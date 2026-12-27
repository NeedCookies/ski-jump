import {neon} from '@neondatabase/serverless'

// Bit positions match the local SQLite store. Only daily, rotating browser
// identifiers are accepted. Never return individual rows to the caller.
const hills=[10,20,30,50,70,90]
let ready
async function initialize(sql){
  // Serialise concurrent first requests across cold function instances.
  await sql.transaction([
    sql`SELECT pg_advisory_xact_lock(730103)`,
    sql`CREATE TABLE IF NOT EXISTS skyjump_players(
      day date NOT NULL, player char(32) NOT NULL, mask smallint NOT NULL,
      hill smallint NOT NULL, seen timestamptz NOT NULL,
      PRIMARY KEY(day,player)
    )`
  ])
}

async function start(sql,{id,k}){
  const mask=1<<hills.indexOf(k)
  await sql`INSERT INTO skyjump_players(day,player,mask,hill,seen)
    VALUES ((now() AT TIME ZONE 'Europe/Moscow')::date,${id},${mask},${k},now())
    ON CONFLICT(day,player) DO UPDATE SET
      mask=skyjump_players.mask | excluded.mask,
      hill=CASE WHEN excluded.seen>=skyjump_players.seen THEN excluded.hill ELSE skyjump_players.hill END,
      seen=greatest(excluded.seen,skyjump_players.seen)`
}

async function summary(sql){
  const rows=await sql`WITH dates AS (
      SELECT (now() AT TIME ZONE 'Europe/Moscow')::date AS today
    ), groups AS (
      SELECT k, 1 << (pos::int-1) AS bit FROM unnest(${hills}::int[]) WITH ORDINALITY AS t(k,pos)
      UNION ALL SELECT 0,0
    )
    SELECT g.k,
      count(*) FILTER (WHERE p.seen>now()-interval '30 seconds' AND (g.k=0 OR p.hill=g.k))::int AS online,
      count(*) FILTER (WHERE p.day=d.today)::int AS today,
      count(*) FILTER (WHERE p.day=d.today-1)::int AS yesterday
    FROM groups g CROSS JOIN dates d
    LEFT JOIN skyjump_players p ON p.day>=d.today-1 AND (g.k=0 OR (g.bit & p.mask)<>0)
    GROUP BY g.k`
  return Object.fromEntries(rows.map(({k,...counts})=>[k||'total',counts]))
}

export default {
  async fetch(request){
    const headers={'Cache-Control':'no-store'}
    const reply=(status,error)=>Response.json({error},{status,headers})
    const write=request.method==='POST'
    if(!write && request.method!=='GET')return reply(405,'method_not_allowed')
    let data
    if(write){
      const origin=request.headers.get('origin')
      if(origin && origin!==new URL(request.url).origin)return reply(403,'invalid_origin')
      if(request.headers.get('content-type')!=='application/json')return reply(415,'expected_json')
      if(Number(request.headers.get('content-length'))>256)return reply(413,'too_large')
      const body=await request.text()
      if(body.length>256)return reply(413,'too_large')
      try{data=JSON.parse(body)}catch{return reply(400,'invalid_json')}
      if(!hills.includes(data?.k) || typeof data.id!=='string' || !/^[a-f0-9]{32}$/.test(data.id))
        return reply(400,'invalid_start')
    }
    if(!process.env.DATABASE_URL)return reply(503,'database_not_connected')
    try{
      const sql=neon(process.env.DATABASE_URL)
      const day=Math.floor((Date.now()+10800000)/86400000)
      if(ready?.day!==day){
        const promise=initialize(sql).then(()=>sql`DELETE FROM skyjump_players
          WHERE day < (now() AT TIME ZONE 'Europe/Moscow')::date-1`)
        ready={day,promise}
      }
      await ready.promise
      if(write){
        await start(sql,data)
        return new Response(null,{status:204,headers})
      }
      return Response.json(await summary(sql),{headers:{
        'Cache-Control':'no-cache','Vercel-CDN-Cache-Control':'public, s-maxage=3'
      }})
    }catch(error){
      ready=undefined
      console.error('SkyJump stats:',error.code || 'database_error')
      return reply(503,'database_error')
    }
  }
}
