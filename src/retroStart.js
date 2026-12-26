import * as T from 'three'

// Looking downhill (+X), the stair and the ski fitting platforms are on -Z.
const steel=0x455b67, light=0x829aa1, dark=0x263e49, snow=0xeff8ff
const oak=0xaa7147, plank=0x946241, tread=0x79523c
export const runHalfWidth=h=>h.k===90?1.45:1.21
export const aisle=1.33
const terrace=1.84, apron=.31
const positions=10
const spacing=h=>1/Math.hypot(1,h.runGrade(-h.length))
export const fittingEnd=h=>-h.length+(positions-.5)*spacing(h)
const mix=(a,b,t)=>a+(b-a)*t

function platform(b,a,c,left,right,y){
  const x=(a+c)/2,z=(left+right)/2
  b.box(steel,x,y-.16,z,c-a,.26,right-left)
  b.box(snow,x,y-.017,z,c-a,.046,right-left)
  for(const s of [left,right])b.beam(dark,a,y-.27,c,y-.27,s,.18,.12)
}

// Handrails also follow the sloping flights and leave the landings open.
function guard(b,tube,a,c){
  const length=Math.hypot(c[0]-a[0],c[2]-a[2])
  const n=Math.ceil(length/1.58)
  for(let i=0;i<=n;i++){
    const [x,y,z]=a.map((v,j)=>mix(v,c[j],i/n))
    b.box(steel,x,y+.45,z,.068,1.08,.068)
  }
  for(const d of [.45,.98])tube.rail(d===.98?light:steel,a[0],a[1]+d,a[2],c[0],c[1]+d,c[2],.062)
}

// A tread's upper surface meets the following riser. No inclined strips
// through the centre of a flight or rail across an entrance.
export function flight(b,tube,a,c,left,right,y0,y1,handrails=[]){
  const count=Math.ceil(Math.abs(y1-y0)/.19),dx=(c-a)/count
  for(let i=0;i<count;i++){
    const x=a+(i+.5)*dx,y=mix(y0,y1,(i+.5)/count)
    b.box(i%2?tread:plank,x,y-.04,(left+right)/2,dx+.007,.08,right-left)
    b.box(0xc69b6b,x+dx*.38,y+.003,(left+right)/2,.035,.01,right-left)
  }
  for(const z of [left,right])b.beam(steel,a,y0-.13,c,y1-.13,z,.227,.098)
  for(const z of handrails)guard(b,tube,[a,y0,z],[c,y1,z])
}

