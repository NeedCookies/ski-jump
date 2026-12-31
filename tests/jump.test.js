import test from 'node:test'
import assert from 'node:assert/strict'
import {Hill,Jump,step,hills,difficulty} from '../src/physics.js'
import {complex,stairEnd,stairLevel} from '../src/terrain.js'
import {tagilSite} from '../src/tagil.js'
import {posture} from '../src/pose.js'
import {athlete as a,point,kneeAngle,tip,torsoAngle} from './athlete.js'
import {course} from '../src/course.js'
import {maidan,race,roadZ,ice} from '../src/valley.js'
import {gates,judge} from '../src/k50.js'
import {metreMarks} from '../src/metres.js'
import {followCamera,orbitCamera,FreeCamera,spectatorCamera} from '../src/world.js'
import {PerspectiveCamera, Vector3, Raycaster} from 'three'

// Only text labels use the DOM. All geometry, joints and projection matrices are real.
globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},fillText(){}})})}
const degrees=angle=>angle*180/Math.PI

for(const k of hills) {
  const h=new Hill(k)
  test('К-'+k+' — рельеф, опоры и соседние дорожки',()=>{
    const {lanes,height}=complex(h)
    assert.equal(lanes.length,h.retro?2:4)
    for(const lane of lanes) {
      const t=lane.h
      for(let x=-t.length;x<0;x+=.05) {
        const [px,pz]=t.retro?lane.toWorld(x,0):[lane.x+x,lane.z]
        const clearance=lane.y+t.inrun(x)-height(px,pz)
        if(t.k===70){
          assert.ok(clearance>=.3999)
          if(x>=-18 && x<=-3)assert.ok(Math.abs(clearance-.4)<1e-6)
          if(x<=-38)assert.ok(clearance>10)
        }else if(t.k===90){
          if(x<=stairEnd)assert.ok(lane.y+stairLevel(t,x)>height(px,pz)+.05)
          assert.ok(clearance>(x<=stairEnd?3.6:3.2))
        }else if(t.k===50 && x<5-t.length) assert.ok(clearance>.085 && clearance<2.3)
        else assert.ok(Math.abs(clearance-.085)<.00001)
      }
    }
    const scene=course(h)
    scene.traverse(obj=>{
      if(obj.isInstancedMesh) {
        assert.ok(obj.count<=obj.instanceMatrix.count)
        obj.computeBoundingSphere()
        assert.ok(Number.isFinite(obj.boundingSphere.radius))
      }
    })
  })
  test('К-'+k+' — низкая стойка, толчок до кромки, полёт, телемарк',()=>{
    const j=new Jump(h)
    const camera=new PerspectiveCamera(65,1,.04,500)
    let atLip, before
    j.start()
    while(j.phase!=='result') {
      assert.ok(j.time<16)
      const p=posture(j)
      if(j.phase==='run' && p.seat===0 && j.left===null) {
        if(Math.round(j.time/step)%6===0){
          const lean=degrees(torsoAngle(j)-p.ski)
          assert.ok(lean>20 && lean<24)
          const knee=degrees(kneeAngle(a.limbs[0]))
          assert.ok(knee>52 && knee<55)
        }
        if(j.remaining<=.16) { j.press('left');j.press('right') }
      }
      if(j.phase==='run') before=p.frame
      if(j.phase==='air') {
        if(!atLip) {
          a.pose(j)
          atLip=degrees(kneeAngle(a.limbs[0]))
          assert.ok(atLip>165 && atLip<172)
          assert.ok(Math.abs(p.frame-14)<.3 && Math.abs(p.frame-before)<1.5)
        }
        j.steer(j.optimal-j.target,0)
        if(j.untilLand<.27) j.press('left')
      }
      if(Math.round(j.time/step)%6===0){
        a.pose(j,false)
        a.updateMatrixWorld()
        for(const limb of a.limbs) {
          const knee=point(limb.knee)
          assert.ok(Math.abs(knee.distanceTo(point(limb.thigh))-limb.a)<.001)
          assert.ok(Math.abs(knee.distanceTo(point(limb.foot))-limb.b)<.001)
          if(j.phase!=='air'){
            const pin=point(limb.ski).sub(a.position).applyAxisAngle(new Vector3(0,0,1),-p.pitch)
            assert.ok(Math.abs(pin.y-.032)<.003,'Высота крепления '+pin.y)
          }
        }
        a.traverse(o=>assert.ok(o.matrixWorld.elements.every(Number.isFinite)))
        for (const mode of [0,1]) {
          followCamera(camera,j,mode,16/9)
          camera.updateMatrixWorld()
          const projected=point(a.head).project(camera)
          assert.ok(Math.abs(projected.x)<1 && Math.abs(projected.y)<1 && projected.z<1)
        }
      }
      j.tick()
    }
    assert.ok(atLip)
    assert.ok(j.quality>.99)
    assert.ok(j.telemark)
    assert.ok(j.distance>=k*.9 && j.distance<k*(h.retro?1.30:1.25))
    console.log('К-'+k, j.distance+' м, колено на отрыве',Math.round(atLip)+'°')
  })
}

