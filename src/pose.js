import {clamp,smooth} from './physics.js'

const mix = (a,b,t)=>a+(b-a)*t

// Blender PushOff has 49 samples at 60 Hz. Frame 14 is release, not
// the end of the clip. Sample by jump time so a replay can seek directly.
export const releaseFrame=14, flightFrame=48
// Raise the flight pose about the bindings, keeping the previous sight line.
export const glideLift=.121
// Settle into the tuck after leaving the bar. Reuse the attempt seed
// so seeking in a replay needs neither a clock nor a new random sample.
function startPose(time,seed,k){
  if(time>=2.75)return {seat:0,rise:0,settle:0}
  const pace=seed*1.73%1
  const lift=.24+.055*pace
  const tuck=.64+.13*pace
  const seat=1-smooth((time-.04)/(tuck-.04))
  const push=(.107+.02*(seed*2.39%1))*smooth(time/lift)*(1-smooth((time-lift)/(tuck-lift)))
  // motionSeed is uniform in [0,100). One attempt in ten shifts
  // weight once, after settling into the tuck and before the takeoff.
  if(seed<90)return {seat,rise:push,settle:0}
  const delay=.06+(.21+.90*smooth((k-20)/50))*(seed*3.17%1)
  const t=time-tuck-delay
  const height=.018+.009*(seed*2.83%1)
  const shift=t=>smooth(t/.32)*(1-smooth((t-.36)/.39))
  return {seat,rise:push+height*shift(t),settle:.55*height*shift(t-.05)}
}

