// Local coordinates for the small snow inrun. Downhill is +X and skier's right is +Z.
const timber=0x584237, aged=0x827063, tin=0x738685, white=0xe7f0fa, blue=0x486b93

export const halfTrack=h=>h.k===10?.762:h.k===50?1.06:.86

export function smallHill(b,h,number) {
  const top=-h.length
  const y=x=>h.inrun(Math.max(top,x))
  const count=Math.ceil(h.length/.22)
  for(let i=0;i<count;i++) {
    const a=top*i/count, c=top*(i+1)/count
    const strip=(color,dy,z,depth,width)=>b.beam(color,a,y(a)+dy,c,y(c)+dy,z,depth,width)
    strip(white,-.066,0,.12,1.52)
    for(const s of [-1,1]) {
      // Four dark guide strips embedded almost flush with the snow.
      strip(0xb9c9d4,.003,s*.17,.01,.14)
      for(const edge of [-1,1]) strip(0x28272a,.012,s*.17+edge*.074,.014,.025)
      strip(aged,.003,s*.762,.135,.041)
      strip(tin,.071,s*.762,.016,.047)
    }
  }
  // Timber table with a galvanized edge.
  for(let i=0;i<4;i++) b.box(i%2?0xa78a6a:0xbba389,.015,-.074-i*.137,0,.065,.132,1.61)
  b.box(tin,.034,-.012,0,.085,.048,1.65)
  for(const s of [-1,1]) b.box(timber,.022,-.29,s*.81,.095,.62,.086)
  // Start bar and the numbered blocks on the right of the tracks.
  const by=y(top)
  b.box(timber,top-.36,by+.55,0,.22,.102,1.94)
  for(const s of [-1,1]) b.box(aged,top-.36,by+.24,s*.93,.104,.68,.097)
  for(let i=0;i<3;i++) {
    const x=top+.32+(2-i)*.8, level=y(x)
    b.box(timber,x,level+.13,.93,.108,.54,.097)
    b.box(blue,x,level+.335,.95,.10,.215,.51)
    number(String(i+1),x+.067,level+.335,.95)
  }
  // The footpath has open wooden treads with uneven snow caps and a log handrail.
  for(let i=0;i<count;i++) {
    const x=top*(i+.5)/count
    b.box(i%2?aged:timber,x,y(x)+.019,-1.59,.204,.082,1.02)
    b.box(white,x-.026,y(x)+.074,-1.59,.094+.099*Math.sin(i*44)**2,.029,.98)
  }
  const spans=Math.ceil(h.length/1.26)
  for(let i=0;i<=spans;i++) {
    const x=i*top/spans,x0=(i-1)*top/spans
    b.box(timber,x,y(x)+.36,-2.16,.098,1.06,.091)
    if(i) b.beam(aged,x,y(x)+.87,x0,y(x0)+.87,-2.16,.096)
  }
  for(const z of [-2.02,-1.18])for(let i=0;i<spans;i++){
    const a=top*i/spans,c=top*(i+1)/spans
    b.beam(timber,a,y(a)-.08,c,y(c)-.08,z,.143,.088)
  }
  // Raised covered timber stand beside the top of the stairs.
  const cx=top+1.6, cz=-3.27
  for(const x of [cx-1.6,cx+1.6]) for(const z of [cz-.9,cz+.9]) {
    b.box(aged,x,by+.58,z,.11,4.93,.11)
  }
  b.box(0x385642,cx,by+.34,cz,3.55,.18,2.1)
  for(const z of [cz-.9,cz+.9]){
    b.beam(aged,cx-1.6,by-1.36,cx+1.6,by+.25,z,.086)
    b.beam(aged,cx-1.6,by+.25,cx+1.6,by-1.36,z,.086)
  }
  for(let i=0;i<16;i++)b.box(i%2?0x594b40:0x655448,cx+1.62,by+.94,cz-.88+i*.115,.051,1.14,.11)
  b.box(0x405a4f,cx+1.62,by+1.52,cz,.11,.08,1.96)
  b.box(timber,cx,by+2.99,cz,3.85,.13,2.42)
  b.box(white,cx,by+3.095,cz,3.86,.09,2.43)
  for(const z of [cz-.91,cz+.91]) {
    for(let i=0;i<18;i++) b.box(0x5b534b,cx-1.59+i*.187,by+.87,z,.103,.98,.054)
    b.box(aged,cx,by+1.38,z,3.38,.074,.098)
  }
  // Blue wooden rail and the little roof alongside the landing area.
  for(const x of [-3.6,-4.75]) b.box(blue,x,y(x)+.31,2.72,.128,1.02,.16)
  b.beam(aged,-3.6,y(-3.6)+.82,-4.75,y(-4.75)+.82,2.72,.085)
  for(const x of [1.6,4.9]) for(const z of [4.1,5.55]) b.box(timber,x,-.81,z,.11,5.1,.11)
  b.box(timber,3.25,.02,4.82,3.52,.12,1.68)
  b.box(aged,3.25,1.76,4.82,3.89,.12,1.96)
  b.box(white,3.25,1.86,4.82,3.92,.1,1.98)
}

