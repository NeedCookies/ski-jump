import test from 'node:test'
import assert from 'node:assert/strict'
import {Hill,Jump,hills} from '../src/physics.js'
import {posture} from '../src/pose.js'
import {complex} from '../src/terrain.js'
import {athlete,point,kneeAngle,torsoAngle,tip} from './athlete.js'

function takeoff(k=10,wind=1.2,spread=1,lead=.16) {
  const j=new Jump(new Hill(k),wind,spread)
  j.start()
  while(j.phase==='run') {
    if(j.remaining<=lead && j.left===null) {j.press('left');j.press('right')}
    j.tick()
  }
  return j
}
function land(j,side='left',time=.27){
  while(j.phase==='air') {
    j.steer(j.optimal-j.target,0)
    if(j.untilLand<time) j.press(side)
    j.tick()
  }
  return j
}

test('Вид снизу и общая гора К-20 / К-30 не зависят от выбранного старта',()=>{
  for(const k of [10,20,30,50]){
    const {lanes,height,slopes}=complex(new Hill(k))
    assert.deepEqual(lanes.map(l=>l.h.k),[10,20,30,50])
    assert.equal(slopes.length,3)
    const [a,b,c,d]=lanes
    assert.ok(a.z>b.z && b.z>c.z && c.z>d.z)
    for(let x=0;x<40;x+=.5) {
      assert.equal(height(b.x+x,b.z),height(c.x+x,c.z))
      assert.equal(height(b.x+x,0),height(c.x+x,c.z))
    }
  }
})

test('Вверх поднимает корпус, вниз опускает, горизонтальное управление сохраняется',()=>{
  const up=takeoff(),down=takeoff()
  for(let i=0;i<60;i++) {
    if(i===20) { up.pointer(15,-60); down.pointer(15,60) }
    up.tick()
    down.tick()
  }
  assert.ok(torsoAngle(up)>torsoAngle(down))
  assert.ok(up.balance>0 && up.balance===down.balance)
})
test('Слабый толчок и попутный ветер увеличивают зазор между лыжами и корпусом',()=>{
  function gap(wind,lead) {
    const j=takeoff(50,wind,1,lead)
    while(j.air<.66)j.tick()
    const p=posture(j)
    return torsoAngle(j)-p.ski
  }
  assert.ok(gap(2.5,.16)<gap(-2.5,.16))
  assert.ok(gap(1,.16)<gap(1,.035))
  assert.ok(takeoff(10,1,.76).halfV<takeoff(10,1,1.25).halfV)
})

test('Ведущая нога зависит от кнопки. Поздняя жёсткая посадка сводит носки',()=>{
  const clean=land(takeoff(50),'left')
  const hard=takeoff(50)
  while(hard.untilLand>=.08){
    hard.steer(hard.optimal-hard.target,0)
    hard.tick()
  }
  hard.balance=.36
  land(hard,'right',.08)
  assert.equal(clean.frontFoot,-1)
  assert.equal(hard.frontFoot,1)
  for(let i=0;i<18;i++) {clean.tick();hard.tick()}
  const p=posture(hard)
  assert.ok(p.crossing>.9 && p.crossing>posture(clean).crossing)
  athlete.pose(hard)
  assert.ok(tip(athlete.limbs[1]).z<0)
  assert.ok(clean.style>hard.style)
})

for(const k of hills) test('К-'+k+' — телемарк до равнины, обычная стойка, плуг и остановка',()=>{
  for(const wind of [-2.5,0,2.5]) for(const spread of [.76,1,1.25]){
    const j=land(takeoff(k,wind,spread))
    const {finish,origin}=complex(j.h)
    assert.ok(j.telemark)
    assert.ok(j.crossing<.68,"Чистый телемарк без скрещивания")
    let held=false, upright=false, brake=false
    while(j.phase==='out'){
      assert.ok(j.time<22)
      const p=posture(j)
      if(j.x<j.h.bottomX){
        assert.ok(p.telemark>.999 && p.stand===0 && p.plough===0)
        held=true
      }
      if(p.stand===1 && p.plough===0 && !brake) upright=true
      if(p.plough>.9) {
        assert.equal(p.telemark,0)
        athlete.pose(j)
        const leg=athlete.limbs[1]
        assert.ok(tip(leg).z>0 && tip(leg).z<point(leg.ski).z)
        brake=true
      }
      j.tick()
    }
    assert.ok(held && upright && brake)
    assert.equal(j.speed,0)
    assert.ok(j.x+origin.x<finish)
  }
})

test('Длина торможения зависит от скорости и уклона выката',()=>{
  function stoppingDistance(k,speed){
    const j=land(takeoff(k))
    while(!j.brakeTime)j.tick()
    if(speed!==undefined){
      j.speed=speed
      j.bottomTime=1
      j.brakeTime=0
    }
    while(!j.plough)j.tick()
    const start=j.x
    while(j.speed>0){
      const before=j.speed
      j.tick()
      assert.ok(j.speed<before)
    }
    return j.x-start
  }
  const short=stoppingDistance(10),long=stoppingDistance(50)
  assert.ok(short>9 && short<14)
  assert.ok(long>3*short && long<55)
  assert.ok(stoppingDistance(10,12)<stoppingDistance(50,12))
})

test('В плуге руки ближе к телу, при снижении скорости колени разгибаются и лыжи сходятся',()=>{
  const j=land(takeoff(50))
  const leg=athlete.limbs[1]
  function sample(){
    athlete.pose(j)
    return {hand:point(leg.hand).z,knee:kneeAngle(leg),foot:point(leg.foot).z}
  }
  while(j.bottomTime<.46)j.tick()
  const upright=sample()
  while(j.plough<.99)j.tick()
  const fast=sample()
  while(j.speed>5)j.tick()
  const slow=sample()
  assert.ok(fast.hand<upright.hand-.08 && slow.hand<upright.hand-.08)
  assert.ok(slow.knee-fast.knee>.2)
  assert.ok(slow.foot<fast.foot-.025 && slow.foot>upright.foot)
  while(j.phase==='out')j.tick()
  assert.ok(Math.abs(sample().foot-upright.foot)<.001)
})

