import {mkdir, readFile, writeFile} from 'node:fs/promises'
import {build} from 'vite'

// A single, self-contained file can run from file:// without module fetches.
const {output} = await build({
  logLevel:'error',
  build:{
    write:false,
    assetsInlineLimit:100000,
    rolldownOptions:{output:{codeSplitting:false}}
  }
})
const scripts=output.filter(item=>item.type==='chunk')
const styles=output.filter(item=>item.fileName.endsWith('.css'))
if(scripts.length!==1 || scripts[0].imports.length || scripts[0].dynamicImports.length || styles.length!==1)
  throw new Error('Expected one script and one stylesheet')
const assets=new Map()
for(const file of ['k50-start.png','hills.png','training.png','valley.png','tagil.png','mark.svg']) {
  const format=file.endsWith('.svg')?'svg+xml':'png'
  const data=await readFile('public/'+file,'base64')
  assets.set('/'+file,'data:image/'+format+';base64,'+data)
}
const html=(await readFile('index.html','utf8'))
  .replace(/<link rel="preload"[^>]+>/,'')
  .replace('<link rel="stylesheet" href="/src/style.css">',()=>'<style>'+styles[0].source+'</style>')
  .replace('<script type="module" src="/src/main.js"></script>',()=>'<script type="module">'+scripts[0].code.replaceAll('</script','<\\/script')+'</script>')
  .replace(/\/[\w-]+\.(?:png|svg)\b/g,path=>assets.get(path)??path)
if(/(?:src="|href="|url\(["']?)\//.test(html) || html.includes('/valley.png') || !html.includes('data:font/woff2'))
  throw new Error('Offline build still needs external assets')
await writeFile('dist/SkiJump.html',html)
console.log('dist/SkiJump.html · '+(Buffer.byteLength(html)/1048576).toFixed(1)+' MiB')

if(process.argv[2]==='--pages'){
  const origin=process.env.STATS_ORIGIN
  if(origin && (!origin.startsWith('https://') || new URL(origin).origin!==origin))
    throw new Error('STATS_ORIGIN должен быть HTTPS-адресом без пути')
  const page=origin?html.replace('<head>', '<head><meta name="stats-api" content="'+origin+'/stats">'):html
  await mkdir('dist/pages',{recursive:true})
  await writeFile('dist/pages/index.html',page)
  console.log('dist/pages/index.html · '+(origin || 'без сервера статистики'))
}
