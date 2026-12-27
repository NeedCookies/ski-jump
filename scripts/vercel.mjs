import {copyFile,mkdir,mkdtemp,rename,rmdir} from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
import {resolve} from 'node:path'

await mkdir('dist',{recursive:true})
await import('./offline.mjs')

// Allowlist files explicitly. Never package .env, Vercel state, source
// assets or old exports from dist when creating the public release.
const dir='dist/SkyJump'
await mkdir(dir+'/api',{recursive:true})
const files=['api/stats.js','build.mjs','package.json','package-lock.json','vercel.json']
for(const file of files)await copyFile('deploy/'+file,dir+'/'+file)
await copyFile('dist/SkiJump.html',dir+'/index.html')
const temp=await mkdtemp('dist/skyjump-')
const archive=resolve(temp,'SkyJump.zip')
execFileSync('zip',['-q',archive,'index.html',...files],{cwd:dir,stdio:'inherit'})
await rename(archive,'dist/SkyJump.zip')
await rmdir(temp)
console.log('dist/SkyJump.zip · распакуйте в корень репозитория SkyJump')