for(const k of hills)test('К-'+k+' — на лавке голени наклонены к носкам лыж, при старте лыжи скользят по колее',()=>{
  const j=new Jump(new Hill(k))
  j.start()
  let last=-Infinity
  while(j.time<.72){
    athlete.pose(j)
    for(const leg of athlete.limbs){
      const foot=point(leg.foot)
      const ski=tip(leg).sub(point(leg.ski))
      const ankleAngle=point(leg.knee).sub(foot).angleTo(ski)*180/Math.PI
      assert.ok(ankleAngle<90)
      if(!j.time){
        assert.ok(Math.abs(ankleAngle-85)<1)
        assert.ok(foot.x-point(athlete.body).x<.24 && foot.x<point(leg.knee).x)
        assert.ok(Math.abs(point(leg.hand).x-j.x+.33)<.02)
      }
      const pin=point(leg.ski).sub(athlete.position)
      assert.ok(Math.abs(pin.y*Math.cos(posture(j).pitch)-pin.x*Math.sin(posture(j).pitch)-.032)<.002)
      assert.ok(foot.x>last)
    }
    last=point(athlete.limbs[0].foot).x
    j.tick()
  }
})

test('К-10 — загрузка ног, резкое разгибание и запаздывание лыж',()=>{
  const j=new Jump(new Hill(10))
  j.start()
  while(j.remaining>.16)j.tick()
  const knee=()=>{athlete.pose(j);return kneeAngle(athlete.limbs[0])}
  const tuck=knee()
  j.press('left')
  j.press('right')
  for(let n=0;n<4;n++)j.tick()
  assert.ok(knee()<tuck)
  while(j.phase==='run')j.tick()
  const atLip=knee()
  assert.ok(atLip>tuck+1.9)
  const lip=posture(j)
  for(let n=0;n<7;n++)j.tick()
  assert.ok(knee()>atLip+.12)
  assert.ok(Math.abs(posture(j).ski-lip.ski)<.04)
  assert.ok(tip(athlete.limbs[1]).z<.17)
  for(let n=0;n<27;n++)j.tick()
  athlete.pose(j)
  assert.ok(tip(athlete.limbs[1]).z>.45)
  assert.ok(posture(j).ski>lip.ski+.19)
})

test('К-10 — ранний, поздний и пропущенный толчок дают разные траектории',()=>{
  const clean=takeoff()
  const late=takeoff(10,1.2,1,.04)
  const early=takeoff(10,1.2,1,.56)
  const missed=takeoff(10,1.2,1,0)
  for(const j of [clean,late,early,missed])while(j.air<.31)j.tick()
  for(const j of [clean,late,missed]){
    athlete.pose(j)
    assert.ok(kneeAngle(athlete.limbs[0])>3)
  }
  assert.ok(posture(late).spread>posture(missed).spread)
  for(const j of [clean,late,early,missed])land(j)
  assert.ok(clean.distance-late.distance>=2 && clean.distance-early.distance>=2)
  assert.ok(missed.distance<late.distance)
})

test('Толчок одной ногой даёт крен в соответствующую сторону',()=>{
  const unbalanced=side=>{
    const j=new Jump(new Hill(10))
    j.start()
    while(j.remaining>.16)j.tick()
    j.press(side)
    while(j.air<.24)j.tick()
    return posture(j)
  }
  assert.ok(unbalanced('left').roll>.3)
  assert.ok(unbalanced('right').roll<-.3)
})

test('Лыжи сходятся до касания, корпус поднимается без рывка и двойного приседа',()=>{
  for(const k of hills)for(const lead of [0,.27,.45]){
    const j=takeoff(k)
    let previous,started=false
    while(j.phase==='air'){
      j.steer(j.optimal-j.target,0)
      if(j.untilLand<lead)j.press('left')
      if(j.untilLand<.50){
        const torso=torsoAngle(j),knee=kneeAngle(athlete.limbs[0])
        const width=tip(athlete.limbs[1]).z-tip(athlete.limbs[0]).z
        if(previous){
          assert.ok(width<=previous.width+.001)
          assert.ok(Math.abs(torso-previous.torso)<.06)
          assert.ok(knee<=previous.knee+.005)
        }
        if(j.untilLand>.25 && torso>.08 && width<1.2)started=true
        previous={torso,knee,width}
      }
      j.tick()
    }
    assert.ok(started && previous.width<.30)
    assert.ok(Math.abs(torsoAngle(j)-previous.torso)<.06)
  }
})

test('Низкий ровный заход завершается плавной разножкой без подседа и скрещивания',()=>{
  for(const k of hills)for(const side of ['left','right'])for(const lead of [.08,.17]){
    const j=land(takeoff(k),side,lead)
    assert.ok(j.telemark && j.crossing===0)
    const front=athlete.limbs.find(l=>l.s===j.frontFoot)
    let split=posture(j).telemark
    assert.ok(split>0 && split<.8)
    athlete.pose(j)
    const knee=kneeAngle(front)
    while(j.runout<.27){
      j.tick()
      const p=posture(j)
      assert.equal(p.flex,0)
      assert.equal(p.forwardLean,0)
      assert.ok(p.telemark>=split && p.telemark-split<.042)
      split=p.telemark
      athlete.pose(j)
      assert.ok(kneeAngle(front)>knee-.04)
    }
    assert.equal(split,1)
  }
})

test('В телемарке колено сразу принимает удар и выпрямляется медленнее',()=>{
  for(const side of ['left','right'])for(const lead of [.27,.50]){
    const j=land(takeoff(90),side,lead)
    const front=athlete.limbs.find(l=>l.s===j.frontFoot)
    function bendAt(time){
      while(j.runout<time)j.tick()
      athlete.pose(j)
      return kneeAngle(front)
    }
    const contact=bendAt(0),early=bendAt(.04),low=bendAt(.10)
    const halfway=bendAt(.30),recovered=bendAt(.55)
    assert.ok(contact-low>.16)
    assert.ok(contact-early>.60*(contact-low))
    assert.ok(halfway>low && halfway-low<.55*(contact-low))
    assert.ok(recovered>halfway && j.telemark)
  }
})

test('При раннем заходе присед глубже и дольше, задняя лыжа на миг уходит в сторону',()=>{
  for(const k of hills)for(const side of ['left','right']){
    const clean=land(takeoff(k),side),high=land(takeoff(k),side,.45)
    function sample(j,time){
      while(j.runout<time)j.tick()
      athlete.pose(j)
      const rear=athlete.limbs.find(l=>l.s!==j.frontFoot)
      const skew=(tip(rear).z-point(rear.ski).z)*rear.s
      const head=point(athlete.head).y-athlete.position.y
      return {skew,head,knees:athlete.limbs.map(l=>kneeAngle(l)*180/Math.PI)}
    }
    const touch=sample(high,0)
    const a=sample(clean,.15),b=sample(high,.15)
    assert.ok(a.head-b.head>.05)
    assert.ok(posture(high).flex>posture(clean).flex)
    sample(clean,.33)
    sample(high,.33)
    assert.ok(posture(high).flex>posture(clean).flex+.3)
    assert.equal(posture(high).telemark,1)
    assert.equal(posture(high).arms,1)
    const recovery=sample(high,.55)
    for(let i=0;i<2;i++){
      const extra=a.knees[i]-b.knees[i]
      assert.ok(extra>6 && extra<10,'К-'+k+' разница '+extra)
      assert.ok(b.knees[i]<touch.knees[i]-8 && b.knees[i]<recovery.knees[i]-6)
    }
    assert.ok(Math.abs(a.skew)<.001 && b.skew>.04 && b.skew<.07)
    assert.ok(Math.abs(recovery.skew)<.001)
  }
})

