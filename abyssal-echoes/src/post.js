import * as T from 'three'
// In-water light diffusion from a quarter-resolution pyramid.
export function diffuse(renderer){
 const plane=new T.PlaneGeometry(2,2),cam=new T.Camera()
 const layer=new T.Scene(),panel=new T.Mesh(plane)
 panel.frustumCulled=false
 layer.add(panel)
 function pass(names,fragment){
  let uniforms={}
  for(let k of names.split(' '))uniforms[k]={value:null}
  return new T.ShaderMaterial({depthTest:false,depthWrite:false,uniforms,vertexShader:'varying vec2 p;void main(){p=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:'varying vec2 p;uniform sampler2D base;'+fragment})
 }
 let extract=pass('base px init',`
 uniform vec2 px;
 uniform float init;
 vec3 lookup(vec2 q){
  vec3 c=texture2D(base,q).rgb;
  float a=max(c.r,max(c.g,c.b));
  return c*mix(1.,smoothstep(.47,1.,a)*(.5+.5*a),init);
 }
 void main(){
  vec2 d=px*vec2(1.,-1.);
  gl_FragColor=vec4(.25*(lookup(p+px)+lookup(p-px)+lookup(p+d)+lookup(p-d)),1.);
 }`)
 let finish=pass('base fine med wide b',`
 uniform sampler2D fine,med,wide;
 uniform float b;
 void main(){
  vec3 c=texture2D(base,p).rgb;
  vec2 v=p-.5;
  float radial=dot(v,v);
  if(b>.05){
   vec2 d=v*radial*.05*b;
   vec3 zoom=vec3(0.);
   for(int i=0;i<5;i++)zoom+=texture2D(base,p-d*float(i)).rgb;
   c=mix(c,zoom*.2,b*min(1.,radial*2.7));
   c.r=mix(c.r,texture2D(base,p+d*.33).r,.23*b);
  }
  vec3 bloom=texture2D(fine,p).rgb*.22+texture2D(med,p).rgb*.32+texture2D(wide,p).rgb*.33;
  c+=bloom*.67*(1.-c)*vec3(.9,.87,1.);
  c=mix(vec3(dot(c,vec3(.22,.66,.12))),c,1.106);
  c=c*1.025-.009;
  float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  gl_FragColor=vec4(c+.013*(grain-.5),1.);
 }`)
 let pool=Array.from({length:4},()=>new T.WebGLRenderTarget(1,1,{depthBuffer:false}))
 let screen
 return function(boost){
  let {width:w,height:h}=renderer.domElement
  if(!screen||screen.image.width!==w||screen.image.height!==h){
   if(screen)screen.dispose()
   screen=new T.FramebufferTexture(w,h)
   screen.minFilter=screen.magFilter=T.LinearFilter
   for(let i=0;i<4;i++)pool[i].setSize(Math.max(1,w>>(i+2)),Math.max(1,h>>(i+2)))
  }
  renderer.copyFramebufferToTexture(screen)
  panel.material=extract
  for(let i=0;i<4;i++){
   let dst=pool[i],u=extract.uniforms
   u.init.value=i===0?1:0;u.base.value=i===0?screen:pool[i-1].texture
   u.px.value=new T.Vector2(.32/dst.width,.32/dst.height)
   renderer.setRenderTarget(dst)
   renderer.render(layer,cam)
  }
  panel.material=finish
  let u=finish.uniforms;u.base.value=screen;u.fine.value=pool[1].texture;u.med.value=pool[2].texture;u.wide.value=pool[3].texture;u.b.value=boost
  renderer.setRenderTarget(null)
  renderer.render(layer,cam)
 }
}

