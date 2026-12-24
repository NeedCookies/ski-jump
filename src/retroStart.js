// Looking downhill (+X), the stair and the ski fitting platforms are on -Z.
const steel=0x455b67, light=0x829aa1, dark=0x263e49, snow=0xeff8ff
const oak=0xaa7147, plank=0x946241, tread=0x79523c
const aisle=1.48, terrace=3.65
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

function fittingArea(b,tube,h,w,depth){
  const top=-h.length
  const inside=-w-aisle,left=inside-terrace
  const bay=2/Math.hypot(1,h.runGrade(top))
  const end=top+5*bay
  for(let i=0;i<5;i++){
    const a=top+i*bay,c=a+bay,y=h.inrun(a)
    platform(b,a,c,left,inside,y)
    // The jumper sits facing the track, so the ski tails and tips run
    // across the deck. The outer rail stays behind the bench.
    for(const z of [left+.28,left+.44,left+.6]){
      b.box(oak,(a+c)/2,y+.46,z,bay-.14,.068,.142)
    }
    for(const x of [a+.24,c-.24]){
      b.box(steel,x,y+.215,left+.44,.081,.43,.38)
      b.box(steel,x,y-.35,(left+inside)/2,.142,.19,terrace)
      b.rail(steel,x,y-.34,left+.06,x,h.inrun(x)-depth,-w+.09,.142)
      b.box(steel,x,h.inrun(x)-.27,(inside-w)/2,.142,.142,aisle)
      b.beam(steel,x,h.inrun(x)-.27,x,y-.34,inside,.12)
    }
    guard(b,tube,[a,y,left],[c,y,left])
    guard(b,tube,[c,y,left],[c,y,inside])
    if(i<4)b.box(steel,c,y-.62,(left+inside)/2,.079,1.04,terrace)
    flight(b,tube,a,c,inside+.06,-w-.08,y,h.inrun(c))
    // A transverse pair on the second bench makes the working width visible.
    if(i===1)for(const d of [-.18,.18]){
      const x=(a+c)/2+d
      b.box(0x9c3426,x,y+.038,left+1.97,.116,.039,2.52)
      b.box(dark,x,y+.093,left+1.82,.092,.085,.29)
      b.box(0xebe4ce,x,y+.06,left+2.92,.116,.01,.15)
      b.rail(0x9c3426,x,y+.038,left+3.22,x,y+.091,left+3.36,.041,.115)
    }
  }
  if(h.k===90){
    guard(b,tube,[end,h.inrun(end),inside],[end,h.inrun(end),-w])
    return
  }
  // K70 has a continuous side stair. It follows the bend and meets the
  // snow beyond the low face, with the last flight stepping down onto it.
  const stations=[end,-24,-18,-15,-12,-9,-6,-3,-1.2]
  for(let i=1;i<stations.length;i++){
    const a=stations[i-1],c=stations[i]
    flight(b,tube,a,c,inside+.06,-w-.08,h.inrun(a),h.inrun(c),[inside+.06])
    b.box(steel,a,h.inrun(a)-.27,-w-.6,.145,.16,1.82)
    if(a< -19)b.rail(steel,a,h.inrun(a)-.26,inside+.07,a,h.inrun(a)-1.23,-w+.1,.112)
  }
  flight(b,tube,-1.2,1.9,inside+.06,-w-.08,h.inrun(-1.2),h.ground(1.9),[inside+.06])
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
    guard(b,tube,[top-5.28,y,z],[top,y,z])
  }
  guard(b,tube,[top,y,left],[top,y,-w])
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

export function startDeck(b,tube,h,w,depth){
  const top=-h.length,y=h.inrun(top),large=h.k===90
  const rear=top-(large?6.86:3.85),left=-w-aisle-terrace,right=w+.38
  if(large){
    // U-shaped deck around the upper stairwell, including its rear landing.
    platform(b,rear,top-5.28,left,right,y)
    platform(b,top-5.28,top,left,-w-aisle,y)
    platform(b,top-5.28,top,-w,right,y)
    upperExit(b,tube,top,y,w,depth)
    wings(b,tube,top,y,left,right)
  }else platform(b,rear,top,left,right,y)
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
  fittingArea(b,tube,h,w,depth)
}
