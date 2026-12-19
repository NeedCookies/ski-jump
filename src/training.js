// Local coordinates for the small snow inrun. Downhill is +X and skier's right is +Z.
const timber=0x584237, aged=0x827063, tin=0x738685, white=0xe7f0fa, blue=0x486b93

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
    number(String(i+1),x+.052,level+.335,.95)
  }
  // The footpath has open wooden treads with uneven snow caps and a log handrail.
  for(let i=0;i<count;i++) {
    const x=top*(i+.5)/count
    b.box(i%2?aged:timber,x,y(x)+.019,-1.59,.204,.082,1.02)
    b.box(white,x-.026,y(x)+.066,-1.59,.126+.07*Math.sin(i*44)**2,.018,.98)
  }
  const spans=Math.ceil(h.length/1.26)
  for(let i=0;i<=spans;i++) {
    const x=i*top/spans,x0=(i-1)*top/spans
    b.box(timber,x,y(x)+.36,-2.16,.098,1.06,.091)
    if(i) b.beam(aged,x,y(x)+.87,x0,y(x0)+.87,-2.16,.096)
  }
  // Raised covered timber stand beside the top of the stairs.
  const cx=top+1.6, cz=-3.27
  for(const x of [cx-1.6,cx+1.6]) for(const z of [cz-.9,cz+.9]) {
    b.box(aged,x,by+.58,z,.11,4.93,.11)
  }
  b.box(0x385642,cx,by+.34,cz,3.55,.18,2.1)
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