test('От выката К-50 влево идут Майдан, дорога, обе прямые ипподрома и берег',()=>{
  const scene=course(new Hill(50))
  scene.updateMatrixWorld()
  const {origin,slopes}=scene.userData.site
  const edge=origin.z-slopes.at(-1).width(maidan.x-origin.x)
  const gap=edge-(maidan.z+maidan.radius)
  assert.ok(gap>0 && gap<10)
  assert.ok(Math.abs(2*race.straight+2*Math.PI*race.radius-1200)<.01)
  const height=z=>{
    const eye=new Vector3(maidan.x-origin.x,80-origin.y,z-origin.z)
    const ray=new Raycaster(eye,new Vector3(0,-1,0))
    return ray.intersectObject(scene)[0].point.y+origin.y
  }
  assert.ok(height(maidan.z+maidan.radius-2)>9)
  assert.ok(Math.abs(height(maidan.z-20)-maidan.y)<.2)
  assert.ok(height(maidan.z-maidan.straight-5)>12)
  const road=height(roadZ+1)
  assert.ok(road<maidan.y && road>race.y)
  for(const s of [-1,1]){
    const track=height(race.z+s*race.radius)
    assert.ok(track>race.y && track<race.y+.2)
  }
  assert.ok(Math.abs(height(-540)-ice)<.01)
})

test('К-50 — три лавки над лыжнёй, снежные края ложбины и судейская справа',()=>{
  const h=new Hill(50), scene=course(h)
  const {height,origin,slopes}=scene.userData.site
  const {x,z}=origin
  const benches=scene.children.filter(o=>o.userData.gate!==undefined)
  assert.equal(benches.length,3)
  for(const [i,bench] of benches.entries()){
    const p=bench.getWorldPosition(new Vector3())
    assert.ok(Math.abs(p.z)<1e-6)
    assert.ok(Math.abs(p.y-h.inrun(-h.length-gates[i])-.53)<1e-6)
    if(i>0)assert.ok(bench.position.x<benches[i-1].position.x)
  }
  for(let d=7;d<=h.length-9;d++){
    const bed=height(x-d,z)
    for(const s of [-1,1]){
      assert.equal(height(x-d,z+s*.17),bed)
      assert.equal(height(x-d,z+s*.93),bed)
      const shoulder=height(x-d,z+s*1.5)-bed
      assert.ok(shoulder>.02 && shoulder<.09)
      assert.ok(height(x-d,z+s*3.6)>bed+.55)
      assert.ok(height(x-d,z+s*6.5)>bed+1.4)
    }
  }
  const hill=slopes.find(s=>s.h===h)
  assert.ok(judge.across-.84>hill.width(judge.along))
})

test('К-50 — метраж на обоих бортах отсчитывается вдоль склона',()=>{
  const h=new Hill(50), scene=course(h)
  const marks=metreMarks(h)
  const points=scene.getObjectByName('K50 metres').geometry.attributes.position
  const {x,z}=scene.userData.site.origin
  assert.equal(marks.length,61)
  assert.equal(points.count,marks.length*8)
  for(const [i,{m}] of marks.entries()){
    assert.equal(m,10+i)
    for(const side of [0,1]){
      const start=i*8+side*4
      const d=(points.getX(start)+points.getX(start+1))/2-x
      assert.ok(Math.abs(h.distance(d)-m)<.00005)
      assert.equal(Math.sign(points.getZ(start)-z),side*2-1)
    }
  }
})

