import {clamp,smooth} from './physics.js'

const mix = (a,b,t)=>a+(b-a)*t

// Blender PushOff has 49 samples at 60 Hz. Frame 14 is the lip, not
// the end of the clip. Sample by jump time so a replay can seek directly.
export const releaseFrame=14, flightFrame=48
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
  // Even a missed click must bring the skis onto the snow at contact.
  const brace=1-smooth(toContact/.16)
  const landing=Math.max(smooth(prepare/.205),brace)
  const arms=Math.max(smooth(prepare/.17),1-smooth(toContact/.2))
  const split=smooth((prepare-.018)/.142)
  const telemark=split*(out&&!j.telemark?1-smooth(j.runout/.24):1-stand)
  const shock=j.runout/(.092-.028*j.hardness)
  const flex=shock*Math.exp(1-shock)*(.59+.38*j.hardness)
  const recovery=j.unstable?Math.sin(Math.PI*clamp(j.runout/.56)):0
  const crossing=j.crossing*smooth(j.runout/.14)*(1-smooth((j.runout-.15)/.20))
  const left=j.leg(j.left).extension,right=j.leg(j.right).extension
  const drive=running ? (left+right)*.5 : j.releaseDrive
  const load=Math.max(0,-drive)*(1-smooth(t/.05))
  const push=releaseFrame*Math.sqrt(clamp(drive/.78))
  const frame=Math.min(flightFrame,mix(push,releaseFrame,smooth(t/.18))+t*60)
  const flight=smooth((frame-24)/(flightFrame-24))
  const roll=clamp(j.balance*.63,-.39,.39)*smooth(t/.12)*(1-landing)
  const lean=(left-right)*.24*(1-smooth(t/.12))
  // The exported flight pose already raises the shoulders above the bindings.
  // Reference the player's trim to the horizon, not the descending path.
  const trim=-.085-.25*clamp(j.error,-1,1)
  const pitch=running?table:mix(mix(j.skiAngle,trim,flight),slope,landing)
  const ski=pitch+flight*(1-landing)*clamp(.24*(j.skiAngle-trim)-.09*(1-j.support),-.16,.055)
  const spread=j.halfV*(13*Math.PI/180/.267)
  return {frame,flight,pitch,ski,spread,roll,lean,load,seat,landing,stand,telemark,flex,plough,crossing,arms,recovery}
}