test('Учебные трамплины вписаны в один склон с расширением к Майдану за К-50',()=>{
  const {height,slopes}=complex(new Hill(10))
  for(const slope of slopes){
    const {x,z,h,width}=slope
    assert.ok(width(0)<width(h.flatX))
    for(let d=0;d<h.flatX;d+=.5){
      for(const s of [-1,0,1]){
        assert.ok(Math.abs(height(x+d,z+s*(width(d)-.01))-slope.y-h.ground(d))<1e-6)
      }
    }
  }
  const outer=slopes.at(-1)
  const ridge=[12,1.85,-1.85,outer.z].map(z=>height(-70,z))
  assert.ok(Math.max(...ridge)-Math.min(...ridge)<5)
  assert.ok(slopes[1].lanes[1].z-outer.z>25)
  assert.ok(slopes[1].lanes[1].z-outer.z<26)
  assert.ok(Math.abs(height(-25,outer.z)-height(-25,outer.z-23))<5)
  assert.ok(height(-50,-100)<height(-50,-55)-12)
  assert.ok(height(10,-129)>10 && height(35,-129)<1)
  assert.ok(height(20,-14)>height(20,-6)+1)
  assert.ok(height(91,0)>3)
  assert.ok(height(-25,29)>height(-25,12)-5)
})

test('При более крутом снижении взгляд опускается на два градуса без смещения головы',()=>{
  const j=takeoff(50)
  while(j.air<.85){j.steer(j.optimal-j.target,0);j.tick()}
  // Keep the synthetic 40° descent outside the landing blend.
  j.clearance=6
  const sample=degrees=>{
    j.vy=-j.vx*Math.tan(degrees*Math.PI/180)
    athlete.pose(j)
    return {head:point(athlete.head),rotation:athlete.head.quaternion.clone().normalize()}
  }
  const level=sample(20),middle=sample(30),steep=sample(40)
  assert.ok(level.head.distanceTo(steep.head)<1e-6)
  assert.ok(Math.abs(level.rotation.angleTo(middle.rotation)-Math.PI/180)<1e-6)
  assert.ok(Math.abs(level.rotation.angleTo(steep.rotation)-2*Math.PI/180)<1e-6)
})

test('Fly 2 и Fly 3 — при ровном управлении голова остаётся чуть выше таза до подготовки к посадке',()=>{
  for(const [k,wind] of [[70,-1.3],[50,1.2],[50,-2.5],[90,2.5]]){
    const j=takeoff(k,wind)
    j.pointer(0,(j.optimal-j.target)/.006)
    let early=false,late=false
    while(j.phase==='air' && j.untilLand>.44){
      j.pointer(0,(j.optimal-j.target)/.006)
      j.tick()
      if(j.air<.71)continue
      assert.ok(Math.abs(j.error)<.05)
      athlete.pose(j)
      const shoulders=point(athlete.limbs[0].arm).lerp(point(athlete.limbs[1].arm),.5)
      const axis=shoulders.sub(point(athlete.body))
      const angle=Math.atan2(axis.y,axis.x)*180/Math.PI
      assert.ok(angle>4 && angle<8)
      assert.ok(point(athlete.head).y>point(athlete.body).y)
      early ||= j.distance<k*.4
      late ||= j.distance>k*.7
    }
    assert.ok(early && late,'К-'+k)
  }
})

test('Корпус реагирует на мышь быстрее лыж и меняет угол сильнее',()=>{
  const j=takeoff(90)
  while(j.air<.85){j.steer(j.optimal-j.target,0);j.tick()}
  const level=Object.assign(Object.create(Jump.prototype),j)
  const difference=()=>{
    const torso=torsoAngle(j)-torsoAngle(level)
    const ski=posture(j).ski-posture(level).ski
    return {torso,ski}
  }
  j.pointer(0,-25)
  for(let i=0;i<8;i++){j.tick();level.tick()}
  const early=difference()
  for(let i=0;i<28;i++){j.tick();level.tick()}
  const late=difference()
  assert.ok(early.torso>.01 && early.ski<early.torso*.3)
  assert.ok(late.ski>early.ski+.005 && late.torso>late.ski*1.5)
})

test('В полёте руки двигаются независимо, при крене отводится рука с той же стороны',()=>{
  const j=takeoff(90,0)
  const width=frame=>{
    athlete.pose(frame)
    const across=point(athlete.limbs[1].arm).sub(point(athlete.limbs[0].arm)).normalize()
    return athlete.limbs.map(leg=>leg.s*point(leg.hand).sub(point(leg.arm)).dot(across))
  }
  const samples=[]
  while(j.air<1.6){
    j.steer(j.optimal-j.target,-j.balance)
    j.tick()
    if(j.air>.7)samples.push(width(j))
  }
  for(const side of [0,1]){
    const values=samples.map(pair=>pair[side])
    const range=Math.max(...values)-Math.min(...values)
    assert.ok(range>.015 && range<.13)
    const frame=Object.assign(Object.create(Jump.prototype),j)
    frame.pointer(side?85:-85,0)
    for(let i=0;i<20;i++)frame.tick()
    const spread=width(frame)
    assert.ok(point(athlete.limbs[side].arm).y<point(athlete.limbs[1-side].arm).y)
    assert.ok(spread[side]>spread[1-side]+.03)
    assert.ok(Math.abs(frame.shoulderBank)>Math.abs(frame.skiBank))
  }
  assert.ok(samples.some(([l,r])=>Math.abs(l-r)>.015))
})

test('Кисти остаются у линии тела и ненадолго вздрагивают при рывке мыши',()=>{
  const j=takeoff(90,0)
  const level=()=>{
    j.steer(j.optimal-j.target,-j.balance)
    j.tick()
  }
  while(j.air<.85)level()
  const wrists=frame=>{
    athlete.pose(frame)
    return athlete.limbs.map(l=>l.hand.quaternion.clone().normalize())
  }
  const start=wrists(j), heights=[0,0]
  for(let i=0;i<60;i++){
    level()
    athlete.pose(j)
    athlete.limbs.forEach((l,k)=>{heights[k]+=point(l.hand).y-point(athlete.body).y})
  }
  wrists(j).forEach((q,k)=>{
    assert.ok(heights[k]/60>0 && heights[k]/60<.08)
    assert.ok(q.angleTo(start[k])>.005)
  })
  const slow=Object.assign(Object.create(Jump.prototype),j)
  j.pointer(60,0)
  let peak=0
  for(let i=0;i<30;i++){
    slow.pointer(2,0)
    slow.tick()
    j.tick()
    const calm=wrists(Object.assign(Object.create(Jump.prototype),j,{wristShake:0}))
    wrists(j).forEach((q,k)=>{peak=Math.max(peak,q.angleTo(calm[k]))})
    assert.ok(slow.wristShake<.1)
  }
  assert.ok(peak>.05)
  for(let i=0;i<30;i++)j.tick()
  assert.ok(j.wristShake<.05)
})

