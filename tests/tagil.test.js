import {PerspectiveCamera,Vector3,Raycaster} from 'three'
import {course} from '../src/course.js'
import {orbitCamera} from '../src/world.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {Hill,Jump} from '../src/physics.js'
import {tagilSite} from '../src/tagil.js'
import {tagilHills} from '../src/tagilProfile.js'

test('Два К-90 используют разные профили и площадки',()=>{
  const almet=new Hill(90), tagil=new Hill(90,'tagil')
  assert.ok(almet.retro && !tagil.retro)
  assert.notEqual(almet.length,tagil.length)
  const {origin,lanes}=tagilSite(tagil)
  assert.equal(origin.h,tagil)
  assert.deepEqual(lanes.map(l=>l.h.k),[40,60,90,120])
  for(const l of lanes)assert.equal(l.y+l.h.ground(l.h.bottomX),0)
})

for(const k of tagilHills){
  const h=new Hill(k,'tagil')
  test('Аист К-'+k+' — стыки профиля и положение красной линии',()=>{
    assert.ok(Math.abs(h.distance(h.n)-k)<.001)
    assert.ok(Math.abs(h.atDistance(k)-h.n)<.051)
    assert.equal(Math.abs(h.inrun(0)),0)
    assert.equal(h.ground(0),-h.drop)
    for(const x of [h.transition,h.n,h.bottomX]){
      for(const d of [-.0001,.0001]){
        assert.ok(Math.abs((h.ground(x+d)-h.ground(x))/d-h.grade(x))<.0001)
      }
    }
  })
  test('Аист К-'+k+' — прыжок и остановка перед трибунами',()=>{
    const site=tagilSite(h)
    for(const wind of [-1,0,2.4]){
      const j=new Jump(h,wind)
      j.start()
      for(let i=0;i<5000 && j.phase!=='result';i++){
        if(j.phase==='run' && j.remaining<=.2){
          j.press('left')
          j.press('right')
        }
        if(j.phase==='air'){
          j.target=j.optimal
          if(j.untilLand<.3)j.press('left')
        }
        j.tick()
      }
      assert.equal(j.phase,'result')
      assert.ok(j.distance>=k*.95 && j.distance<h.hs+(k===120?10:6))
      assert.ok(j.x>h.bottomX && site.origin.x+j.x<site.finish)
    }
  })
}

test('Аист — все четыре выката поднимаются к одной дороге, за трибунами склон уходит вниз',()=>{
  const site=tagilSite(new Hill(120,'tagil'))
  assert.ok(site.crest>12.9 && site.crest<13.1)
  for(const {h,x,z,y} of site.lanes){
    assert.ok(Math.abs(Math.atan(h.grade(h.bottomX+40))*180/Math.PI-8.5)<.001)
    assert.equal(h.grade(h.bottomX),0)
    assert.equal(h.grade(h.flatX),0)
    assert.ok(Math.abs(x+h.flatX-site.finish)<1e-8)
    assert.ok(Math.abs(y+h.ground(h.flatX)-site.crest)<1e-8)
    for(let d=h.bottomX+1;d<h.flatX;d++){
      assert.ok(h.grade(d)>0)
      assert.ok(Math.abs((h.ground(d+.01)-h.ground(d-.01))/.02-h.grade(d))<.0001)
      assert.ok(Math.abs(site.height(x+d,z)-(y+h.ground(d)-.29))<1e-8)
    }
  }
  assert.ok(site.height(site.finish+105,-82)<site.height(site.finish+5,-82)-10)
})

test('Тренерские площадки обращены к своим столам на высоте глаз',()=>{
  const {coaches,lanes}=tagilSite(new Hill(90,'tagil'))
  const [shared,normal,large]=coaches
  assert.deepEqual(coaches.map(c=>c.lane.h.k),[60,90,120])
  assert.ok(shared.z>lanes[0].z)
  assert.ok(normal.z<lanes[2].z && normal.z>lanes[3].z)
  assert.equal(normal.levels,2)
  for(const c of [normal,large])assert.equal(c.x,c.lane.x)
  assert.ok(large.z<lanes[3].z && large.levels>normal.levels)
  for(const c of coaches)assert.ok(Math.abs(c.deck+1.6-c.lane.y)<.001)
})

