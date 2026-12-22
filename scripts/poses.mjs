import {build} from 'vite'
import {mkdir, writeFile} from 'node:fs/promises'

// Bundle each viewer independently, including its assets, for file:// use.
await mkdir('dist',{recursive:true})
for (const name of ['poses','hills']) {
  const {output} = await build({
    logLevel:'error',
    build:{write:false,modulePreload:false,
      rolldownOptions:{input:'models/'+name+'.html',output:{codeSplitting:false}}}
  })
  const page = output.find(item=>item.fileName.endsWith('.html')).source
  const js = output.find(item=>item.type==='chunk')
  if(output.length!==2 || js.imports.length)throw Error(name+' has external assets')
  const html = page.replace(/<script type="module"[^>]+><\/script>/,
    ()=>'<script type="module">'+js.code.replaceAll('</script','<\\/script')+'</script>')
  if(html===page || (name==='poses' && !html.includes('base64,')))throw Error('Could not embed '+name)
  await writeFile('dist/'+name+'.html',html)
}
