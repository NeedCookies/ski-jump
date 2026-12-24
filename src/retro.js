import * as T from 'three'
import {bed} from './terrain.js'
import {smooth} from './physics.js'
import {numbers} from './metres.js'

// Local metres from the takeoff edge. Profiles follow docs/retro/drawings.html.
// The two gates and the raised K90 knoll depict the playable, completed site.
const sides=[-1,1]
const steel=0x455b67, light=0x84989e, dark=0x293d49, rust=0x854937
const snow=0xeff8ff, timber=0x855a40, red=0xc53829
const lerp=T.MathUtils.lerp
export const towerSite={x:-48,z:2}

function start(b,tube,h){
  const large=h.k===90, x=-h.length, y=h.inrun(x)
  const rear=x-(large?4.6:3.4),front=rear+(large?2.08:1.55)
  const bottom=bed(h,rear)-.12,cap=y+(large?1.95:-.26)
  const w=large?1.36:1.08, levels=Math.ceil((cap-bottom)/2.25)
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
    b.beam(steel,front,y-2.44,x,y-.38,s*w,.16)
    b.box(dark,(rear+x)/2,y-.36,s*w,x-rear,.26,.18)
    // The high flared cheeks and two upswept tips are visible from the table.
    const z=s*1.52
    for(const p of [rear,front,x])b.box(steel,p,y+.45,z,.085,1.08,.085)
    for(const dy of [.28,.58,.98])tube.beam(light,rear,y+dy,x,y+dy,z,.072)
    if(large){
      for(let j=0;j<9;j++){
        const d=j*.19
        b.rail(j%2?steel:0x516a76,x-1.6,y+d,1.55*s,x+.44,y+d-.32,1.25*s,.186,.08)
      }
      tube.rail(dark,x-1.62,y+1.67,s*1.56,x+.46,y+1.35,s*1.25,.094)
      tube.rail(steel,x-1.57,y+1.66,s*1.56,x-.32,y+2.32,s*1.8,.14)
      tube.rail(light,x-.32,y+2.32,s*1.8,x+.35,y+1.34,s*1.29,.108)
    }
    b.box(steel,x-.33,y+.25,s*.95,.09,.55,.095)
  }
  for(const dy of [.29,.63,.99])b.box(light,rear,y+dy,0,.075,.075,3.06)
  b.box(steel,(rear+x)/2,y-.18,0,x-rear,.31,3.2)
  b.box(snow,(rear+x)/2,y-.012,0,x-rear,.065,3.18)
  b.box(timber,x-.33,y+.53,0,.235,.103,2.18)
}

// Sheet 05. The legs spread apart towards the ground while each truss
// narrows to a single foot. Both inner chords meet under the same crossbeam.
function middle(b,tube,h,depth){
  const joint=-h.length*.75
  const base=x=>h.inrun(x)-depth
  if(h.k===70){
    const floor=bed(h,joint)-.1
    tube.beam(steel,joint,floor,joint,base(joint)-.42,0,.245)
    for(const s of sides)tube.rail(steel,joint,base(joint)-1.12,0,joint,base(joint),s*.96,.14)
    b.box(dark,joint,base(joint),0,.22,.21,2.26)
    return
  }
  for(const side of sides){
    const head=joint+side*1.27,foot=joint+side*3.13
    const floor=bed(h,foot)-.12
    b.box(steel,foot,floor+.21,0,.48,.42,2.83)
    for(const z of [-1.12,1.12]){
      const inner=t=>[lerp(joint,foot-side*.083,t),lerp(base(joint),floor,t)]
      const outer=t=>[lerp(head,foot+side*.083,t),lerp(base(head),floor,t)]
      for(const chord of [inner,outer])tube.beam(steel,...chord(0),...chord(.85),z,.137)
      tube.beam(dark,foot,floor,...inner(.85),z,.216)
      tube.beam(steel,foot,floor,...outer(.85),z,.139)
      const rows=[0,.12,.235,.34,.435,.52,.595,.665,.73,.79,.85]
      for(let i=1;i<rows.length;i++){
        const a=rows[i-1],c=rows[i]
        b.beam(steel,...inner(c),...outer(c),z,.081)
        b.beam(light,...(i%2?inner:outer)(a),...(i%2?outer:inner)(c),z,.085)
        if(z>0 && i%2===0)b.box(steel,...outer(c),0,.092,.092,2.3)
      }
    }
  }
}

function stairs(b,tube,h,depth){
  const top=-h.length,end=-6.25
  const y=x=>h.inrun(top)+h.runGrade(top)*(x-top)-depth
  const count=Math.ceil((end-top)/.28),dx=(end-top)/count
  for(let i=0;i<count;i++){
    const x=top+(i+.5)*dx
    b.box(i%2?0x805b49:0x936b52,x,y(x),0,dx+.02,.078,1.21)
  }
  for(const s of sides){
    const z=s*.64
    b.beam(steel,top,y(top)-.1,end,y(end)-.1,z,.23,.089)
    for(const d of [.46,.91])tube.beam(light,top,y(top)+d,end,y(end)+d,z,.057)
    for(let i=0;i<=24;i++){
      const x=lerp(top,end,i/24)
      b.box(steel,x,y(x)+.4,z,.059,1.06,.059)
    }
    b.beam(steel,end,bed(h,end)-.14,end,y(end),s*.81,.18)
    b.beam(steel,end+2.2,bed(h,end+2.2)-.14,end+2.2,y(end),s*.81,.18)
    // A short final flight connects the landing back to the snow bank.
    const last=bed(h,end+1.42)
    for(let i=0;i<13;i++)b.box(timber,end+1.42,lerp(y(end),last,i/12),(1.18+i*.255)*s,.98,.11,.26)
    for(const a of [end+.99,end+1.85])b.rail(steel,a,y(end)-.08,1.18*s,a,last-.08,4.24*s,.13)
  }
  b.box(dark,end+1.19,y(end)-.16,0,2.4,.29,2.28)
  b.box(snow,end+1.19,y(end),0,2.43,.074,2.3)
}

