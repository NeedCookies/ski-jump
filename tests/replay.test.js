import test from 'node:test'
import assert from 'node:assert/strict'
import {Replay} from '../src/replay.js'
import {step} from '../src/physics.js'

const frames=Array.from({length:1200},(_,i)=>i)
test('Скорость повтора меняется без скачка к другому моменту прыжка',()=>{
  const replay=new Replay(frames,100)
  replay.speed(.2,1100)
  assert.equal(replay.time,1)
  replay.speed(2,6100)
  assert.equal(replay.time,2)
  assert.equal(replay.snapshot,240)
  replay.advance(7100)
  assert.equal(replay.snapshot,480)
  replay.advance(10100)
  assert.equal(replay.snapshot,undefined)
})

test('На паузе камера получает реальное время, а поза меняется только при перемотке',()=>{
  const replay=new Replay(frames,0,.2)
  replay.toggle(5000)
  assert.equal(replay.advance(5125),.125)
  assert.equal(replay.snapshot,120)
  replay.seek(4,6000)
  replay.speed(2,7000)
  replay.advance(9000)
  assert.equal(replay.snapshot,480)
  replay.seek(100,9200)
  assert.equal(replay.time,replay.duration-step)
  assert.equal(replay.snapshot,frames.at(-1))
  replay.seek(-1,9400)
  replay.toggle(9500)
  replay.advance(10000)
  assert.equal(replay.snapshot,120)
})
