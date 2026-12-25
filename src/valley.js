import {smooth} from './physics.js'

// Metres in site coordinates. The closed end of Maidan is next to the
// K50 outrun. Looking down the track, the road and lake lie towards -Z.
export const maidan={x:83,z:-86,y:-.45,radius:44,straight:60}
export const race={x:106,z:-311,y:-10,radius:78,straight:(1200-2*Math.PI*78)/2}
export const roadZ=-191
export const ice=-13.6
export const stairZ=x=>-56-(x+52)*74/86

// A gently irregular lake shore wrapping around the outside of the oval.
export function shore(x,z){
  const u=(x-105)/410,v=(z+525)/139
  const headland=17*smooth((-x-167)/151)
  return (Math.hypot(u,v)-1)*139+headland+7*Math.sin(x*.043)+3*Math.cos(z*.085)
}

export function valleyHeight(x,z){
  const road=-6.2
  const town=smooth((-z-628)/275)
  const base=maidan.y+(road-maidan.y)*smooth((-z-163)/21)
    +(race.y-road)*smooth((-z-199)/17)
  const water=smooth((-z-402)/16)*smooth((8-shore(x,z))/11)
  const ridge=smooth((x-432)/314)*(16+9*Math.sin(z*.012)+5*Math.sin(.043*x+.015*z))
  return base+(ice-1-base)*water+town*(13+5*Math.sin(.014*x+.016*z))+ridge
}
