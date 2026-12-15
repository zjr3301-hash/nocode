import * as T from 'three'
import {hangar} from './studio'
import {diffuse} from './post'
import {ocean} from './ocean'
import {gates,route,length} from './gate'
import {createLife} from './life'
import {createSub} from './sub'
import {createAudio} from './music'
const $=id=>document.getElementById(id), {min,max,abs,sin,cos,hypot,PI}=Math,clamp=T.MathUtils.clamp,lerp=T.MathUtils.lerp
const show=(id,on)=>$(id).hidden=!on, txt=(id,s)=>$(id).textContent=s, click=(id,f)=>$(id).onclick=()=>{$(id).blur();f()}
const store='pelagic_echoes_1'
let record=null,sound=false,soundPref=true
try{record=JSON.parse(localStorage.getItem(store));soundPref=localStorage.getItem(store+'_audio')!=='0'}catch{}
const pad=n=>String(n).padStart(2,'0')
function clock(s){let n=Math.floor(s*100+.0001);return pad(Math.floor(n/6000))+':'+pad(Math.floor(n/100)%60)+'.'+pad(n%100)}
function refresh(){txt('record',record?clock(record.total):'--:--.--');show('ghostrow',!!record)}
refresh()
const audio=createAudio()
function listen(v){
 try{audio.enable(v);sound=v}catch{sound=false}
 $('soundmark').setAttribute('d',sound?'M16 8Q20 12 16 16M19 5Q25 12 19 19':'M16 10L21 15M21 10L16 15')
 $('sound').title=sound?'静音 M':'开启声音 M';$('sound').ariaLabel=$('sound').title
}
click('sound',()=>{listen(!sound);soundPref=sound;try{localStorage.setItem(store+'_audio',sound?'1':'0')}catch{};audio.cue('click')})
click('full',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{}})
if(!document.fullscreenEnabled)show('full',false)
document.onfullscreenchange=()=>$('fsmark').setAttribute('d',document.fullscreenElement?'M4 9H9V4M15 4V9H20M20 15H15V20M9 20V15H4':'M4 9V4H9M15 4H20V9M20 15V20H15M9 20H4V15')
const renderer=new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'})
const soften=diffuse(renderer)
const canvas=renderer.domElement
document.body.append(canvas)
const camera=new T.PerspectiveCamera(58,innerWidth/innerHeight,.12,175)
let quality=1
function size(){
 camera.aspect=innerWidth/innerHeight
 renderer.setPixelRatio(min(devicePixelRatio,Math.sqrt(2800000/(innerWidth*innerHeight)))*quality)
 renderer.setSize(innerWidth,innerHeight);camera.updateProjectionMatrix()
}
size();window.addEventListener('resize',size)
const scene=new T.Scene()
scene.fog=new T.FogExp2(0x075b87,.026)
const hemi=new T.HemisphereLight(0xc0efff,0x4174aa,1.65),sun=new T.DirectionalLight(0xfff9ed,2.15),rim=new T.DirectionalLight(0x61eeff,2.2)
sun.position.set(-5,10,4);rim.position.set(3,3,-6)
scene.add(hemi,sun,rim)
function reflections(){
 const w=512,h=256,data=new Uint16Array(w*h*4)
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  let y=j/h,x=i/w,u=(j*w+i)*4
  let l=(y>.72&&y<.89?2.1:.02)+(sin(32*x)>-.47&&y>.55&&y<.605?1.75:0)+8*Math.exp(-((x-.78)**2+(y-.71)**2)*310)
  for(let c=0;c<3;c++)data[u+c]=T.DataUtils.toHalfFloat([.05,.22,.33][c]*y+[.78,1,1][c]*l)
  data[u+3]=T.DataUtils.toHalfFloat(1)
 }
 const m=new T.DataTexture(data,w,h,T.RGBAFormat,T.HalfFloatType)
 m.mapping=T.EquirectangularReflectionMapping;m.needsUpdate=true
 scene.environment=m;scene.environmentIntensity=.75
}
reflections()
const sub=createSub(),ship=sub.group
scene.add(ship)
const viewer=hangar(ship)
const colors=[[0xff6411,'日落橙'],[0x05c5b1,'泻湖青'],[0x8240e3,'极光紫'],[0xf03958,'珊瑚红'],[0xffb811,'曜石金']]
function colorize(j){
 const [hue,label]=colors[j]
 sub.repaint(hue,j===4)
 txt('colorName',label)
 Array.from($('paints').children).forEach((b,i)=>b.setAttribute('aria-pressed',i===j))
 try{localStorage.setItem(store+'_paint',j)}catch{}
}
colors.forEach(([hue,label],i)=>{
 const b=document.createElement('button');b.style.background='#'+hue.toString(16).padStart(6,'0')
 b.title=label;b.ariaLabel=label;b.onclick=()=>{b.blur();colorize(i);audio.cue('click')};$('paints').appendChild(b)
})
let shade=0;try{shade=Number(localStorage.getItem(store+'_paint'))}catch{}
colorize(colors[shade]?shade:0)
click('garage',()=>{model('studio');viewer.open(scene);$('spin').setAttribute('aria-pressed',true);audio.cue('click')})
click('spin',()=>$('spin').setAttribute('aria-pressed',viewer.auto()))
click('plus',()=>viewer.zoom(.18));click('minus',()=>viewer.zoom(-.18))
click('backhome',mainMenu)
canvas.addEventListener('wheel',e=>{if(mode==='studio')viewer.zoom(-Math.sign(e.deltaY)*.09)},{passive:true})

