import {Hill,clamp} from './physics.js'

// Site coordinates in metres. Looking uphill, -Z is to the spectator's right.
// The relative layout follows the local club photos. Offsets are estimates.
// Each row defines one uninterrupted landing area and its take-off tracks.
const training=[
  {x:18,z:16,half:3.65,tracks:[[10,0]]},
  {x:3,z:0,half:7.25,tracks:[[20,2.4],[30,-2.4]]},
  {x:-18,z:-19,half:7.45,tracks:[[50,0]]}
]
const historic=[
  {x:-12,z:14,half:9,tracks:[[70,0]]},
  {x:-30,z:-14,half:11,tracks:[[90,0]]}
]

export function bed(h,x) {
  if (x >= 0) return h.ground(x)
  const d=Math.min(-x,h.length)
  if (h.retro) return -h.drop+.085*d
  const crest=h.k===50 ? Math.max(0,d-h.length+5)*.44 : 0
  return h.inrun(-d)-.085-crest
}

const smooth=t=>clamp(t)**2*(3-2*clamp(t))
export function complex(active) {
  const layouts=active.retro?historic:training
  const finish=active.retro?186:128
  const lanes=[]
  const slopes=layouts.map(({x,z,half,tracks})=>{
    const local=tracks.map(([k,dz])=>{
      const h=k===active.k?active:new Hill(k)
      // All three outruns meet the same level clearing.
      return {h,x,y:-h.ground(finish-x),z:z+dz}
    })
    lanes.push(...local)
    const {h,y}=local[0]
    function profile(px,pz) {
      const along=px-x
      if(along>=0) return y+h.ground(along)
      function bank(lane) {
        const beyond=Math.max(0,-along-lane.h.length-3)
        return y+bed(lane.h,along)+(active.retro?0:Math.min(beyond,38)*.30)
      }
      if(local.length===1) return bank(local[0])
      const t=smooth((pz-z+1)/2)
      return bank(local[0])*t+bank(local[1])*(1-t)
    }
    return {x,y,z,half,h,profile,lanes:local}
  })
  const origin=lanes.find(l=>l.h===active)
  function height(x,z) {
    for(let i=0;i<slopes.length;i++) {
      const a=slopes[i]
      if(Math.abs(z-a.z)<=a.half) return a.profile(x,z)
      const b=slopes[i+1]
      if(b && z<a.z-a.half && z>b.z+b.half) {
        const f=smooth((a.z-a.half-z)/(a.z-a.half-b.z-b.half))
        return (1-f)*a.profile(x,z)+f*b.profile(x,z)
      }
    }
    const right=z<0
    const outer=right?slopes.at(-1):slopes[0]
    const edge=smooth((Math.abs(z-outer.z)-outer.half)/(right?13:24))
    const y=outer.profile(x,z)
    const valley=right && !active.retro ? -6 : 0
    return y+edge*(valley-y*.82+1.3*Math.sin(z*.31+x*.1)+.8*Math.sin(.21*x))
  }
  return {lanes,slopes,height,origin,finish}
}
