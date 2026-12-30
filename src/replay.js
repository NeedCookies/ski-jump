import {clamp,step} from './physics.js'

// The replay clock advances in recorded seconds. Integrate up to each
// input at the old rate so that a speed change never skips back or ahead.
export class Replay {
  camera=1
  time=0
  paused=false
  constructor(frames,now,rate=1){
    this.frames=frames
    this.last=now
    this.rate=rate
  }
  get duration(){return this.frames.length*step}
  get ended(){return this.time>=this.duration}
  get snapshot(){return this.ended?this.frames.at(-1):this.frames[Math.floor(this.time/step)]}
  advance(now){
    const dt=Math.max(0,now-this.last)/1000
    if(!this.paused){
      this.time=Math.min(this.duration,this.time+dt*this.rate)
      if(this.ended)this.paused=true
    }
    this.last=Math.max(now,this.last)
    return dt
  }
  speed(rate,now){
    this.advance(now)
    this.rate=clamp(rate,.2,2)
  }
  toggle(now){
    this.advance(now)
    if(this.ended)this.time=0
    this.paused=!this.paused
  }
  seek(time,now){
    this.time=clamp(time,0,this.duration)
    if(this.ended)this.paused=true
    this.last=now
  }
}