// Snow channels on the middle slope and at the edge of the ridge.
// The high end of K-50 rests on a short timber sill above the crest.
export function snowTrack(b,h){
  const large=h.k===50, top=-h.length
  const w=halfTrack(h), side=h.k===20?1:-1
  const steps=Math.ceil(h.length/.32)
  const y=x=>h.inrun(Math.max(top,x))
  for(let i=0;i<steps;i++){
    const a=top*i/steps,c=top*(i+1)/steps
    const beam=(color,z,dy,depth,width)=>b.beam(color,a,y(a)+dy,c,y(c)+dy,z,depth,width)
    beam(white,0,-.061,.12,w*2)
    if(large && c<top+5){
      beam(timber,0,-.18,.24,w*2)
      for(const dz of [-.31,.31])beam(timber,side*(w+.78)+dz,-.16,.19,.093)
    }
    for(const s of [-1,1]){
      beam(0x9cabb2,.17*s,-.002,.013,.147)
      for(const edge of [-1,1])beam(0x525b60,.17*s+.072*edge,.007,.011,.014)
      beam(large?0x756453:0x798573,w*s,.026,.188,.049)
      beam(white,w*s,.13,.025,.064)
      if(i%6===0){
        b.box(timber,a,y(a)+.045,(w+.04)*s,.065,.27,.055)
        if(!large)b.box(i%12===0?0xb74a36:0xd9a438,a,y(a)+.216,(w+.04)*s,.051,.14,.054)
      }
    }
    const mid=(c+a)/2, z=side*(w+.78)
    b.box(i%2?aged:timber,mid,y(mid)-.026,z,.34,.134,.87)
    b.box(white,mid-.036,y(mid)+.059,z,.178+.082*Math.cos(i*8),.042,.84)
    if(i%5===0){
      const end=Math.max(top,top*(i+5)/steps)
      b.box(timber,a,y(a)+.35,z+side*.44,.06,.98,.06)
      b.beam(aged,a,y(a)+.82,end,y(end)+.82,z+side*.44,.056)
    }
  }
  for(const s of [-1,1])b.box(timber,top-.24,y(top)+.2,s*.84,.085,.74,.088)
  b.box(aged,top-.24,y(top)+.54,0,.2,.11,1.89)
  for(let i=0;i<4;i++)b.box(aged,.01,-.08-i*.164,0,.067,.16,w*2+.06)
  b.box(tin,.018,-.015,0,.08,.063,w*2+.105)
  if(!large)return
  const level=y(top)
  b.box(timber,top-1,level-.16,0,2.1,.27,3.55)
  b.box(white,top-1,level+.013,0,2.1,.092,3.58)
  for(const s of [-1,1]){
    for(const x of [top-1.94,top-.1]){
      b.box(aged,x,level-.15,1.49*s,.136,4.64,.136)
      b.box(aged,x,level-1.21,.88*s,.15,2.29,.15)
    }
    for(let i=0;i<5;i++){
      const x=top+i
      const drop=(5-i)*.44
      b.box(aged,x,y(x)-drop/2-.095,s*.88,.12,Math.max(.06,drop-.19),.12)
      b.beam(timber,x,y(x)-.27,x+1,y(x+1)-.27,s*.88,.16)
      b.beam(aged,x,y(x)+.83,x+1,y(x+1)+.83,s*1.14,.074)
      b.box(aged,x,y(x)+.32,s*1.14,.074,1.07,.074)
    }
    b.box(0x615448,top-1,level+.44,1.49*s,1.95,.87,.073)
  }
  b.box(0x4f5248,top-1,level+2.18,0,2.92,.17,3.69,-.12)
  b.box(white,top-1,level+2.32,0,2.99,.14,3.76,-.12)
}