test('На дальнем ракурсе перед зоной толчка видны спортсмен и край стола',()=>{
  for(const k of tagilHills){
    const h=new Hill(k,'tagil'),j=new Jump(h),site=tagilSite(h)
    j.start()
    while(j.remaining>.55)j.tick()
    for(const aspect of [16/9,9/16]){
      const camera=new PerspectiveCamera()
      orbitCamera(camera,j,site,aspect,{yaw:.5,elevation:.22,distance:22})
      camera.updateMatrixWorld()
      for(const point of [new Vector3(j.x,j.y+1,0),new Vector3(0,0,0)]){
        point.project(camera)
        assert.ok(Math.abs(point.x)<1 && Math.abs(point.y)<1 && point.z<1)
      }
    }
  }
})

test('К-40 и К-60 — после метража остаются только внешние борта общего выката',()=>{
  for(const k of [40,60]){
    const {outrun,lanes,finish}=tagilSite(new Hill(k,'tagil'))
    const {small,medium,merge,low,high}=outrun
    assert.deepEqual(lanes.map(l=>l.innerSide),[-1,1,undefined,undefined])
    for(const lane of [small,medium]){
      const {h,x}=lane
      const end=h.atDistance(h.hs+6)
      assert.ok(lane.boardEnd>end && lane.boardEnd-end<.5)
      assert.ok(lane.boardEnd<=lane.merge && lane.merge<h.bottomX)
      assert.equal(x+lane.merge,merge)
      assert.ok(Math.abs(x+h.flatX-finish)<1e-8)
    }
    assert.equal(high-low,30)
  }
})

test('Судейская К-90 стоит вне линии кресел, из обоих окон видны стол и склон',t=>{
  const h=new Hill(90,'tagil')
  const scene=buildScene(t,h)
  const {judges90:j,origin}=scene.userData.site
  const chairEdge=14.9-1.92/2
  assert.ok(chairEdge-(j.z+j.width/2+.12)>.6)
  assert.ok(j.z-j.width/2-.16>origin.z+origin.width(j.x+j.length/2-origin.x)+1.15)
  assert.ok(j.eye<origin.y)
  for(const s of [-1,1]){
    const window=new Vector3(j.x+s*j.length/4-origin.x,j.eye-(s+1)*.68-origin.y,j.z-j.width/2-.25-origin.z)
    for(const x of [0,5,20,40,60,h.n,h.atDistance(h.hs)]){
      const delta=new Vector3(x,x===0?.12:h.ground(x)+.25,0).sub(window)
      const ray=new Raycaster(window,delta.clone().normalize(),0,delta.length()-.05)
      assert.equal(ray.intersectObject(scene).length,0)
    }
  }
})

function buildScene(t,h){
  const previous=globalThis.document
  t.after(()=>{if(previous)globalThis.document=previous;else delete globalThis.document})
  globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},fillText(){}})})}
  const scene=course(h)
  scene.updateMatrixWorld(true)
  return scene
}

test('К-90 и К-120 — закрытые ступени, проход до домика и перила только над обрывом',t=>{
  const scene=buildScene(t,new Hill(120,'tagil'))
  for(const {h} of scene.userData.site.lanes.slice(2)){
    const section=scene.getObjectByName('Аист К-'+h.k)
    function hit(x,y,z,dx,dy,range){
      const origin=section.localToWorld(new Vector3(x,y,z))
      return new Raycaster(origin,new Vector3(dx,dy,0),0,range).intersectObject(section).length>0
    }
    const start=-h.fullLength,w=h.track/2
    for(let i=0;i<h.gates-1;i++){
      const x=start+i*.56
      assert.ok(hit(x+.42,h.inrun(x)-.29,-w-2,-1,0,.2))
    }
    const last=start+(h.gates-1)*.56
    assert.ok(hit(last,h.inrun(last)+.98,-w-1.5,1,0,.4))
    assert.ok(!hit(last,h.inrun(last)+.98,-w-.5,1,0,.4))
    for(let d=.4;d<10.55;d+=.3)assert.ok(hit(start-d,h.inrun(start)+.1,-w-2.4,0,-1,.16))
  }
})