test('Повтор воспроизводит ту же позу после посадки и смены камеры',()=>{
  const j=takeoff(50)
  j.pointer(23,51)
  while(j.air<.73)j.tick()
  j.pointer(45,0)
  for(let i=0;i<4;i++)j.tick()
  const snapshot=Object.assign(Object.create(Jump.prototype),j)
  const joints=()=>[athlete.head,athlete.body,...athlete.limbs.flatMap(l=>[l.knee,l.hand,l.ski])].map(point)
  athlete.pose(j)
  const before=joints()
  const wrists=athlete.limbs.map(l=>l.hand.quaternion.clone().normalize())
  land(j)
  athlete.pose(j,true)
  assert.ok(!athlete.suit.visible && !athlete.helmet.visible)
  athlete.pose(snapshot)
  assert.ok(athlete.suit.visible && athlete.helmet.visible)
  joints().forEach((v,i)=>assert.ok(v.distanceTo(before[i])<1e-6))
  athlete.limbs.forEach((l,i)=>assert.ok(l.hand.quaternion.clone().normalize().angleTo(wrists[i])<1e-6))
})

for(const k of hills)test('К-'+k+' — сильный толчок по всей зелёной зоне без замедления и автотолчка',()=>{
  const {early,late,cue,drive}=new Hill(k).pushWindow
  assert.ok(early-late>=.35 && cue>early)
  const clean=takeoff(k)
  assert.ok(clean.vy> -1.76 && clean.vy<.06)
  assert.ok(takeoff(k,1.2,1,0).vy<0)
  for(let i=0;i<=36;i++){
    const lead=late+(early-late)*i/36
    const j=takeoff(k,1.2,1,lead)
    assert.ok(Math.abs(j.time-Math.min(clean.time,j.left+drive))<1e-8)
    assert.equal(j.y,j.h.inrun(j.x))
    if(lead>drive+.02)assert.ok(j.x<0)
    assert.ok(j.quality>.8,lead+' с до края, сила '+j.quality)
    assert.ok(posture(j).frame>=12.8)
    assert.ok(j.vy<=.35 && j.vx>0)
  }
  for(const lead of [0,.04,.56])assert.ok(takeoff(k,1.2,1,lead).quality<.4)
})

test('Клик в начале зелёной зоны сразу загружает ноги и сдвигает отрыв вверх по разгону',()=>{
  for(const k of hills){
    const j=new Jump(new Hill(k))
    j.start()
    while(j.remaining>j.h.pushWindow.early)j.tick()
    j.press('left')
    j.press('right')
    let loaded=false
    for(let i=0;i<4;i++){
      j.tick()
      loaded ||= posture(j).load>0
    }
    assert.ok(loaded)
    while(j.time-j.left<.12)j.tick()
    assert.ok(posture(j).frame>6)
    while(j.phase==='run')j.tick()
    const middle=takeoff(k,1.2,1,.32)
    assert.ok(j.x<middle.x && middle.x<0 && takeoff(k).x===0)
    while(j.x<0){
      assert.equal(j.distance,0)
      assert.ok(j.y>=j.h.inrun(j.x))
      j.tick()
    }
    assert.ok(j.vy<0)
  }
})

test('На больших трамплинах заметное разгибание занимает около трёх метров',()=>{
  for(const [city,k] of [['almet',70],['almet',90],['tagil',90],['tagil',120]]){
    for(const lead of [.18,.32]){
      const j=new Jump(new Hill(k,city))
      j.start()
      while(j.remaining>lead)j.tick()
      j.press('left')
      j.press('right')
      let metres=0,previous=0
      while(j.phase==='run'){
        const {x,y}=j
        j.tick()
        // Interpolate where the clip passes frame 2 between physics ticks.
        const frame=posture(j).frame
        if(frame>2)metres+=Math.hypot(j.x-x,j.y-y)*(previous>=2?1:(frame-2)/(frame-previous))
        previous=frame
      }
      assert.ok(metres>2.55 && metres<3.25,city+' К'+k+' '+metres)
    }
  }
})

test('При раннем толчке лыжи отходят от стола ещё во время разгибания ног',()=>{
  for(const [city,ks] of [['almet',hills],['tagil',[40,60,90,120]]]){
    for(const k of ks){
      const j=new Jump(new Hill(k,city))
      j.start()
      while(j.remaining>.42)j.tick()
      j.press('left')
      j.press('right')
      while(j.phase==='run')j.tick()
      const leg=athlete.limbs[0]
      function clearance(){
        athlete.pose(j)
        const pin=point(leg.ski)
        return pin.y-j.h.inrun(pin.x)
      }
      let gap=clearance()
      let angle=kneeAngle(leg)
      assert.ok(angle>2.7 && angle<2.82)
      for(let i=0;i<4;i++){
        j.tick()
        const next=clearance()
        assert.ok(j.x<0 && next>gap && kneeAngle(leg)>angle,city+' К'+k)
        gap=next
        angle=kneeAngle(leg)
      }
    }
  }
})

test('Локти сгибаются в середине разгибания ног и выпрямляются к отрыву вместе с подъёмом плеч',()=>{
  for(const lead of [.44,.32,.16,.09]){
    const j=new Jump(new Hill(50))
    j.start()
    while(j.remaining>lead)j.tick()
    j.press('left')
    j.press('right')
    let peak=0
    for(;;j.tick()){
      athlete.pose(j)
      for(const leg of athlete.limbs){
        const shoulder=point(leg.arm),elbow=point(leg.elbow)
        const bend=elbow.clone().sub(shoulder).angleTo(point(leg.hand).sub(elbow))*180/Math.PI
        assert.ok(bend<=10.01)
        if(bend>peak){
          peak=bend
          if(peak>9){
            assert.ok(Math.abs(kneeAngle(leg)-Math.PI/2)<.3)
            const forearm=elbow.sub(point(leg.hand))
            assert.ok(Math.abs(Math.atan2(forearm.y,forearm.x)-posture(j).pitch)<.04)
          }
        }
        if(j.phase==='air'){
          const socket=leg.arm.parent.localToWorld(leg.armRest.clone())
          assert.ok(Math.abs(shoulder.y-socket.y-.025)<.001)
          const axis=socket.sub(point(athlete.body))
          const incline=Math.atan2(axis.y,axis.x)-j.skiAngle
          assert.ok(incline>.58 && incline<.63)
          assert.ok(bend<1)
        }
      }
      if(j.phase==='air')break
    }
    assert.ok(peak>9)
  }
})

