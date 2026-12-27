import {hills} from './physics.js'

export const onlineSeconds=30
export const dayKey=ms=>Math.floor((ms+3*3600000)/86400000)

let current
function dailyKey(){
  const day=dayKey(Date.now())
  const key='ski-day-'+location.pathname
  try{
    const saved=JSON.parse(localStorage.getItem(key))
    if(saved?.day===day && /^[a-f0-9]{32}$/.test(saved.id))return saved.id
  }catch{}
  if(current?.day!==day){
    const id=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('')
    current={day,id}
    try{localStorage.setItem(key,JSON.stringify(current))}catch{}
  }
  return current.id
}

const api=()=>location.protocol==='file:'?null:document.querySelector('meta[name="stats-api"]')?.content
export async function countStart(k){
  if(!api())return
  try{
    await fetch(api(),{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',
      headers:{'Content-Type':'application/json'},body:JSON.stringify({id:dailyKey(),k}),
      signal:AbortSignal.timeout(5000)})
  }catch{} // Statistics must never block the game.
}

export function showStats(modal){
  const row=label=>`<tr><th>${label}</th><td>—</td><td>—</td><td>—</td></tr>`
  modal('Статистика игроков',`
    <table id="players">
      <thead><tr><th>Трамплин</th><th>Онлайн</th><th>Сегодня</th><th>Вчера</th></tr></thead>
      <tbody>${row('Всего')}${hills.map(k=>row('К-'+k)).join('')}</tbody>
    </table>
    <p id="stats-status" role="status">Загрузка…</p>
    <p>Онлайн — игроки, стартовавшие за последние ${onlineSeconds} секунд. Дни считаются по Москве. Один браузер учитывается один раз в общем итоге и на каждом выбранном трамплине.</p>`)
  const table=document.getElementById('players')
  const status=document.getElementById('stats-status')
  if(!api()){
    status.textContent='В этой версии игры нет подключения к общему серверу.'
    return
  }
  const dialog=table.closest('dialog')
  const cells=table.querySelectorAll('td')
  async function update(){
    if(!table.isConnected || !dialog.open)return
    if(!document.hidden){
      try{
        const res=await fetch(api(),{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(5000)})
        if(!res.ok)throw Error()
        const data=await res.json()
        const values=['total',...hills].flatMap(k=>['online','today','yesterday'].map(field=>data[k][field]))
        if(!values.every(Number.isSafeInteger))throw Error()
        cells.forEach((c,i)=>c.textContent=values[i].toLocaleString('ru-RU'))
        status.textContent='Обновляется каждые 5 секунд'
      }catch{
        cells.forEach(c=>c.textContent='—')
        status.textContent='Сервер недоступен. Пробуем снова…'
      }
    }
    if(table.isConnected && dialog.open)setTimeout(update,5000)
  }
  update()
}
