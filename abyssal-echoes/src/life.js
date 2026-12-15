import * as T from 'three';

const TAU = 2 * Math.PI, { sin, cos, abs, pow, max, exp } = Math;

// A collection of parametric patches, assembled into one indexed draw.
class Patches {
  p=[]; uv=[]; tag=[]; ix=[];
  patch(width,height,kind,point) {
    const base=this.p.length/3;
    for(let j=0;j<=height;j++)for(let i=0;i<=width;i++){
      const u=i/width,v=j/height, a=base+j*(width+1)+i;
      this.p.push(...point(u,v)); this.uv.push(u,v); this.tag.push(kind);
      if(i&&j)this.ix.push(a-width-2,a-width-1,a,a-width-2,a,a-1);
    }
    return this;
  }
  geometry(instanced=false){
    const g=instanced?new T.InstancedBufferGeometry():new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(this.p,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2));
    g.setAttribute('part',new T.Float32BufferAttribute(this.tag,1));
    g.setIndex(this.ix);
    return g;
  }
}
function skin(vertex,fragment,time,transparent=false){
 return new T.ShaderMaterial({
  side:T.DoubleSide, transparent, depthWrite:!transparent, fog:true,
  uniforms:{ ...T.UniformsUtils.clone(T.UniformsLib.fog), time, seed:{value:0} },
  vertexShader:`
    #include <fog_pars_vertex>
    uniform float time, seed;
    attribute float part;
    varying vec2 st; varying float kind;
    varying vec3 pos, eye;
    ${vertex}
    void main(){
      pos=position; kind=part; st=uv;
      vec4 mvPosition=modelViewMatrix*vec4(swim(position),1.);
      eye=mvPosition.xyz;
      gl_Position=projectionMatrix*mvPosition;
      #include <fog_vertex>
    }`,
  fragmentShader:`
    #include <fog_pars_fragment>
    uniform float time,seed;
    varying vec2 st; varying float kind;
    varying vec3 pos, eye;
    ${fragment}
    void main(){
      gl_FragColor=paint();
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
    }`
 });
}

function mantaBody(){
 const g = new Patches();
 // Continuous upper and lower skins, with a thick central keel and tapering wingtips.
 function skinPoint(u,v,top){
   const x=2*u-1,w=abs(x),t=pow(1-w,0.78);
   const front=1.32-1.9*pow(w,1.68)-.47*pow(w,8);
   const length=t*(1.93+.95*exp(-w*w*27)+1.65*pow(w,1.9));
   const keel=exp(-w*w*30);
   const y=(top?.31:-.19)*pow(max(0,sin(Math.PI*v)),.55)*t*(.61+1.18*keel)
            +.15*t*sin(v*5)+.21*w*w;
   return [x*4.1,y,front-v*length];
 }
 g.patch(62,17,0,(u,v)=>skinPoint(u,v,true));
 g.patch(62,17,1,(u,v)=>skinPoint(u,v,false));
 // Paired cephalic lobes, eyes, pupils, and ventral gill slits.
 for(const s of [-1,1]){
   g.patch(10,11,2,(u,v)=>{
     const a=u*TAU, r=.21*(1-.92*v*v);
     return [s*(.56+.2*sin(v*2.74)+r*cos(a)),.075-.23*v+.30*v*v*v+r*.69*sin(a),.93+1.02*v];
   });
   for(let k=0;k<3;k++)g.patch(8,6,3+k,(u,v)=>{
     const r=[.18,.119,.071][k], h=r*sin(v*Math.PI);
     return [s*(.752+k*.057+h*cos(u*TAU)),.084+r*cos(v*Math.PI)*.86,1.047+k*.049+h*sin(u*TAU)];
   });
   for(let k=0;k<5;k++)g.patch(10,1,6,(u,v)=>{
     const a=skinPoint(.5+s*(.014+.060*u),.19+.061*k+.047*sin(u*2.7)+v*.023*sin(Math.PI*u),false);
     a[1]-=.012;return a;
   });
   g.patch(10,7,0,(u,v)=>[s*(.15+.35*u)*(.97-.36*v),-.058+.11*sin(v*2.7),-.89-.54*v-.27*u]);
 }
 g.patch(16,3,6,(u,v)=>[(u-.5)*1.09,.056-.08*sin(u*Math.PI)*(1.8*v-.32),1.326-.09*pow(u-.5,2)]);
 g.patch(6,23,7,(u,v)=>{
   const r=.102*pow(1-v,1.24)+.009;
   return [r*cos(u*TAU),.12+.24*v+r*sin(u*TAU),-1.18-3.66*v];
 });
 g.patch(10,9,0,(u,v)=>[.087*sin(TAU*u)*(1-v),.16+.49*v,-1.04-.44*v+.43*cos(TAU*u)*(1-v)]);
 return g.geometry();
}