test('Плечи плавно опускаются независимо от корпуса и при перемотке повтора',()=>{
  const j=takeoff(90,1.2,1,.42)
  function lifts(frame){
    athlete.pose(frame)
    return athlete.limbs.map(({arm,armRest})=>{
      const shift=point(arm).sub(arm.parent.localToWorld(armRest.clone()))
      assert.ok(Math.hypot(shift.x,shift.z)<.001)
      return shift.y
    })
  }
  const release=Object.assign(Object.create(Jump.prototype),j)
  const peak=lifts(j)
  for(const height of peak)assert.ok(Math.abs(height-.025)<.001)
  let previous=peak
  while(j.air<.34){
    j.tick()
    const heights=lifts(j)
    heights.forEach((value,i)=>assert.ok(value<=previous[i]+1e-6 && previous[i]-value<.0011))
    previous=heights
  }
  for(const height of previous)assert.ok(Math.abs(height)<1e-6)
  assert.deepEqual(lifts(release),peak)
})

test('После отрыва носки лыж поднимаются, а корпус продолжает ложиться вперёд без второго толчка',()=>{
  const angle=(a,b)=>Math.atan2(a.y-b.y,a.x-b.x)*180/Math.PI
  for(const k of hills)for(const lead of [.16,.32]){
    const j=takeoff(k,1.2,1,lead)
    const releaseHeight=j.y
    const leg=athlete.limbs[0]
    let initial,previous,peakSki=-Infinity
    while(j.air<=.35){
      j.steer(j.optimal-j.target,0)
      athlete.pose(j)
      const hip=point(athlete.body),shoulder=point(leg.arm)
      const torso=angle(shoulder,hip),body=angle(shoulder,point(leg.foot))
      peakSki=Math.max(peakSki,angle(tip(leg),point(leg.ski)))
      const at='К-'+k+' через '+Math.round(j.air*1000)+' мс'
      if(!previous)initial=torso
      else{
        assert.ok(j.vy<previous.vy && j.y<releaseHeight+.01,at)
        assert.ok(hip.x>previous.hip.x && body<previous.body,at)
        assert.ok(torso<=initial+.2,at)
        if(j.air>.05){
          assert.ok(shoulder.y<previous.shoulder.y && previous.shoulder.y-shoulder.y<.06,at)
          assert.ok(kneeAngle(leg)>175*Math.PI/180,at)
        }
      }
      previous={hip,shoulder,body,torso,vy:j.vy}
      j.tick()
    }
    assert.ok(peakSki>4 && previous.torso<initial-3,'К-'+k)
  }
})

test('На К-30 две кнопки с небольшим разбросом дают пологий выход со стола',()=>{
  const j=new Jump(new Hill(30))
  j.start()
  while(j.remaining>.33)j.tick()
  j.press('left')
  for(let i=0;i<6;i++)j.tick()
  j.press('right')
  while(j.phase==='run')j.tick()
  assert.ok(j.quality>.85)
  const releaseHeight=j.y
  let peak=0
  while(j.phase==='air'){
    j.steer(j.optimal-j.target,0)
    peak=Math.max(peak,j.clearance)
    assert.ok(j.y<releaseHeight+.01)
    j.tick()
  }
  assert.ok(peak<3.2 && j.distance>=27)
})

test('На малых трамплинах выкат поднимается к базе, на К-50 остаётся прямым',()=>{
  for(const k of [10,20,30,50]){
    const j=land(takeoff(k))
    const {h}=j
    const {height,origin,apron}=complex(h)
    assert.equal(h.flatX-h.bottomX,k===50?0:30)
    assert.equal(h.grade(h.bottomX),0)
    assert.equal(h.grade(h.flatX),0)
    for(let d=0;d<=35;d+=.25){
      const x=h.bottomX+d
      assert.ok(Math.abs(height(origin.x+x,origin.z)-origin.y-h.ground(x))<1e-6)
      const grade=(h.ground(x+.0001)-h.ground(x-.0001))/.0002
      assert.ok(Math.abs(grade-h.grade(x))<.00001)
      assert.ok(h.grade(x)>=0)
    }
    if(k===50){
      assert.equal(h.ground(h.bottomX),h.ground(h.bottomX+50))
      continue
    }
    assert.ok(Math.abs(Math.atan(h.grade(h.bottomX+15))*180/Math.PI-5)<.001)
    assert.ok(Math.abs(origin.y+h.ground(h.flatX)-apron.y)<1e-6)
    while(j.x<h.bottomX)j.tick()
    const speed=j.speed
    while(j.x<h.brakeX){
      assert.equal(j.plough,0)
      assert.ok(j.speed>0)
      j.tick()
    }
    assert.ok(j.speed<speed-2)
    if(k===10){
      while(j.phase==='out')j.tick()
      assert.equal(apron.z,origin.z)
      assert.ok(origin.x+j.x+1.68<apron.x)
    }
  }
})

test('На К-50 прыгун привстаёт с лавки, а в толчке бедро и голень начинают движение вместе',()=>{
  const j=new Jump(new Hill(50))
  const leg=athlete.limbs[0]
  j.start()
  const at=time=>{
    while(j.time<time)j.tick()
    athlete.pose(j)
    return kneeAngle(leg)
  }
  const seat=at(0),rise=at(.26),tuck=at(.72)
  assert.ok(rise>seat+.12 && rise>tuck+.25)
  while(j.remaining>.20)j.tick()
  j.press('left')
  j.press('right')
  const shin=()=>{
    const axis=point(leg.knee).sub(point(leg.foot))
    return Math.atan2(axis.y,axis.x)-posture(j).pitch
  }
  const start=shin(),t=j.time
  const early=at(t+.083)
  assert.ok(early>tuck && early<tuck+.13 && shin()>start+.008)
  const middle=at(t+.125)
  const late=at(t+.167)
  assert.ok(late-middle>middle-early)
})

test('На К-90 плавная тяга мыши на себя продлевает полёт после пологого отрыва',()=>{
  function jump(pull){
    const j=takeoff(90)
    assert.ok(j.vy> -1.76 && j.vy< -1.65)
    j.pointer(0,(j.optimal-j.target)/.006)
    let peak=0
    while(j.phase==='air'){
      if(pull && j.air>.45 && j.untilLand>.5)j.pointer(0,.32)
      peak=Math.max(peak,j.clearance)
      j.tick()
    }
    assert.ok(peak<5.7)
    return j
  }
  const still=jump(false),active=jump(true)
  assert.ok(active.average>.94 && still.average<.8)
  assert.ok(active.distance>still.distance+10)
})

