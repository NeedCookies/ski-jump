import {build} from 'vite'
import {mkdir, writeFile} from 'node:fs/promises'

// Bundle Three.js and the GLB together so the pose viewer works over file://.
const {output} = await build({
  logLevel:'error',
  build:{write:false,modulePreload:false,
    rolldownOptions:{input:'models/poses.html',output:{codeSplitting:false}}}
})
const page = output.find(item=>item.fileName.endsWith('.html')).source
const js = output.find(item=>item.type==='chunk')
if(output.length!==2 || !js.code.includes('base64,'))throw Error('Pose viewer has external assets')
const html = page.replace(/<script type="module"[^>]+><\/script>/,
  ()=>'<script type="module">'+js.code.replaceAll('</script','<\\/script')+'</script>')
if(!html.includes('base64,'))throw Error('Could not embed model')
await mkdir('dist',{recursive:true})
await writeFile('dist/poses.html',html)
