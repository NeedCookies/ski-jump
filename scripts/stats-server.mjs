import {createServer} from 'node:http'
import {DatabaseSync} from 'node:sqlite'
import {mkdirSync,readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {dayKey,onlineSeconds} from '../src/stats.js'
import {hills} from '../src/physics.js'

const dayMs=86400000
export function statsServer({file=':memory:',html='',origin,clock=Date.now}={}){
  const db=new DatabaseSync(file)
  db.exec(`CREATE TABLE IF NOT EXISTS players(
    day INTEGER, id TEXT, mask INTEGER, hill INTEGER, seen INTEGER,
    PRIMARY KEY(day,id)) WITHOUT ROWID`)
  const prune=db.prepare('DELETE FROM players WHERE day < ?')
  const record=db.prepare(`INSERT INTO players VALUES(?,?,?,?,?)
    ON CONFLICT(day,id) DO UPDATE SET mask=mask|excluded.mask,
    hill=excluded.hill,seen=excluded.seen`)
  const daily=db.prepare(`SELECT count(*) AS total,
    ${hills.map((k,i)=>'count(CASE WHEN mask & '+(1<<i)+' THEN 1 END) AS k'+k).join(',')}
    FROM players WHERE day=?`)
  const recent=db.prepare('SELECT hill,count(*) AS n FROM players WHERE seen>? GROUP BY hill')
  function summary(now){
    const today=daily.get(dayKey(now)),yesterday=daily.get(dayKey(now-dayMs))
    const result={total:{online:0,today:today.total,yesterday:yesterday.total}}
    for(const k of hills)result[k]={online:0,today:today['k'+k],yesterday:yesterday['k'+k]}
    for(const {hill,n} of recent.all(now-onlineSeconds*1000)){
      result[hill].online=n
      result.total.online+=n
    }
    return result
  }
  function clean(){prune.run(dayKey(clock())-1)}
  clean()
  const timer=setInterval(clean,60000).unref()
  const server=createServer(async(req,res)=>{
    const reply=(status,data='')=>{res.writeHead(status);res.end(data)}
    res.setHeader('Cache-Control','no-store')
    if(req.url==='/' && req.method==='GET'){
      res.setHeader('Content-Type','text/html; charset=utf-8')
      return reply(200,html)
    }
    if(req.url!=='/stats')return reply(404)
    const source=req.headers.origin
    if(source && source===origin){
      res.setHeader('Access-Control-Allow-Origin',origin)
      res.setHeader('Access-Control-Allow-Methods','GET, POST, OPTIONS')
      res.setHeader('Access-Control-Allow-Headers','Content-Type')
    }else if(source && source!=='http://'+req.headers.host && source!=='https://'+req.headers.host){
      return reply(403)
    }
    if(req.method==='OPTIONS')return reply(204)
    try{
      if(req.method==='GET'){
        res.setHeader('Content-Type','application/json')
        return reply(200,JSON.stringify(summary(clock())))
      }
      if(req.method!=='POST')return reply(405)
      if(req.headers['content-type']!=='application/json')return reply(415)
      let body=''
      for await(const part of req){
        body+=part
        if(body.length>256)return reply(413)
      }
      let data
      try{data=JSON.parse(body)}catch{return reply(400)}
      const index=hills.indexOf(data?.k)
      if(index<0 || typeof data.id!=='string' || !/^[a-f0-9]{32}$/.test(data.id))return reply(400)
      const now=clock()
      record.run(dayKey(now),data.id,1<<index,data.k,now)
      reply(204)
    }catch{reply(500)}
  })
  server.on('close',()=>{clearInterval(timer);db.close()})
  return server
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const host=process.env.HOST || '127.0.0.1',port=Number(process.env.PORT || 8787)
  const html=readFileSync('dist/SkiJump.html','utf8').replace('<head>','<head><meta name="stats-api" content="/stats">')
  mkdirSync('.stats',{recursive:true})
  const server=statsServer({file:'.stats/players.sqlite',html,origin:process.env.GAME_ORIGIN})
  server.listen(port,host,()=>console.log('Игра со статистикой доступна по адресу http://'+host+':'+port))
}
