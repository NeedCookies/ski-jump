import * as T from 'three'
import {bed,stairEnd,stairLevel,trussDepth} from './terrain.js'
import {startDeck,flight,fittingEnd,runHalfWidth} from './retroStart.js'
import {smooth} from './physics.js'
import {numbers} from './metres.js'

// Local metres from the takeoff edge. Profiles follow docs/retro/drawings.html.
// The two gates and the raised K90 knoll depict the playable, completed site.
const sides=[-1,1]
const steel=0x455b67, light=0x84989e, dark=0x293d49, rust=0x854937
const snow=0xeff8ff, timber=0x855a40, red=0xc53829
const lerp=T.MathUtils.lerp
export const towerSite={x:-48,z:2}

function tower(b,tube,h,half){
  const large=h.k===90, x=-h.length, y=h.inrun(x)
  const rear=x-(large?6.62:3.65),front=rear+(large?2.64:1.6)
  const bottom=bed(h,rear)-.12,cap=y-.26
  const w=half-.22, levels=Math.ceil((cap-bottom)/2.25)
  for(const s of sides){
    for(const a of [rear,front])tube.box(steel,a,(cap+bottom)/2,s*w,cap-bottom,.17,.17,Math.PI/2)
    for(let i=0;i<levels;i++){
      const lo=lerp(bottom,cap,i/levels),hi=lerp(bottom,cap,(i+1)/levels)
      b.beam(steel,rear,hi,front,hi,s*w,.106)
      b.beam(light,rear,lo,front,hi,s*w,.088)
      b.beam(steel,rear,hi,front,lo,s*w,.077)
      const end=s<0?rear:front
      b.box(steel,end,hi,0,.097,.097,w*2)
      if(!large || hi<y-.42)b.rail(light,end,lo,w,end,hi,-w,.09)
    }
    if(!large || s>0)b.beam(steel,front,y-2.44,x,y-.38,s*w,.16)
    b.box(dark,(rear+x)/2,y-.36,s*w,x-rear,.26,.18)
  }
}

function middle(b,tube,h,depth,half){
  const joint=-h.length*.75
  const base=x=>h.inrun(x)-depth
  if(h.k===70){
    const floor=bed(h,joint)-.1
    tube.beam(steel,joint,floor,joint,base(joint)-.42,0,.245)
    for(const s of sides)tube.rail(steel,joint,base(joint)-1.12,0,joint,base(joint),s*(half-.13),.14)
    b.box(dark,joint,base(joint),0,.22,.21,half*2)
    return
  }
  // One three-chord truss on each side of the central stair. Looking
  // downhill the feet spread sideways. Each leg ends in a single tube.
  b.box(dark,joint,base(joint)-.14,0,.39,.27,2*half)
  for(const s of sides){
    const foot=[joint,bed(h,joint)+.15,s*3.82]
    const head=[[-1.28,half-.1],[1.28,half-.1],[0,.86]].map(([dx,z])=>
      [joint+dx,base(joint+dx)-.12,s*z])
    const ring=t=>head.map(point=>point.map((v,i)=>lerp(v,foot[i],t)))
    let last=head
    for(const [i,t] of [0,.115,.23,.34,.45,.55,.64,.72,.79,.855].entries()){
      const row=ring(t)
      for(let j=0;j<3;j++){
        const next=(j+1)%3
        tube.rail(steel,...row[j],...row[next],.092)
        if(!i)continue
        tube.rail(dark,...last[j],...row[j],.126)
        b.rail(light,...last[i%2?j:next],...row[i%2?next:j],.083)
      }
      last=row
    }
    const neck=ring(.9)[2]
    for(const p of last)tube.rail(steel,...p,...neck,.13)
    tube.rail(dark,...neck,...foot,.24)
    b.box(steel,foot[0],foot[1]-.12,foot[2],.54,.48,.54)
  }
}