test('К-90 и К-120 — старт с каждой лавки, полёт в штиль и при ветре',()=>{
  function fly(k,gate,wind,error=0){
    const h=new Hill(k,'tagil',gate),j=new Jump(h,wind)
    assert.equal(h.gate,gate)
    assert.ok(Math.abs(h.fullLength-h.length-h.seatOffset-(h.gates-gate)*h.gateSpacing)<1e-8)
    j.start()
    while(j.phase==='run'){
      if(j.remaining<=.2){j.press('left');j.press('right')}
      j.tick()
    }
    const speed=j.speed*3.6
    while(j.phase==='air'){
      j.steer(j.optimal+error-j.target,0)
      if(j.untilLand<.3)j.press('left')
      j.tick()
    }
    assert.ok(j.distance<=h.lastMark && j.x<h.bottomX)
    return {speed,distance:j.distance}
  }
  for(const k of [90,120]){
    const {gates}=new Hill(k,'tagil')
    let previous=0
    for(let gate=1;gate<=gates;gate++){
      const {speed}=fly(k,gate,0)
      assert.ok(speed>previous)
      previous=speed
    }
    for(const n of [1,6,12,gates]){
      const clean=fly(k,n,0)
      assert.ok(fly(k,n,-2.5).distance<clean.distance)
      assert.ok(fly(k,n,2.5).distance>clean.distance)
      assert.ok(clean.distance>fly(k,n,0,.28).distance+k*.12)
    }
  }
  const eight=fly(120,8,0)
  assert.ok(eight.speed>86 && eight.speed<89)
  assert.ok(fly(120,5,0).distance>=125)
  assert.ok(fly(120,27,0).distance>140)
  assert.ok(fly(90,18,0).distance>100)
})

test('Навес стоит на четырёх трубах только над площадками К-90 и К-120',t=>{
  const scene=buildScene(t,new Hill(90,'tagil'))
  for(const {h} of scene.userData.site.lanes){
    const section=scene.getObjectByName('Аист К-'+h.k)
    const posts=section.children.find(m=>m.geometry?.type==='CylinderGeometry')
    assert.equal(posts?.count??0,h.k>=90?4:0)
    if(h.k<90)continue
    for(let i=0;i<h.gates;i++){
      const x=-h.fullLength+i*h.gateSpacing
      const covered=z=>{
        const origin=section.localToWorld(new Vector3(x,h.inrun(x)+2,z))
        return new Raycaster(origin,new Vector3(0,1,0),.8,1.2).intersectObject(section).length>0
      }
      assert.ok(covered(-h.track/2-1.55))
      for(const z of [0,-h.track/2+.05,h.track/2-.05])assert.ok(!covered(z),[h.k,i,z].join(' '))
    }
  }
})

test('К120 — при плавной тяге мыши ранний толчок не обрывает полёт',()=>{
  function distance(gate,lead){
    const j=new Jump(new Hill(120,'tagil',gate),0)
    j.start()
    while(j.phase==='run'){
      if(j.remaining<=lead && j.left===null){j.press('left');j.press('right')}
      j.tick()
    }
    while(j.phase==='air'){
      if(j.air>=.18 && j.air<.31)j.pointer(0,3)
      else if(j.air>.45 && j.untilLand>.5)j.pointer(0,.32)
      if(j.untilLand<.27)j.press('left')
      j.tick()
    }
    return j.distance
  }
  for(const lead of [.18,.32,.42]){
    const low=distance(6,lead),high=distance(20,lead),top=distance(32,lead)
    assert.ok(low>=133 && low<=139)
    assert.ok(high>=150 && high>low)
    assert.ok(top>high && top>=158)
  }
})