// Each horizontal bay touches the piste at the height of its centre.
// Taper the snow to the slope at both corners, keeping the centre line flat.
function snowEdge(group,h,w,bays){
  const vertices=[],indices=[]
  for(const [a,c,y,drop] of bays){
    for(let i=0;i<=6;i++){
      const x=mix(a,c,i/6),n=vertices.length/3
      vertices.push(x,y+.006,-w-apron,x,h.inrun(x)-.006,-w+.03)
      if(i<6)indices.push(n,n+1,n+2,n+2,n+1,n+3)
    }
    const n=vertices.length/3
    vertices.push(c,y+.006,-w-apron,c,h.inrun(c)-.006,-w+.03,c,y-drop+.006,-w-apron)
    indices.push(n,n+1,n+2)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const mesh=new T.Mesh(geo,new T.MeshLambertMaterial({color:snow,side:T.DoubleSide}))
  mesh.receiveShadow=true
  group.add(mesh)
}

function fittingArea(b,tube,group,h,w,depth){
  const top=-h.length,bay=spacing(h),end=fittingEnd(h)
  const inside=-w-apron,outside=inside-terrace,left=outside-aisle
  const bays=[]
  for(let i=0;i<positions;i++){
    const x=top+i*bay,a=Math.max(top,x-bay/2),c=x+bay/2,y=h.inrun(x)
    const drop=y-h.inrun(x+bay)
    bays.push([a,c,y,drop])
    platform(b,a,c,outside,inside,y)
    b.box(steel,c,y-drop/2-.06,(outside+inside)/2,.046,drop+.08,terrace)
    // Skis point directly onto the track. Only the active gate has a bar.
    if(i===2)for(const d of [-.16,.16]){
      // The uphill ski rests on the raised snow edge, clear of the grooves.
      const z=outside+1.29
      const rise=Math.max(0,h.inrun(x+d-.058)-y)/(terrace-.03)
      const level=t=>y+.038+rise*(1.26+t)
      b.rail(0x9c3426,x+d,level(-1.26),z-1.26,x+d,level(1.26),z+1.26,.039,.116)
      b.box(dark,x+d,level(-.15)+.055,z-.15,.092,.085,.29)
      b.box(0xebe4ce,x+d,level(.95)+.022,z+.95,.116,.01,.15)
      b.rail(0x9c3426,x+d,level(1.25),z+1.25,x+d,level(1.39)+.053,z+1.39,.041,.115)
    }
    // Carry both the bay and the outside stair on the same cantilever.
    const level=y-.39
    b.box(steel,x,level,(left-w)/2,.15,.18,-w-left)
    b.rail(steel,x,level,left+.06,x,y-depth,-w+.09,.145)
    b.beam(steel,x,level,x,y-.14,left+.06,.106)
  }
  snowEdge(group,h,w,bays)
  // Access happens in boots, behind the ski tails.
  flight(b,tube,top,end,left+.06,outside-.06,h.inrun(top),h.inrun(end),[left+.06])
  const low=h.inrun(end)
  if(h.k===90){
    guard(b,tube,[end,low,left],[end,low,-w])
    return
  }
  // Turn the K70 side stair around the lower end of the fitting bays.
  const turn=end+1.17,side=-w-aisle
  platform(b,end,turn,left,-w,low)
  guard(b,tube,[end,low,left],[turn,low,left])
  guard(b,tube,[turn,low,left],[turn,low,side])
  guard(b,tube,[end,low,-w-.08],[turn,low,-w-.08])
  b.rail(steel,turn,low-.36,left,turn,h.inrun(turn)-depth,-w+.09,.155)
  const stations=[turn,-24,-18,-15,-12,-9,-6,-3,-1.2]
  for(let i=1;i<stations.length;i++){
    const a=stations[i-1],c=stations[i],y=i===1?low:h.inrun(a)
    flight(b,tube,a,c,side+.06,-w-.08,y,h.inrun(c),i===1?[side+.06,-w-.08]:[side+.06])
    b.box(steel,a,y-.27,-w-aisle/2,.145,.16,aisle+.16)
    if(a< -19)b.rail(steel,a,y-.26,side+.07,a,h.inrun(a)-depth,-w+.1,.112)
  }
  flight(b,tube,-1.2,1.9,side+.06,-w-.08,h.inrun(-1.2),h.ground(1.9),[side+.06])
}

function upperExit(b,tube,top,y,w,depth){
  // The climb turns left under the platform and continues through a real
  // opening along its outer edge. The main deck stops at the inner rail.
  const left=-w-aisle,base=y-depth
  platform(b,top-1.66,top,left,.88,base)
  guard(b,tube,[top-1.66,base,-w],[top-1.66,base,.88])
  guard(b,tube,[top-1.66,base,.88],[top,base,.88])
  guard(b,tube,[top-1.66,base,left],[top,base,left])
  flight(b,tube,top-5.28,top-1.66,left+.06,-w-.06,y,base,[left+.06,-w-.06])
  for(const z of [left,-w])b.box(steel,top-.06,y-depth*.5,z,.127,depth,.127)
  for(const z of [left,-w]){
    guard(b,tube,[top-5.28,y,z],[top-1,y,z])
  }
  platform(b,top-1,top,left,-w,y)
  guard(b,tube,[top-1,y,left],[top-1,y,-w])
}

function wings(b,tube,top,y,left,right){
  // Cantilevered sheet-metal cheeks outside the platform perimeter.
  // Both points sweep uphill and away from the athletes.
  for(const [z,s] of [[left,-1],[right,1]]){
    const heel=top-.48,back=top-4.9
    for(let i=0;i<14;i++){
      const d=i*.165,t=i/13
      b.rail(i%2?0x65818a:0x769199,back,y+d,z+s*(.1+.47*t),
        heel-.68*t,y+d*.64,z+s*(.1+.33*t),.175,.069)
    }
    const tip=[back-.84,y+3.25,z+s*1.04]
    for(const x of [heel,back]){
      b.box(dark,x,y+.54,z,.14,1.62,.153)
      tube.rail(steel,x,y-.27,z,x===heel?heel-.68:back,y+(x===heel?1.39:2.17),z+s*(x===heel?.43:.57),.138)
    }
    tube.rail(dark,back,y+2.17,z+s*.57,...tip,.163)
    tube.rail(steel,heel-.68,y+1.39,z+s*.43,...tip,.156)
    tube.rail(light,back,y+2.17,z+s*.57,heel-.68,y+1.39,z+s*.43,.122)
  }
}

export function startDeck(b,tube,group,h,w,depth){
  const top=-h.length,y=h.inrun(top),large=h.k===90
  const rear=top-(large?6.86:3.85),left=-w-aisle-terrace-apron,right=w+.34
  if(large){
    // U-shaped deck around the upper stairwell, including its rear landing.
    platform(b,rear,top-5.28,left,right,y)
    platform(b,top-5.28,top,left,-w-aisle,y)
    platform(b,top-5.28,top,-w,right,y)
    upperExit(b,tube,top,y,w,depth)
    wings(b,tube,top,y,left,right)
  }else platform(b,rear,top,left,right,y)
  // Cover the bevel where the inclined snow meets the horizontal deck.
  b.box(snow,top,y-.018,-(terrace+apron)/2,.048,.042,2*w+terrace+apron)
  guard(b,tube,[rear,y,left],[rear,y,right])
  for(const z of [left,right]){
    if(large){
      guard(b,tube,[rear,y,z],[top-4.9,y,z])
      guard(b,tube,[top-.48,y,z],[top,y,z])
    }else guard(b,tube,[rear,y,z],[top,y,z])
  }
  for(const s of [-1,1])b.box(steel,top-.33,y+.25,s*(w-.12),.09,.55,.095)
  b.box(oak,top-.33,y+.53,0,.235,.103,2*w)
  for(const a of [rear+.2,top-2.1,top-.2]){
    // Outriggers supporting the wider side deck. Keep the stairwell clear.
    const edge=large && a>top-5.28?-w-aisle:-w+.2
    b.box(steel,a,y-.36,(edge+left)/2,.18,.19,edge-left)
    if(large && a>top-5.28){
      b.rail(steel,a,y-.37,left,a,y-2.97,edge,.17)
      b.box(steel,a,y-2.97,-w,.18,.18,aisle*2)
      b.box(steel,a,y-1.62,edge,.14,2.7,.14)
    }else b.rail(steel,a,y-.37,left,a,y-3.1,-w+.24,.17)
  }
  fittingArea(b,tube,group,h,w,depth)
}
