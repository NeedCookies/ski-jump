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
  const prepare=j.landing===null?0:t+j.runout-j.landing
  const stand=smooth((j.flatTime-.055)/.39)
  const plough=j.plough,crash=j.fall?smooth(j.runout/.24):0
  // A missed command only leaves time for a reflex two-foot landing.
  const brace=clamp(1-toContact/.145)
  const landing=Math.max(curve(prepare,[0,0,.052,.11,.14,.82,.22,1]),brace)
  const arms=Math.max(curve(prepare,[0,0,.038,.15,.13,.92,.17,1]),clamp(1-(toContact+.043)/.16))
  const close=Math.max(clamp((prepare-.018)/.12),clamp(1-toContact/.18))
  const split=curve(prepare,[0,0,.058,.07,.131,.89,.16,1])
  const telemark=split*(out&&!j.telemark?1-smooth(j.runout/.24):1-stand)
  const shock=j.runout/(.092-.028*j.hardness)
  const flex=shock*Math.exp(1-shock)*(.65+.58*j.hardness)
  const crossing=j.crossing*curve(j.runout,[0,0,.073,.74,.116,1,.189,.93,.35,0])
  const left=j.leg(j.left).extension,right=j.leg(j.right).extension
  const drive=(left+right)*.5
  const release=clamp(t/(.218-.136*j.quality))
  const rotate=curve(t,[0,0,.052,.16,.154,.71,.26,.95,.37,1])
  const glide=j.opening*(1-close)
  const ski=running?table:mix(j.skiAngle,slope,Math.max(clamp((prepare-.046)/.165),clamp(1-toContact/.144)))
  const knee=mix(65+91*drive,112+63*Math.sqrt(j.quality),release)
  const shin=mix(54-3*drive,46-19*j.support-14*j.pitch,rotate)
  const chest=mix(11+17*Math.max(0,drive),34-19*j.support-23*j.pitch,rotate)
  const roll=(left-right)*.24*(1-release)+j.balance*(1-close)*.74 +telemark*j.frontFoot*(.048+.073*flex)
  const flightTorso=mix(ski+chest*rad,1.26,seat)
  const torso=mix(flightTorso,1.294-.39*flex+.15*stand-.26*plough-1.42*crash,landing)
  const head=mix(mix(ski+.085-.32*rotate,-.14,seat),-.10-.25*flex,landing)
  const heel=(.14*Math.max(0,drive-.6)+.65*rotate)*(1-landing)
  const spread=glide*j.halfV-.143*crossing-.147*plough
  const halfStance=.17+glide*(.972*Math.sin(j.halfV)+.093-.17)-.044*telemark+.18*plough+.23*crash
  return {ski,knee:knee*rad,shin:shin*rad,torso,head,seat,glide,roll,landing,stand,crash,
    telemark,flex,heel,spread,halfStance,crossing,plough,arms,rotate,drive}
}