test('К-50 — каркас старта не перекрывает спортсмена',()=>{
  const h=new Hill(50), j=new Jump(h), scene=course(h)
  const camera=new PerspectiveCamera()
  scene.updateMatrixWorld()
  j.start()
  for(let i=0;i<120;i++) {
    if(i%4===0) {
      a.pose(j,false)
      const torso=point(a.spine)
      for(const mode of [0,1]) {
        followCamera(camera,j,mode,16/9)
        const dir=torso.clone().sub(camera.position)
        const ray=new Raycaster(camera.position,dir.clone().normalize(),.05,dir.length())
        assert.equal(ray.intersectObjects(scene.children).length,0)
      }
    }
    j.tick()
  }
})

// Regression for fail/fly.png and fail/landing.png. Check the actual joints
// after inverse kinematics, since the requested pose alone can look correct.
function attempt(k,lead,dx,dy,wind,spread){
  const j=new Jump(new Hill(k),wind,spread)
  j.start()
  while(j.phase==='run'){
    if(j.remaining<=lead&&j.left===null){j.press('left');j.press('right')}
    j.tick()
  }
  j.pointer(dx,dy)
  return j
}

test('В полёте обе ноги прямые и корпус близко к лыжам при любом толчке',()=>{
  for(const k of hills)for(const lead of [0,.09,.16,.28]){
    for(const [dx,dy,wind,spread] of [[0,0,1.2,1],[-210,-160,-2.5,.76],[190,230,2.5,1.25]]){
      const j=attempt(k,lead,dx,dy,wind,spread)
      let samples=0
      while(j.phase==='air'){
        if(j.air>=.24 && j.untilLand>.36){
          a.pose(j,false)
          for(const limb of a.limbs){
            const angle=kneeAngle(limb)
            assert.ok(degrees(angle)>173,'К-'+k+' согнуто колено '+degrees(angle))
            const skiNormal=new Vector3(0,1,0).applyAxisAngle(new Vector3(0,0,1),posture(j).ski)
            const separation=point(limb.arm).sub(point(limb.ski)).dot(skiNormal)
            if(posture(j).flight===1)assert.ok(separation>.12&&separation<.66,'К-'+k+' плечо '+separation)
            assert.ok(limb.s*(tip(limb).z-point(limb.ski).z)>.06)
          }
          samples++
        }
        for(let i=0;i<6&&j.phase==='air';i++)j.tick()
      }
      assert.ok(samples>0)
    }
  }
})

test('Fly 4 — на К-70 голова выше таза и на краях зелёной зоны в боковой камере',()=>{
  const j=attempt(70,.16,0,0,1.2,1)
  const camera=new PerspectiveCamera()
  let samples=0
  while(j.phase==='air' && j.untilLand>.44){
    if(j.distance>=48.8){
      followCamera(camera,j,1,825/496)
      camera.updateMatrixWorld()
      for(const error of [-.19,0,.19]){
        const frame=Object.assign(Object.create(Jump.prototype),j,{pitch:j.optimal+error})
        a.pose(frame)
        const head=point(a.head),hip=point(a.body)
        assert.ok(head.y>hip.y && head.project(camera).y>hip.project(camera).y)
      }
      samples++
    }
    j.steer(j.optimal-j.target,0)
    j.tick()
  }
  assert.ok(samples>20)
})