function deck(b,tube,h,depth){
  const top=-h.length,large=h.k===90
  const height=x=>h.inrun(x)
  const underside=x=>height(x)-(large?lerp(.46,depth,smooth(-x/16)):depth)
  const guard=d=>.33+(large?.34:.17)*smooth(-d/5)
  const n=Math.ceil(h.length/1.82)
  for(let i=0;i<n;i++){
    const x=top*(1-i/n),u=top*(1-(i+1)/n)
    const y=height(x),v=height(u)
    const frame=large||x< -19
    if(frame){
      b.box(steel,x,y-.31,0,.129,.15,2.55)
      b.box(steel,x,underside(x),0,.124,.119,2.38)
      for(const s of sides){
        const z=1.12*s
        tube.beam(steel,x,underside(x),u,underside(u),z,.148)
        tube.beam(light,x,y-.27,x,underside(x),z,.114)
        b.beam(steel,x,underside(x),u,v-.27,z,.104)
        b.rail(dark,x,y-.43,z,u,v-.43,-z,.074)
      }
    }
    for(const s of sides){
      const z=1.214*s
      const shade=x>=-3.85?red:large?steel:0x577780
      b.box(steel,x,y+(guard(x)-.24)/2,z,.068,guard(x)+.24,.075)
      tube.beam(dark,x,y+guard(x),u,v+guard(u),z,.058)
      if(large)tube.beam(light,x,y+guard(x)*.68,u,v+guard(u)*.68,z,.042)
      b.beam(shade,x,y+.08,u,v+.08,z,.31,.061)
      b.beam(snow,x,y+.275,u,v+.275,z,.039,.084)
      tube.beam(steel,x,y-.23,u,v-.23,z,.19)
    }
    tube.beam(dark,x,y-.24,u,v-.24,0,.178)
    for(let j=0;j<4;j++){
      const a=lerp(x,u,j/4),c=lerp(x,u,(j+1)/4)
      const strip=(color,z,dy,thick,width)=>b.beam(color,a,height(a)+dy,c,height(c)+dy,z,thick,width)
      strip(light,0,-.165,.167,2.42)
      strip(snow,0,-.067,.122,2.36)
      for(const s of sides){
        strip(0x7796b0,s*.17,.002,.011,.158)
        strip(0xc8e1f4,s*.17,.008,.01,.111)
      }
      if(!frame)for(const s of sides)strip(timber,s*1.11,-.36,.41,.13)
    }
  }
  for(const s of sides)b.box(red,0,.07,s*1.215,.1,.51,.092)
  if(!large){
    // Low timber face on the earth fill, with no trestles down the landing.
    for(let i=0;i<7;i++)b.box(i%2?timber:0x744d39,-.08,-.32-.171*i,0,.145,.164,2.37)
    for(const s of sides)b.box(timber,-.04,-.79,s*1.08,.16,1.34,.14)
  }
}

function knoll(b,tube,group,h,width){
  // The missing first section of K90 is raised about ten metres at the lip.
  const points=[],indices=[]
  for(let x=0;x<=24;x+=.5){
    const y=h.ground(x),i=points.length/3
    for(const s of sides)points.push(x,y,s*width(x))
    if(x===24)break
    indices.push(i,i+1,i+2,i+1,i+3,i+2)
    b.beam(steel,x,y-.32,x+.5,h.ground(x+.5)-.32,0,.42,width(x+.5)*2)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const surface=new T.Mesh(geo,new T.MeshLambertMaterial({color:0xe1ecf8}))
  surface.receiveShadow=true
  group.add(surface)
  for(let x=0;x<21;x+=4){
    const y=h.ground(x)-.54
    b.box(steel,x,y,0,.22,.27,width(x)*2)
    for(const s of sides){
      const z=s*(width(x)-.5)
      tube.beam(steel,x,bed(h,x)-.22,x,y,z,.24)
      if(x<16)b.rail(light,x,bed(h,x),z,x+4,h.ground(x+4)-.54,s*(width(x+4)-.5),.13)
      if(x<16)b.rail(steel,x,bed(h,x),z,x,y,-z,.136)
    }
  }
}

export function historicHill(b,tube,group,lane){
  const {h,width}=lane
  const depth=h.k===90?2.44:1.23
  start(b,tube,h)
  middle(b,tube,h,depth)
  deck(b,tube,h,depth)
  if(h.k===90){
    stairs(b,tube,h,depth)
    knoll(b,tube,group,h,width)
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
