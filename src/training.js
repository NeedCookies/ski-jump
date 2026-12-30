import {numbers} from './metres.js'
import {channelHalfWidth} from './terrain.js'

// Local coordinates for the small snow inrun. Downhill is +X and skier's right is +Z.
const timber=0x584237, aged=0x827063, tin=0x738685, white=0xe7f0fa, blue=0x486b93

export const halfTrack=h=>h.k===10?.762:h.k===50?channelHalfWidth:.86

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
  const by=y(h.startX)
  b.box(timber,h.startX-.36,by+.55,0,.22,.102,1.94)
  for(const s of [-1,1]) b.box(aged,h.startX-.36,by+.24,s*.93,.104,.68,.097)
  for(let i=0;i<3;i++) {
    const x=top+.32+(h.gates-1-i)*h.gateSpacing, level=y(x)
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
  // Join the lower flight to the offset steps beside the K-10 track.
  for(let i=0;i<5;i++){
    b.box(i%2?aged:timber,.43,-.045-.105*i,-1.59-.25*i,.88,.13,.26)
  }
  // Blue wooden rail and the little roof alongside the landing area.
  for(const x of [-3.6,-4.75]) b.box(blue,x,y(x)+.31,2.72,.128,1.02,.16)
  b.beam(aged,-3.6,y(-3.6)+.82,-4.75,y(-4.75)+.82,2.72,.085)
  for(const x of [1.6,4.9]) for(const z of [4.1,5.55]) b.box(timber,x,-.81,z,.11,5.1,.11)
  b.box(timber,3.25,.02,4.82,3.52,.12,1.68)
  b.box(aged,3.25,1.76,4.82,3.89,.12,1.96)
  b.box(white,3.25,1.86,4.82,3.92,.1,1.98)
}

// Snow channels on the shared middle slope.
export function snowTrack(b,h){
  const top=-h.length
  const w=halfTrack(h), long=h.k===30
  const steps=Math.ceil(h.length/.32)
  const y=x=>h.inrun(Math.max(top,x))
  for(let i=0;i<steps;i++){
    const a=top*i/steps,c=top*(i+1)/steps
    const beam=(color,z,dy,depth,width)=>b.beam(color,a,y(a)+dy,c,y(c)+dy,z,depth,width)
    beam(white,0,-.061,.12,w*2)
    if(long)beam(0x697467,0,.002,.014,.17)
    for(const s of [-1,1]){
      beam(long?0x374b48:0x9cabb2,.17*s,.004,.013,.147)
      for(const edge of [-1,1])beam(0x525b60,.17*s+.072*edge,.007,.011,.014)
      beam(0x798573,w*s,.026,.188,.049)
      beam(white,w*s,.13,.025,.064)
      if(!long && i%6===0){
        b.box(timber,a,y(a)+.045,(w+.04)*s,.065,.27,.055)
        b.box(i%12===0?0xb74a36:0xd9a438,a,y(a)+.216,(w+.04)*s,.051,.14,.054)
      }
    }
  }
  for(const s of [-1,1]){
    b.box(tin,h.startX-.33,y(h.startX)+.2,s*.84,.085,.74,.088)
    b.box(tin,h.startX-.33,y(h.startX)+.46,s*.84,.32,.067,.145)
  }
  b.box(0x926c4a,h.startX-.33,y(h.startX)+.54,0,.2,.11,1.89)
  if(long){
    for(let i=0;i<7;i++)b.box(i%2?aged:timber,top-.15*i,y(top)+.01,1.47,.146,.1,1.1)
    for(const s of [-1,1])b.box(timber,top-.6,y(top)+.57,s*1.07,.088,1.72,.088)
    b.box(aged,top-.6,y(top)+1.4,0,.09,.08,2.22)
  }
  for(let i=0;i<4;i++)b.box(aged,.01,-.08-i*.164,0,.067,.16,w*2+.06)
  b.box(tin,.018,-.015,0,.08,.063,w*2+.105)
}