export function trainingLanding(b,slope){
  const {x:lip,z,h,y,width}=slope
  const small=h.k===10, large=h.k===50
  const end=h.flatX+.5
  const surface=d=>y+h.ground(d)
  const sideColor=small?0x858782:large?0xb5a089:0x82948e
  const high=small?.16:large?.43:.34
  for(const s of [-1,1]){
    for(let d=0;d<end;d+=.6){
      const a=surface(d),c=surface(d+.6)
      const edge=z+width(d)*s, next=z+width(d+.6)*s
      const x=lip+d
      b.rail(sideColor,x,a+high*.44,edge,x+.6,c+high*.44,next,high+.07,.093)
      b.rail(white,x,a+high,edge,x+.6,c+high,next,.035,.114)
      if(Math.round(d/.6)%4===0)b.box(aged,x,a+high/2,edge+.064*s,.076,high+.13,.066)
    }
  }
  if(!large){
    // Steps on the right of K-10 and to the left of the common landing.
    const side=small?-1:1
    for(let d=0;d<end;d+=.3){
      const x=lip+d, edge=z+side*(width(d)+.72), level=surface(d)
      b.box(aged,x,level+.049,edge,.31,.15,.92)
      for(const r of [-.36,.36]){
        b.rail(timber,x,level-.071,edge+r,x+.3,surface(d+.3)-.071,z+side*(width(d+.3)+.72)+r,.174,.075)
      }
      b.box(white,x-.045,level+.142,edge,.15+.108*Math.sin(d*9),.048,.91)
      if(Math.round(d/.3)%5===0){
        b.box(timber,x,level+.37,edge+side*.47,.071,1.08,.071)
        b.rail(aged,x,level+.89,edge+side*.47,x+1.5,surface(d+1.5)+.89,z+side*(width(d+1.5)+1.19),.065)
      }
    }
  }
  // Painted stripes and short transverse distance marks on packed snow.
  const mark=(m,color,fraction=1,thickness=.072)=>{
    const x=h.atDistance(m)
    b.box(color,lip+x,surface(x)+.019,z,thickness,.012,width(x)*2*fraction,Math.atan(h.grade(x)))
  }
  const green=0x65a584,blue=0x537895,red=0xc36a61
  const first=small?6:large?35:15
  mark(first,green)
  if(!small)mark(first+5,large?blue:red)
  const k=large?50:small?10:30
  mark(k,red)
  for(let m=small?7:k-5;m<k;m++)mark(m,small?green:red,.27,.078)
  if(!small){
    mark(k-6,red)
    for(const s of [-1,1]){
      const a=h.atDistance(k-6), c=h.atDistance(k)
      b.beam(red,lip+a,surface(a)+.019,lip+c,surface(c)+.019,z+s*width(a)*.69,.019,.082)
    }
  }
  mark(h.landingScale*1.41,green)
  // Pennants on either side of the training distances.
  for(const s of [-1,1]){
    for(const m of small?[5,10]:large?[50]:[15,20,30]){
      const x=h.atDistance(m), edge=z+s*(width(x)+.12)
      const height=small?.62:.91
      b.box(aged,lip+x,surface(x)+height*.5,edge,.033,height,.033)
      const color=m===15?green:m===20?blue:red
      for(let i=0;i<5;i++){
        b.box(color,lip+x-.039*i,surface(x)+height-.13,edge,.042,.25-i*.041,.023)
      }
    }
  }
  for(let m=2;m<h.landingScale*1.35;m+=2){
    const x=h.atDistance(m)
    for(const side of [-1,1]){
      const pos=z+side*(width(x)-.27)
      b.box(0x405c48,lip+x,surface(x)+.035,pos,.037,.052,.086)
    }
  }
}
