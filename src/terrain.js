import {Hill,smooth} from './physics.js'
import {valleyHeight} from './valley.js'

// Site coordinates in metres. Looking uphill, -Z is to the spectator's right.
// Lip positions and widths are visual estimates from the club photos.
const training=[
  {x:18,z:12,half:3.3,tracks:[[10,0]]},
  {x:3,z:0,half:6,tracks:[[20,1.85],[30,-1.85]]},
  {x:-25,z:-27.5,half:5.7,tracks:[[50,0]]}
]
const historic=[
  {k:70,x:-9,z:28,half:9,heading:-.135},
  {k:90,x:-30,z:-29,half:11,heading:.060}
]
const mix=(a,b,t)=>a+(b-a)*t
export const channelHalfWidth=.94
export const stairEnd=-10.75
export const trussDepth=2.44
// Estimated height of the landing deck above the natural slope at the lip.
const knollHeight=3.2

// The central stair keeps the initial incline as the track curves away.
export function stairLevel(h,x){
  return h.inrun(-h.length)+h.runGrade(-h.length)*(x+h.length)-trussDepth
}

export function channelDepth(h,d){
  return smooth((d-.7)/6)*smooth((h.length-d-2.8)/6)
}

export function bed(h,x) {
  // Only the completed K-90 knoll bridges the natural hillside.
  if (x >= 0) return h.ground(x)-(h.k===90?knollHeight*smooth(1-x/24):0)
  const d=Math.min(-x,h.length)
  if(h.k===70){
    // Snow fill meets the shallow part of the track. The crest levels
    // out under the free span, leaving the rear half in the air.
    const clearance=.4+(h.drop-.4)*smooth(1-d/3)
    const cap=Math.max(0,d-18)
    return h.inrun(-d)-clearance+h.runGrade(-h.length)*(cap<8?cap*cap/16:cap-4)
  }
  if(h.k===90){
    const landing=stairLevel(h,stairEnd)-.07
    if(x>stairEnd){
      // Join the level stair exit to the downhill tangent under the lip.
      const t=1-x/stairEnd
      return mix(landing,h.ground(0)-knollHeight,smooth(t))+h.grade(0)*x*t*t
    }
    return mix(landing,3.87,smooth((d+stairEnd)/(25+stairEnd)))+2.5*smooth((d-24)/17)
  }
  const crest=h.k===50 ? Math.max(0,d-h.length+5)*.44 : 0
  return h.inrun(-d)-.085-crest
}

// The shoulder continues uphill behind the three snow cuts. Only the
// wooded edge beyond the large hill falls away into the valley.
function hillside(x,z) {
  const undulation=1.5*Math.sin(.133*z+.04*x)+.7*Math.sin(.19*x-.14*z)
  return smooth((44-x)/28)*(Math.min(49,(35-x)*.55)+undulation+.3*Math.cos(.44*z))
}

// The historic clearings converge downhill. Transform the scenery once
// so the active skier and the simulation can keep travelling along +X.
function historicSite(active){
  const lanes=historic.map(({k,x,z,half,heading})=>{
    const h=k===active.k?active:new Hill(k)
    const c=Math.cos(heading),s=Math.sin(heading)
    const along=(px,pz)=>(px-x)*c+(pz-z)*s
    const across=(px,pz)=>(pz-z)*c-(px-x)*s
    const toWorld=(d,t)=>[x+c*d-s*t,z+s*d+c*t]
    const width=d=>mix(k===70?3.7:4.6,half,smooth(d/k))
    return {h,x,z,heading,half,along,across,toWorld,width,y:-h.ground(h.bottomX)}
  })
  const [a,b]=lanes
  function height(x,z){
    const da=a.along(x,z),db=b.along(x,z)
    const za=a.across(x,z),zb=b.across(x,z)
    const ha=a.y+bed(a.h,da),hb=b.y+bed(b.h,db)
    const ga=-za-a.width(da),gb=zb-b.width(db)
    if(ga>0 && gb>0){
      const blend=smooth(ga/(ga+gb))
      return mix(ha,hb,blend)+smooth(Math.min(ga,gb)/9)*smooth((116-x)/50)*
        (2.7+.8*Math.cos(x*.23)+.53*Math.sin(z*.45))
    }
    const edge=ga<=0?za-a.width(da):-zb-b.width(db)
    const level=ga<=0?ha:hb
    return level+smooth(edge/27)*(-level*.25+1.4*Math.cos(x*.24)+.7*Math.sin(z*.28))
  }
  return {lanes,slopes:lanes,height,origin:lanes.find(l=>l.h===active),finish:186,apron:null}
}

export function complex(active) {
  if(active.retro)return historicSite(active)
  const finish=128
  const lanes=[]
  const slopes=training.map(({x,z,half,tracks})=>{
    const local=tracks.map(([k,dz])=>{
      const h=k===active.k?active:new Hill(k)
      // Raise the shared apron and its approaches together, keeping the
      // five-degree counter-slope and a level connection to the cabin.
      return {h,x,y:(k<=30?.65:0)-h.ground(h.bottomX),z:z+dz}
    })
    lanes.push(...local)
    const {h,y}=local[0]
    const mouth=h.k===10?2.16:h.k===50?3.35:4.08
    const width=along=>h.k===50 && along<0?
      mix(mouth,6.6,smooth(-along/4)):mix(mouth,half,smooth(along/h.bottomX))
    function profile(px,pz) {
      const along=px-x
      if(along>=0) return y+h.ground(along)
      function bank(lane) {
        const beyond=-along-lane.h.length-2
        const base=y+bed(lane.h,along)
        if(beyond<=0) return base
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
        const ridge=b.h.k===50?1.55*4*f*(1-f)*smooth((59-x)/34)*smooth((x+55)/32):0
        return mix(a.profile(x,a.z-edge),b.profile(x,b.z+b.width(x-b.x)),f)+ridge
      }
    }
    const right=z<0
    const outer=right?slopes.at(-1):slopes[0]
    const dist=Math.abs(z-outer.z)-outer.width(x-outer.x)
    const y=outer.profile(x,z)
    if(!right) return mix(y,hillside(x,z),smooth(dist/17))
    // Two rounded faces meet along the diagonal from the K50 start
    // to the open end of the stands. The high shoulder is much narrower.
    const floor=valleyHeight(x,z)
    const front=Math.max(0,35-x)*.54
    const flank=Math.max(0,z+164)*.45
    const corner=Math.max(0,14-Math.abs(front-flank))
    const rise=Math.max(0,Math.min(49,front,flank)-corner*corner/56)
    const shoulder=floor+rise*smooth(rise/4)
    return mix(y,shoulder,smooth(dist/18))
  }
  const small=lanes[0],start=small.x+small.h.flatX
  const apron={
    x:start,z:small.z,y:height(start,small.z),half:slopes[0].width(small.h.flatX),rise:.60
  }
  return {lanes,slopes,height,origin,finish,apron}
}
