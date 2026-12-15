import * as T from 'three'
const tau=Math.PI*2, {sin,cos,abs,pow,floor,max,min}=Math
export function ocean(scene, camera, length){
 let seed=202517, rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296), r=(a,b)=>a+rand()*(b-a)
 const uni={time:{value:0},cave:{value:0},sunrise:{value:0},haze:{value:0},ar:{value:1}}
 const glsl=`
 uniform float time,cave,sunrise,haze,ar;
 float hash(vec2 p){vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
 float noise(vec2 v){vec2 p=floor(v),f=fract(v); f=f*f*(3.-2.*f);
 return mix(mix(hash(p),hash(p+vec2(1,0)),f.x),mix(hash(p+vec2(0,1)),hash(p+1.),f.x),f.y);}
 float clouds(vec2 p){return .52*noise(p)+.26*noise(2.13*p)+.14*noise(4.5*p)+.08*noise(8.1*p);}
 vec3 water(vec3 d){
 float sky=smoothstep(-.44,.59,d.y);
 float glow=pow(max(0.,dot(d,normalize(vec3(.31,.57,-1.)))),7.);
 vec3 a=mix(vec3(.007,.065,.159),vec3(.007,.49,.69),sky)+vec3(.02,.32,.23)*glow;
 a+=sunrise*(vec3(.84,.35,.05)*glow+vec3(.21,.12,.08)*sky);
 return mix(a, mix(vec3(.02,.04,.13),vec3(.18,.19,.41),sky)+vec3(0,.12,.21)*glow,cave);}
 `
 const sky=new T.Mesh(new T.SphereGeometry(145,40,24),new T.ShaderMaterial({uniforms:uni,depthWrite:false,side:T.BackSide,
 vertexShader:'varying vec3 dir; void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:glsl+`
 varying vec3 dir;
 void main(){
 vec3 d=normalize(dir); vec3 col=water(d);
 float sun=pow(max(0.,dot(d,normalize(vec3(.27,.51,-1.)))),25.);
 vec2 uv=d.xz/max(.055,d.y)*vec2(4.4,7.);
 float surf=clouds(uv+time*.12+clouds(uv*2.-time*.15)*1.2);
 float foam=pow(smoothstep(.12,.9,surf),2.);
 col+=(1.-cave)*(vec3(.45,.43,.33)*sun*(.43+foam*2.)+vec3(.3,.4,.34)*foam*smoothstep(.09,.51,d.y));
 gl_FragColor=vec4(col,1.);}`}))
 sky.renderOrder=-10;sky.frustumCulled=false;scene.add(sky)
 const rockmat=new T.ShaderMaterial({uniforms:uni, side:T.DoubleSide,
 vertexShader:`
 attribute vec3 tint; attribute float kind;
 varying vec3 pos,col; varying float k;
 void main(){pos=position;col=tint;k=kind;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
 fragmentShader:glsl+`
 varying vec3 pos,col; varying float k;
 void main(){
 vec3 D=pos-cameraPosition;float dist=length(D);vec3 d=D/dist;
 vec3 n=normalize(cross(dFdx(pos),dFdy(pos)));
 vec2 uv=pos.xz+vec2(.45,.16)*pos.y;
 float grain=noise((uv+pos.y*.25)*6.)*.14+noise(uv*1.57)*.21;
 float beam=clouds(uv*.134+time*.039);
 float pattern=abs(noise(uv*.84+beam*3.+time*.25)+.38*noise(uv*1.51-time*.23)-.7);
 float caustic=pow(1.-min(1.,pattern*2.5),6.);
 float light=clamp(.82*n.y+.42*n.x-.29*n.z,0.,1.);
 float ao=.48+.52*smoothstep(-9.,-1.5,pos.y);
 vec3 base=col;
 if(k<.1) {
 float ripple=.5+.5*cos(9.*uv.x+6.*noise(uv*.6)+2.*uv.y);
 base=mix(base*.65,base*1.07,ripple*.5+grain);
 ao+=.23;
 }
 if(k<1.1&&k>.5){base=mix(base,vec3(.12,.4,.37),smoothstep(.67,.92,n.y)*smoothstep(.15,.35,grain)*.68);}
 vec3 finalCol=base*(vec3(.17,.37,.54)+vec3(.93,1.16,1.13)*(light*(1.22-.8*cave)+grain-.19)*(.15+beam*1.62))*ao;
 finalCol+=vec3(.16,.51,.5)*(caustic*light*beam*ao*(1.-.92*cave));
 finalCol+=vec3(.01,.025,.062);
 if(k>1.9)finalCol=mix(finalCol,base,min(k-2.,1.));
 float fog=1.-exp(-.017*dist-.00063*dist*dist);
 if(k>2.5)fog*=smoothstep(0.,59.,dist);
 finalCol=mix(finalCol,water(d),fog);
 if(k>2.24)finalCol+=col*(.14+cave*.24)*exp(-dist*.031);
 if(k>3.5) finalCol=mix(finalCol,vec3(1.,.79,.34),exp(-dist*.021));
 if(k>4.5) finalCol=mix(finalCol,col,(smoothstep(-8.,.0,pos.y)*.47+.14)*exp(-dist*.03));
 finalCol+=cave*vec3(.13,.027,.18)*(.45+.55*sin(pos.z*.5+time*1.25))*light;
 finalCol+=sunrise*vec3(.28,.115,.029)*light*beam;
 gl_FragColor=vec4(finalCol,1.);}`})
 let chunks=[],v,c,k
 function tri(a,b,d,tint,kind=1){
  v.push(...a,...b,...d);c.push(...tint,...tint,...tint);k.push(kind,kind,kind)
 }
 function quad(a,b,d,e,color,kind){tri(a,b,d,color,kind);tri(d,e,a,color,kind)}
 function tube(a,b,w,h,col,kind=1,N=5,twist=.2){
  let n=new T.Vector3(...b).sub(new T.Vector3(...a)).normalize(),s=new T.Vector3(0,0,1)
  if(abs(n.z)>.97)s.set(0,1,0)
  s.cross(n).normalize()
  let q=new T.Vector3().crossVectors(n,s),o,p
  for(let i=0;i<=N;i++){
   let angle=i*tau/N+twist, x=s.clone().multiplyScalar(cos(angle)).addScaledVector(q,sin(angle)).toArray()
   let A=a.map((u,j)=>u+x[j]*w),B=b.map((u,j)=>u+x[j]*h)
   if(i) {quad(o,p,B,A,col,kind);if(h)tri(p,B,b,col,kind)}
   o=A;p=B
  }
 }
 function boulder(x,y,z,sx,sy,sz,N=7){
  let col=[r(.067,.18),r(.165,.29),r(.225,.34)],prev,angle=r(0,6),dx=r(-.3,.3),dz=r(-.25,.25)
  for(let layer=0;layer<4;layer++){
   let ring=[]
   for(let i=0;i<N;i++){
    let a=angle+tau*i/N+r(-.12,.12),w=[.78,1,.84,.58][layer]*r(.82,1.12)
    ring.push([x+sx*(cos(a)*w+dx*layer*.32),y+sy*([-.94,-.2,.66,.91][layer]+r(-.14,.14)),z+sz*(sin(a)*w+dz*layer*.32)])
   }
   if(layer)for(let i=0;i<N;i++){
    let j=(i+1)%N;quad(prev[i],prev[j],ring[j],ring[i],col)
    if(layer===3)tri(ring[i],ring[j],[x+dx*sx,y+sy,z+dz*sz],col)
   }
   prev=ring
  }
 }
 function coral(x,y,z,s){
  let pink=rand()<.53,hot=rand()<.45,tip=pink?(hot?[1,.41,.62]:[1,.65,.36]):(hot?[.29,1,.94]:[.48,.67,1])
  let a=r(0,2)
  function fork(p,angle,l,n){
   let q=[p[0]+l*sin(angle)*cos(a),p[1]+l*cos(angle),p[2]+l*sin(angle)*sin(a)+r(-.18,.18)*l]
   tube(p,q,l*.19,l*.11,tip.map((w,i)=>w*(1.-n*.13)+(i===2?.09:0)),2.65-n*.12,4)
   if(n)for(let i of [-1,1])fork(q,angle*.74+i*r(.35,.98),l*r(.60,.89),n-1)
   else tube(q,[q[0],q[1]+l*.33,q[2]],l*.16,0,tip,3,4)
  }
  for(let j=-1;j<2;j++)fork([x,y,z],j*.86,s*r(.25,.48),3)
 }
 function garden(x,y,z,s){
  let hue=rand(),col=hue<.27?[1,.38,.6]:hue<.48?[.95,.61,.27]:hue<.72?[.26,1,.87]:[.45,.38,1]
  for(let i=0;i<r(8,19);i++){
   let angle=r(0,tau),w=r(.1,.69)*s,h=r(.45,1.4)*s
   let P=d=>[x+cos(angle)*w*d,y+h*(d-.69),z+sin(angle)*w*d],p=P(.69),q=P(1.61)
   tube(p,q,h*.086,h*.119,col.map(x=>x*.58),2.28,5)
   tube(q,P(1.68),h*.12,h*.095,col,3,5)
  }
 }
 function kelp(x,y,z,s){
  for(let i=0;i<11;i++){
   let h=r(.5,1.55)*s,l=x+r(-.54,.54)*s,w=r(.04,.105)*s
   let a=[l,y,z],b=[l+w,y,z],phase=r(0,6),clr=rand()<.31?[.12,.69,.59]:[.04,.44,.43]
   for(let j=1;j<6;j++){
    let p=[l+sin(phase+j*.88)*h*.154,y+j*h*.2,z+cos(phase+j*.85)*h*.087],q=[p[0]+w*sin(j*.628)*1.5,p[1],p[2]]
    quad(a,b,q,p,clr,2.18);a=p;b=q
   }
  }
 }
 const stone=[.235,.37,.42],gold=[.7,.45,.17],aqua=[.13,1,.98]
 function column(x,y,z,w,h){
  let dx=r(-.12,.12), P=d=>[x+dx*d,y+d,z]
  tube(P(0),P(h),w,w*.77,stone,1,9)
  for(let a of [.12,.17,.83,.87,.97])tube(P(a*h),P(a*h+.18),w*1.08,w*1.08,a==.87?aqua:stone,a==.87?2.91:1,9)
  tube(P(h),P(h+.45),w,w*1.24,stone,1,9)
  for(let j=0;j<5;j++){
   let d=h*.67-j*.55,p=P(d),q=P(d+.31);p[2]+=w*.825;q[2]+=w*.825
   tube(p,q,.06,.06,j%2==0?aqua:gold,2.72,4)
  }
 }
 function arch(z,broken,R){
  const P=(a,r,z0)=>[cos(a)*r,-3+sin(a)*r,z+z0]
  for(let j=0;j<34;j++){
   if(broken&&j>10&&j<17)continue
   let a=Math.PI*j/34,b=a+.089,w=R+r(1.45,1.88)
   for(let [lo,hi,depth,clr,ki] of [[R,w,1.02,stone,1],[R+.27,R+.39,1.06,aqua,2.8],[w-.38,w-.19,1.06,gold,1]]){
    quad(P(a,lo,depth),P(b,lo,depth),P(b,hi,depth),P(a,hi,depth),clr,ki)
    quad(P(a,lo,-depth),P(a,lo,depth),P(b,lo,depth),P(b,lo,-depth),clr,ki)
    quad(P(a,lo,-depth),P(a,lo,depth),P(a,hi,depth),P(a,hi,-depth),clr,ki)
   }
  }
  for(let side of [-1,1])column(side*(R+.75),-9,z,1.6,6.4)
 }
 function floorY(x,z){return -8.45+sin(x*.54+z*.27)*.38+.62*cos(z*.31-x*.15)+.4*sin(.81*x+.52*z)+max(0,abs(x)-7)*.45}
 for(let start=24;start>-length-100;start-=24){
  v=[];c=[];k=[]
  for(let x=-22;x<22;x+=1)for(let z=start;z>start-24;z--){
   let p=(a,b)=>[a,floorY(a,b),b]
   quad(p(x,z),p(x+1,z),p(x+1,z-1),p(x,z-1),[.29,.56,.61],0)
  }
  for(let s of [-1,1]){
   for(let j=0;j<7;j++){
    let z=start-4*j,x=r(19,28)
    boulder(x*s,-6,z,r(4.3,min(x-12,10)),r(7,28),r(4,9),9)
    boulder(s*r(31,40),3,z,8,r(9,28),10)
    if(z<-234&&z>-443) boulder(x*s,20,z,r(16,24),r(4,8),7)
   }
   for(let j=0;j<13;j++){
    let z=r(start-24,start),x=r(11,17),sy=r(1,5.4),y=floorY(x*s,z)
    boulder(x*s,y-.34,z,r(1.5,3.7),sy,r(1.4,4.1))
    let h=y+sy*.72
    if(j%2)coral(x*s,h,z,r(1,2.8));else garden(x*s,h,z,r(.85,2.1))
    kelp(x*s,h-.2,z,r(1,2.7))
   }
   for(let j=0;j<43;j++){
    let z=r(start-24,start),x=s*r(4.2,12.8),y=floorY(x,z)-.15,size=r(.18,1.16)
    boulder(x,y,z,size*1.37,size*.83,size)
    if(j%5==0)garden(x,y+.31,z,size*1.44)
    if(j%4==0)kelp(x,y+.1,z,size*2)
   }
   for(let j=0;j<4;j++){
    let z=start-j*6
    if(rand()<.64)column(s*r(12.2,14.5),-8,z,r(.7,1.45),r(7,22))
   }
  }
  if(start<=-216&&start>=-432){
   for(let side of [-1,1])for(let j=0;j<8;j++){
    let x=side*r(11.6,15),z=r(start-24,start),y=floorY(x,z),h=r(4.2,12)
    for(let i=0;i<6;i++){
     let u=x+r(-1,1),a=z+r(-1,1),b=r(.32,1.04),l=h*r(.4,1)
     let shift=side*r(-1.09,1.47),mid=[u+shift,y+l*.81,a+.71]
     let glow=rand()<.5?[.56,.21,1.]:[.04,.6,.91]
     tube([u,y-2,a],mid,b,b*.64,glow.map(q=>q*.67),2.23,5)
     tube(mid,[u+shift*1.19,y+l,a+.84],b*.64,0,glow,5,5)
    }
   }
  }
  if(start<=-456)for(let j=0;j<2;j++){
   let Z=start-j*12
   for(let side of [-1,1]){
    let x=side*11.84
    for(let [a,b,w,d,cl,ki] of [[-10,10,1.24,.86,stone,1],[8,8.24,1.1,1.1,gold,4],[9.9,11,.96,1.54,stone,1],[-3,-2.79,1.43,1.43,gold,4],[11,15,1.31,0,gold,2.15]]){
     tube([x,a,Z],[x,b,Z],w,d,cl,ki,8)
    }
    tube([x,11,Z],[x,11,Z-12],.6,.6,stone,1,6)
   }
  }
  if(start%96===0)arch(start-17,start%192!==0,13.3)
  if(start===0){
   for(let side of [-1,1]){
    boulder(side*8.8,-5.8,-1,3.4,3.2,3)
    coral(side*8,-3.3,-1,2.32);garden(side*7.2,-3.45,-.7,1.6)
    kelp(side*8.5,-3.3,-.6,2.32)
   }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setAttribute('tint',new T.Float32BufferAttribute(c,3));g.setAttribute('kind',new T.Float32BufferAttribute(k,1))
  let mesh=new T.Mesh(g,rockmat);mesh.frustumCulled=false;scene.add(mesh);chunks.push({mesh,start})
 }
 v=c=k=null
 const rays=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({uniforms:uni,transparent:true,depthWrite:false,depthTest:false,blending:T.AdditiveBlending,
 vertexShader:'varying vec2 coord; void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}',
 fragmentShader:glsl+`
 varying vec2 coord;
 void main(){
 vec2 p=vec2((coord.x-.5)*ar,coord.y);
 float q=(p.x-.35)/(1.8-p.y)+.35;float t=time*.045;
 float mask=1.-smoothstep(.04,.94,abs(q-.19));
 float shafts=pow(clouds(vec2(q*24.+t,2.6+t)),2.)+.35*noise(vec2(q*106.-t,t));
 float fine=pow(noise(vec2(q*12.+t,t)),5.);
 float f=(shafts*.37+fine*.13)*mask*(.04+smoothstep(-.1,1.12,p.y))*(1.-.84*cave);
 gl_FragColor=vec4(mix(vec3(.60,1.,.96),vec3(1.,.87,.58),sunrise),f);}`}))
 rays.frustumCulled=false;rays.renderOrder=200;scene.add(rays)
 let dots=new T.BufferGeometry(),data=[],sizes=[]
 for(let i=0;i<2100;i++){data.push(r(-18,18),r(-12,16),r(-44,0));sizes.push(rand()**4)}
 dots.setAttribute('position',new T.Float32BufferAttribute(data,3));dots.setAttribute('size',new T.Float32BufferAttribute(sizes,1))
 let plankton=new T.Points(dots,new T.ShaderMaterial({uniforms:uni,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
 vertexShader:`uniform float time;attribute float size;varying float f;
 void main(){vec3 p=position;p.z=cameraPosition.z-mod(cameraPosition.z-p.z,44.);p.y=mod(p.y+time*(.15+.32*size),28.)-12.;p.x+=sin(time*.41+p.z*.31)*.22;
 vec4 v=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;
 gl_PointSize=clamp((18.+size*60.)/-v.z,1.7,18.);f=(.24+size*.67)*smoothstep(0.,4.,-v.z)*(1.-smoothstep(15.,40.,-v.z))*(.76+.24*sin(time*2.+position.z));}`,
 fragmentShader:`varying float f;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(.54,.95,1.,f*(1.-smoothstep(.0,1.,d)));}`}))
 plankton.frustumCulled=false;scene.add(plankton)
 function smooth(x,a,b){let f=min(1,max(0,(x-a)/(b-a)));return f*f*(3-2*f)}
 return function(t,z){
  let cave=smooth(-z,181,251)*(1-smooth(-z,410,480))
  uni.cave.value=cave;uni.time.value=t;uni.ar.value=camera.aspect;uni.sunrise.value=smooth(-z,432,493)
  sky.position.copy(camera.position)
  for(let {mesh,start} of chunks)mesh.visible=start<z+39&&start>z-81
  scene.fog.color.setRGB(.008,.35-.16*cave,.54-.15*cave,T.SRGBColorSpace)
  return cave
 }
}
