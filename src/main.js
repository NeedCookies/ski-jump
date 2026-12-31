import {inject, pageview} from '@vercel/analytics'
import {countStart,showStats} from './stats.js'
import jumperUrl from '../models/jumper.glb?url&inline'
import {tagilHills} from './tagilProfile.js'
import {Hill, Jump, step, hills, clamp, difficulty} from './physics.js'
import {Replay} from './replay.js'
import {icon} from './icons.js'
import {audioOn, windSound, beep, snowContact} from './audio.js'

const analytics = location.hostname === 'ski-jump.vercel.app'
if (analytics) {
  inject({disableAutoTrack:true})
  pageview({path:'/'})
}

const $ = id => document.getElementById(id)
const settings = {sound:true, sensitivity:100, camera:0, windMode:"auto", spread:1, selected:10, city:'almet', choices:{}, gates:{}, records:{}}
const cameraNames = ['Со спины','Сбоку','От первого лица','У стола','Спереди','Вокруг спортсмена','Слева у стола','Общий план','С судейской']
const orbitMode=5
const maxOrbitDistance=22
const orbit={yaw:.5,elevation:.22,distance:4.1}
try {
  const saved=JSON.parse(localStorage.getItem('ski-jump-1'))
  for (const key of Object.keys(settings)) if (saved?.[key] != null) settings[key]=saved[key]
} catch {}
function save() {
  try { localStorage.setItem('ski-jump-1',JSON.stringify(settings)) } catch {}
}
const decimal = x => x.toFixed(1).replace('.',',')
let overview=false
const touchScreen=navigator.maxTouchPoints>0
let adjusting=false
let contacts=[]
let jump, view, last, accumulator, timer, busy = false
// Store fixed-step poses, including the actual mouse corrections. A replay
// reads snapshots without running a second scoring or physics pass.
let historyFrames=[], replay=null
let wind=settings.windMode==='auto'?1.2:Number(settings.windMode)
function windName(value) {
  return value===0?'Штиль':(value>0?'Встречный ':'Попутный ')+decimal(Math.abs(value))+' м/с'
}
const factorText=n=>n.toFixed(3).replace('.',',')
function showDifficulty(h,value){
  const {bar,air,total}=difficulty(h,value)
  const term=n=>(n<0?' − ':' + ')+factorText(Math.abs(n))
  $('factor').textContent=factorText(total)
  $('calculation').textContent='1'+term(bar)+term(air)+' = '+factorText(total)
}
let currentTip=null
function showTip(button=null){
  if(currentTip){
    $(currentTip.getAttribute('aria-describedby')).hidden=true
    currentTip.setAttribute('aria-expanded','false')
  }
  currentTip=button
  if(button){
    $(button.getAttribute('aria-describedby')).hidden=false
    button.setAttribute('aria-expanded','true')
  }
}
function controlMode(touch){
  $('mouseTips').hidden=touch
  $('touchTips').hidden=!touch
}
controlMode(touchScreen)
for(const button of document.querySelectorAll('.infoButton')){
  button.onpointerenter=e=>{
    controlMode(e.pointerType==='touch')
    if(e.pointerType==='mouse')showTip(button)
  }
  button.onpointerleave=e=>{if(e.pointerType==='mouse' && currentTip===button)showTip()}
  button.onclick=e=>{
    showTip(e.pointerType==='mouse'||currentTip!==button?button:null)
    if(!currentTip)button.blur()
  }
  button.onblur=()=>{if(currentTip===button)showTip()}
}
document.addEventListener('pointerdown',e=>{
  if(e.pointerType==='touch' && e.target===$('scene'))return
  if(currentTip && e.target!==currentTip)showTip()
})
function updateWind() {
  for(const label of document.querySelectorAll('.wind')) {
    label.textContent=windName(wind)
    label.title=windName(wind)
  }
}
function nextWind(){
  wind=settings.windMode==='auto'?Math.round((Math.random()*4-1.6)*10)/10:Number(settings.windMode)
  updateWind()
}
const keys = new Set()
const dialog = $('dialog')
const soundButton = document.querySelector('[data-do=sound]')
const fullButton = document.querySelector('.full')
for(const el of document.querySelectorAll('[data-icon]')) {
  el.innerHTML = icon(el.dataset.icon)
  if (el.title) el.setAttribute('aria-label', el.title)
}
function updateSound() {
  soundButton.innerHTML = icon(settings.sound ? 'sound' : 'mute')
  soundButton.title = settings.sound ? 'Выключить звук' : 'Включить звук'
  soundButton.setAttribute('aria-label',soundButton.title)
  if (settings.sound) { audioOn(); beep(660) }
  else windSound(0)
}
if (!settings.sound) soundButton.innerHTML = icon('mute')
if (!document.fullscreenEnabled) fullButton.hidden = true
document.addEventListener('fullscreenchange', () => {
  fullButton.innerHTML = icon(document.fullscreenElement ? 'exit':'full')
  fullButton.title = document.fullscreenElement ? 'Выйти из полного экрана' : 'Полный экран'
  fullButton.setAttribute('aria-label',fullButton.title)
})
const cities=[
  {id:'almet',name:'Альметьевск',region:'Республика Татарстан',hills},
  {name:'Лениногорск'},
  {name:'Казань'},
  {id:'tagil',name:'Нижний Тагил',region:'Гора Долгая · СК «Аист»',hills:tagilHills}
]
let venue
// Keep the original numeric keys for existing Tagil selections.
const gateKey=(city,k)=>city==='tagil'?k:'almet-'+k
const hillKey=(city,k)=>city==='tagil'?'tagil-'+k:k
$('cities').innerHTML=cities.map(city=>city.hills?
  `<button data-city="${city.id}">${city.name}</button>`:
  `<button disabled title="Пока недоступно">${icon('lock')}${city.name}</button>`).join('')

