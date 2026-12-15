import * as T from 'three'
export function hangar(ship){
 const studio=new T.Scene()
 const bg=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
  depthTest:false,depthWrite:false,
  uniforms:{a:{value:1},t:{value:0}},
  vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:`
  uniform float a,t;
  varying vec2 v;
  float line(float p,float w){return 1.-smoothstep(w,w+fwidth(p),abs(p));}
  void main(){
   vec2 p=(v-.5)*vec2(a,1.);
   float d=length(p);
   vec3 col=vec3(.009,.048,.098)+vec3(.025,.31,.36)*exp(-d*d*6.);
   float angle=atan(p.y,p.x);
   float radius=min(.385,a*.413);
   float tick=abs(fract(angle*19.09859+.5-t*.1)-.5);
   float grid=max(line(fract(p.x*14.+.5)-.5,.006),line(fract(p.y*14.+.5)-.5,.006));
   float m=line(d-radius,.00052)*.22+line(d-radius+.018,.0004)*.15+grid*.05;
   m+=line(d-radius-.012,.004)*line(tick,.008)*.51;
   m+=line(d-radius-.028,.0016)*smoothstep(.964,.99,sin(angle*6.+t*.47))*.61;
   m+=line(d-radius+.07,.0003)*.41*smoothstep(.18,.38,sin(angle*3.-t*.27));
   col+=vec3(.32,.97,.94)*m;
   gl_FragColor=vec4(col,1.);
  }`}))
 bg.frustumCulled=false;bg.renderOrder=-10
 studio.add(bg)
 let pitch= .36,yaw=2.38,zoom=1,pitchT=pitch,yawT=yaw,zoomT=zoom,auto=true
 let tracking=null
 return {studio,
  open(scene){
   studio.environment=scene.environment;studio.environmentIntensity=.63
   if(studio.children.length===1)scene.children.filter(o=>o.isLight).forEach(o=>studio.add(o.clone()))
   studio.add(ship)
   pitch=pitchT= .36;yaw=yawT=2.38;zoom=zoomT=1;auto=true
  },
  down(e){tracking={x:e.clientX,y:e.clientY,id:e.pointerId};auto=false},
  up(){tracking=null},
  move(e){
   if(!tracking||tracking.id!==e.pointerId)return
   yawT+=(e.clientX-tracking.x)*.009;pitchT=T.MathUtils.clamp(pitchT+(e.clientY-tracking.y)*.009,-1.54,1.54)
   tracking.x=e.clientX;tracking.y=e.clientY
  },
  auto(){auto=!auto;return auto},
  zoom(d){zoomT=T.MathUtils.clamp(zoomT+d,.74,1.72)},
  update(camera,t,dt){
   bg.material.uniforms.a.value=camera.aspect;bg.material.uniforms.t.value=t
   camera.position.set(0,0,10);camera.rotation.set(0,0,0);camera.fov=33;camera.updateProjectionMatrix()
   let k=1-Math.exp(-dt*15)
   if(auto)yawT-=dt*.31
   yaw=T.MathUtils.lerp(yaw,yawT,k);pitch=T.MathUtils.lerp(pitch,pitchT,k);zoom=T.MathUtils.lerp(zoom,zoomT,k)
   ship.position.set(0,.02,0);ship.rotation.set(pitch,yaw,0,'XYZ')
   ship.scale.setScalar(zoom*Math.min(.962,camera.aspect*.95))
  }
 }
}