export function posture(j) {
  const running=j.phase==='ready'||j.phase==='run'
  const out=j.phase==='out'||j.phase==='result'
  const {seat,rise,settle}=startPose(j.time,j.motionSeed??0,j.h.k)
  const slope=Math.atan(j.h.grade(j.x)), table=Math.atan(j.h.runGrade(j.x))
  const t=j.air
  const toContact=running?Infinity:out?-j.runout:j.untilLand
  const dive=j.missedLanding?smooth(j.runout/.38):0
  const fall=j.fallen&&!j.missedLanding?smooth((j.runout-.09)/.40):0
  const stand=j.fallen?0:smooth((j.bottomTime-.055)/.39)
  const plough=j.plough
  const edging=j.edging,pressure=plough*smooth(j.speed/24)
  // The skis align with the snow, but only a landing input opens the torso.
  const elapsed=j.landing===null?0:t-j.landing+(j.telemark?j.runout:0)
  const sinceClick=j.landing===null?0:t-j.landing+j.runout
  const reach=1-smooth(sinceClick/.30)
  // Finish a low split on the snow instead of rushing it before contact.
  const low=j.lowLanding??0
  const approach=elapsed/Math.max(.22+.09*low,elapsed+Math.max(0,toContact))
  const close=1-smooth((toContact-.08)/.40)*(1-smooth(approach*1.35))
  const arms=1-smooth((toContact-.035)/.39)*(1-smooth(approach*1.12))
  const split=j.parallel ? smooth(Math.min(approach,j.pairDelay/.22))*
    (1-smooth((sinceClick-j.pairDelay)/.06)) : smooth(approach)
  const landing=Math.max(1-smooth(toContact/.36),smooth(approach))
  const telemark=split*(out&&!j.telemark?1-smooth(j.runout/.24):1-stand)
  const high=j.telemark?j.highLanding:0
  // At contact the body is still moving down. The legs arrest that
  // motion quickly, then extend over a much longer interval.
  const peak=.095-.018*j.hardness-.008*high
  const recoveryTime=.42+.14*high+.035*j.hardness
  const stress=smooth(((j.landingLoad??0)-.72)/.28)
  const absorption=j.telemark?Math.max(1-low,stress):1
  const compression=absorption*(j.runout<peak
    ? 1-(1-j.runout/peak)**2
    : j.fallen?1:1-smooth((j.runout-peak)/recoveryTime))
  // Shoulders keep moving forward briefly after the knees absorb the impact.
  const chestPeak=peak+.055
  const forwardLean=absorption*(.075+.10*stress+.024*j.hardness+.018*high)*smooth(j.runout/chestPeak)
    *(1-smooth((j.runout-chestPeak)/recoveryTime))
  const extraLoad=high*compression
  const flex=compression*(.59+.38*j.hardness+.67*stress)+.42*extraLoad

  // The same attempt must trace the same arc when seeking through a replay.
  const seed=(j.motionSeed??0)%1
  const arc=clamp((.02-toContact)/(.42+.1*seed))
  const slip=j.highLanding*telemark*clamp(1.5-2*seed)*Math.sin(Math.PI*arc)**2
  const wobble=slip*Math.cos(Math.PI*(arc-.30))
  const drift=slip*Math.sin(Math.PI*(arc-.30))
  const recovery=j.unstable&&!j.fallen?Math.sin(Math.PI*clamp(j.runout/.56)):0
  const crossing=j.crossing*smooth(j.runout/.14)*(1-smooth((j.runout-.15)/.20))
  const left=j.leg(j.left).extension,right=j.leg(j.right).extension
  const drive=running ? (left+right)*.5 : j.releaseDrive
  const load=Math.max(0,-drive)*(1-smooth(t/.05))
  // Build extension gradually, keeping the fastest frames near the lip.
  // Keep the release time and impulse independent of the animation curve.
  const progress=clamp(drive/.78)
  const acceleration=(.30+.18*smooth(progress/.82))*smooth(progress/.38)
  const push=releaseFrame*progress*(1+acceleration*(1-progress))
  // Keep the last degrees of knee extension quick, then take longer
  // to settle onto the skis. Only the pose clock changes.
  const armFrame=mix(push,releaseFrame,smooth(t/.18))+t*60
  const settleTime=Math.max(0,t-.04)
  const delay=12*settleTime*smooth(settleTime/.12)*smooth((j.h.k-10)/20)
  const frame=Math.min(flightFrame,armFrame-delay)
  const flight=smooth((frame-24)/(flightFrame-24))
  const bank=j.shoulderBank??j.balance
  const lowerBank=j.skiBank??bank
  const roll=mix(clamp(j.balance*.63,-.39,.39)*smooth(t/.12),
    clamp(lowerBank*.38,-.24,.24),flight)*(1-landing)
  const correction=flight*(1-arms)
  const twist=clamp(.63*bank-.38*lowerBank,-.22,.22)*correction
  const lean=(left-right)*.24*(1-smooth(t/.12))
  // PushOff already rolls the straightening legs forwards. Keep its basis
  // on the tangent at release while the skis independently pick up air.
  const releasePitch=Math.atan(j.h.runGrade(j.releaseX??0))
  const delayed=j.skiTrim??j.error
  const trim=glideLift-.085-.25*clamp(j.error,-1,.30)
  const follow=clamp(delayed-j.error,-.25,.25)
  const gap=(1-j.skiPressure)*flight*(1-close)
  const flexion=.11*follow*flight*(1-landing)+.073*gap
  // The initial weight transfer is stronger than a sustained bank.
  const transfer=clamp(.65*bank+1.6*(bank-lowerBank),-.55,.55)*correction
  // Let the legs finish extending before the last part of the forward
  // lean. This comes from the takeoff sequence, independent of ski lift.
  const extension=.075*smooth((frame-releaseFrame)/14)*(1-smooth((frame-28)/20))
  const pitch=running?table:mix(mix(releasePitch,trim-.11*follow,flight)+extension,slope,landing)
  const boot=running?table:mix(mix(j.skiAngle,trim-.18*follow,flight),slope,landing)
  // Airflow follows the descent. Reference the settled skis to the horizon
  // instead, limiting ankle travel when the player leaves the control band.
  const lift=.022+.054*j.support+.02*j.skiAngle-.12*delayed
  const glide=Math.max(.028,clamp(lift,trim-.11,trim+.055))
  const ski=running?table:mix(mix(j.skiAngle,glide,flight),slope,landing)
  // Open the chest with the legs and carry the lift into the glide.
  // Cancel the clip's second opening at sample 20.
  const stroke=clamp(frame/releaseFrame)
  // Use the actual leg drive, not the airborne continuation of the clip.
  const shoulderLift=.025*smooth((push-6)/6.8)*(1-smooth(t/.32))
  const shoulders=.073*smooth(stroke)*(1-smooth((frame-releaseFrame)/15))
  const chest=7*Math.PI/180*smooth((stroke-.42)/.58)*(1-smooth((frame-releaseFrame)/20))
  const hinge=settle+shoulders+chest-.195*smooth((frame-8)/12)*(1-smooth((frame-20)/22))
  // Stretch the return only. Keep the push and the elbow bend in sync.
  // Four attempts in ten share a tempo, the rest favour either arm equally.
  const variant=Math.floor(j.motionSeed??0)%10
  const tempo=((j.motionSeed??0)*7.31)%1
  const duration=18+4*tempo
  const lag=5+4*tempo
  const sweep=extra=>(1-seat)*(1-smooth((armFrame-16)/(duration+extra)))
  const leftSweep=sweep(variant>=4 && variant<7?lag:0)
  const rightSweep=sweep(variant>=7?lag:0)
  const elbow=Math.PI/18*Math.sin(Math.PI*stroke)**2
  const spread=j.halfV*(13*Math.PI/180/.267)*(1-.68*close)
  return {frame,flight,correction,gap,twist,transfer,flexion,releasePitch,pitch,boot,ski,hinge,shoulderLift,leftSweep,rightSweep,elbow,spread,roll,lean,load,seat,rise,landing,stand,fall,dive,reach,telemark,flex,
    plough,edging,pressure,crossing,arms,recovery,forwardLean,close,extraLoad,wobble,drift,slip}
}
