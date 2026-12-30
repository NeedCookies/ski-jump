// Historic FIS sheets 387 RUS 7 and 386 RUS 6, see docs/tagil.
// The two smaller hills, terrain and all gate positions are visual estimates.
// e, table and radius are measured along the track; n is horizontal.
const profiles={
  40:[44,45,31,4.2,9,47,1.48,35.6,18.3,31,27,2.1,10,12,16],
  60:[66,61,33,5,10,64,1.88,52.8,28.5,32,41,2.3,14,16,20],
  90:[97,84.86,35,6.33,10.5,89.71,2.38,78.57,43.07,32.2,62.02,2.5,18.3,20.3,33],
  120:[134,94.95,35,6.68,10.8,99.85,2.91,103.58,59.56,33.5,84.03,2.6,24.3,26.5,32]
}
export const tagilHills=Object.keys(profiles).map(Number)
const rad=Math.PI/180
export function tagilProfile(k,requestedGate){
  const [hs,e,g,t,a,r,drop,n,height,b,total,track,w,u,gates]=profiles[k]
  const top=g*rad,lip=a*rad,straight=e-t-r*(top-lip)
  const flat=t*Math.cos(lip),end=flat+r*(Math.sin(top)-Math.sin(lip))
  const fullLength=end+straight*Math.cos(top)
  // Number the platforms uphill, from the lowest one. The seat sits
  // behind the binding origin used for the inrun simulation.
  const gateSpacing=k>=90?.56:.51
  const gate=k<90?null:Number.isInteger(requestedGate) && requestedGate>=1 && requestedGate<=gates?
    requestedGate:(k===120?6:8)
  const seatOffset=.33
  const length=gate?fullLength-(gates-gate)*gateSpacing-seatOffset:
    fullLength-(k===40?4.2:9)*Math.cos(top)
  const glideSpeed=k===120?23.9:k===90?20.9:null
  const angle=d=>Math.asin(Math.sin(lip)+(d-flat)/r)
  const startRise=t*Math.sin(lip)
  const rise=startRise+r*(Math.cos(lip)-Math.cos(top))
  const inrun=x=>-x<flat?-x*Math.tan(lip):-x>end?rise+(-x-end)*Math.tan(top):
    startRise+r*(Math.cos(lip)-Math.cos(angle(-x)))
  const runGrade=x=>-Math.tan(-x<flat?lip:-x>end?top:angle(-x))
  // Match height and tangent at K. Blend the knoll into the steep
  // section, then flatten the landing parabola to a shared stadium.
  const m=Math.tan(b*rad),initial=.20
  const transition=2*(m*n-height+drop)/(m-initial)
  const bottomX=n+2*(total-height)/m
  // Estimated common counter-slope, with eased entry and exit.
  const lengthUp=95,blend=8,up=Math.tan(8.5*rad),flatX=bottomX+lengthUp
  function grade(x){
    if(x>=bottomX)return up*Math.max(0,Math.min(1,(x-bottomX)/blend,(flatX-x)/blend))
    if(x<n)return -initial-(m-initial)*Math.min(1,Math.max(0,x)/transition)
    return -m*Math.max(0,(bottomX-x)/(bottomX-n))
  }
  function ground(x){
    if(x>=bottomX){
      const d=Math.min(lengthUp,x-bottomX)
      const rise=d<blend?d*d/(2*blend):d-blend/2-Math.max(0,d-lengthUp+blend)**2/(2*blend)
      return -total+up*rise
    }
    if(x>=n)return -total+.5*m*Math.max(0,bottomX-x)**2/(bottomX-n)
    if(x>=transition)return -height+(n-x)*m
    return -drop-initial*x-.5*(m-initial)*x*x/transition
  }
  const lastMark=k>=90?k+30:hs+6
  return {hs,lastMark,track,gates,gate,gateSpacing,seatOffset,glideSpeed,n,total,length,fullLength,inrun,runGrade,grade,ground,transition,drop,
    bottomX,flatX,brakeX:bottomX+18,width:w,finishWidth:u,landingScale:k}
}