// Sample the playable slope, exaggerating the table edge at icon size.
function profile(h){
  const {k}=h
  const start=h.inrun(-h.length), bottom=h.ground(h.bottomX)
  const scale=(18+26*Math.sqrt(k/(h.tagil?120:90)))/(start-bottom)
  const y=height=>(51-(height-bottom)*scale).toFixed(2)
  const points=Array.from({length:61},(_,i)=>{
    const x=i<20?h.length*(i/20-1):h.bottomX*(i-20)/40
    return [i*2,y(i<20?h.inrun(x)+4/scale:h.ground(x))]
  })
  const path='M'+points.slice(0,20).join(' ')+' H40 V'+points[20][1]+' L'+points.slice(21).join(' ')
  return `<svg class="profile" preserveAspectRatio="none" viewBox="0 0 120 52" aria-hidden="true">
    <path d="${path} V52 H0Z" fill="currentColor" opacity=".12"/>
    <path d="${path}" fill="none" stroke="currentColor" stroke-width="1.6"/>
  </svg>`
}
function chooseCity(id,k){
  venue=cities.find(city=>city.id && city.id===id)??cities[0]
  settings.city=venue.id
  $('menu').dataset.city=venue.id
  $('city').textContent=venue.name
  $('region').textContent=venue.region
  for(const tab of $('cities').querySelectorAll('[data-city]')){
    tab.setAttribute('aria-pressed',String(tab.dataset.city===venue.id))
  }
  $('cards').innerHTML=venue.hills.map(size=>{
    const hill=new Hill(size,venue.id)
    return `<button class="card" data-k="${size}" title="${hill.retro?'Реконструкция недостроенного трамплина':venue.name} К-${size}">
      <b>К-${size}</b>${hill.retro?'<span class="tag">Ретро</span>':''}
      ${profile(hill)}${hill.retro?'':`<span class="check">${icon('check')}</span>`}
    </button>`
  }).join('')
  const choice=k??settings.choices[venue.id]
  select(venue.hills.includes(choice)?choice:venue.hills[0])
}
function select(k) {
  settings.selected = k
  settings.choices[venue.id]=k
  const best=settings.records[hillKey(venue.id,k)]
  $('best').textContent='Личный рекорд на К-'+k+' · '+(best?decimal(best.distance)+' м':'—')
  for (const card of $('cards').children) card.setAttribute('aria-pressed', Number(card.dataset.k)===k)
  updateWind()
  save()
}
function changeGate(number){
  if(jump?.phase!=='ready' || replay || busy)return
  const {h}=jump
  if(number<1 || number>h.gates || number===h.gate)return
  settings.gates[gateKey(h.city,h.k)]=number
  save()
  play()
}
$('startGate').onchange=e=>changeGate(Number(e.target.value))
chooseCity(settings.city,settings.selected)

