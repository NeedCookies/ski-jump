import {mkdir,readFile,writeFile} from 'node:fs/promises'

// The root HTML remains playable on GitHub Pages without a server.
const html=await readFile('index.html','utf8')
if(!html.includes('<head>') || !html.includes('stats-api'))throw Error('Missing SkyJump game with statistics')
await mkdir('public',{recursive:true})
await writeFile('public/index.html',html.replace('<head>','<head><meta name="stats-api" content="/api/stats">'))