// From the K-10 start continue straight uphill, then turn across the
// bank onto the landing beside the K-20 table. Both flights have flat treads.
export function approachStairs(b,small,middle,height){
  const x=small.x-small.h.length,z=small.z-1.59,y=small.y+small.h.inrun(-small.h.length)
  const turnX=x-2.25,turnY=y+1.58
  const endZ=middle.z+halfTrack(middle.h)+1.88
  function support(x,y,z){
    const base=height(x,z)-.35
    b.box(timber,x,(base+y)/2,z,.105,y-base,.105)
  }
  function flight(ax,ay,az,bx,by,bz){
    const dx=bx-ax,dz=bz-az,len=Math.hypot(dx,dz)
    const n=Math.ceil(Math.max(len/.28,(by-ay)/.20))
    const at=(t,r,h)=>[ax+dx*t-dz*r/len,ay+(by-ay)*t+h,az+dz*t+dx*r/len]
    for(let i=0;i<n;i++){
      const t=(i+.5)/n
      b.rail(i%2?aged:timber,...at(t,-.5,0),...at(t,.5,0),.13,len/n+.01)
      b.rail(white,...at(t,-.48,.08),...at(t,.48,.08),.035,.13+.07*Math.sin(i)**2)
    }
    for(const r of [-.39,.39]){
      b.rail(timber,...at(0,r,-.15),...at(1,r,-.15),.19,.09)
      const spans=Math.ceil(len/2)
      for(let i=1;i<=spans;i++)support(...at(i/spans,r,-.07))
    }
    b.rail(aged,...at(0,.52,.87),...at(1,.52,.87),.08)
    const posts=Math.ceil(len/1.3)
    for(let i=0;i<=posts;i++)b.box(timber,...at(i/posts,.52,.32),.08,1.12,.08)
  }
  flight(x,y,z,turnX+.5,turnY,z)
  for(let i=0;i<5;i++)b.box(i%2?aged:timber,turnX-.4+i*.2,turnY,z,.2,.13,1.05)
  for(const dz of [-.4,.4])support(turnX-.4,turnY,z+dz)
  flight(turnX,turnY,z-.52,middle.x+.52,middle.y-.025,endZ)
}

// One route up the outside of K-20, across behind its bench and on to K-30.
// Both tracks share the same lip. Distances below increase uphill.
function sharedStairs(b,{lanes:[lower,upper],x,y}){
  const side=lane=>lane.z+halfTrack(lane.h)+.78
  const near=side(lower),far=side(upper)
  const top=lower.h.length, turn=top+1, half=.44
  const level=lower.y+lower.h.inrun(-top)+.25
  // Clear landing where the diagonal approach meets the K-20 table.
  for(let i=0;i<6;i++)b.box(i%2?aged:timber,x+.09+.18*i,y-.04,near+.33,.18,.16,1.58)
  for(const dz of [-half,1.1])b.box(timber,x+.94,y-.5,near+dz,.09,1,.09)
  function flight(lane,start,end){
    const z=side(lane),count=Math.ceil((end-start)/.32),step=(end-start)/count
    const y=d=>lane.y+lane.h.inrun(-d)
    for(let i=0;i<count;i++){
      const d=start+(i+.5)*step
      b.box(i%2?aged:timber,x-d,y(d)-.026,z,step+.01,.134,2*half)
      b.box(white,x-d-.036,y(d)+.059,z,.178+.082*Math.cos(i*8),.042,.84)
    }
    for(let i=0;i<count;i+=5){
      const a=start+i*step,c=start+Math.min(i+5,count)*step
      for(const dz of [-.35,.35])b.beam(timber,x-a,y(a)-.14,x-c,y(c)-.14,z+dz,.18,.082)
      b.box(timber,x-a,y(a)+.27,z+half,.066,1.18,.066)
      b.beam(aged,x-a,y(a)+.82,x-c,y(c)+.82,z+half,.064)
    }
    b.box(timber,x-end,y(end)+.27,z+half,.066,1.18,.066)
  }
  flight(lower,0,top)
  flight(upper,turn+half,upper.h.length)

  // Two steps off the start and a level timber walk between the flights.
  for(let i=0;i<2;i++)b.box(aged,x-top-.14-i*.28,level-.22+i*.12,near,.28,.14,2*half)
  const n=Math.ceil((near-far+2*half)/.18),board=(near-far+2*half)/n
  for(let i=0;i<n;i++){
    const z=far-half+(i+.5)*board
    b.box(i%2?aged:timber,x-turn,level,z,2*half,.14,board-.004)
    b.box(white,x-turn-.19,level+.083,z,.22+.18*Math.cos(i)**2,.03,board)
  }
  const back=x-turn-half
  for(const dx of [-.35,.35])b.rail(timber,x-turn+dx,level-.14,far-half,x-turn+dx,level-.14,near+half,.16,.08)
  b.beam(aged,x-top,level+.57,back,level+.82,near+half,.064)
  b.rail(aged,back,level+.82,near+half,back,level+.82,far+half,.064)
  for(let i=0;i<3;i++)b.box(timber,back,level+.22,near+half-i*(near-far)/3,.066,1.25,.066)
}

