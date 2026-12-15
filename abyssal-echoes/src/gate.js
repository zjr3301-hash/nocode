import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
const TAU=Math.PI*2
export const route=[[0,0,-38],[5,2.6,-92],[-3.8,4,-148],[-6.8,-1.4,-205],[1.8,1,-261],[6.8,4.6,-315],[4,-2.2,-365],[-5,-1.25,-418],[-6.9,4.4,-470],[3.1,3.1,-520],[6.8,-1.8,-569],[-1.2,2,-624]]
export const length=-route.at(-1)[2]
export function gates(scene){
 const all=[],root=new T.Group();scene.add(root)
 const shell=new T.MeshStandardMaterial({color:0x1b364d,metalness:.64,roughness:.26}),brass=new T.MeshStandardMaterial({color:0xff8537,metalness:.44,roughness:.3}),core=new T.MeshBasicMaterial({color:0xcdfffc}),bands=new T.MeshBasicMaterial({color:0x27fff1})
 const frame=new T.Group(),spin=new T.Group(),frame2=new T.Group()
 function add(gr,mat,arr){gr.add(new T.Mesh(mergeGeometries(arr),mat))}
 function tor(R,w,len=TAU,a=0,N=96){return new T.TorusGeometry(R,w,8,N,len).rotateZ(a)}
 function series(n,fn){return Array.from({length:n},(_,i)=>fn(i/n*TAU,i))}
 add(frame,shell,[tor(3.68,.235),...series(8,a=>new T.BoxGeometry(.62,.79,.65).translate(3.84,0,0).rotateZ(a))])
 add(frame,brass,[...series(8,a=>tor(3.98,.058,.41,a+.187,12)),...series(8,a=>new T.BoxGeometry(.5,.66,.72).translate(3.82,0,0).rotateZ(a))])
 add(frame,core,[tor(3.39,.062),...series(8,a=>new T.BoxGeometry(.28,.45,.73).translate(3.8,0,0).rotateZ(a))])
 add(frame,bands,[tor(3.49,.056),tor(3.73,.044).translate(0,0,.236)])
 add(spin,core,series(64,(a,i)=>new T.BoxGeometry(i%4?.095:.21,.037,.04).translate(3.18,0,0).rotateZ(a)))
 add(spin,bands,series(4,a=>tor(4.28,.03,1.05,a,32)))
 const glow=new T.Mesh(new T.PlaneGeometry(12,12),new T.ShaderMaterial({
  transparent:true,blending:T.AdditiveBlending,side:T.DoubleSide,depthWrite:false,
  uniforms:{t:{value:0},col:{value:new T.Color(.06,1.,.91)}},
  vertexShader:'varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`uniform float t;uniform vec3 col;varying vec2 p;
  void main(){float d=length(p);float r=abs(d-3.49);float alpha=.72*exp(-r*3.5)+.23*exp(-r*1.6)+.21*pow(.5+.5*sin(d*5.+t*3.),9.)*smoothstep(1.4,3.4,d)*step(d,3.39);gl_FragColor=vec4(col,alpha);}`
 }));frame.add(glow)
 for(let p of route){
  const group=new T.Group(),rotor=spin.clone();group.add(frame.clone(),rotor);group.position.set(...p);root.add(group);all.push({group,rotor})
 }
 const burst=new T.Group();root.add(burst)
 const rings=series(3,(a,i)=>{
  let mesh=new T.Mesh(tor(1,.008),new T.MeshBasicMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,color:0xbfffee}));burst.add(mesh);return mesh
 })
 let start=-10
 const flash=new T.PointLight(0x24ffec,0,13);root.add(flash)
 return {hit(i,t,good){
  start=t;burst.position.set(...route[i]);flash.position.copy(burst.position);flash.position.z+=1.8;flash.color.setHex(good?0x3affee:0xff8736)
  for(let m of rings)m.material.color.copy(flash.color)
 },update(t,z,active,next){
   root.visible=active
   if(!active)return
   glow.material.uniforms.t.value=t
   for(let i=0;i<all.length;i++){
    let {group,rotor}=all[i]
    group.visible=group.position.z>z-83&&group.position.z<z+10
    rotor.rotation.z=t*.3
    group.scale.setScalar(i<next?1+Math.min(1,(t-start)*2.8):T.MathUtils.smoothstep(group.position.z-z,-83,-68))
   }
   let age=t-start
   flash.intensity=180*Math.max(0,1-age*2.4)
   burst.visible=age<.65
   if(burst.visible)rings.forEach((m,i)=>{m.scale.setScalar(2.8+age*(7+i*3));m.material.opacity=Math.max(0,.95-age*1.6)})
 }}
}