function modal(title,html,close='close') {
  keys.clear()
  windSound(0)
  dialog.innerHTML = `<header><h2><i></i>${title}</h2><button class="round" data-do="${close}" aria-label="Закрыть">${icon('close')}</button></header>${html}`
  if (!dialog.open) dialog.showModal()
  dialog.scrollTop = 0
}
const button = (action,text,main=false)=>`<button data-do="${action}" class="${main?'primary':'secondary'}">${text}</button>`
const row = (a,b) => `<div class="row">${a}<b>${b}</b></div>`
function help() {
  modal('Управление',`
    <p><b>На телефоне.</b> Коснитесь экрана для старта. В зелёной зоне нажмите ещё раз и держите палец. Ведите вверх или вниз для наклона корпуса, в стороны для поправки крена. Для телемарка добавьте второй палец. Для посадки на обе ноги коснитесь экрана тремя пальцами.</p>
    <p><b>Ракурс.</b> Перед стартом нажмите «Ракурс». Поворачивайте камеру одним пальцем, двумя меняйте расстояние. Нажмите «Готово», затем коснитесь склона для старта.</p>
    <p><b>1. Старт.</b> На старте нажмите левую кнопку мыши или пробел. Дождитесь зелёного участка шкалы.</p>
    <p><b>2. Толчок.</b> Нажмите левую и правую кнопки одновременно и отпустите. Каждая отвечает за одну ногу. На разгибание уходит до 0,2 секунды. Чем раньше нажмёте в зелёной зоне, тем дальше от края оторвутся лыжи. С клавиатуры используйте A и D.</p>
    <p><b>3. Полёт.</b> Плавно тяните мышь на себя, чтобы удерживать корпус ближе к лыжам. Если наклонились слишком сильно, подайте мышь вперёд. Удерживайте отметку в зелёной зоне. Движениями в стороны выравнивайте крен. Также работают стрелки.</p>
    <p><b>4. Посадка.</b> Перед касанием снега нажмите ЛКМ или ПКМ для телемарка с левой или правой ногой впереди. Обе кнопки вместе или пробел — посадка на две лыжи. Без нажатия прыгун упадёт вперёд. При потере равновесия прыжок не идёт в рекорды.</p>
    <p><b>5. Следующий прыжок.</b> На выкате щёлкните по экрану или нажмите пробел, чтобы сразу вернуться на старт. Рекорд сохранится. С начала торможения справа можно выбрать повтор или вернуться в меню.</p>
    <p>В настройках можно выбрать ширину V и ветер. Встречный ветер помогает поднять лыжи ближе к корпусу. При попутном они опускаются.</p>
    <p><b>Лавка.</b> До старта нажмите Ctrl + ↑ для перехода выше или Ctrl + ↓ для перехода ниже. На телефоне коснитесь номера лавки вверху слева. Лавки нумеруются снизу вверх. Чем выше старт, тем больше скорость и жёстче может быть приземление.</p>
    <p><b>Камера.</b> F1 меняет ракурс. После вращения вокруг спортсмена идут вид слева у стола, общий план и вид с судейской. Для вращения зажмите колёсико или Shift и левую кнопку мыши. Прокрутка меняет расстояние. На старте в режиме «Вокруг спортсмена» и в повторе можно просто перетаскивать мышью или пальцем.</p>
    <p><b>Обзор комплекса.</b> Нажмите V перед стартом. В Нижнем Тагиле и на ретротрамплинах Альметьевска вращайте вид левой кнопкой мыши и меняйте масштаб колёсиком. Кнопка вверху переключает общий вид и вид эстакады.</p>
    <p><b>Повтор.</b> Пробел ставит повтор на паузу и продолжает его. На последнем кадре пробел запускает повтор сначала. Ползунками внизу можно выбрать момент прыжка и скорость от 0,2× до 2×. Esc возвращает к результату.</p>
    <p><b>Свободная камера.</b> До старта или в повторе нажмите F2. Для поворота тяните мышь с зажатой ЛКМ. WASD — полёт, E и Q — вверх и вниз, Shift — ускорение, колесо — скорость камеры, Shift + колесо — угол обзора. На клавишах 1–5 доступны старт, середина разгона, стол, вид снизу и верхняя площадка. F2 возвращает к прыгуну. Камера работает и на паузе повтора.</p>
    <p><b>Панорама учебного комплекса.</b> В свободной камере нажмите 6 для вида налево со своего старта, 7 для вида на Майдан со склона, 8 для вида сверху. Клавиши 9 и 0 переносят на К-50, откуда можно посмотреть назад и влево или разглядеть город вблизи.</p>
    <p>R — заново · Esc — пауза</p>
    ${button('close','Понятно',true)}`)
}
function preferences() {
  modal('Настройки',`
    <label class="row">Камера<select id="angle">${cameraNames.map((name,i)=>`<option value="${i}" ${settings.camera===i?'selected':''}>${name}</option>`).join('')}</select></label>
    <label class="row">Ветер<select id="windMode">
      <option value="auto">Переменный</option>
      <option value="2.5">Встречный 2,5 м/с</option>
      <option value="0">Штиль</option>
      <option value="-2.5">Попутный 2,5 м/с</option>
    </select></label>
    <label class="row">Развод лыж<select id="spread">
      <option value="0.76">Узкий</option><option value="1">Средний</option><option value="1.25">Широкий</option>
    </select></label>
    <label class="row">Чувствительность мыши<input id="sensitivity" type="range" min="40" max="200" value="${settings.sensitivity}"></label>
    <label class="row">Звуки игры<input id="sound" type="checkbox" ${settings.sound?'checked':''}></label>
    ${jump && jump.phase!=='ready'?'<p>Изменения ветра и развода лыж применятся со следующего старта.</p>':''}
    ${button('close','Готово',true)}`)
  $('windMode').value=settings.windMode
  $('spread').value=String(settings.spread)
  $('windMode').onchange=e=>{
    settings.windMode=e.target.value
    if(!jump || jump.phase==='ready') {
      nextWind()
      if(jump){jump.wind=wind;showDifficulty(jump.h,wind)}
    }
    save()
  }
  $('spread').onchange=e=>{
    settings.spread=Number(e.target.value)
    if(jump?.phase==='ready') jump.spread=settings.spread
    save()
  }
  $('angle').onchange = e=>{ settings.camera=Number(e.target.value); save() }
  $('sensitivity').oninput = e=>{ settings.sensitivity=Number(e.target.value); save() }
  $('sound').onchange = e=>{
    settings.sound=e.target.checked
    updateSound()
    save()
  }
}
function records() {
  modal('Рекорды · '+venue.name,venue.hills.map(k=>{
    const record = settings.records[hillKey(venue.id,k)]
    return row('К-'+k+(venue.id==='almet' && k>50?' <span>Ретро</span>':''), record ? decimal(record.distance)+' м <span> · '+decimal(record.style)+' / 20'+(record.gate?' · лавка '+record.gate:'')+(record.difficulty?' · сложность '+factorText(record.difficulty)+' · '+windName(record.wind):'')+'</span>' : '—')
  }).join('')+'<p>Здесь сохраняется самый дальний прыжок с устойчивой посадкой на каждом трамплине в этом браузере.</p><p>К — расчётная точка приземления, отмеченная красной линией.</p>'+(venue.id==='almet'?'<p>К-70 и К-90 — игровые реконструкции недостроенных трамплинов.</p>':''))
}
function saveLanding(j) {
  const k=hillKey(j.h.city,j.h.k), best=settings.records[k]
  j.record = !j.unstable && (!best || j.distance>best.distance || j.distance===best.distance && j.style>best.style)
  if(j.record) { settings.records[k] = {distance:j.distance,style:j.style,gate:j.h.gate,wind:j.wind,difficulty:difficulty(j.h,j.wind).total}; save() }
}
function result() {
  const j=jump
  keys.clear()
  windSound(0)
  const landing=j.missedLanding?'Падение · пропущена посадка':j.fallen?'Падение · нагрузка '+Math.round(j.landingLoad*100)+'%':j.unstable?'Потеря равновесия':j.crossing>.68?'Скрещивание лыж':j.telemark?'Телемарк':'На две лыжи'
  $('finishStatus').textContent=j.record?'Личный рекорд · '+landing:landing
  $('finishDistance').textContent=decimal(j.distance)
  $('finishStats').textContent='Толчок '+Math.round(j.quality*100)+'%  ·  Полёт '+Math.round(j.average*100)+'%  ·  Стиль '+decimal(j.style)+' / 20'
  $('finish').hidden=false
  $('finishActions').hidden=false
}
const exitReplay=document.querySelector('[data-do=endReplay]')
function resetReplay(){
  adjusting=false
  contacts=[]
  replay=null
  overview=false
  $('replayControls').hidden=exitReplay.hidden=true
}
function freeHint(){
  const views=jump.h.tagil?'6 — вышка · 7 — выкат · 8 — дорога · 9 — база · 0 — панорама':jump.h.retro?'1–5 — ракурсы':'1–5 — трамплин · 6–9, 0 — панорама'
  return 'WASD · Q/E — высота · ЛКМ — поворот · '+views
}
function replayGuide(){
  if(!replay)return
  const free=Boolean(overview.free)
  $('angleTouch').hidden=true
  $('fly').hidden=touchScreen
  $('fly').setAttribute('aria-pressed',String(free))
  $('fly').textContent=free?'К спортсмену · F2':'Свободная камера · F2'
  $('hint').textContent=free?freeHint():touchScreen?'Ведите пальцем для поворота камеры':
    'Пробел — пауза · F1 — камера · Esc — к результату'
  const button=$('toggleReplay')
  button.innerHTML=icon(replay.paused?'play':'pause')
  button.title=replay.ended?'Смотреть сначала (пробел)':replay.paused?'Продолжить (пробел)':'Пауза (пробел)'
  button.setAttribute('aria-label',button.title)
}
function toggleReplay(){
  if(!replay)return
  replay.toggle(performance.now())
  replayGuide()
}
$('rate').oninput=e=>{
  if(!replay)return
  replay.speed(e.target.valueAsNumber,performance.now())
  replayGuide()
  $('rateValue').textContent=String(replay.rate).replace('.',',')+'×'
}
$('seek').oninput=e=>{
  if(!replay)return
  const ended=replay.ended
  replay.seek(e.target.valueAsNumber,performance.now())
  if(ended!==replay.ended)replayGuide()
}
function replayJump() {
  if($('finishActions').hidden || !historyFrames.length)return
  // After landing the remaining runout is automatic. Record its tail even
  // when the player opens the replay before the skis have stopped.
  while(jump.phase==='out')recordStep(jump)
  cancelAnimationFrame(request)
  keys.clear()
  windSound(0)
  $('finish').hidden=true
  $('finishActions').hidden=true
  replay=new Replay(historyFrames,performance.now(),$('rate').valueAsNumber)
  $('seek').max=replay.duration
  $('replayControls').hidden=exitReplay.hidden=false
  $('cameraName').hidden=true
  $('cue').textContent='Повтор'
  $('cue').style.color=''
  replayGuide()
  $('meter').hidden=true
  frame(replay.last)
}
function finishReplay(){
  resetReplay()
  result()
  $('cameraName').hidden=true
  view.draw(jump,settings.camera,false,settings.camera===orbitMode?orbit:null)
  feedback()
}
function pause() {
  contacts=[]
  if(replay){
    replay.paused=true
    windSound(0)
    replayGuide()
    return
  }
  if(!jump || dialog.open || jump.phase==='result') return
  modal('Пауза',button('close','Продолжить',true)+button('retry','Заново')+button('help','Управление')+button('settings','Настройки')+button('menu','В главное меню'))
}
function close() {
  last=performance.now()
  dialog.close()
  document.activeElement?.blur()
}
function menu() {
  clearFinish()
  resetReplay()
  $('finish').hidden=true
  $('finishActions').hidden=true
  historyFrames=[]
  jump=null
  close()
  windSound(0)
  $('game').hidden=true
  $('menu').hidden=false
  nextWind()
  select(settings.selected)
}
async function play(restored=null) {
  if (busy) return
  busy=true
  if(!restored)clearFinish()
  if(settings.sound && !restored) audioOn()
  const label=document.querySelector('[data-do=play]')
  const original=label.innerHTML
  label.textContent='Загрузка…'
  try {
    if(!view) {
      const {World}=await import('./world.js')
      view=await World.create($('scene'),jumperUrl)
    }
    const k=restored?.k??settings.selected
    const h=new Hill(k,venue.id,restored?.gate??settings.gates[gateKey(venue.id,k)])
    if(view.h?.k !== h.k || view.h.city!==h.city || view.h.gate!==h.gate) view.build(h)
    resetReplay()
    if(restored){
      historyFrames=restored.frames.map(data=>Object.assign(Object.create(Jump.prototype),data,{h}))
      jump=historyFrames.at(-1)
      wind=jump.wind
      select(h.k)
    }else{
      if(jump?.phase==='out'||jump?.phase==='result'||(settings.windMode!=='auto' && wind!==Number(settings.windMode)))nextWind()
      jump=new Jump(h,wind,settings.spread)
      jump.motionSeed=100*Math.random()
      historyFrames=[]
    }
    $('finish').hidden=true
    $('menu').hidden=true
    $('game').hidden=false
    showTip()
    showDifficulty(h,jump.wind)
    $('hill').textContent='К-'+h.k
    if(touchScreen)$('startGate').replaceChildren(...Array.from({length:h.gates},(_,i)=>new Option((i+1)+' / '+h.gates,i+1)))
    $('startGate').value=String(h.gate)
    $('activeGate').textContent=h.gate+' / '+h.gates
    $('startGate').hidden=!touchScreen || jump.phase!=='ready'
    $('activeGate').hidden=!$('startGate').hidden
    $('cameraName').hidden=true
    keys.clear()
    close()
    accumulator=0
    frame(last)
  } catch(error) {
    console.error(error)
    menu()
    modal('Ошибка запуска','<p>Не удалось загрузить 3D-сцену. Проверьте поддержку WebGL 2 и аппаратное ускорение браузера.</p>')
  } finally {label.innerHTML=original;busy=false}
}
function camera(mode) {
  adjusting=false
  contacts=[]
  overview=false
  replayGuide()
  const active=replay||settings
  active.camera=mode??(active.camera+1)%cameraNames.length
  if(!replay)save()
  $('cameraName').hidden=false
  $('cameraName').textContent=cameraNames[active.camera]
  clearTimeout(timer)
  timer=setTimeout(()=>$('cameraName').hidden=true,1300)
}
function retroView(both){
  if(!both && jump.h.k>=70){
    return {yaw:jump.h.k===120?Math.PI-.31:.31,elevation:.22,zoom:.82,both}
  }
  if(jump.h.tagil){
    const farSide=[60,120].includes(jump.h.k)
    return both?{yaw:Math.PI/2,elevation:-.12,zoom:1,both}:
      {yaw:farSide?Math.PI-.31:.31,elevation:.34,zoom:1,both}
  }
  return both?{yaw:Math.PI/2,elevation:.95,zoom:1,both}:
    {yaw:.31,elevation:.36,zoom:1,both}
}
function angleTouch(){
  if(jump?.phase!=='ready' || replay)return
  const enable=!adjusting
  if(enable)camera(orbitMode)
  adjusting=enable
  contacts=[]
  $('cameraName').hidden=true
  feedback()
}
function fly(){
  adjusting=false
  if(!replay && jump?.phase!=='ready')return
  keys.clear()
  overview=overview.free?false:view.freeCamera(replay,replay?.camera===orbitMode?orbit:null)
  $('cameraName').hidden=true
  replayGuide()
}
function toggleOverview(){
  adjusting=false
  if(jump?.phase!=='ready')return
  overview=overview?false:jump.h.tagil?retroView(jump.h.k<70):jump.h.retro?retroView(false):true
}
const actions={angleTouch,stats(){showStats(modal)},fly,overview:toggleOverview,aerial(){overview=retroView(!overview.both)},play,records,help,settings:preferences,close,menu,pause,camera,retry:play,replay:replayJump,
  toggleReplay,endReplay:finishReplay,
  sound(){settings.sound=!settings.sound; updateSound(); save()},
  full(){return document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()}
}
document.addEventListener('click',e=>{
  const btn=e.target.closest('button')
  if(!btn || busy) return
  if(btn.dataset.city)return chooseCity(btn.dataset.city)
  if(btn.dataset.k) { select(Number(btn.dataset.k)); if(settings.sound){audioOn();beep(400+settings.selected*3)} }
  else actions[btn.dataset.do]?.()
})
dialog.oncancel=e=>{e.preventDefault();close()}
window.onblur=pause
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()})
function press(side,mouse=false) {
  if(!jump || dialog.open) return
  if(overview.free)return
  if(replay)return
  if(!$('finish').hidden)return play()
  advance(performance.now())
  if(jump.canRestart)return play()
  if(jump.phase==='ready') {
    overview=false
    $('startGate').hidden=true
    $('activeGate').hidden=false
    jump.start()
    if(!jump.h.tagil)countStart(jump.h.k)
    // Each run opens a new game view, even on a retry at the same hill.
    if(analytics) pageview({path:(jump.h.tagil?'/play/tagil/k':'/play/k')+jump.h.k})
  }
  else if(side==='both') { jump.press('left'); jump.press('right') }
  else jump.press(side,mouse)
}
const canvas=$('scene')
canvas.oncontextmenu=e=>e.preventDefault()
let drag=null
canvas.onpointerdown=e=>{
  if(!jump || dialog.open || drag)return
  // Gameplay and camera setup use the whole touch list, not a single pointer.
  if(e.pointerType==='touch' && !replay && !overview)return
  if(overview){
    if(!(overview.free || (jump.h.retro||jump.h.tagil)) || e.button!==0)return
    canvas.setPointerCapture(e.pointerId)
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,view:overview}
    return
  }
  const free=replay || jump.phase==='out' || (jump.phase==='ready' && settings.camera===orbitMode)
  if(e.button!==1 && !(e.button===0 && (e.shiftKey || free)))return
  e.preventDefault()
  canvas.setPointerCapture(e.pointerId)
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,moved:false,tap:!e.shiftKey && e.button===0}
}
canvas.onpointermove=e=>{
  if(!drag || drag.id!==e.pointerId || dialog.open)return
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y
  if(!drag.moved && Math.hypot(dx,dy)<4)return
  if(!drag.view && (replay||settings).camera!==orbitMode)camera(orbitMode)
  drag.moved=true
  drag.x=e.clientX
  drag.y=e.clientY
  const angles=drag.view||orbit
  if(angles.free){
    angles.yaw-=dx*.004
    angles.elevation=clamp(angles.elevation-dy*.004,-1.56,1.56)
  }else{
    angles.yaw-=dx*.009
    angles.elevation=clamp(angles.elevation+dy*.007,(drag.view && !jump.h.tagil) ? .1 : -.48,drag.view?1.5:1.42)
  }
  canvas.style.cursor='grabbing'
}
canvas.onpointerup=e=>{
  if(drag?.id===e.pointerId && !drag.moved && drag.tap)press('left')
}
canvas.onlostpointercapture=e=>{
  if(drag?.id!==e.pointerId)return
  drag=null
  canvas.style.cursor=''
}
canvas.onwheel=e=>{
  if(!jump || dialog.open)return
  if(overview.free){
    e.preventDefault()
    if(e.shiftKey)overview.fov=clamp(overview.fov*Math.exp((e.deltaY||e.deltaX)*.001),30,90)
    else overview.speed=clamp(overview.speed*Math.exp(-e.deltaY*.0018),.6,55)
    return
  }
  if(overview && (jump.h.retro||jump.h.tagil)){
    e.preventDefault()
    overview.zoom=clamp(overview.zoom*Math.exp(e.deltaY*.001),.34,2.95)
    return
  }
  if(overview || (replay||settings).camera!==orbitMode)return
  e.preventDefault()
  orbit.distance=clamp(orbit.distance*Math.exp(e.deltaY*.001),2.2,maxOrbitDistance)
}
canvas.onmousedown=e=>{
  if(!drag && (e.button===0 || e.button===2))press(e.button===0?'left':'right',true)
}
// A chord produces a mouseup for each button, but only one final pointerup.
window.addEventListener('mouseup',e=>{
  if(!jump || replay || dialog.open || drag || (e.button!==0 && e.button!==2))return
  if(jump.phase!=='run' && jump.phase!=='air')return
  advance(performance.now())
  jump.releaseMouse(e.button===0?'left':'right',e.timeStamp)
})
function steer(dx,dy,scale=1) {
  if(jump && !overview && !dialog.open && !replay){
    advance(performance.now())
    jump.pointer(dx,dy,settings.sensitivity*scale)
  }
}
canvas.onmousemove=e=>{if(!drag && !e.shiftKey && !dialog.open) steer(e.movementX,e.movementY)}
const fingers=e=>Array.from(e.targetTouches).sort((a,b)=>a.identifier-b.identifier)
const span=([a,b])=>Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)
canvas.ontouchstart=e=>{
  e.preventDefault()
  if(currentTip){showTip();return}
  if(!jump || dialog.open || drag || replay || overview || busy)return
  const previous=contacts.length
  contacts=fingers(e)
  if(adjusting)return
  advance(performance.now())
  if(jump.phase==='air'){
    // The second finger can join the steering finger or arrive in a pair.
    if(previous<3 && contacts.length===3){
      jump.press('left')
      jump.press('right')
    }else if(previous<2 && contacts.length===2){
      const added=e.changedTouches[0]
      jump.press(added.clientX<innerWidth/2?'left':'right')
    }
  }else if(!previous && contacts.length===1)press('both')
}
canvas.ontouchmove=e=>{
  e.preventDefault()
  if(!contacts.length || drag || dialog.open || overview || replay)return
  const prev=contacts
  contacts=fingers(e)
  if(!contacts.length || contacts.length!==prev.length ||
     contacts.some((p,i)=>p.identifier!==prev[i].identifier))return
  if(contacts.length===2 && adjusting){
    orbit.distance=clamp(orbit.distance*Math.max(1,span(prev))/Math.max(1,span(contacts)),2.2,maxOrbitDistance)
  }
  if(contacts.length!==1)return
  const dx=contacts[0].clientX-prev[0].clientX, dy=contacts[0].clientY-prev[0].clientY
  if(adjusting){
    orbit.yaw-=dx*.009
    orbit.elevation=clamp(orbit.elevation+dy*.007,-.48,1.42)
  }else{
    // Keep the full steering range within a thumb's reach in landscape.
    steer(dx,dy,clamp(640/Math.min(innerWidth,innerHeight),1,2))
  }
}
canvas.ontouchend=canvas.ontouchcancel=e=>{
  if(contacts.length)contacts=fingers(e)
}
document.onkeydown=e=>{
  if(dialog.open || !jump)return
  if(e.ctrlKey && (e.code==='ArrowUp' || e.code==='ArrowDown')){
    e.preventDefault()
    if(!e.repeat)changeGate(jump.h.gate+(e.code==='ArrowUp'?1:-1))
    return
  }
  if(e.target.closest('#startGate'))return
  if(e.code==='Escape' && currentTip){showTip();return}
  if(currentTip && e.target===currentTip && e.code==='Space')return
  if(!$('finish').hidden){
    if(e.repeat)return
    if(e.code==='Escape')return menu()
    if(e.code==='KeyR' || (e.code==='Space' && !e.target.closest('button'))){
      e.preventDefault()
      play()
    }
    return
  }
  if(e.code==='F2'){
    e.preventDefault()
    if(!e.repeat)fly()
    return
  }
  if(replay && (e.code==='Space'||e.code==='Escape')){
    e.preventDefault()
    if(!e.repeat)e.code==='Space'?toggleReplay():finishReplay()
    return
  }
  if(overview.free){
    if(e.code==='Escape'){e.preventDefault();fly();return}
    if(e.code==='Space'){e.preventDefault();return}
    if(/^Digit[0-9]$/.test(e.code)){
      const spot=Number(e.code.at(-1))||10
      if(!jump.h.retro || spot<=5)overview.go(spot)
      return
    }
    if(['KeyW','KeyA','KeyS','KeyD','KeyE','KeyQ','ShiftLeft','ShiftRight'].includes(e.code)){
      keys.add(e.code)
      return
    }
  }
  if(e.code==='F1'){
    e.preventDefault()
    if(!e.repeat)camera()
    return
  }
  if(e.repeat)return
  if(e.code==='Escape'){
    e.preventDefault()
    return pause()
  }
  if(e.code==='KeyR') return play()
  if(e.code==='KeyC') return camera()
  if(replay)return
  if(e.code==='KeyV') return toggleOverview()
  keys.add(e.code)
  if(e.code==='Space'){e.preventDefault();if(jump.phase!=='run')press('both')}
  if(e.code==='KeyA')press('left')
  if(e.code==='KeyD')press('right')
}
document.onkeyup=e=>keys.delete(e.code)