function stairs(b,tube,h){
  const top=-h.length
  const y=stairLevel(h,top),low=stairLevel(h,stairEnd)
  flight(b,tube,top,stairEnd,-.72,.72,y,low,[-.72,.72])
  return low
}

function deck(b,tube,h,depth,half){
  const top=-h.length,large=h.k===90,entry=fittingEnd(h)
  const height=x=>h.inrun(x)
  const underside=x=>height(x)-(large?lerp(.46,depth,smooth(-x/16)):depth)
  const guard=d=>.33+(large?.34:.17)*smooth(-d/5)
  const n=Math.ceil(h.length/1.82)
  for(let i=0;i<n;i++){
    const x=top*(1-i/n),u=top*(1-(i+1)/n)
    const y=height(x),v=height(u)
    const frame=large||x< -19
    if(frame){
      b.box(steel,x,y-.31,0,.129,.15,2*half+.15)
      // Leave the bottom landing open between the side trusses.
      if(!large || x> -7)b.box(steel,x,underside(x),0,.124,.119,2*half)
      else if(x<=stairEnd){
        const support=stairLevel(h,x)-.27
        b.box(steel,x,support,0,.124,.119,2*half)
        for(const s of sides)b.beam(steel,x,support,x,underside(x),s*(half-.11),.096)
      }
      for(const s of sides){
        const z=(half-.11)*s
        tube.beam(steel,x,underside(x),u,underside(u),z,.148)
        tube.beam(light,x,y-.27,x,underside(x),z,.114)
        b.beam(steel,x,underside(x),u,v-.27,z,.104)
        b.rail(dark,x,y-.43,z,u,v-.43,-z,.074)
      }
    }
    for(const s of sides){
      const z=half*s
      tube.beam(steel,x,y-.23,u,v-.23,z,.19)
      // The left side is open for the entire length of the fitting bays.
      const a=s<0?Math.max(x,entry):x
      if(a>=u)continue
      const level=height(a),shade=a>=-3.85?red:large?steel:0x577780
      b.box(steel,a,level+(guard(a)-.24)/2,z,.068,guard(a)+.24,.075)
      tube.beam(dark,a,level+guard(a),u,v+guard(u),z,.058)
      if(large)tube.beam(light,a,level+guard(a)*.68,u,v+guard(u)*.68,z,.042)
      b.beam(shade,a,level+.08,u,v+.08,z,.31,.061)
      b.beam(snow,a,level+.275,u,v+.275,z,.039,.084)
    }
    tube.beam(dark,x,y-.24,u,v-.24,0,.178)
    for(let j=0;j<4;j++){
      const a=lerp(x,u,j/4),c=lerp(x,u,(j+1)/4)
      const strip=(color,z,dy,thick,width)=>b.beam(color,a,height(a)+dy,c,height(c)+dy,z,thick,width)
      strip(light,0,-.165,.167,half*2)
      strip(snow,0,-.067,.122,half*2-.06)
      for(const s of sides){
        strip(0x7796b0,s*.17,.002,.011,.158)
        strip(0xc8e1f4,s*.17,.008,.01,.111)
      }
      if(!frame)for(const s of sides)strip(timber,s*(half-.1),-.36,.41,.13)
    }
  }
  for(const s of sides)b.box(red,0,.07,s*half,.1,.51,.092)
  if(!large){
    // Low timber face on the earth fill, with no trestles down the landing.
    for(let i=0;i<7;i++)b.box(i%2?timber:0x744d39,-.08,-.32-.171*i,0,.145,.164,half*2)
    for(const s of sides)b.box(timber,-.04,-.79,s*(half-.13),.16,1.34,.14)
  }
}

