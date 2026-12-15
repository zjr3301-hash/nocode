const esbuild=require('esbuild'),fs=require('fs')
const js=esbuild.buildSync({entryPoints:['src/main.js'],bundle:true,write:false,minify:true,target:'es2020',legalComments:'none'}).outputFiles[0].text;
const html=fs.readFileSync('src/ui.html','utf8').replace('/*SCRIPT*/',()=>js.replace(/<\/script/ig,'<\\/script'))+'\n<!--\n'+fs.readFileSync('node_modules/three/LICENSE','utf8')+'\n-->'
fs.writeFileSync('index.html',html)
console.log(Math.round(html.length/1024)+'KB')