const water=ocean(scene,camera,length),fauna=createLife(scene,length),rings=gates(scene)
let tracePos=new Float32Array(3*200),traceGeo=new T.BufferGeometry()
traceGeo.setAttribute('position',new T.BufferAttribute(tracePos,3))
let trace=new T.Line(traceGeo,new T.LineDashedMaterial({color:0xffc078,dashSize:.62,gapSize:.55,transparent:true,opacity:.43,depthWrite:false}))
trace.frustumCulled=false;scene.add(trace)
function ghostPath(){
 trace.visible=!!record?.path&&$('ghostToggle').checked&&!tour
 if(!trace.visible)return
 let i=0
 for(let p of record.path){
  if(p[2]>z+3)continue
  if(p[2]<z-62||i>=200)break
  tracePos.set(p,i++*3)
 }
 traceGeo.setDrawRange(0,i);traceGeo.attributes.position.needsUpdate=true;trace.computeLineDistances()
}
const keys=new Set(),drag={},cursor={x:0,y:0}
let spinIn=0,homePose=null
let surge=0
let mode='home',modal='',tour=false,elapsed=0,penalty=0,next=0,hits=0,perfect=0,path=[],zone=-1
let x=0,y=0,z=0,vx=0,vy=0,speed=0,energy=1,boost=0,held=false,t=0,lastGate=-10,finishAge=0,noticeEnd=0
const segments=Array.from({length:12},()=>$('segments').appendChild(document.createElement('i')))
const touch=matchMedia('(pointer: coarse)').matches
show('space',!touch)
function release(){keys.clear();drag.id=null;held=false}
function model(m){
 mode=m;document.body.dataset.mode=m;show('studio',m==='studio')
 show('home',m==='home');show('logo',m!=='run'||tour);show('hud',m==='run'&&!tour);show('runbrand',m==='run'&&!tour)
 show('pause',m==='run');show('tourhud',m==='run'&&tour)
}
function dialog(id){
 release();modal=id;show('modal',!!id)
 for(let k of ['paused','manual','results'])show(k,id===k)
 if(id)$('modal').scrollTop=0
}
function mainMenu(){
 if(mode==='studio'){scene.add(ship);viewer.up()}
 spinIn=0
 dialog('');model('home');z=x=y=speed=boost=0;trace.visible=false;$('flash').style.opacity=0
 audio.cue('resume')
}
function launch(auto){
 spinIn=auto&&mode==='home'?1.85:0
 homePose=spinIn?{p:ship.position.clone(),r:ship.quaternion.clone(),s:ship.scale.clone(),c:camera.position.clone(),q:camera.quaternion.clone(),f:camera.fov}:null
 dialog('');tour=auto;model('run')
 if(soundPref&&!sound)listen(true)
 audio.cue('start')
 surge=elapsed=penalty=hits=perfect=next=x=y=z=vx=vy=boost=finishAge=speed=0;zone=-1;energy=1;path=[];lastGate=-10;noticeEnd=0
 segments.forEach(s=>s.className='');txt('count','00');txt('notice','')
 txt('tip',touch?'拖动屏幕瞄准光环 · 按住加速':'WASD 或拖动瞄准光环 · 按住空格加速')
 $('tip').style.opacity=1
 $('veil').animate([{backgroundColor:'#53f4ff73'},{backgroundColor:'transparent'}],{duration:520})
}
function pause(){
 if(mode!=='run')return
 if(modal==='paused'){dialog('');audio.cue('resume')}
 else if(!modal){dialog('paused');txt('pauseinfo',tour?'自动巡航中 · 不计入个人纪录':'已穿过 '+hits+' 道信标环，剩余 '+Math.ceil(length+z)+' 米。');audio.cue('pause')}
}
function finish(){
 if(tour){mainMenu();return}
 let total=elapsed+penalty,prev=record?.total,won=!prev||total<prev
 let saved=true
 if(won){
  record={total,path}
  try{localStorage.setItem(store,JSON.stringify(record))}catch{saved=false}
  refresh()
 }
 model('end');dialog('results')
 txt('endtitle',won?'个人新纪录':'潜航完成')
 txt('resultTime',clock(total))
 txt('stats','穿环 '+hits+' / 12　·　圆心 '+perfect+' 次　·　罚时 +'+penalty+' 秒')
 txt('summary',!saved?'浏览器禁止存储，本次纪录仅在当前页面有效。':prev?'航行用时 '+clock(elapsed)+'，比此前最佳成绩'+(won?'快 ':'慢 ')+abs(total-prev).toFixed(2)+' 秒。':'航行用时 '+clock(elapsed)+'。下次出发时，金色虚线会标出你这次的航迹。')
}
function dismiss(){if(modal==='paused')pause();else if(modal==='results')mainMenu();else dialog('')}
click('start',()=>launch(false));click('tour',()=>launch(true));click('retry',()=>launch(false));click('restart',()=>launch(tour))
click('guide',()=>{dialog('manual');audio.cue('click')})
for(let id of ['leave','return','watch'])click(id,mainMenu)
for(let id of ['pause','resume'])click(id,pause)
for(let id of ['close','got'])click(id,dismiss)
window.addEventListener('keydown',e=>{
 if(e.ctrlKey||e.altKey||e.metaKey)return
 const k=e.code
 if(k==='Space'&&mode==='run'&&document.activeElement.tagName==='BUTTON')document.activeElement.blur()
 if((k==='Space'||k.startsWith('Arrow'))&&mode==='run'&&!modal)e.preventDefault()
 if(e.repeat)return
 if(k==='Escape'||k==='KeyP'){if(mode==='studio')mainMenu();else if(modal)dismiss();else pause()}
 if(k==='KeyF')$('full').click()
 if(k==='KeyM')$('sound').click()
 if(k==='Enter'&&document.activeElement.tagName!=='BUTTON'){
  if(modal==='results'||!modal&&mode==='home')launch(false)
  else if(modal)dismiss()
 }
 keys.add(k)
})
window.addEventListener('keyup',e=>keys.delete(e.code))
window.addEventListener('blur',()=>{release();if(!modal&&mode==='run')pause()})
document.addEventListener('visibilitychange',()=>{if(document.hidden&&!modal&&mode==='run')pause()})
window.addEventListener('pointermove',e=>{
 if(mode==='studio'){viewer.move(e);return}
 cursor.x=e.clientX/innerWidth-.5;cursor.y=e.clientY/innerHeight-.5
 if(e.pointerId===drag.id){
  let scale=min(innerWidth*.99,innerHeight*1.54)
  drag.x=clamp(drag.x+(e.clientX-drag.px)*29/scale,-10,10);drag.y=clamp(drag.y-(e.clientY-drag.py)*25/scale,-3.5,6)
  drag.px=e.clientX;drag.py=e.clientY
 }
})
canvas.addEventListener('pointerdown',e=>{
 if(mode==='studio'){canvas.setPointerCapture(e.pointerId);viewer.down(e);$('spin').setAttribute('aria-pressed',false);return}
 if(mode!=='run'||tour||modal)return
 canvas.setPointerCapture(e.pointerId)
 Object.assign(drag,{id:e.pointerId,px:e.clientX,py:e.clientY,x,y})
})
canvas.onlostpointercapture=e=>{viewer.up();if(drag.id===e.pointerId)drag.id=null}
$('boost').onpointerdown=e=>{e.preventDefault();$('boost').setPointerCapture(e.pointerId);held=true}
$('boost').onlostpointercapture=()=>held=false
const point=new T.Vector3()
function project(id,px,py,pz,shift=0){
 point.set(px,py,pz).project(camera)
 let a=$(id).style
 a.left=clamp((1+point.x)*.5*innerWidth,30,innerWidth-30)+'px';a.top=clamp((1-point.y)*.5*innerHeight+shift,36,innerHeight-36)+'px'
}
function hud(){
 const [gx,gy,gz]=route[next],d=z-gz
 let stage=z>-210?0:z>-448?1:2
 if(zone!==stage){zone=stage;txt('stage',['01　珊瑚廊道','02　幽光深窟','03　曙光遗迹'][zone])}
 txt('time',clock(elapsed+penalty));txt('speed',Math.round(speed*3.6));txt('remaining','剩余 '+Math.ceil(length+z)+' m')
 const f=$('fuel').style;f.transform='scaleX('+energy+')';f.background=energy<.2?'#ff945e':''
 $('boost').classList.toggle('on',boost>.35)
 show('target',d>8)
 if(d>8){project('target',gx,gy+4.5,gz,-14);txt('target',Math.ceil(d)+' m')}
 project('aim',x,y,gz);$('aim').classList.toggle('locked',hypot(gx-x,gy-y)<=3.35)
 $('tip').style.opacity=elapsed<4.4?1:0
 $('notice').style.opacity=clamp((noticeEnd-t)*3.2,0,1)
}
function pass(dist){
 const good=dist<=3.35,bull=dist<1.28
 rings.hit(next,t,good);lastGate=t
 if(!tour){
  segments[next].className=good?'yes':'no'
  if(good){
   hits++;if(bull){perfect++;surge=1}
   let amount=min(1-energy,bull?.4:.25);energy+=amount
   txt('count',pad(hits));txt('notice',(bull?'完美穿心':'信标激活')+(amount>.009?'　+'+Math.round(amount*100)+'%':''))
  }else{penalty+=3;txt('notice','错过信标　+3 秒')}
  $('notice').style.color=good?'#84fff4':'#ffaf7c';noticeEnd=t+1.24
 }
 $('flash').style.background=good?'':'radial-gradient(ellipse,transparent 29%,#ff713c95)'
 audio.cue(good?'gate':'miss',next)
 if(++next===route.length){model('coast');audio.cue('finish')}
}
const axis=(a,b)=>Number(keys.has('Key'+a)||keys.has('Arrow'+b))
function step(dt){
 let [gx,gy,gz]=route[next]
 let targetBoost=tour?.45+.36*sin(t*.93):Number((held||keys.has('Space'))&&energy>0)
 boost=lerp(boost,targetBoost,1-Math.exp(-6*dt));if(!tour)energy=max(0,energy-targetBoost*dt*.2)
 surge=max(0,surge-1.28*dt)
 speed=lerp(speed,12+boost*10+surge*8,1-Math.exp(-3.8*dt))
 let dz=speed*dt
 if(next===11&&z-dz<gz){dt=(z-gz)/speed;dz=z-gz}
 elapsed+=dt;z-=dz
 if(tour){
  let [ax,ay,az]=route[next-1]||[0,0,0],u=clamp((az-z)/(az-gz),0,1),w=u*u*(3-2*u)
  let nx=lerp(ax,gx,w),ny=lerp(ay,gy,w)
  vx=(nx-x)/max(dt,.001);vy=(ny-y)/max(dt,.001);x=nx;y=ny
 }else{
  let ax=axis('D','Right')-axis('A','Left'),ay=axis('W','Up')-axis('S','Down')
  if(drag.id!=null){ax=clamp((drag.x-x)*1.05,-1.35,1.35);ay=clamp((drag.y-y)*1.1,-1.35,1.35)}
  let rate=1-Math.exp(-dt*13)
  vx=lerp(vx,ax*8,rate);vy=lerp(vy,ay*6.7,rate)
  x=clamp(x+vx*dt,-10,10);y=clamp(y+vy*dt,-3.5,6)
  if(path.length===0||path.at(-1)[2]-z>.55)path.push([+x.toFixed(2),+y.toFixed(2),+z.toFixed(2)])
 }
 if(z<=gz)pass(hypot(gx-x,gy-y))
}
let mx=0,my=0
function view(dt){
 const a=camera.aspect,narrow=a<=1
 if(mode==='studio'){viewer.update(camera,t,dt);sub.update(t,dt,0);return}
 if(mode==='home'){
  mx=lerp(mx,cursor.x,1-Math.exp(-dt*2.4));my=lerp(my,cursor.y,1-Math.exp(-dt*2.4))
  camera.position.set(mx*.52+.14*sin(t*.23),2+sin(t*.4)*.11-my*.27,9)
  camera.lookAt(0,2,-14);camera.fov=58
  let w=2*9*Math.tan(29*PI/180)*a
  ship.scale.setScalar(narrow?min(1.48,w*.154):min(1.95,w*.084))
  ship.position.set((narrow?0:.177)*w,(narrow?.16:1.25)+.118*sin(t*1.15),0)
  ship.rotation.set(-.285+.045*cos(t*.79),2.47-(narrow?0:Math.atan(w*.177/9))+.102*sin(t*.53)+mx*.29,.092+.059*sin(t*.85)-my*.09,'YXZ')
 }else{
  ship.scale.setScalar(1)
  ship.position.set(x,y+.043*sin(2.4*t),z)
  let bank=1-Math.exp(-dt*5.9)
  if(elapsed<.14)ship.rotation.set(0,0,0,'YXZ')
  ship.rotation.y=lerp(ship.rotation.y,-vx*.024,bank);ship.rotation.z=lerp(ship.rotation.z,-vx*.046,bank);ship.rotation.x=lerp(ship.rotation.x,vy*.046,bank)
  camera.fov=59+boost*10+surge*3+max(0,1-a)*17
  let cx=0,cy=0
  if(tour){cx=2.96*sin(elapsed*.59);cy=1.06*cos(elapsed*.62)}
  let lead=mode==='run'?route[next]:[x,y,z-60],dist=z-lead[2]
  let dx=lead[0]-x,dy=lead[1]-y,follow=.29*clamp(1-dist/58,0,1)
  let back=max(10.6,6.25/a)+boost*.6+(tour?1.45*sin(.71*elapsed):0)
  camera.position.set(x*.94+cx,y*.93+3.64+cy,z+back)
  camera.lookAt(x+dx*follow,y+.47+dy*follow,z-10)
  camera.rotateZ(-vx*.005)
  if(spinIn>0&&tour){
   let blend=T.MathUtils.smoothstep(spinIn,0,1.85)
   ship.quaternion.slerp(homePose.r,blend)
   ship.position.lerp(homePose.p,blend)
   ship.scale.lerp(homePose.s,blend)
   camera.position.lerp(homePose.c,blend)
   camera.quaternion.slerp(homePose.q,blend)
   camera.fov=lerp(camera.fov,homePose.f,blend)
  }
 }
 camera.updateProjectionMatrix();camera.updateMatrixWorld()
 const cave=water(t,z)
 sun.intensity=2.15-1.24*cave;hemi.intensity=1.65-.66*cave
 rim.color.setHex(0x61eeff).lerp(new T.Color(0xc581ff),cave)
 fauna(t,dt,z);sub.update(t,dt,boost);rings.update(t,z,mode!=='home'&&spinIn<1.42,next)
 if(mode==='run'&&!tour){hud();ghostPath()}
 if(mode!=='home')$('flash').style.opacity=clamp(1-(t-lastGate)*2.5,0,1)
}
let last=performance.now(),first=true,frames=0,spent=0
function tick(now){
 requestAnimationFrame(tick)
 let raw=(now-last)*.001,dt=clamp(raw,0,.12);last=now
 if(document.hidden)return
 if(!modal){
  t+=dt
  if(mode==='run'){
   let rest=dt
   if(spinIn>0){let cut=min(spinIn,dt);spinIn-=cut;rest-=cut}
   while(rest>0&&mode==='run'){let d=min(rest,1/100);step(d);rest-=d}
  }else if(mode==='coast'){
   finishAge+=dt;speed*=Math.exp(-dt*1.6);z-=speed*dt;vx*=.91;vy*=.91;boost*=.93
   if(finishAge>(tour?2.65:1.35))finish()
  }
  view(dt)
  renderer.render(mode==='studio'?viewer.studio:scene,camera)
  if(quality>.71)soften(boost)
  if(first){
   first=false;$('load').style.opacity=0;$('load').style.pointerEvents='none'
   setTimeout(()=>show('load',false),540)
  }
  if(++frames>15)spent+=raw
  if(frames===78&&spent>2.2&&quality>.68){quality*=.8;size();frames=0;spent=0}
 }
 audio.update(dt,modal?0:speed/22,modal?0:boost)
}
requestAnimationFrame(tick)
