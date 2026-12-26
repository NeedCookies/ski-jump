import {clamp,smooth} from './physics.js'

const mix = (a,b,t)=>a+(b-a)*t

// Blender PushOff has 49 samples at 60 Hz. Frame 14 is release, not
// the end of the clip. Sample by jump time so a replay can seek directly.
export const releaseFrame=14, flightFrame=48
// Raise the flight pose about the bindings, keeping the previous sight line.
export const glideLift=.121
export function posture(j) {
  const running=j.phase==='ready'||j.phase==='run'
  const out=j.phase==='out'||j.phase==='result'
  const seat=1-smooth((j.time-.04)/.35)
  const slope=Math.atan(j.h.grade(j.x)), table=Math.atan(j.h.runGrade(j.x))
  const t=j.air
  const toContact=running?Infinity:out?-j.runout:j.untilLand
  const prepare=j.preparation
  const stand=smooth((j.bottomTime-.055)/.39)
  const plough=j.plough
  const edging=j.edging,pressure=plough*smooth(j.speed/24)
  // Start closing the V before rising. A click can open the body earlier,
  // but even on a missed click both skis must match the slope at contact.
  const close=1-smooth((toContact-.08)/.40)
  const arms=1-smooth((toContact-.035)/.39)*(1-.65*smooth(prepare/.32))
  const landing=1-smooth(toContact/.36)*(1-.68*smooth(prepare/.43))
  const split=smooth(prepare/.18)*smooth((.26-toContact)/.24)
  const telemark=split*(out&&!j.telemark?1-smooth(j.runout/.24):1-stand)
  const high=j.telemark?j.highLanding:0
  const peak=.13+.028*high-.015*j.hardness
  const compression=smooth(j.runout/peak)*(1-smooth((j.runout-peak)/(.35+.10*high)))
  const extraLoad=high*compression
  const flex=compression*(.59+.38*j.hardness)+.42*extraLoad
  const wobble=extraLoad*(1-smooth((j.runout-peak)/.17))
  const recovery=j.unstable?Math.sin(Math.PI*clamp(j.runout/.56)):0
  const crossing=j.crossing*smooth(j.runout/.14)*(1-smooth((j.runout-.15)/.20))
  const left=j.leg(j.left).extension,right=j.leg(j.right).extension
  const drive=running ? (left+right)*.5 : j.releaseDrive
  const load=Math.max(0,-drive)*(1-smooth(t/.05))
  // Ease out of knee loading without skipping the first part of the clip.
  const progress=clamp(drive/.78)
  const push=releaseFrame*mix(progress,Math.sqrt(progress),smooth(progress/.22))
  const frame=Math.min(flightFrame,mix(push,releaseFrame,smooth(t/.18))+t*60)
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
  const flexion=.11*follow*flight*(1-landing)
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
  // Keep the chest low through the last part of extension. The authored
  // spine briefly opens at sample 20, after the knees are already straight.
  const stroke=clamp(frame/releaseFrame)
  const shoulders=.073*smooth(stroke)*(1-smooth((frame-releaseFrame)/15))
  const hinge=shoulders-.195*smooth((frame-8)/12)*(1-smooth((frame-20)/22))
  const sweep=(1-seat)*(1-smooth((frame-16)/16))
  const elbow=Math.PI/18*Math.sin(Math.PI*stroke)**2
  const spread=j.halfV*(13*Math.PI/180/.267)*(1-.68*close)
  return {frame,flight,correction,twist,flexion,releasePitch,pitch,boot,ski,hinge,sweep,elbow,spread,roll,lean,load,seat,landing,stand,telemark,flex,
    plough,edging,pressure,crossing,arms,recovery,close,extraLoad,wobble}
}
