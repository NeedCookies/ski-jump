import {readFile} from 'node:fs/promises'
import {Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Athlete} from '../src/athlete.js'

const data=await readFile(new URL('../models/jumper.glb',import.meta.url))
export const athlete=new Athlete(await new GLTFLoader().parseAsync(Uint8Array.from(data).buffer,''))
export const point=bone=>bone.getWorldPosition(new Vector3())
export const tip=leg=>leg.ski.localToWorld(new Vector3(0,1.481,0))
export function kneeAngle(leg){
  const knee=point(leg.knee)
  return point(leg.thigh).sub(knee).angleTo(point(leg.foot).sub(knee))
}
export function torsoAngle(j){
  athlete.pose(j)
  const axis=point(athlete.head).sub(point(athlete.body))
  return Math.atan2(axis.y,axis.x)
}
