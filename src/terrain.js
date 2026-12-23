import {Hill,smooth} from './physics.js'

// Site coordinates in metres. Looking uphill, -Z is to the spectator's right.
// Lip positions and widths are visual estimates from the club photos.
const training=[
  {x:18,z:12,half:3.3,tracks:[[10,0]]},
  {x:3,z:0,half:6,tracks:[[20,1.85],[30,-1.85]]},
  {x:-25,z:-29,half:5.7,tracks:[[50,0]]}
]
const historic=[
  {x:-12,z:14,half:9,tracks:[[70,0]]},
  {x:-30,z:-14,half:11,tracks:[[90,0]]}
]
const mix=(a,b,t)=>a+(b-a)*t
export const channelHalfWidth=.94

export function channelDepth(h,d){
  return smooth((d-.7)/6)*smooth((h.length-d-2.8)/6)
}

export function bed(h,x) {
  if (x >= 0) return h.ground(x)
  const d=Math.min(-x,h.length)
  if (h.retro) return -h.drop+.085*d
  const crest=h.k===50 ? Math.max(0,d-h.length+5)*.44 : 0
  return h.inrun(-d)-.085-crest
}

// The shoulder continues uphill behind the three snow cuts. Only the
// wooded edge beyond the large hill falls away into the valley.
function hillside(x,z) {
  const undulation=1.5*Math.sin(.133*z+.04*x)+.7*Math.sin(.19*x-.14*z)
  return smooth((44-x)/28)*(Math.min(49,(35-x)*.55)+undulation+.3*Math.cos(.44*z))
}

export function complex(active) {
  const layouts=active.retro?historic:training
  const finish=active.retro?186:128
  const lanes=[]
  const slopes=layouts.map(({x,z,half,tracks})=>{
    const local=tracks.map(([k,dz])=>{
      const h=k===active.k?active:new Hill(k)
      return {h,x,y:-h.ground(h.bottomX),z:z+dz}
    })
    lanes.push(...local)
    const {h,y}=local[0]
    const mouth=h.k===10?2.16:h.k===50?3.35:4.08
    const width=along=>h.retro?half:h.k===50 && along<0?
      mix(mouth,6.6,smooth(-along/4)):mix(mouth,half,smooth(along/h.bottomX))
    function profile(px,pz) {
      const along=px-x
      if(along>=0) return y+h.ground(along)
      function bank(lane) {
        const beyond=-along-lane.h.length-2
        const base=y+bed(lane.h,along)
        if(h.retro || beyond<=0) return base
        const incline=h.k===50?0:.54
        return mix(base+incline*beyond,hillside(px,pz),smooth(beyond/13))
      }
      if(h.k===50){
        // Snow banks climb away from the packed tracks. The channel opens
        // out again at the table and blends into the timber start above.
        const side=smooth((Math.abs(pz-z)-channelHalfWidth)/(6.5-channelHalfWidth))
        const cut=channelDepth(h,-along)
        const depth=1.84+.25*Math.sin(.51*along)+.14*Math.sin(.91*along+pz)
        return bank(local[0])+cut*side*depth
      }
      if(local.length===1) return bank(local[0])
      return mix(bank(local[1]),bank(local[0]),smooth((pz-z+.82)/1.64))
    }
    return {x,y,z,half,width,h,profile,lanes:local}
  })
  const origin=lanes.find(l=>l.h===active)
  function height(x,z) {
    for(let i=0;i<slopes.length;i++) {
      const a=slopes[i]
      const edge=a.width(x-a.x)
      if(Math.abs(z-a.z)<=edge) return a.profile(x,z)
      const b=slopes[i+1]
      if(b && z<a.z-edge && z>b.z+b.width(x-b.x)) {
        const f=smooth((a.z-edge-z)/(a.z-edge-b.z-b.width(x-b.x)))
        return mix(a.profile(x,a.z-edge),b.profile(x,b.z+b.width(x-b.x)),f)
      }
    }
    const right=z<0
    const outer=right?slopes.at(-1):slopes[0]
    const dist=Math.abs(z-outer.z)-outer.width(x-outer.x)
    const y=outer.profile(x,z)
    if(!right && !active.retro) return mix(y,hillside(x,z),smooth(dist/17))
    const edge=smooth(dist/(right && !active.retro?30:right?13:24))
    const valley=right && !active.retro ? -6 : 0
    return y+edge*(valley-y*.82+1.3*Math.sin(z*.31+x*.1)+.8*Math.sin(.21*x))
  }
  const apron=active.retro?null:{
    x:91, z:lanes[0].z, y:height(91,lanes[0].z)
  }
  return {lanes,slopes,height,origin,finish,apron}
}
