import {clamp,smooth} from './physics.js'

const rad = Math.PI/180
const mix = (a,b,t)=>a+(b-a)*t
// A quick load, extension through the lip, then recovery. Each joint has
// its own timing. Interpolate measured time in seconds, never frame count.
function curve(time,keys) {
  for(let i=2;i<keys.length;i+=2){
    if(time<keys[i])return mix(keys[i-1],keys[i+1],clamp((time-keys[i-2])/(keys[i]-keys[i-2])))
  }
  return keys.at(-1)
}

export function posture(j) {
  const running=j.phase==='ready'||j.phase==='run'
  const out=j.phase==='out'||j.phase==='result'
  const seat=1-curve(j.time,[0,0,.085,.13,.22,.85,.31,1])
  const slope=Math.atan(j.h.grade(j.x)), table=Math.atan(j.h.runGrade(j.x))
  const t=j.air
  const toContact=running?Infinity:out?-j.runout:j.untilLand
  const prepare=j.preparation
  const stand=smooth((j.flatTime-.055)/.39)
  const plough=j.plough
  // A missed command only leaves time for a reflex two-foot landing.
  const brace=clamp(1-toContact/.145)
  const landing=Math.max(curve(prepare,[0,0,.052,.11,.14,.82,.22,1]),brace)
  const arms=Math.max(curve(prepare,[0,0,.038,.15,.13,.92,.17,1]),clamp(1-(toContact+.043)/.16))
  const close=Math.max(clamp((prepare-.018)/.12),clamp(1-toContact/.18))
  const split=curve(prepare,[0,0,.058,.07,.131,.89,.16,1])
  const telemark=split*(out&&!j.telemark?1-smooth(j.runout/.24):1-stand)
  const shock=j.runout/(.092-.028*j.hardness)
  const flex=shock*Math.exp(1-shock)*(.59+.38*j.hardness)
  const recovery=j.unstable?Math.sin(Math.PI*clamp(j.runout/.56)):0
  const crossing=j.crossing*curve(j.runout,[0,0,.073,.74,.116,1,.189,.93,.35,0])
  const left=j.leg(j.left).extension,right=j.leg(j.right).extension
  // Power changes the impulse and the time it takes to straighten up.
  // Even after a missed push, the legs extend on the way into flight.
  const drive=running ? (left+right)*.5 : j.releaseDrive
  const extension=clamp(t/(.155-.06*j.quality))
  const release=1-(1-extension)**1.5
  const rotate=curve(t,[0,0,.052,.23,.113,.72,.182,.96,.235,1])
  const glide=j.opening*(1-close)
  const ski=running?table:mix(j.skiAngle,slope,Math.max(clamp((prepare-.046)/.165),clamp(1-toContact/.144)))
  const knee=mix(65+91*drive,177,release)
  const trim=clamp(j.pitch,-.55,1.05)
  const shin=mix(54-3*drive,clamp(13-5*j.support-5*trim,4.5,15),rotate)
  const chest=mix(11+17*Math.max(0,drive),clamp(10-6*j.support-10*trim,-4,14),rotate)
  const roll=(left-right)*.24*(1-release)+clamp(j.balance*.63,-.39,.39)*(1-close)
    +telemark*j.frontFoot*(.048+.073*flex)+.11*recovery*Math.sign(j.balance)
  const flightTorso=mix(ski+chest*rad,1.26,seat)
  const torso=mix(flightTorso,1.31-.33*flex+.135*stand-.26*plough-.1*recovery,landing)
  const head=mix(mix(ski+.085-.225*rotate,-.14,seat),-.10-.25*flex,landing)
  const heel=(.14*Math.max(0,drive-.6)*(1-rotate)+.54*rotate)*(1-landing)
  const spread=glide*j.halfV-.143*crossing-.147*plough
  const halfStance=.17+glide*(.972*Math.sin(j.halfV)+.093-.17)-.044*telemark+.18*plough
  return {ski,knee:knee*rad,shin:shin*rad,torso,head,seat,glide,roll,landing,stand,release,
    telemark,flex,heel,spread,halfStance,crossing,plough,arms,rotate,drive}
}