test('На малой скорости и после толчка одной ногой лыжи дальше от корпуса',()=>{
  function gap(k,one=false){
    const j=new Jump(new Hill(k))
    j.start()
    while(j.remaining>.16)j.tick()
    j.press('left')
    if(!one)j.press('right')
    while(j.air<.72){
      j.steer(j.optimal-j.target,-j.balance)
      j.tick()
    }
    athlete.pose(j)
    return athlete.limbs.reduce((sum,l)=>sum+(point(l.arm).y-point(l.ski).y)*.5,0)
  }
  const [small,medium,large,fifty,seventy,ninety]=hills.map(k=>gap(k))
  assert.ok(small>medium && medium>large && large>fifty && fifty>seventy)
  assert.ok(Math.abs(seventy-ninety)<.005)
  assert.ok(gap(90,true)>ninety+.035)
})

test('При смене крена ближняя нога сужает V и подтягивает лыжу, дальняя раскрывается',()=>{
  const j=takeoff(90)
  while(j.air<.8){j.steer(j.optimal-j.target,-j.balance);j.tick()}
  for(const sign of [1,-1,1]){
    j.pointer((sign*.32-j.balance)/.004,0)
    for(let i=0;i<10;i++)j.tick()
    athlete.pose(j)
    const near=athlete.limbs.find(l=>l.s===sign)
    const far=athlete.limbs.find(l=>l.s!==sign)
    assert.ok(Math.abs(point(near.foot).z)+.05<Math.abs(point(far.foot).z))
    assert.ok(Math.abs(tip(near).z)+.1<Math.abs(tip(far).z))
    const gap=l=>point(l.arm).y-point(l.ski).y
    assert.ok(gap(near)+.05<gap(far))
    for(const l of athlete.limbs){
      assert.ok(tip(l).y>point(l.ski).y)
      assert.ok(kneeAngle(l)>3)
    }
  }
})

test('На К-90 таз уходит вперёд над ботинками, плечи после отрыва не подскакивают',()=>{
  const j=takeoff(90)
  const leg=athlete.limbs[0]
  athlete.pose(j)
  const hip=point(athlete.body),boot=point(leg.foot)
  assert.ok(hip.x-boot.x>.40 && hip.x-boot.x<.43 && hip.y-boot.y<.78)
  let height=point(leg.arm).y
  while(j.air<.2){
    j.tick()
    athlete.pose(j)
    const next=point(leg.arm).y
    assert.ok(next<=height+.001 && next>height-.04)
    height=next
  }
})

test('Носки лыж трижды прогибаются с затуханием, крепления остаются на месте',()=>{
  const j=takeoff(90)
  const sample=time=>{
    while(j.air<time)j.tick()
    athlete.pose(j)
    athlete.updateMatrixWorld(true)
    return athlete.limbs.flatMap(leg=>leg.blades.map(mesh=>{
      const x=mesh.geometry.attributes.position
      const weight=mesh.morphTargetInfluences[0]
      let tipDrop=0
      for(let i=0;i<x.count;i++){
        const bent=mesh.getVertexPosition(i,point(mesh))
        mesh.morphTargetInfluences[0]=0
        const base=mesh.getVertexPosition(i,point(mesh))
        mesh.morphTargetInfluences[0]=weight
        const drop=base.y-bent.y
        if(x.getX(i)<.23)assert.ok(Math.abs(drop)<1e-6)
        if(x.getX(i)>1.67)tipDrop=drop
      }
      return tipDrop
    }))
  }
  const edge=sample(0),peak=sample(.033)
  const rebounds=[.125,.215,.305,.395,.485].map(sample)
  const settled=sample(.54)
  assert.equal(peak.length,4)
  peak.forEach((value,i)=>{
    assert.ok(edge[i]>.04 && edge[i]<value)
    assert.ok(value>.08 && value<.09)
    let previous=value
    for(const bounce of rebounds){
      const ratio=bounce[i]/previous
      assert.ok(ratio<-.52 && ratio>-.64)
      previous=bounce[i]
    }
    assert.ok(Math.abs(settled[i])<1e-6)
  })
  const missed=takeoff(90,1.2,1,0)
  athlete.pose(missed)
  for(const leg of athlete.limbs)for(const mesh of leg.blades)assert.equal(mesh.morphTargetInfluences[0],0)
})

test('К-90 и К-120 — низкий выход и выигрыш в дальности по всей зелёной зоне',()=>{
  for(const [city,k] of [['almet',90],['tagil',90],['tagil',120]]){
    function fly(error){
      const j=new Jump(new Hill(k,city),0)
      j.start()
      while(j.phase==='run'){
        if(j.remaining<=j.h.pushWindow.drive){j.press('left');j.press('right')}
        j.tick()
      }
      let peak=0
      while(j.phase==='air'){
        j.steer(j.optimal+error-j.target,0)
        if(j.untilLand<.3)j.press('left')
        peak=Math.max(peak,j.clearance)
        j.tick()
      }
      return {peak,distance:j.distance}
    }
    const center=fly(0)
    assert.ok(center.peak<k*.06)
    assert.ok(center.distance>k)
    for(const side of [-1,1]){
      const inside=fly(side*.16),outside=fly(side*.28)
      assert.ok(inside.distance>=center.distance*.92)
      assert.ok(inside.distance>outside.distance+k*.12)
    }
  }
})

test('При раннем нажатии разножка начинается в воздухе и завершается к касанию',()=>{
  for(const side of ['left','right'])for(const city of ['almet','tagil']){
    const j=new Jump(new Hill(city==='tagil'?120:90,city),1.2,1)
    j.start()
    while(j.phase==='run'){
      if(j.remaining<=.16 && j.left===null){j.press('left');j.press('right')}
      j.tick()
    }
    let previous=0,mid
    while(j.phase==='air'){
      j.steer(j.optimal-j.target,0)
      if(j.untilLand<.60)j.press(side)
      if(j.landing!==null){
        athlete.pose(j)
        const front=athlete.limbs.find(l=>l.s===j.frontFoot)
        const rear=athlete.limbs.find(l=>l.s!==j.frontFoot)
        const stride=point(front.ski).x-point(rear.ski).x
        assert.ok(Math.abs(stride-previous)<.026)
        if(j.untilLand<.21 && !mid)mid=stride
        previous=stride
      }
      j.tick()
    }
    assert.ok(mid>.28 && mid<.52)
    assert.ok(previous>.55 && j.telemark)
  }
})