function feedback() {
  const j=jump
  $('finishActions').hidden=!(j.phase==='result'||(j.phase==='out' && (j.plough>0 || j.stopped>0 || (j.fallen && j.canRestart))))
  const flying=Boolean(overview.free)
  const survey=Boolean(overview && (j.h.retro||j.h.tagil)) || flying
  $('angleTouch').hidden=!touchScreen || j.phase!=='ready' || Boolean(overview)
  $('angleTouch').textContent=adjusting?'Готово':'Ракурс'
  $('angleTouch').setAttribute('aria-pressed',String(adjusting))
  $('fly').hidden=j.phase!=='ready' || (touchScreen && !flying)
  $('fly').setAttribute('aria-pressed',String(flying))
  $('fly').textContent=flying?'Выйти · F2':'Свободная камера · F2'
  $('hud').classList.toggle('survey',survey)
  $('aerial').hidden=!survey || !(j.h.retro||j.h.tagil)
  if(survey)$('aerial').textContent=overview.both?'Эстакада К-'+j.h.k:j.h.tagil?'Весь комплекс':'Обе горы'
  $('overview').hidden=j.phase!=='ready' || adjusting
  $('overview').textContent=overview?'К старту':'Обзор комплекса'
  $('speed').textContent=Math.round(j.speed*3.6)
  $('distance').textContent=decimal(j.distance)
  let title, hint, value, center, width, good=false
  switch(j.phase) {
    case 'ready':
      if(adjusting){
        title='Настройка ракурса'
        hint='Один палец — поворот · Два — масштаб'
        break
      }
      if(flying){
        title='Камера · '+decimal(overview.speed)+' м/с'
        hint=freeHint()
        break
      }
      title=overview?(overview.both?(j.h.tagil?'Аист · Нижний Тагил':'К-70 и К-90'):venue.name+' · К-'+j.h.k):'Нажмите для старта'
      if(touchScreen){
        hint=overview?'Нажмите «К старту»':'Коснитесь экрана один раз'
        break
      }
      hint=overview?((j.h.retro||j.h.tagil)?'ЛКМ — вращение · Колёсико — масштаб · V — к старту':'V — к старту · Пробел — начать разгон'):settings.camera===orbitMode?
        'Потяните для вращения · Колёсико — масштаб':'Щелчок или пробел · F1 — камера · Shift + ЛКМ — вращение'
      break
    case 'run': {
      const {early,late}=j.h.pushWindow
      value=clamp(1-j.remaining/1.45)
      center=1-(early+late)/(2*1.45)
      width=(early-late)/1.45
      good=j.remaining<=early && j.remaining>=late
      title=good?'Толчок!':'Разгон'
      hint=touchScreen?(j.left!==null?'Удерживайте палец':'В зелёной зоне нажмите и держите'):(j.left!==null?'✓ ':'')+'ЛКМ + '+(j.right!==null?'✓ ':'')+'ПКМ вместе в зелёной зоне'
      break
    }
    case 'air':
      title='Полёт'
      value=clamp(.5+j.error*.58)
      center=.5
      width=.22
      good=Math.abs(j.error)<.19 && Math.abs(j.balance)<.25
      hint=Math.abs(j.balance)>.25 ? (j.balance>0?'← Мышь влево':'Мышь вправо →') : good?'↓ Плавно тяните мышь на себя':j.error<0?'↓ Мышь вниз · наклонитесь':'↑ Мышь вверх · поднимите корпус'
      if(touchScreen)hint=Math.abs(j.balance)>.25 ? (j.balance>0?'← Ведите влево':'Ведите вправо →') :
        good?'↓ Плавно ведите вниз':j.error<0?'↓ Палец вниз':'↑ Палец вверх'
      if(j.untilLand<.44 && j.air>.23) {
        title=j.landing===null?'Посадка!':j.parallel?'На две лыжи':'Телемарк'
        hint=j.landing!==null?'Готовьтесь к касанию':touchScreen?'2 пальца — телемарк · 3 — на две лыжи':'Одна кнопка — телемарк · обе — на две лыжи'
        value=undefined
        good=true
      }
      break
    default:
      title=j.missedLanding?'Падение · пропущена посадка':j.fallen?'Падение · перегрузка':j.unstable && j.runout<.65?'Потеря равновесия':j.stopped?'Остановка':j.plough>.03?'Торможение плугом':
        j.bottomTime>0?'Выкат':j.crossing>.68 && j.runout<.46?'Жёсткая посадка':j.telemark?'Телемарк!':'На две лыжи'
      hint=decimal(j.distance)+' м'+(j.canRestart?touchScreen?' · Коснитесь для возврата':' · Щелчок или пробел — на старт':'')
  }
  $('cue').textContent=title
  $('cue').style.color=good?'#73f8b8':'white'
  $('hint').textContent=hint
  $('meter').hidden=value===undefined
  if(value!==undefined) {
    $('zone').style.left=(center-width/2)*100+'%'
    $('zone').style.width=width*100+'%'
    $('pointer').style.left=value*100+'%'
  }
}

