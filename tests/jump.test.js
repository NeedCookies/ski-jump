import test from 'node:test'
import assert from 'node:assert/strict'
import {Hill,Jump,step,hills} from '../src/physics.js'
import {complex} from '../src/terrain.js'
import {posture} from '../src/pose.js'
import {Athlete} from '../src/athlete.js'
import {course} from '../src/course.js'
import {followCamera} from '../src/world.js'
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
        const clearance=lane.y+t.inrun(x)-height(lane.x+x,lane.z)
        if(t.retro) assert.ok(clearance>=t.drop)
        else if(t.k===50 && x<5-t.length) assert.ok(clearance>.085 && clearance<2.3)
        else assert.ok(Math.abs(clearance-.085)<.00001)
      }
    }
    const scene=course(h)
    scene.traverse(obj=>{
      if(obj.isInstancedMesh) {
        obj.computeBoundingSphere()
        assert.ok(Number.isFinite(obj.boundingSphere.radius))
      }
    })
  })
  test('К-'+k+' — низкая стойка, толчок до кромки, полёт, телемарк',()=>{
    const j=new Jump(h)
    const a=new Athlete()
    const camera=new PerspectiveCamera(65,1,.04,500)
    let atLip, before
    j.start()
    while(j.phase!=='result') {
      assert.ok(j.time<16)
      const p=posture(j)
      if(j.phase==='run' && j.time>.6 && j.left===null) {
        assert.ok(degrees(p.torso-p.ski)>8 && degrees(p.torso-p.ski)<14)
        assert.ok(degrees(p.knee)>61 && degrees(p.knee)<70)
        if(j.remaining<=.16) { j.press('left');j.press('right') }
      }
      if(j.phase==='run') before=p
      if(j.phase==='air') {
        if(!atLip) {
          atLip=p
          assert.ok(degrees(p.knee)>130 && degrees(p.knee)<148)
          assert.ok(Math.abs(degrees(p.knee-before.knee))<8)
        }
        j.steer(j.optimal-j.target,0)
        if(j.untilLand<.27) j.press('left')
      }
      if(Math.round(j.time/step)%6===0){
        a.pose(j,false)
        a.updateMatrixWorld()
        for(const limb of a.limbs) {
          const hip=a.body.position.clone()
          hip.z+=limb.s*.096
          assert.ok(Math.abs(limb.knee.position.distanceTo(hip)-.45)<.001)
          assert.ok(Math.abs(limb.knee.position.distanceTo(limb.ankle)-.45)<.001)
        }
        a.traverse(o=>assert.ok(o.matrixWorld.elements.every(Number.isFinite)))
        for (const mode of [0,1]) {
          followCamera(camera,j,mode,16/9)
          camera.updateMatrixWorld()
          const point=a.head.getWorldPosition(new Vector3()).project(camera)
          assert.ok(Math.abs(point.x)<1 && Math.abs(point.y)<1 && point.z<1)
        }
      }
      j.tick()
    }
    assert.ok(atLip)
    assert.ok(j.quality>.99)
    assert.ok(j.telemark)
    assert.ok(j.distance>=k*.9 && j.distance<k*1.25)
    console.log('К-'+k, j.distance+' м, колено на отрыве',Math.round(degrees(atLip.knee))+'°')
  })
}

test('К-50 — опоры крыши не перекрывают вид на старте',()=>{
  const h=new Hill(50), j=new Jump(h), a=new Athlete(), scene=course(h)
  const camera=new PerspectiveCamera()
  scene.updateMatrixWorld()
  j.start()
  for(let i=0;i<120;i++) {
    if(i%4===0) {
      a.pose(j,false)
      const torso=a.body.localToWorld(new Vector3(0,.27,0))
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