test('Fly 5 — на К-90 после 60 м обе лыжи выше горизонта, плечи выше таза',()=>{
  const camera=new PerspectiveCamera()
  for(const wind of [-2.5,0,.8,2.5])for(const spread of [.76,1,1.25]){
    const j=attempt(90,.16,0,0,wind,spread)
    let at69=false
    while(j.phase==='air' && j.untilLand>.44){
      if(j.distance>=60){
        if(Math.abs(j.distance-69.3)<1)at69=true
        followCamera(camera,j,1,825/496)
        camera.updateMatrixWorld()
        for(const error of [-.19,0,.07,.19])for(const balance of [-.249,0,.249]){
          const frame=Object.assign(Object.create(Jump.prototype),j,{pitch:j.optimal+error,balance,shoulderBank:balance,skiBank:balance,skiTrim:error})
          a.pose(frame)
          const where=[j.distance,wind,spread,error,balance].join(' / ')
          const shoulders=point(a.limbs[0].arm).lerp(point(a.limbs[1].arm),.5)
          const hip=point(a.body),axis=shoulders.clone().sub(hip)
          assert.ok(shoulders.y>hip.y && shoulders.project(camera).y>hip.project(camera).y,where)
          for(const leg of a.limbs){
            const base=point(leg.ski),nose=tip(leg),ski=nose.clone().sub(base)
            assert.ok(ski.y>=0 && nose.project(camera).y>=base.project(camera).y,where)
            assert.ok(Math.atan2(axis.y,axis.x)>Math.atan2(ski.y,ski.x),where)
          }
        }
      }
      for(let i=0;i<5 && j.phase==='air';i++){
        j.steer(j.optimal-j.target,0)
        j.tick()
      }
    }
    assert.ok(at69)
  }
})

test('Посадка на две лыжи и потеря равновесия с выкатом до равнины',()=>{
  for(const k of hills)for(const [dx,dy,click] of [[0,0,false],[220,-190,false],[-210,90,true]]){
    const j=attempt(k,.16,dx,dy,1.2,1)
    while(j.phase==='air'){
      if(j.untilLand<.27){
        j.press('right')
        if(!click)j.press('left')
      }
      j.tick()
    }
    if(dx!==0)assert.ok(j.unstable)
    assert.ok(!j.telemark)
    let plough=false
    while(j.phase==='out'){
      assert.ok(j.time<22)
      a.pose(j,false)
      const hips=point(a.body).sub(a.position)
      assert.ok(hips.y>.54)
      assert.ok(point(a.head).y-a.position.y>hips.y+.46)
      for(const limb of a.limbs){
        assert.ok(point(limb.knee).y-a.position.y<hips.y)
        if(j.runout>.28 && !j.brakeTime){
          const pin=point(limb.ski).sub(a.position).applyAxisAngle(new Vector3(0,0,1),-posture(j).pitch)
          assert.ok(Math.abs(pin.x-.199)<.001)
          assert.ok(Math.abs(pin.z)<.19)
        }
      }
      if(j.plough>.9)plough=true
      for(let i=0;i<4;i++)j.tick()
    }
    assert.ok(plough && j.speed===0 && j.x>j.h.brakeX)
  }
})

test('Ранний клик в воздухе не срывает полёт и не блокирует мышь',()=>{
  const j=attempt(50,.16,0,0,1.2,1)
  while(j.air<.5)j.tick()
  j.press('left')
  const target=j.target
  j.pointer(0,32)
  assert.ok(j.target>target)
  while(j.untilLand>.27){
    assert.equal(j.landing,null)
    assert.equal(j.preparation,0)
    if(j.untilLand>.36)assert.equal(posture(j).landing,0)
    j.tick()
  }
  j.press('right')
  while(j.phase==='air')j.tick()
  assert.ok(j.telemark&&j.frontFoot===1)
})

test('К-50 — боковая камера проходит ложбину на одной высоте над лыжнёй',()=>{
  const h=new Hill(50),j=new Jump(h),camera=new PerspectiveCamera()
  const {height,origin}=complex(h)
  j.start()
  while(j.phase==='run'){
    for(const aspect of [16/9,9/16]){
      followCamera(camera,j,1,aspect)
      const eye=camera.position
      assert.ok(Math.abs(eye.y-j.y-1.01)<.00001)
      assert.ok(eye.y+origin.y>height(origin.x+eye.x,origin.z+eye.z)+.1)
    }
    j.tick()
  }
})

test('Свободная камера обходит спортсмена на К-50 и остаётся над краями ложбины',()=>{
  const j=new Jump(new Hill(50)),site=complex(j.h)
  const {origin,height}=site,camera=new PerspectiveCamera()
  j.start()
  while(j.phase==='run'){
    const target=new Vector3(j.x+.18,j.y+.72,0)
    for(let i=0;i<16;i++){
      const yaw=i*Math.PI/8
      orbitCamera(camera,j,site,16/9,{yaw,elevation:-.25,distance:4})
      const eye=camera.position
      assert.ok(eye.y+origin.y>=height(origin.x+eye.x,origin.z+eye.z)+.31)
      const direction=camera.getWorldDirection(new Vector3())
      assert.ok(direction.angleTo(target.clone().sub(eye))<1e-6)
      assert.ok(Math.abs((eye.x-target.x)*Math.cos(yaw)-eye.z*Math.sin(yaw))<1e-6)
    }
    for(let n=0;n<12 && j.phase==='run';n++)j.tick()
  }
})