const rayV=`
 vec3 swim(vec3 p){
   float phase=time*1.3+seed;
   float w=abs(p.x)/4.1;
   float f=phase-1.43*w+.61*p.z;
   p.y+=2.08*w*w*sin(f)+.12*cos(phase+p.z*.7);
   p.x*=1.-.128*w*pow(sin(f),2.);
   if(part>6.5){
     float t=uv.y;
     p.x+=.66*t*t*sin(1.6*phase-5.*t);
     p.y+=.32*t*t*cos(phase-4.*t);
   }
   return p;
 }`;
const rayF=`
 float bead(float x,float y,float size){
    float d=length(vec2(fract(x)-.5,y));
    float a=clamp(.65*fwidth(d),.02,.22);
    return 1.-smoothstep(size-a,size+a,d);
 }
 vec4 paint(){
    vec3 n=normalize(cross(dFdx(eye),dFdy(eye)));
    float rim=pow(1.-abs(dot(n,normalize(eye))),2.);
    float w=abs(pos.x)/4.1, v=st.y;
    vec3 c=mix(vec3(.003,.015,.062),vec3(.025,.177,.268),.37+.37*n.y);
    vec3 turquoise=vec3(.066,1.63,1.7);
    if(kind<1.5){
      float belly=(1.-smoothstep(.07,.34,w))*(1.-smoothstep(.25,.77,v));
      if(kind>.5)c=mix(c,vec3(.15,.54,.58),belly*.79);
      float t=w+.024*sin(10.*v+8.*w);
      c+=vec3(.018,.064,.085)*(.5+.5*cos(t*89.))*smoothstep(.26,.78,v);
      float a=.24+.115*sin(5.*w+.44);
      float row=bead(w*19.,(v-a)*12.,.21)+bead(w*19.+.5,(v-a-.077)*14.,.123);
      row+=bead(w*26.,(v-.79+.06*sin(10.*w))*13.,.118)*.71;
      float pulse=.70+.28*sin(13.*w-time*1.72);
      float glow=row*pulse+exp(-abs(v-a)*26.)*.23;
      glow*=smoothstep(.14,.25,w);
      glow+=exp(-v*47.)*.72+exp(-abs(v-.956)*70.)*.51;
      glow+=exp(-abs(w-.25+.081*sin(v*6.4)) * 98.)*(1.-smoothstep(.24,.72,v));
      c+=turquoise*glow;
    }else if(kind<2.5){
       c+=turquoise*(.12+.95*pow(st.y,4.));
    }else if(kind>3.5&&kind<4.5){
       c=vec3(.82,2.4,2.);
    }else if(kind<6.5){
       c=vec3(.002,.008,.019); rim=0.;
    }else{
       c+=turquoise*(.1+.8*pow(st.y,4.));
    }
    return vec4(c+vec3(.035,.55,.62)*rim,1.);
 }`;

// The bell and frilled arms use the same pulse, delayed down the tentacles.
function medusaBody(){
 const g=new Patches();
 g.patch(48,9,0,(u,v)=>{
   const a=TAU*u, theta=v*1.82;
   const r=sin(theta)*(.997+.035*cos(16*a)*v*v);
   return [r*cos(a),.89*cos(theta)+.074*cos(16*a)*v**4,r*sin(a)];
 });
 for(let i=0;i<4;i++){
   const a=i*TAU/4;
   g.patch(11,3,1,(u,v)=>{
     const angle=TAU*u, r=.15+.05*cos(v*TAU);
     return [(.25+r*cos(angle))*cos(a)-r*sin(angle)*sin(a),.38+.078*sin(v*TAU)+.146*cos(angle),
             (.25+r*cos(angle))*sin(a)+r*sin(angle)*cos(a)];
   });
   g.patch(2,27,2,(u,v)=>{
     const t=a+v*13, r=.17+.09*sin(10*v+a);
     const w=(u-.5)*(.31+.057*sin(53*v))*(1.-pow(v,3));
     return [r*cos(t)+w*cos(v*29+a),-.06-v*(1.87+.46*sin(3.*i))+.04*sin(u*5+v*58),r*sin(t)+w*sin(v*29+a)];
   });
 }
 for(let i=0;i<17;i++){
    const a=i*TAU/17;
    g.patch(1,17,3,(u,v)=>{
      const r=(.76+.12*cos(i*42))*(1.-.29*v)+.11*sin(a*4+9*v)*v;
      return [r*cos(a),-.1-v*(2.2+1.27*cos(i*3.7)+.67*sin(a)),r*sin(a)];
    });
 }
 // A soft volume around each bell, rendered camera-facing.
 g.patch(1,1,4,()=>[0,0,0]);
 return g.geometry(true);
}
const jellyV=`
 attribute vec4 anchor;
 attribute float tint; varying float tone;
 vec3 swim(vec3 p){
   tone=tint;
   float phase=time*2.19+seed+anchor.x*4.69;
   float d=max(0.,-p.y);
   float wave=phase-d*.79;
   vec3 center=anchor.xyz+vec3(.29*sin(.53*time+anchor.y),.13*sin(phase-.6)+.42*sin(.61*time+anchor.x),0.);
   p.xz*=.95+.106*sin(wave)-.045*cos(wave);
   p.y*=1.0-.118*sin(phase);
   p.x+=d*(.11*cos(wave*.8+p.z)+.12*sin(.81*time+anchor.z));
   p.z+=d*.077*sin(wave+p.x);
   vec3 side=vec3(modelViewMatrix[0].x,modelViewMatrix[1].x,modelViewMatrix[2].x);
   vec3 up=vec3(modelViewMatrix[0].y,modelViewMatrix[1].y,modelViewMatrix[2].y);
   if(part>3.5)p=4.2*(side*(uv.x-.5)+up*(uv.y-.5));
   else if(part>2.5)p+=side*((uv.x-.5)*.057*(1.-uv.y*.72));
   return center+p*anchor.w;
 }`;