function knoll(b,tube,group,h,width,low){
  // Continue under the table to a level landing at the foot of the stairs.
  const surfaceY=x=>x>=0?h.ground(x):x<=-3?low:low+(h.ground(0)-low)*((x+3)/3)**2
  // The missing first section of K90 is raised about ten metres at the lip.
  const points=[],indices=[]
  for(let x=stairEnd;x<=24;x+=.25){
    const y=surfaceY(x),i=points.length/3
    for(const s of sides)points.push(x,y,s*width(x))
    if(x===24)break
    indices.push(i,i+1,i+2,i+1,i+3,i+2)
    b.beam(steel,x,y-.37,x+.25,surfaceY(x+.25)-.37,0,.36,width(x+.25)*2)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const surface=new T.Mesh(geo,new T.MeshLambertMaterial({color:0xe1ecf8}))
  surface.receiveShadow=true
  group.add(surface)
  for(const s of sides){
    const z=s*(width(0)-.12)
    for(let i=0;i<8;i++){
      const a=stairEnd*(1-i/8),c=stairEnd*(1-(i+1)/8)
      b.box(steel,a,surfaceY(a)+.32,z,.074,.85,.074)
      tube.beam(steel,a,surfaceY(a)+.73,c,surfaceY(c)+.73,z,.078)
      b.beam(dark,a,surfaceY(a)-.45,c,surfaceY(c)-.45,z,.23,.17)
    }
  }
  for(const x of [-7,-3.5,0,4,8,12,16,20]){
    const y=surfaceY(x)-.54
    b.box(steel,x,y,0,.22,.27,width(x)*2)
    for(const s of sides){
      const z=s*(width(x)-.5)
      tube.beam(steel,x,bed(h,x)-.22,x,y,z,.24)
      if(x>=0 && x<16)b.rail(light,x,bed(h,x),z,x+4,h.ground(x+4)-.54,s*(width(x+4)-.5),.13)
      if(x<16)b.rail(steel,x,bed(h,x),z,x,y,-z,.136)
    }
  }
}

export function historicHill(b,tube,group,lane){
  const {h,width}=lane
  const depth=h.k===90?trussDepth:1.23
  const half=runHalfWidth(h)
  tower(b,tube,h,half)
  startDeck(b,tube,group,h,half,depth)
  middle(b,tube,h,depth,half)
  deck(b,tube,h,depth,half)
  if(h.k===90){
    const low=stairs(b,tube,h)
    knoll(b,tube,group,h,width,low)
  }
  for(let x=0;x<h.bottomX;x++){
    const y=h.ground(x),v=h.ground(x+1)
    for(const s of sides){
      const z=s*width(x),w=s*width(x+1)
      b.rail(x%3?timber:0x795442,x,y+.26,z,x+1,v+.26,w,.69,.077)
      b.rail(snow,x,y+.66,z,x+1,v+.66,w,.053,.104)
      if(x%2===0)b.box(dark,x,y+.28,z+s*.053,.081,.87,.094)
    }
  }
  const k=h.atDistance(h.k)
  b.box(red,k,h.ground(k)+.023,0,.134,.015,2*width(k),Math.atan(h.grade(k)))
  numbers(group,{...lane,x:0,y:0,z:0,lanes:[lane]},h.k)
}

// A lattice tower is visible between the clearings on the aerial photograph.
export function ridgeTower(b,site){
  const {x,z}=towerSite,base=site.height(x,z)-.57
  for(let i=0;i<7;i++){
    const y=base+i*2.35
    for(const s of sides){
      const a=s*(1.55-i*.14),c=a-s*.14
      for(const t of sides)b.rail(steel,x+a,y,z+t*a,x+c,y+2.35,z+t*c,.144)
      b.rail(light,x+a,y,z+a,x-c,y+2.35,z+c,.094)
      b.rail(light,x+a,y,z-a,x+c,y+2.35,z+c,.094)
      b.box(steel,x,y+2.35,z+c,2*Math.abs(c),.13,.13)
      b.box(steel,x+c,y+2.35,z,.13,.13,2*Math.abs(c))
    }
  }
  b.box(steel,x,base+16.5,z,2.12,.24,2.12)
  b.box(snow,x,base+16.68,z,2.16,.13,2.16)
  b.box(rust,x,base+18.47,z,.11,3.68,.11)
}