test('Одна лестница идёт вдоль К-20 и поворачивает за его лавкой к К-30',()=>{
  const scene=course(new Hill(20))
  const {origin,lanes:[,lower,upper]}=scene.userData.site
  scene.updateMatrixWorld()
  const beams=scene.children.filter(o=>o.isInstancedMesh)
  const boardAt=(d,z)=>{
    const from=new Vector3(-d,12,z-origin.z)
    const ray=new Raycaster(from,new Vector3(0,-1,0))
    return ray.intersectObjects(beams)[0]?.point.y
  }
  const near=lower.z+1.64,far=upper.z+1.64
  const top=lower.h.length
  for(let d=1;d<top;d++){
    assert.ok(Math.abs(boardAt(d,near)-lower.h.inrun(-d))<.2)
    assert.equal(boardAt(d,far),undefined)
  }
  for(let z=far;z<=near;z+=.25){
    assert.ok(Math.abs(boardAt(top+1,z)-lower.h.inrun(-top)-.32)<.06)
  }
  for(let d=top+1.6;d<upper.h.length;d+=.6){
    assert.ok(Math.abs(boardAt(d,far)-upper.h.inrun(-d))<.2)
  }
})

test('К-20 и К-30 используют один комплект метражей на общей горе',()=>{
  for(const k of [20,30]){
    const scene=course(new Hill(k))
    const marks=scene.children.filter(o=>o.name==='K30 metres')
    assert.equal(marks.length,1)
    const points=marks[0].geometry.attributes.position
    const {origin}=scene.userData.site
    assert.equal(points.count,29*8)
    for(let i=0;i<points.count;i+=8){
      const x=(points.getX(i)+points.getX(i+1))/2-origin.x
      assert.ok(Math.abs(origin.h.distance(x)-(10+i/8))<.00005)
      assert.ok(points.getZ(i)<-1.85 && points.getZ(i+4)>1.85)
    }
  }
})

test('К-70 и К-90 сходятся к выкату, обе трассы совпадают с профилем прыжка',()=>{
  for(const k of [70,90]){
    const h=new Hill(k),scene=course(h)
    const {lanes:[a,b],origin,height}=scene.userData.site
    scene.updateMatrixWorld()
    const gap=d=>a.toWorld(d,0)[1]-b.toWorld(d,0)[1]
    assert.equal(gap(0),57)
    assert.ok(Math.abs((b.heading-a.heading)-.195)<1e-6)
    assert.ok(gap(-40)>gap(0) && gap(0)>gap(100) && gap(100)>a.half+b.half)
    const active=scene.getObjectByName('K'+k)
    assert.ok(active.localToWorld(new Vector3(-h.length,0,0)).distanceTo(new Vector3(-h.length,0,0))<1e-6)
    for(const x of [0,6,14,24,49,h.atDistance(k),h.bottomX]){
      const grade=height(...origin.toWorld(x,0))-origin.y
      if(k===90 && x<24){
        const rise=h.ground(x)-grade
        assert.ok(x===0?Math.abs(rise-3.2)<1e-6:rise>0 && rise<3.2)
      }else assert.ok(Math.abs(grade-h.ground(x))<1e-6)
    }
    const floor=scene.children[0].children.find(obj=>obj.isMesh&&!obj.isInstancedMesh)
    for(const x of [-h.length+.77,-h.length*.75,-4.5,1.3,8.7,19,24.5,h.atDistance(k)]){
      const expected=x<0?h.inrun(x):h.ground(x)
      const ray=new Raycaster(new Vector3(x,expected+2,.17),new Vector3(0,-1,0))
      const surface=ray.intersectObjects([active,floor])[0]
      assert.ok(surface && Math.abs(surface.point.y-expected)<.04,'К-'+k+' на '+x+' м')
    }
  }
})