const jellyF=`
 varying float tone;
 vec4 paint(){
   vec3 c=mix(vec3(.64,.046,.88),vec3(1.08,.039,.31),tone);
   vec3 light=mix(vec3(.39,.89,1.61),vec3(1.66,.64,.88),tone);
   float alpha;
   if(kind<.5){
     vec3 n=normalize(cross(dFdx(eye),dFdy(eye)));
     float edge=pow(1.-abs(dot(n,normalize(eye))),2.);
     float band=pow(.5+.5*cos(st.x*100.531),12.)*st.y;
     float rim=exp(-38.*(1.-st.y));
     float gems=pow(.5+.5*cos(st.x*201.062),4.)*exp(-38.*abs(st.y-.84));
     c=mix(c*.7,light,edge*.91+.4*band+rim+gems);
     alpha=.26+.57*edge+.35*band+.73*rim+.4*gems;
   }else if(kind<1.5){
     c=light;alpha=.42;
   }else if(kind<2.5){
     c=mix(c,light,.36+.4*cos(st.x*6.28));
     alpha=.63*(1.-st.y*.91);
   }else if(kind<3.5){
     c=mix(c,light,.69+.28*cos(time*3.-st.y*17.));
     alpha=.83*(1.-st.y*.86);
   }else{
     alpha=.22*pow(max(0.,1.-2.*distance(st,vec2(.5))),2.);
   }
   return vec4(c,min(1.,alpha));
 }`;

function fishBody(){
 const g=new Patches();
 g.patch(5,5,0,(u,v)=>{
   const b=pow(max(0,sin(v*Math.PI)),.74)*(.66+.59*v);
   return [.092*cos(TAU*u)*b,.192*sin(TAU*u)*b,.99*v-.44];
 });
 for(const s of [-1,1]){
   g.patch(1,2,1,(u,v)=>[0,.199*s*v,-.384-.126*u-.207*v]);
   g.patch(1,1,1,(u,v)=>[.104*s*v,.054-.155*v,.10+.157*u-.27*v]);
 }
 g.patch(1,1,1,(u,v)=>[0,.112+.15*v,.1*u-.154*v-.09*(1-u)]);
 return g.geometry(true);
}
const shoalV=`
 attribute vec4 anchor;
 attribute float tint;
 varying float gold,glint;
 vec3 swim(vec3 p){
    float k=anchor.x+anchor.z;
    float wave=time*7.2+k*21.;
    float turn=.31*sin(time*.77+anchor.z*.3)+.13*cos(k*3.);
    float bend=.173*sin(wave+p.z*6.);
    p.x+=bend*max(.0,-p.z+.14);
    p.xy+=vec2(0.,.16*p.z*cos(time+anchor.y));
    p.xz=mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*p.xz;
    gold=tint;
    glint=.52+.48*sin(bend*6.+1.7*anchor.y+time*1.81);
    vec3 center=anchor.xyz;
    center.x+=.53*sin(.87*time+anchor.y*.38+anchor.z*.25);
    center.y+=.32*sin(1.06*time+anchor.z*.48)+.14*cos(.94*time+anchor.x);
    center.z+=.42*sin(1.36*time+anchor.y);
    return center+p*anchor.w;
 }`;
const shoalF=`
 varying float gold,glint;
 vec4 paint(){
    float belly=smoothstep(-.06,.01,-pos.y);
    vec3 c=mix(vec3(.072,.73,.84),vec3(1.31,.54,.064),gold);
    c*=.18+.66*belly+.23*glint;
    c+=vec3(.55,.74,.86)*exp(-abs(pos.y)*28.)*glint;
    if(kind>.5)c*=.72;
    if(length((pos.yz-vec2(.027,.356))*vec2(1.,.82))<.036)c*=.037;
    return vec4(c,1.);
 }`;

