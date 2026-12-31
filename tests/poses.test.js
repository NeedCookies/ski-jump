import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {AnimationMixer, Box3, LoopOnce, Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'

const data = await readFile(new URL('../models/jumper.glb', import.meta.url))
const {scene, animations} = await new GLTFLoader().parseAsync(Uint8Array.from(data).buffer, '')
const mixer = new AnimationMixer(scene)
const point = name => scene.getObjectByName(name).getWorldPosition(new Vector3())
const bounds = name => new Box3().setFromObject(scene.getObjectByName(name), true)

function pose(name, frame = 0) {
  mixer.stopAllAction()
  const action = mixer.clipAction(animations.find(a => a.name === name))
  action.setLoop(LoopOnce, 1)
  action.clampWhenFinished = true
  action.play()
  mixer.update(frame / 60)
  scene.updateMatrixWorld(true)
}

test('В GLB четыре позы и переход от разгона к полёту на одной модели', () => {
  assert.deepEqual(animations.map(a => a.name).sort(), ['Flight','Inrun','PushOff','Takeoff','Telemark'])
  let count = 0
  scene.traverse(o => {
    if (!o.isMesh) return
    assert.ok(o.isSkinnedMesh)
    assert.equal(o.material.map, null)
    count += o.geometry.index.count / 3
  })
  assert.ok(count < 1400)
})

test('Начало, отрыв и конец движения совпадают с отдельными позами', () => {
  const vertices = () => {
    const points = []
    scene.traverse(obj => {
      if (!obj.isMesh) return
      for (let i=0; i<obj.geometry.attributes.position.count; ++i) {
        points.push(obj.getVertexPosition(i,new Vector3()).applyMatrix4(obj.matrixWorld))
      }
    })
    return points
  }
  assert.equal(Math.round(animations.find(a => a.name === 'PushOff').duration * 60), 48)
  for (const [frame, name] of [[0,'Inrun'], [14,'Takeoff'], [48,'Flight']]) {
    pose(name)
    const expected = vertices()
    pose('PushOff', frame)
    vertices().forEach((v,i) => assert.ok(v.distanceTo(expected[i]) < .0001, name))
  }
})

test('Таз поднимается до отрыва, лыжи раскрываются после, ноги остаются прямыми', () => {
  let hips, spread = 0
  for (let frame=0; frame<=48; frame+=.5) {
    pose('PushOff', frame)
    const next = point('Pelvis')
    if (hips && frame<=14) assert.ok(next.x > hips.x && next.y > hips.y)
    hips = next
    const width = bounds('SkiR').max.z
    if (frame<=14) assert.ok(Math.abs(width - .199) < .002)
    assert.ok(width >= spread - .001)
    spread = width
    for (const side of ['L','R']) {
      const pin = point('Binding'+side)
      const foot = point('Foot'+side)
      assert.ok(Math.abs(pin.y - .032) < (frame % 1 ? .0025 : .0001), 'Крепление, кадр ' + frame)
      assert.ok(Math.abs(bounds('Boot'+side).min.y - pin.y) < .001)
      if (frame<=8) assert.ok(Math.abs(foot.y - .12) < .002)
      if (frame>=16) {
        const knee = point('Shin'+side)
        const bend = knee.clone().sub(point('Thigh'+side)).angleTo(foot.sub(knee))
        assert.ok(bend < Math.PI/60)
      }
    }
  }
})

test('При смене поз носки остаются на креплениях и лыжи сохраняют длину', () => {
  for (const clip of animations) {
    pose(clip.name)
    for (const side of ['L','R']) {
      const pin = point('Binding'+side)
      const boot = bounds('Boot'+side)
      assert.ok(Math.abs(boot.min.y - pin.y) < .001)
      assert.ok(Math.abs(pin.y - .032) < .001)
      // Compare skinned vertices in the binding's own coordinate system.
      const inverse = scene.getObjectByName('Binding'+side).matrixWorld.clone().invert()
      const v = new Vector3()
      for (const part of ['Boot','Ski']) {
        const box = new Box3()
        const contact = new Box3()
        scene.getObjectByName(part+side).traverse(obj => {
          if (!obj.isMesh) return
          for (let i=0; i<obj.geometry.attributes.position.count; ++i) {
            obj.getVertexPosition(i,v).applyMatrix4(obj.matrixWorld)
            // The sole touches the pin. The upper toe box can protrude
            // beyond it as the boot pivots.
            const onSki = Math.abs(v.y-pin.y) < .0001
            v.applyMatrix4(inverse)
            if (onSki) contact.expandByPoint(v)
            box.expandByPoint(v)
          }
        })
        if (part === 'Ski') assert.ok(Math.abs(box.max.y - box.min.y - 2.64) < .001)
        else {
          assert.ok(Math.abs(contact.max.y) < .001, clip.name+' '+side)
          assert.ok(Math.abs(contact.getCenter(v).x) < .001)
        }
      }
    }
  }
})

test('Передняя дуга и стойка закреплены на лыже, захваты скользят вместе с пяткой', () => {
  for (const side of ['L','R']) {
    pose('Inrun')
    const binding = scene.getObjectByName('Binding'+side)
    const foot = scene.getObjectByName('Foot'+side)
    const rest = binding.matrixWorld.clone()
    const z = point(binding.name).z
    const centre = foot.worldToLocal(new Vector3(-.123, .072, z))
    function vertices(name, material) {
      const points = []
      scene.getObjectByName(name+side).traverse(obj => {
        if (!obj.isMesh || material && obj.material.name !== material) return
        for (let i=0; i<obj.geometry.attributes.position.count; ++i) {
          const v = obj.getVertexPosition(i,new Vector3()).applyMatrix4(obj.matrixWorld)
          points.push(binding.worldToLocal(v).applyMatrix4(rest))
        }
      })
      return points
    }
    const fixed = [...vertices('Toe'), ...vertices('Heel','Trim')]
    assert.ok(fixed.some(v=>v.y>.18 && v.x<0))
    assert.ok(fixed.some(v=>v.y>.07 && v.x>.19))
    for (const clip of animations) {
      pose(clip.name)
      const current = [...vertices('Toe'), ...vertices('Heel','Trim')]
      current.forEach((v,i)=>assert.ok(v.distanceTo(fixed[i])<.0001))
      const socket = binding.worldToLocal(foot.localToWorld(centre.clone())).applyMatrix4(rest)
      const cups = vertices('Heel','Ski')
      assert.ok(cups.some(v=>v.distanceTo(socket)<.021))
      assert.ok(vertices('Heel','Trim').some(v=>v.distanceTo(socket)<.035))
      for (const sign of [-1,1])assert.ok(cups.some(v=>(v.z-z)*sign>.05))
    }
  }
})

test('Во всех позах голова приподнята над основанием шеи', () => {
  for (const clip of animations) {
    const last = clip.name === 'PushOff' ? 48 : 0
    for (let frame=0; frame<=last; frame++) {
      pose(clip.name, frame)
      const neck = point('Head').sub(point('Neck'))
      const rest = new Vector3(0, Math.hypot(.018,.160), 0)
      scene.getObjectByName('Neck').localToWorld(rest)
      const offset = point('Head').sub(rest)
      if (clip.name !== 'Telemark') {
        offset.sub(new Vector3(-.020,.025,0))
        const look = scene.getObjectByName('Head').localToWorld(new Vector3(0,1,0)).sub(point('Head'))
        const pitch = -Math.asin(look.y) * 180 / Math.PI
        if (clip.name === 'Flight') assert.ok(Math.abs(pitch-33) < .01)
        else if (clip.name === 'Inrun') assert.ok(Math.abs(pitch-4) < .01)
        else assert.ok(pitch > 3 && pitch < 33.1, clip.name)
      }
      assert.ok(neck.y > .10 && offset.length() < .0001, clip.name)
    }
  }
})

test('В разгоне и полёте спина плавно опускается к затылку', () => {
  for (const clip of ['Inrun', 'Flight']) {
    pose(clip)
    const head = point('Head')
    const ridge = []
    scene.getObjectByName('Suit').traverse(mesh => {
      if (!mesh.isMesh) return
      for (let i=0; i<mesh.geometry.attributes.position.count; i++) {
        const v = mesh.getVertexPosition(i,new Vector3()).applyMatrix4(mesh.matrixWorld).sub(head)
        // Sample the centre seam from the shoulder blades to the nape.
        if (Math.abs(v.z)<.002 && v.x>-.4 && v.x<-.10 && v.y>-.09) ridge.push(v)
      }
    })
    ridge.sort((a,b)=>a.x-b.x)
    assert.ok(new Set(ridge.map(v=>v.x)).size>=4,clip)
    for (let i=1;i<ridge.length;i++) {
      const drop = ridge[i-1].y-ridge[i].y
      assert.ok(drop>=-.002 && drop<.035,clip)
    }
  }
})

test('В разгоне бёдра почти параллельны лыжам, кисти ниже локтей', () => {
  pose('Inrun')
  for (const side of ['L','R']) {
    const thigh = point('Thigh'+side).sub(point('Shin'+side))
    assert.ok(Math.abs(thigh.y) / thigh.length() < Math.sin(10 * Math.PI / 180))
    assert.ok(point('Hand'+side).y < point('Forearm'+side).y)
  }
})

test('На столе таз поднимается и уходит вперёд, обе ноги работают симметрично', () => {
  pose('Inrun')
  const hips = point('Pelvis')
  assert.ok(bounds('Suit').max.y < .91)
  pose('Takeoff')
  assert.ok(point('Pelvis').y - hips.y > .34)
  assert.ok(point('Pelvis').x - hips.x > .25)
  assert.ok(Math.abs(point('ShinL').y - point('ShinR').y) < .001)
})

test('При выходе в полёт колени распрямлены, носки лыж разведены', () => {
  pose('Flight')
  for (const side of ['L','R']) {
    const knee = point('Shin'+side)
    const bend = knee.clone().sub(point('Thigh'+side)).angleTo(point('Foot'+side).sub(knee))
    assert.ok(bend < Math.PI/90)
    const lift = point('Foot'+side).y - point('Binding'+side).y
    assert.ok(lift > .112 && lift < .123)
  }
  assert.ok(bounds('SkiL').max.z < 0 && bounds('SkiR').min.z > 0)
  assert.ok(bounds('SkiR').max.z > .65)
  assert.ok(point('Head').y < .42)
})

test('В телемарке правая нога впереди, заднее колено ниже, руки раскрыты', () => {
  pose('Telemark')
  assert.ok(point('BindingR').x - point('BindingL').x > .6)
  assert.ok(point('ShinR').y - point('ShinL').y > .1)
  const lift = point('FootL').y - point('FootR').y
  assert.ok(lift > .055 && lift < .07)
  assert.ok(point('HandL').distanceTo(point('HandR')) > 1.4)
})