test('Под лбом К-90 земля плавно спускается от лестницы до склона без ямы',()=>{
  const {origin,height}=complex(new Hill(90))
  const level=x=>height(...origin.toWorld(x,0))-origin.y
  for(let x=stairEnd;x<24;x+=.125){
    const grade=(level(x+.125)-level(x))/.125
    assert.ok(grade<=0 && grade>-.55,'Уклон '+grade+' на '+x+' м')
  }
  for(const x of [stairEnd,0,24]){
    const bend=(level(x+.01)-2*level(x)+level(x-.01))/.01
    assert.ok(Math.abs(bend)<.01)
  }
})

test('К-70 и К-90 — с каждой площадки можно выйти прямо на лыжню, лестница снаружи',()=>{
  for(const k of [70,90]){
    const h=new Hill(k),scene=course(h),top=-h.length
    scene.updateMatrixWorld()
    const ramp=scene.getObjectByName('K'+k)
    // The first hit from head height must be the expected step or deck,
    // not a cross brace, a railing or a ceiling over the exit.
    function path(x,y,z,tolerance=.13){
      const head=1.89
      const ray=new Raycaster(new Vector3(x,y+head,z),new Vector3(0,-1,0),0,head+.13)
      const hit=ray.intersectObject(ramp)[0]
      assert.ok(hit && Math.abs(hit.point.y-y)<tolerance,
        'К-'+k+' x='+x+' z='+z+' ожидалось '+y+', получено '+hit?.point.y)
    }
    const w=k===70?1.21:1.45,side=-w-.665,bay=1/Math.hypot(1,h.runGrade(top))
    const outer=-w-2.15,stair=outer-.665
    for(const s of [-1,1]){
      path(-16,h.inrun(-16),s*(w-.12))
      const rail=new Raycaster(new Vector3(-16,h.inrun(-16)+.09,0),new Vector3(0,0,s))
      const hit=rail.intersectObject(ramp)[0]
      assert.ok(Math.abs(hit.distance-w)<.05)
    }
    for(let i=0;i<10;i++){
      const x=top+i*bay,y=h.inrun(x)
      // Check the whole ski length, the snow junction, the former rail
      // and the line to the middle of the grooves.
      for(const z of [outer+.03,-w-1.95,-w-1.6,side,-w-.32,-w-.1,-w,-w+.25,-.17]){
        path(x,y,z,.025)
      }
      path(x+.12,h.inrun(x+.12),stair)
    }
    // The top bay continues across the head of the K90 stairwell.
    for(const z of [outer+.03,-w-1.5,side,-w-.1])path(top-.45,h.inrun(top),z,.025)
    const edge=new Raycaster(new Vector3(top+4*bay,h.inrun(top+4*bay)+.45,stair),new Vector3(0,0,-1))
    assert.ok(Math.abs(edge.intersectObject(ramp)[0].distance-.57)<.05)
    if(k===70){
      const end=top+9.5*bay
      for(const z of [side,-w-2,stair])path(end+.6,h.inrun(end),z)
      const turn=end+1.17
      for(let x=turn+.1;x< -24;x+=.73){
        const t=(x-turn)/(-24-turn)
        path(x,(1-t)*h.inrun(end)+t*h.inrun(-24),side)
      }
      for(let x=-23.9;x< -1.2;x+=1.17)path(x,h.inrun(x),side)
    }else{
      for(let x=stairEnd;x>top;x-=1.11)path(x,stairLevel(h,x),0)
      const y=stairLevel(h,top)
      for(let z=0;z>side;z-=.3)path(top-.88,y,z)
      for(let i=0;i<=12;i++)path(top-1.66-3.62*i/12,y+(h.inrun(top)-y)*i/12,side)
      path(top-5.8,h.inrun(top),side)
      for(const x of [-10.5,-9,-8,-7.2])path(x,stairLevel(h,stairEnd),0)
      for(const x of [-4,-2])path(x,stairLevel(h,stairEnd),3)
      path(-.5,h.ground(0),3)
    }
  }
})