export function createLife(scene,length){
  const clock={value:0}, bodies=[], ray=mantaBody(), jelly=medusaBody(), fish=fishBody();
  let state=88961;
  const rand=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296);
  function add(g,vs,fs,x,y,z,drift,transparent=false){
    const mat=skin(vs,fs,clock,transparent);
    mat.uniforms.seed.value=rand()*TAU; mat.forceSinglePass=true;
    const mesh=new T.Mesh(g,mat);
    mesh.position.set(x,y,z); if(!g.boundingSphere)g.boundingSphere=new T.Sphere(new T.Vector3(),g===ray?5.25:7.6);
    if(transparent)mesh.renderOrder=2;
    scene.add(mesh);
    bodies.push({mesh,z,drift});
    return mesh;
  }
  function manta(x,y,z,size,heading,roll,pace=1){
    const phase=rand()*TAU;
    const m=add(ray,rayV,rayF,x,y,z,(o,t)=>{
      const a=phase+t*pace*.28;
      o.position.set(x+2.65*sin(a),y+.38*sin(2.1*a)+.16*cos(t*1.3+phase),z+1.64*cos(a));
      o.rotation.set(.039+.092*sin(1.3*t+phase),heading+.21*sin(a*1.5),roll+.13*cos(a),'YXZ');
    });
    m.material.uniforms.seed.value=phase;
    m.scale.setScalar(size);
  }
  function school(x,y,z,count,heading,golden=0){
    const a=[],b=[],phase=rand()*TAU;
    for(let i=0;i<count;i++){
      const r=Math.cbrt(rand()),ang=rand()*TAU, h=2*rand()-1, k=Math.sqrt(1-h*h);
      a.push(2.04*r*k*cos(ang),1.54*r*h+.39*sin(3*r*sin(ang)),5.08*r*k*sin(ang),.34+.55*rand());
      b.push(rand()<golden?1:0);
    }
    const g=fish.clone();
    g.instanceCount=count;
    g.setAttribute('anchor',new T.InstancedBufferAttribute(new Float32Array(a),4));
    g.setAttribute('tint',new T.InstancedBufferAttribute(new Float32Array(b),1));
    add(g,shoalV,shoalF,x,y,z,(o,t)=>{
      const a=t*.23+phase;
      o.position.set(x+sin(heading)*3.8*sin(a),y+.66*sin(2*a),z+cos(heading)*3.8*sin(a));
      o.rotation.y=heading+.14*sin(2.*a);
    });
  }
  function jellies(x,y,z,count,size=1){
    const a=[],b=[];
    for(let i=0;i<count;i++){
      a.push((rand()-.5)*2.4,(rand()-.5)*5.3,(rand()-.5)*6,i===0?1.08:.28+.54*rand());
      b.push(rand()*.98);
    }
    const g=jelly.clone();
    g.instanceCount=count;
    g.setAttribute('anchor',new T.InstancedBufferAttribute(new Float32Array(a),4));
    g.setAttribute('tint',new T.InstancedBufferAttribute(new Float32Array(b),1));
    add(g,jellyV,jellyF,x,y,z,null,true).scale.setScalar(size);
  }
  manta(5.8,7.95,-14,1.18,-.99,.68,.65);
  manta(10,9.6,-21,.71,-1.14,.51,.74);
  school(-7.6,6.5,-17,39,1.22,.21);
  school(10.72,1.9,-28,24,-.41,.83);
  jellies(-11.2,6.64,-6.3,5);
  jellies(8.53,3.35,-1.52,6,.61);
  for(let d=41;d<length+40;d+=29+rand()*15){
    const s=rand()>.5?1:-1;
    school(s*10,rand()*11-2,-d,24+Math.floor(rand()*28),s*(rand()-.7),rand()*.45);
    jellies(-s*(10.7+rand()*1.7),rand()*6+.9,-d-rand()*11,4+Math.floor(rand()*4));
    if(rand()>.48)school(-s*5,8.6+rand()*3,-d-21,31,1.45*s,.6);
  }
  for(let d=74;d<length+20;d+=87+rand()*50){
    const s=rand()>.5?1:-1;
    manta(s*3,9.3,-d,1.1+rand()*.58,-1.07*s,s*.56);
    manta(s*9,10.2,-d-4,.78,-1.01*s,s*.81);
  }
  return (t,dt,z)=>{
    clock.value=t;
    for(const b of bodies){
      const d=z-b.z;
      b.mesh.visible=d>-14&&d<64;
      if(b.mesh.visible&&b.drift)b.drift(b.mesh,t);
    }
  };
}