test('Отклонение задней лыжи меняется от прыжка к прыжку и повторяется при перемотке',()=>{
  const j=land(takeoff(90),'left',.55)
  while(j.runout<.16)j.tick()
  function rear(seed){
    j.motionSeed=seed
    athlete.pose(j)
    return point(athlete.limbs.find(l=>l.s!==j.frontFoot).ski)
  }
  const arc=rear(13.1),clean=rear(13.9)
  assert.ok(arc.z-clean.z>.02)
  assert.ok(arc.distanceTo(rear(13.1))<1e-6)
  while(j.runout<.55)j.tick()
  assert.ok(rear(13.1).distanceTo(rear(13.9))<1e-6)
})

test('Позже отпущенная кнопка приподнимает только свою руку на выходе со стола',()=>{
  function launch(delay,mouse=true){
    const j=new Jump(new Hill(90))
    j.start()
    while(j.remaining>.16)j.tick()
    j.press('left',mouse)
    j.press('right',mouse)
    const first=delay>0?'left':'right'
    j.releaseMouse(first,100)
    for(let i=0;i<Math.round(Math.abs(delay)*.12);i++)j.tick()
    j.releaseMouse(first==='left'?'right':'left',100+Math.abs(delay))
    while(j.phase==='run')j.tick()
    return j
  }
  function hands(j){
    while(j.air<.18)j.tick()
    athlete.pose(j)
    return athlete.limbs.map(l=>point(l.hand))
  }
  const clean=launch(0),base=hands(clean)
  for(const j of [launch(5),launch(50,false)]){
    hands(j).forEach((v,i)=>assert.ok(v.distanceTo(base[i])<1e-6))
  }
  for(const side of [-1,1]){
    const j=launch(side*50),raised=hands(j)
    const snapshot=Object.assign(Object.create(Jump.prototype),JSON.parse(JSON.stringify({...j,h:undefined})),{h:j.h})
    const index=side<0?0:1
    const delta=raised[index].clone().sub(base[index])
    assert.ok(delta.y>.14 && side*delta.z>.1)
    assert.ok(raised[1-index].distanceTo(base[1-index])<1e-6)
    const other=launch(0)
    while(j.air<.70)j.tick()
    while(other.air<.70)other.tick()
    const returned=hands(j)
    hands(other).forEach((v,i)=>assert.ok(v.distanceTo(returned[i])<1e-6))
    hands(snapshot).forEach((v,i)=>assert.ok(v.distanceTo(raised[i])<1e-6))
    land(j)
    land(other)
    for(const key of ['distance','style','quality','balance','x','y','air','speed'])assert.equal(j[key],other[key])
  }
})

test('После касания плечи ещё немного идут вперёд и возвращаются вместе с подъёмом',()=>{
  const j=land(takeoff(90))
  function angle(time){
    while(j.runout<time)j.tick()
    return torsoAngle(j)
  }
  const contact=angle(0),knees=angle(.085),lean=angle(.14),rise=angle(.32)
  assert.ok(contact-knees>.06 && knees-lean>.01)
  assert.ok(lean<rise && rise<angle(.58))
})

test('После замаха руки возвращаются вместе или с задержкой любой из рук',()=>{
  const j=takeoff(90)
  function difference(seed){
    j.motionSeed=seed
    athlete.pose(j)
    const [left,right]=athlete.limbs
    return point(left.hand).y-point(right.hand).y
  }
  for(const seed of [0,6,9])assert.ok(Math.abs(difference(seed))<.001)
  while(j.air<.26)j.tick()
  const together=difference(0),left=difference(6),right=difference(9)
  assert.ok(Math.abs(together)<.02 && left-together>.04 && together-right>.04)
  assert.ok(Math.abs(difference(6)-left)<1e-6)
  while(j.air<.56)j.tick()
  for(const seed of [0,6,9]){
    j.motionSeed=seed
    assert.equal(posture(j).leftSweep+posture(j).rightSweep,0)
  }
})

test('После схода с лавки прыгун может чуть привстать и снова сесть, сохраняя скорость и контакт лыж',()=>{
  function sample(seed){
    const j=new Jump(new Hill(50))
    j.motionSeed=seed
    j.start()
    const bends=[]
    for(let i=0;i<=330;i++){
      athlete.pose(j)
      const pitch=posture(j).pitch
      for(const leg of athlete.limbs){
        const pin=point(leg.ski).sub(athlete.position)
        assert.ok(Math.abs(pin.y*Math.cos(pitch)-pin.x*Math.sin(pitch)-.032)<.002)
      }
      bends.push(kneeAngle(athlete.limbs[0]))
      j.tick()
    }
    return {bends,speed:j.speed}
  }
  const direct=sample(0),settle=sample(93.4)
  const baseline=direct.bends.at(-1)
  assert.ok(direct.bends.slice(96).every(angle=>Math.abs(angle-baseline)<.001))
  const peak=Math.max(...settle.bends.slice(96))
  assert.ok(peak-baseline>.03 && peak-baseline<.08)
  assert.equal(settle.bends.at(-1),baseline)
  assert.equal(settle.speed,direct.speed)
  assert.deepEqual(settle,sample(93.4))
})

test('Повторный подъём на разгоне встречается в 10% попыток в разное время',()=>{
  const j=new Jump(new Hill(50))
  j.start()
  const peaks=[]
  for(let seed=0;seed<100;seed++){
    j.motionSeed=seed+.5
    let peak=0,at=0
    for(let i=96;i<=330;i++){
      j.time=i/120
      const {rise}=posture(j)
      if(rise>peak){peak=rise;at=j.time}
    }
    if(peak)peaks.push(at)
  }
  assert.equal(peaks.length,10)
  assert.ok(Math.max(...peaks)-Math.min(...peaks)>.4)
})

test('К120 — на выполаживании растёт подсед, на две лыжи можно сесть дальше',()=>{
  function attempt(gate,lead){
    const j=new Jump(new Hill(120,'tagil',gate),0,1)
    j.start()
    while(j.phase==='run'){
      if(j.remaining<=j.h.pushWindow.drive && j.left===null){ j.press('left'); j.press('right') }
      j.tick()
    }
    if(lead===0){
      while(j.phase==='air'){
        j.steer(j.optimal-j.target,0)
        if(j.untilLand<.17){j.press('left');j.press('right')}
        j.tick()
      }
      return j
    }
    return land(j,'left',lead)
  }
  const normal=attempt(6,.17),deep=attempt(16,.17)
  const split=attempt(20,.17),parallel=attempt(20,0)
  assert.ok(attempt(32,0).fallen)
  assert.ok(normal.telemark && deep.telemark)
  assert.ok(normal.landingLoad<deep.landingLoad && deep.landingLoad<1)
  assert.ok(split.fallen && split.unstable && split.landingLoad>1)
  assert.ok(!parallel.fallen && !parallel.unstable && !parallel.telemark)
  for(const j of [normal,deep,split])while(j.runout<.08)j.tick()
  assert.equal(posture(normal).flex,0)
  assert.ok(posture(deep).flex>.4 && posture(split).flex>posture(deep).flex)
  while(split.runout<.55)split.tick()
  athlete.pose(split)
  assertFallStance()
  assert.ok(point(athlete.body).y-athlete.position.y<.5)
  assert.ok(!split.canRestart)
  while(split.phase==='out'){
    assert.ok(split.time<25)
    assert.equal(split.plough,0)
    if(split.runout>.7)assert.ok(split.canRestart)
    split.tick()
  }
  assert.equal(split.speed,0)
  assert.equal(posture(split).fall,1)
})