test('Вид влево открывается со своего старта, общие ракурсы долины совпадают на всех трамплинах',()=>{
  const views=new Map()
  for(const k of [50,30,20,10]){
    const h=new Hill(k),site=complex(h),{x,y,z}=site.origin
    const free=new FreeCamera(h,site),camera=new PerspectiveCamera()
    for(const spot of [6,7,8,9,10]){
      free.go(spot)
      free.apply(camera,16/9)
      const eye=camera.position.clone().add(new Vector3(x,y,z))
      const dir=camera.getWorldDirection(new Vector3())
      if(spot===6){
        assert.ok(Math.abs(eye.x-(x-h.length))<1e-6)
        assert.ok(dir.z<-.9)
      }else if(k===50){
        views.set(spot,{eye,dir})
      }else{
        const base=views.get(spot)
        assert.ok(eye.distanceTo(base.eye)<1e-6)
        assert.ok(dir.distanceTo(base.dir)<1e-6)
      }
    }
  }
})

test('Свободная камера летит по направлению взгляда и меняет высоту отдельно',()=>{
  const free=new FreeCamera(new Hill(90)),camera=new PerspectiveCamera()
  free.apply(camera,1.6)
  const origin=free.eye.clone(),forward=camera.getWorldDirection(new Vector3())
  free.move(new Set(['KeyW']),.1)
  assert.ok(free.eye.distanceTo(origin.addScaledVector(forward,.9))<1e-6)
  free.move(new Set(['KeyE','ShiftLeft']),.1)
  assert.ok(free.eye.distanceTo(origin.add(new Vector3(0,2.7,0)))<1e-6)
  free.move(new Set(['KeyA','KeyD','KeyQ','KeyE']),.1)
  assert.ok(free.eye.distanceTo(origin)<1e-6)
})

test('От старта К-10 лестница идёт прямо и по диагонали к столу К-20, между горками одна вышка',()=>{
  const scene=course(new Hill(10))
  const {origin,slopes:[,shared]}=scene.userData.site
  scene.updateMatrixWorld()
  const beams=scene.children.filter(o=>o.isInstancedMesh)
  const board=(x,z)=>{
    const ray=new Raycaster(new Vector3(x-origin.x,25,z-origin.z),new Vector3(0,-1,0))
    return ray.intersectObjects(beams)[0]?.point.y
  }
  assert.equal(board(9.2,8.73),undefined)
  assert.ok(board(13,7.6)>9)
  for(const d of [4,8,15,20,25,30]){
    assert.equal(board(shared.x+d,shared.z+shared.width(d)+.72),undefined)
  }
  let previous=board(7.6,10.41)
  for(const [x,z,dx,dz] of [[7.6,10.41,-2.25,0],[5.35,10.41,-1.83,-5.82],[3.52,4.59,0,-1.1]]){
    for(let i=1;i<=36;i++){
      const level=board(x+dx*i/36,z+dz*i/36)
      assert.ok(level>=previous-.04 && level<=previous+.25)
      previous=level
    }
  }
  assert.ok(Math.abs(previous+origin.y-shared.y)<.06)
})

test('На контруклоне нет разделителя, за К-10 стоит плита с двумя вагончиками',()=>{
  const scene=course(new Hill(10))
  const {origin,apron,slopes}=scene.userData.site
  scene.updateMatrixWorld()
  const beams=scene.children.filter(o=>o.isInstancedMesh)
  function top(x,z){
    const ray=new Raycaster(new Vector3(x-origin.x,20,z-origin.z),new Vector3(0,-1,0))
    return ray.intersectObjects(beams)[0]?.point.y+origin.y-apron.y
  }
  for(const [slope,sign] of [[slopes[0],1],[slopes[1],-1]]){
    const x=slope.x+slope.h.bottomX+12
    assert.ok(Number.isNaN(top(x,slope.z-sign*slope.half)))
    assert.ok(Number.isFinite(top(x,slope.z+sign*slope.half)))
  }
  assert.equal(apron.x,origin.x+origin.h.flatX)
  for(const dz of [-3,0,3])assert.ok(Math.abs(top(apron.x+.2,apron.z+dz)-.60)<.001)
  const cabinZ=apron.z+apron.half+1.65
  for(const dx of [7,26])assert.ok(top(apron.x+dx,cabinZ)>3.6)
  for(const dx of [13.3,16.5,19.7])assert.ok(top(apron.x+dx,cabinZ)<=.601)
})