let request
function frame(now) {
  cancelAnimationFrame(request)
  if(!jump) return
  if(replay) {
    const ended=replay.ended
    const dt=replay.advance(now)
    if(!ended && replay.ended)replayGuide()
    if(overview.free)overview.move(keys,dt)
    const snapshot=replay.snapshot
    view.draw(snapshot,replay.camera,overview,replay.camera===orbitMode?orbit:null)
    $('seek').value=replay.time
    $('elapsed').textContent=decimal(replay.time)+' / '+decimal(replay.duration)
    $('speed').textContent=Math.round(snapshot.speed*3.6)
    $('distance').textContent=decimal(snapshot.distance)
    if(settings.sound)windSound(replay.paused?0:snapshot.speed,snapshot.phase==='air')
  } else if (!dialog.open && $('finish').hidden) {
    const j=jump
    if(overview.free)overview.move(keys,(now-last)/1000)
    advance(now)
    if(settings.sound) windSound(j.speed,j.phase==='air')
    view.draw(j,settings.camera,overview,settings.camera===orbitMode?orbit:null)
    feedback()
    if(j.phase==='result')result()
  }
  if($('finish').hidden)request=requestAnimationFrame(frame)
}

window.addEventListener('resize',()=>{
  if(!$('finish').hidden)view.draw(jump,settings.camera,false,settings.camera===orbitMode?orbit:null)
})