test('К90 — колени уходят назад до отрыва, лыжи подходят постепенно',()=>{
  const j=new Jump(new Hill(90),1.2,1)
  const leg=athlete.limbs[0]
  j.start()
  let knee,hip
  while(j.phase==='run'){
    if(j.remaining<=.16 && j.left===null){j.press('left');j.press('right')}
    if(!knee && posture(j).frame>=11){
      athlete.pose(j)
      knee=point(leg.knee).x-point(leg.foot).x
      hip=point(athlete.body).x-point(leg.foot).x
    }
    j.tick()
  }
  athlete.pose(j)
  assert.ok(point(leg.knee).x-point(leg.foot).x<knee-.04)
  assert.ok(point(athlete.body).x-point(leg.foot).x<hip+.13)
  while(j.air<.15){j.steer(j.optimal-j.target,0);j.tick()}
  assert.ok(posture(j).ski<0)
  while(j.air<.56)j.tick()
  assert.ok(posture(j).flight<.9)
  while(j.air<.71)j.tick()
  assert.equal(posture(j).flight,1)
})

test('Альметьевск — с пятой лавки можно долететь до К70 и К90 в штиль',()=>{
  for(const k of [70,90]){
    function fly(gate,lead){
      const j=new Jump(new Hill(k,'almet',gate),0,1)
      j.start()
      while(j.phase==='run'){
        if(j.remaining<=lead && j.left===null){j.press('left');j.press('right')}
        j.tick()
      }
      j.pointer(0,(j.optimal-j.target)/.006)
      while(j.phase==='air'){
        if(j.air>.45 && j.untilLand>.5)j.pointer(0,.32)
        if(j.untilLand<.27)j.press('left')
        j.tick()
      }
      return j.distance
    }
    assert.ok(fly(5,.18)>=k)
    assert.ok(fly(10,.18)>k*1.18)
    assert.ok(fly(10,.42)>=k*.97)
  }
})

test('Две кнопки с разницей до 60 мс дают параллельную посадку в любом порядке',()=>{
  for(const first of ['left','right'])for(const ticks of [0,5,7,9]){
    const j=takeoff(90)
    while(j.untilLand>.32){ j.steer(j.optimal-j.target,0); j.tick() }
    j.press(first,true)
    for(let i=0;i<ticks;i++)j.tick()
    j.press(first==='left'?'right':'left',true)
    while(j.phase==='air')j.tick()
    assert.equal(j.parallel,ticks<=7)
    assert.equal(j.telemark,ticks>7)
    assert.ok(!j.fallen)
    if(j.parallel){
      assert.equal(posture(j).telemark,0)
      athlete.pose(j)
      const [a,b]=athlete.limbs
      assert.ok(Math.abs(point(a.ski).x-point(b.ski).x)<.001)
    }
  }
})

function assertFallStance(){
  for(const leg of athlete.limbs){
    const lateral=bone=>point(bone).z*leg.s
    assert.ok(lateral(leg.thigh)<lateral(leg.knee))
    assert.ok(lateral(leg.knee)<lateral(leg.foot))
    assert.ok(lateral(leg.ski)>.32 && tip(leg).z*leg.s>.55)
    assert.ok(kneeAngle(leg)>Math.PI/2)
  }
}

test('Без команды посадки прыгун падает вперёд и скользит до остановки',()=>{
  for(const k of hills){
    const j=land(takeoff(k),'left',0)
    assert.ok(j.missedLanding && j.fallen && j.unstable && !j.telemark)
    while(j.runout<.45){
      j.tick()
      athlete.pose(j)
      for(const leg of athlete.limbs){
        assert.ok(athlete.worldToLocal(point(leg.knee)).y>.05)
        assert.ok(point(leg.ski).z*leg.s>.1)
      }
    }
    assertFallStance()
    const head=point(athlete.head)
    assert.ok(head.x>point(athlete.body).x+.4)
    for(const leg of athlete.limbs)assert.ok(point(leg.hand).x>head.x)
    while(j.phase==='out'){
      assert.ok(j.time<25)
      assert.equal(j.plough,0)
      j.tick()
    }
    assert.equal(j.speed,0)
    assert.equal(posture(j).dive,1)
  }
})

test('После срыва тело разворачивается, лыжи скользят отдельно и перематываются вместе с повтором',()=>{
  const j=land(takeoff(90),'left',0)
  const frame=()=>Object.assign(Object.create(Jump.prototype),j)
  const sample=f=>{
    athlete.pose(f)
    return [point(athlete.head),...athlete.limbs.map(l=>point(l.ski))]
  }
  const impact=frame(),start=sample(impact)
  while(j.runout<.41)j.tick()
  assert.equal(j.looseSkis.filter(Boolean).length,1)
  while(j.runout<1.4)j.tick()
  const slide=frame(),points=sample(slide)
  assert.ok(Math.abs(points[0].z-point(athlete.body).z)>.3)
  for(const [i,leg] of athlete.limbs.entries()){
    const ski=points[i+1]
    assert.ok(leg.boots.length)
    for(const {mesh} of leg.boots){
      const binding=mesh.skeleton.bones.indexOf(leg.ski)
      assert.ok(!mesh.geometry.attributes.skinIndex.array.includes(binding))
    }
    assert.ok(ski.distanceTo(point(leg.foot))>1)
    assert.ok(Math.abs(ski.y-j.h.ground(ski.x))<.06)
  }
  while(j.phase==='out' && j.time<25)j.tick()
  assert.equal(j.phase,'result')
  assert.ok(j.looseSkis.every(s=>s.speed===0))
  assert.ok(Math.abs(j.looseSkis[0].x-j.looseSkis[1].x)>2)
  sample(j)
  for(const [f,expected] of [[impact,start],[slide,points]]){
    sample(f).forEach((v,i)=>assert.ok(v.distanceTo(expected[i])<1e-6))
  }
})