test('На каждом трамплине более высокая лавка даёт больше скорости у стола',()=>{
  for(const [city,sizes] of [['almet',hills],['tagil',[40,60,90,120]]]){
    for(const k of sizes){
      let last=0
      const {gates}=new Hill(k,city)
      assert.ok(gates>=3)
      for(let gate=1;gate<=gates;gate++){
        const h=new Hill(k,city,gate),j=new Jump(h,0)
        assert.equal(h.gate,gate)
        assert.equal(j.y,h.inrun(j.x))
        j.start()
        while(j.phase==='run')j.tick()
        assert.ok(j.vx>last,city+' K'+k+' №'+gate)
        last=j.vx
      }
    }
  }
})

test('Сложность растёт при снижении лавки и при попутном ветре',()=>{
  for(const h of [new Hill(50),new Hill(90,'tagil'),new Hill(120,'tagil')]){
    const value=(gate,wind)=>difficulty({gate,gates:h.gates},wind).total
    assert.equal(value((h.gates+1)/2,0),1)
    assert.equal(value(1,0).toFixed(3),'1.160')
    assert.equal(value(h.gates,0).toFixed(3),'0.840')
    for(let n=1;n<h.gates;n++){
      assert.ok(value(n,0)>value(n+1,0))
      assert.ok(value(n,-1)>value(n,0) && value(n,0)>value(n,1))
    }
  }
})

test('Камеры у стола, на общем плане и на судейской держат прыгуна в кадре на всех трамплинах',()=>{
  const camera=new PerspectiveCamera(65,1,.04,2400)
  for(const [city,sizes] of [['almet',hills],['tagil',[40,60,90,120]]])for(const k of sizes){
    const h=new Hill(k,city)
    const site=h.tagil?tagilSite(h):complex(h)
    const j=new Jump(h)
    const eyes={}
    j.start()
    let n=0
    while(j.phase!=='result'){
      if(j.phase==='run' && j.remaining<.16 && j.left===null){
        j.press('left')
        j.press('right')
      }
      if(j.phase==='air')j.steer(j.optimal-j.target,0)
      if(n++%8===0){
        a.pose(j)
        const points=[point(a.head),...a.limbs.map((leg,i)=>j.looseSkis[i]?point(leg.foot):tip(leg))]
        for(const mode of [6,7,8])for(const aspect of [16/9,9/16]){
          camera.near=.14
          spectatorCamera(camera,j,site,mode,aspect)
          camera.updateMatrixWorld()
          eyes[mode]??=camera.position.clone()
          if(mode===7 && k>=70){
            assert.ok(camera.position.distanceTo(points[0])<10)
            assert.ok(Math.abs(camera.position.y-j.y)<3)
          }else{
            assert.equal(eyes[mode].x,camera.position.x)
            assert.equal(eyes[mode].z,camera.position.z)
            if(mode===7 || j.x<=0)assert.equal(eyes[mode].y,camera.position.y)
          }
          if(k>=70 && mode>=7 && aspect>1){
            const span=2*camera.position.distanceTo(points[0])*Math.tan(camera.fov*Math.PI/360)
            assert.ok(span<13)
          }
          for(const pt of points){
            const v=pt.clone().project(camera)
            assert.ok(Math.max(Math.abs(v.x),Math.abs(v.y),Math.abs(v.z))<1,
              [city,k,mode,aspect,j.x,v.toArray()].join(' '))
          }
        }
      }
      j.tick()
    }
    assert.equal(eyes[6].z,-3)
    for(const gate of [1,h.gates]){
      const start=new Hill(k,city,gate)
      const seated=new Jump(start)
      a.pose(seated)
      spectatorCamera(camera,seated,start.tagil?tagilSite(start):complex(start),7,16/9)
      assert.ok(Math.abs(camera.position.y-point(a.head).y)<.05)
      if(k>=70){
        const free=new FreeCamera(start,start.tagil?tagilSite(start):complex(start))
        assert.ok(free.eye.distanceTo(point(a.head))<10)
        assert.ok(Math.abs(free.eye.y-point(a.head).y)<.05)
      }
    }
  }
})