function recordStep(j){
  const phase=j.phase
  j.tick()
  if(phase==='air' && j.phase==='out')saveLanding(j)
  if(phase!=='ready')historyFrames.push(Object.assign(Object.create(Jump.prototype),j))
}

// Resolve input against the same fixed-step clock as rendering.
function advance(now){
    if(now<=last)return
    const j=jump
    accumulator+=Math.max(0,(now-last)/1000)
    while(accumulator>=step && j.phase!=='result') {
      j.steer((keys.has('ArrowDown')-keys.has('ArrowUp'))*step*1.1,(keys.has('ArrowRight')-keys.has('ArrowLeft'))*step)
      const phase=j.phase, before=j.remaining
      recordStep(j)
      const cue=j.h.pushWindow.cue
      if(settings.sound && phase==='run' && before>cue && j.remaining<=cue) beep(860,.18)
      if(settings.sound && phase==='run' && j.phase==='air')snowContact(.16+j.quality*.48)
      if(settings.sound && phase==='air' && j.phase==='out')snowContact(.38+j.hardness*.75,true)
      accumulator-=step
    }
    last=now
}

// A reload (including a discarded background tab) must not send a finished
// jump back to the menu. Store only this tab's replay, without repeating
// the hill's distance table for every frame.
const finishKey='ski-jump-finish-1:'+location.pathname
function clearFinish(){
  try {sessionStorage.removeItem(finishKey)} catch {}
}
function keepFinish(){
  if(jump?.phase!=='result')return
  try {
    const frames=historyFrames.map(({h,...pose})=>pose)
    sessionStorage.setItem(finishKey,JSON.stringify({city:jump.h.city,k:jump.h.k,gate:jump.h.gate,frames}))
  } catch {}
}
window.addEventListener('pagehide',keepFinish)
document.addEventListener('visibilitychange',()=>{if(document.hidden)keepFinish()})
try {
  const navigation=performance.getEntriesByType('navigation')[0]
  if(document.wasDiscarded || !navigation || navigation.type==='reload'){
    const saved=JSON.parse(sessionStorage.getItem(finishKey))
    const city=saved?.city??'almet'
    if(cities.some(v=>v.id===city && v.hills?.includes(saved?.k)) && saved.frames?.at(-1)?.phase==='result'){
      chooseCity(city,saved.k)
      play(saved)
    }
  }else clearFinish()
} catch {clearFinish()}