// Looking downhill, the judges' platform is to the right of the shared slope.
export function judge30(slope){
  return {x:slope.x+10,z:slope.z+7.6,y:slope.y+slope.h.ground(10)+1.65}
}

function platform(b,slope,height){
  const {x,y,z}=judge30(slope)
  for(const s of [-1,1]){
    for(const t of [-1,1]){
      const base=height(x+s*1.39,z+t*.82)-.3
      b.box(timber,x+s*1.39,(y+2.42+base)/2,z+t*.82,.105,y+2.42-base,.105)
    }
    b.beam(aged,x-1.39,y-.15,x+1.39,y-2.67,z+s*.82,.095)
    b.box(timber,x,y+.94,z+s*.82,2.86,.078,.073)
    b.box(aged,x+s*1.39,y+.94,z,.086,.07,1.67)
  }
  b.box(timber,x,y-.1,z,3.05,.2,1.94)
  b.box(0x496557,x,y+2.44,z,3.47,.116,2.25)
  b.box(white,x,y+2.55,z,3.49,.12,2.3)
  for(let i=0;i<19;i++)b.box(i%2?aged:timber,x-1.35+.15*i,y+.46,z+.82,.146,.89,.074)
}

export function trainingLanding(b,group,slope,height){
  const {x:lip,z,h,y,width}=slope
  const small=h.k===10
  const end=h.bottomX+.5
  const surface=d=>y+h.ground(d)
  const sideColor=small?0x858782:0x9aa8ad
  const high=small?.16:.60
  if(!small){
    sharedStairs(b,slope)
    platform(b,slope,height)
    numbers(group,slope,30)
  }
  for(const s of [-1,1]){
    const outer=small?s>0:s<0
    const limit=outer?end:h.bottomX
    for(let d=0;d<limit;d+=.6){
      const nextD=Math.min(d+.6,limit)
      const a=surface(d),c=surface(nextD)
      const edge=z+width(d)*s, next=z+width(nextD)*s
      const x=lip+d
      b.rail(sideColor,x,a+high*.44,edge,lip+nextD,c+high*.44,next,high+.07,.093)
      b.rail(white,x,a+high,edge,lip+nextD,c+high,next,.035,.114)
      if(Math.round(d/.6)%4===0)b.box(aged,x,a+high/2,edge+.064*s,.076,high+.13,.066)
    }
    // The counter-slope is open between K-10 and K-20.
    if(outer){
      const edge=z+width(end)*s
      for(let d=end;d<h.flatX;d+=1.2){
        const nextD=Math.min(d+1.2,h.flatX)
        const x=lip+d,a=surface(d),c=surface(nextD)
        b.beam(white,x,a+.40,lip+nextD,c+.40,edge,.82,.084)
        b.beam(0xe4b84b,x,a+.052,lip+nextD,c+.052,edge,.10,.095)
        b.box(aged,x,a+.35,edge+s*.072,.066,.84,.075)
      }
    }
  }
  // Only K-10 has stairs beside the landing slope.
  if(small)for(let i=0;i*.3<end;i++){
    const d=i*.3, x=lip+d, edge=z-width(d)-.72, level=surface(d)
    b.box(aged,x,level+.049,edge,.31,.15,.92)
    for(const r of [-.36,.36]){
      b.rail(timber,x,level-.071,edge+r,x+.3,surface(d+.3)-.071,z-width(d+.3)-.72+r,.174,.075)
    }
    b.box(white,x-.045,level+.142,edge,.15+.108*Math.sin(d*9),.048,.91)
    if(i%5===0){
      b.box(timber,x,level+.37,edge-.47,.071,1.08,.071)
      b.rail(aged,x,level+.89,edge-.47,x+1.5,surface(d+1.5)+.89,z-width(d+1.5)-1.19,.065)
    }
  }
  // Painted stripes and short transverse distance marks on packed snow.
  const mark=(m,color,fraction=1,thickness=.072)=>{
    const x=h.atDistance(m)
    b.box(color,lip+x,surface(x)+.019,z,thickness,.012,width(x)*2*fraction,Math.atan(h.grade(x)))
  }
  const green=0x65a584,blue=0x537895,red=0xc36a61
  const first=small?6:15
  mark(first,green)
  if(!small)mark(first+5,red)
  const k=small?10:30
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
    for(const m of small?[5,10]:[15,20,30]){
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

// The front edge of the slab meets the end of the K-10 counter-slope.
// Keep the full lane clear, with the cabins along its outside edge.
export function clubhouse(b,{half,rise}){
  const cabin=12,gap=7,margin=1
  const length=2*(margin+cabin)+gap,width=2*half+3.6
  const centre=width/2-half
  const joint=.024
  b.box(0x899597,length/2,(rise-.04)/2,centre,length,rise-.04,width)
  const dx=length/11,dz=width/4
  for(let i=0;i<11;i++)for(let j=0;j<4;j++){
    b.box((i+j)%3?0xbac4c8:0xb1bdc3,(i+.5)*dx,rise-.02,(j+.5)*dz-half,dx-joint,.04,dz-joint)
  }
  // The hillside falls away under the outer edge.
  b.box(0x899597,length/2,-.20,half+1.8,length,.42,3.6)
  b.offset.y+=rise
  trailer(b,margin+cabin/2,half+1.65,true)
  trailer(b,margin+cabin*1.5+gap,half+1.65,false)
  b.offset.y-=rise
}

function trailer(b,x,z,hoop){
  const green=0x16554b, light=0x27695d, deep=0x103e38
  const side=z-1.6
  for(const s of [-1,1])for(const d of [-5,0,5]){
    b.box(timber,x+d,.11,z+s*1.27,.28,.22,.29)
  }
  b.box(green,x,1.61,z,11.8,2.77,3.2)
  b.box(deep,x,.295,z,12,.17,3.26)
  for(let i=0;i<19;i++){
    const y=.43+i*.135
    b.box(i%3===0?green:light,x,y,side-.014,11.8,.028,.043)
    b.box(light,x-5.92,y,z,.05,.028,3.2)
    b.box(light,x+5.92,y,z,.05,.028,3.2)
  }
  for(const s of [-1,1]){
    b.box(deep,x+s*5.87,1.64,side-.03,.123,2.78,.09)
  }
  b.box(deep,x,3,z,12.27,.16,3.64)
  b.box(white,x,3.137,z,12.35,.15,3.71)
  b.box(timber,x-4,1.43,side-.06,1.35,2.36,.1)
  b.box(0x844638,x-4,1.41,side-.13,1.16,2.26,.067)
  b.box(tin,x-3.57,1.36,side-.2,.064,.24,.079)
  for(let i=0;i<2;i++)b.box(aged,x-4,.08+i*.108,side-.47+i*.165,1.65,.16,.84-i*.32)
  // Low storage rack, with colourful skis leaning against the siding.
  for(const dx of [-2.9,.4]){
    b.box(0x729789,x+dx,.83,side-.7,.056,1.56,.058)
    b.box(timber,x+dx,.145,side-.54,.083,.086,.81)
  }
  b.box(0x729789,x-1.25,1.58,side-.7,3.37,.063,.071)
  const colors=[0xb83f34,0x35485c,0x3371a2,0xe3aa38,0xc3cf8a]
  for(let i=0;i<10;i++){
    const px=x-2.59+i*.204, top=2.1+(i%3)*.153
    b.rail(colors[Math.floor(i/2)],px,.11,side-.9,px,top,side-.31,.127,.039)
    b.box(0x302d28,px,.96,side-.69,.091,.204,.085)
  }
  if(!hoop)return
  b.box(timber,x+4.4,2.9,side-.49,.11,.13,1.05)
  b.box(white,x+4.4,3.09,side-1,1.36,.87,.084)
  const rim=0xba5538
  for(const s of [-1,1]){
    b.box(rim,x+4.4,2.98+s*.18,side-1.049,.56,.035,.012)
    b.box(rim,x+4.4+s*.27,2.98,side-1.049,.035,.372,.012)
  }
  b.box(rim,x+4.4,2.78,side-1.12,.14,.044,.17)
  for(let i=0;i<16;i++){
    const a=i*Math.PI/8, c=a+Math.PI/8
    b.rail(rim,x+4.4+.22*Math.cos(a),2.78,side-1.41+.22*Math.sin(a),
      x+4.4+.22*Math.cos(c),2.78,side-1.41+.22*Math.sin(c),.028)
  }
}
