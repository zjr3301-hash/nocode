import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

// Hull plans are laid out as longitudinal stations [z, half-beam, half-depth, waterline].
function loft(keys, x=0){
  function sample(z, k){
    let i=0
    while(i<keys.length-2 && keys[i+1][0]<z) i++
    const a=keys[i], b=keys[i+1], h=b[0]-a[0], t=Math.max(0,Math.min(1,(z-a[0])/h))
    const tangent=n=>{
      let c=keys[n], l=keys[n-1]||c, r=keys[n+1]||c
      if(n>0&&n<keys.length-1 && (r[k]-c[k])*(c[k]-l[k])<=0) return 0
      return (r[k]-l[k])/(r[0]-l[0])
    }
    return a[k]+(b[k]-a[k])*t*t*(3-2*t)+h*t*(1-t)*((1-t)*tangent(i)-t*tangent(i+1))
  }
  return (z,angle,offset=0)=>{
    const theta=angle*Math.PI/180
    return [x+(sample(z,1)+offset)*Math.sin(theta), sample(z,3)+(sample(z,2)+offset)*Math.cos(theta), z]
  }
}

function texture(w,h,paint){
  const c=document.createElement('canvas')
  c.width=w; c.height=h; paint(c.getContext('2d'))
  const m=new T.CanvasTexture(c)
  m.colorSpace=T.SRGBColorSpace
  m.anisotropy=4
  return m
}

export function createSub(){
  const group=new T.Group(), batches=new Map(), flares=[], trails=[]
  group.name='Nereid · 07'
  const paint=(color,roughness=.32,metalness=.27,extra={})=>new T.MeshStandardMaterial({color,roughness,metalness,...extra})
  const white=paint(0xdde4ee,.26,.31,{emissive:0x17212d})
  const orange=paint(0xff6411,.28,.15,{emissive:0x7f1d00,emissiveIntensity:.9})
  const amber=paint(0xff9323,.34,.17,{emissive:0x903200})
  const carbon=paint(0x121c28,.46,.26), metal=paint(0x4d5a68,.24,.78)
  const trim=paint(0xb6c6d9,.32,.74), black=paint(0x040918,.75,.12)
  const lit=color=>new T.MeshBasicMaterial({color})
  const glow=lit(0x5cffff), core=lit(0xeeffff), tail=lit(0xff4e1f), ice=lit(0x0087ab)
  const decal=new T.MeshBasicMaterial({map:texture(1024,512,c=>{
    c.fillStyle='#071327'; c.transform(1,0,-.18,1,84,0)
    c.font='1000 500px Arial Black,Arial'; c.fillText('07',28,426,612)
    for(let i=0;i<3;i++) c.fillRect(698+i*62,86,32,135)
    c.fillStyle='#ed5218'; c.fillRect(690,247,168,58)
    c.fillStyle='#071327'; c.font='bold 56px Arial'; c.fillText('S / 02',686,398,174)
  }),alphaTest:.48})
  const canopyMap=texture(1024,512,c=>{
    let g=c.createLinearGradient(0,0,0,512)
    for (const [a,col] of [[0,'#dcffff'],[.18,'#7be3ff'],[.4,'#164c80'],[.52,'#092642'],[.62,'#010711'],[1,'#030519']]) g.addColorStop(a,col)
    c.fillStyle=g;c.fillRect(0,0,1024,512)
    for(const [x,y,w,h] of [[0,94,250,24],[286,115,128,80],[350,204,115,10],[514,160,286,23],[824,172,96,12],[964,88,66,16]]){
      c.shadowColor='#bdfbff'; c.shadowBlur=26;c.fillStyle='#efffff';c.fillRect(x,y,w,h)
    }
  })
  canopyMap.mapping=T.EquirectangularReflectionMapping
  const glass=paint(0x031c34,.102,.31,{envMap:canopyMap, envMapIntensity:2.94,emissive:0x010616})
  function add(material,g){
    if(!g.index) throw Error('Expected indexed sub geometry')
    if(!batches.has(material)) batches.set(material,[])
    batches.get(material).push(g)
  }
  function surface(mat,n,m,f,reverse=false,uvMap=(u,v)=>[u,1-v]){
    const xyz=[], uv=[], idx=[]
    for(let i=0;i<=n;i++)for(let j=0;j<=m;j++){
      const u=i/n,v=j/m
      xyz.push(...f(u,v)); uv.push(...uvMap(u,v))
      if(i&&j){
        const d=i*(m+1)+j,a=d-m-2,b=d-1,c=a+1
        if(reverse)idx.push(a,c,b,b,c,d)
        else idx.push(a,b,c,b,d,c)
      }
    }
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geo.setIndex(idx);geo.computeVertexNormals()
    add(mat,geo)
  }
  const mix=(a,b,t)=>a+(b-a)*t
  function band(body,mat,z0,z1,a,b,d,n=5,m=12){
    n=Math.max(1,Math.ceil(n*(body===hull && z0<-2.15 ? .79 : .5)))
    m=Math.max(1,Math.ceil(m*.78))
    surface(mat,n,m,(u,v)=>body(mix(z0,z1,u),mix(a,b,v),d),a>b)
  }
  // Annular structural frames, static fan stators and instrument bezels.
  function ring(mat,x,y,z,r,w,a=0,b=360){
    const g=new T.TorusGeometry(r,w,6,Math.max(6,Math.ceil((b-a)/10)),(b-a)*Math.PI/180)
    add(mat,g.rotateZ(a*Math.PI/180).translate(x,y,z))
  }
  function disk(mat,x,y,z,r,r2,depth){
    add(mat,new T.CylinderGeometry(r2,r,depth,30).rotateX(Math.PI/2).translate(x,y,z))
  }
  function rivet(mat,p,r){
    add(mat,new T.SphereGeometry(r,8,6).translate(...p))
  }
  const haloMap=texture(128,128,c=>{
    let g=c.createRadialGradient(64,64,1,64,64,64)
    for(let [p,a] of [[0,1],[.07,.95],[.25,.4],[.5,.12],[1,0]]) g.addColorStop(p,'rgba(255,255,255,'+a+')')
    c.fillStyle=g;c.fillRect(0,0,128,128)
  })
  function flare(p,color,r,hot=false){
    const sprite=new T.Sprite(new T.SpriteMaterial({map:haloMap,color,transparent:true,opacity:.81,blending:T.AdditiveBlending,depthWrite:false}))
    sprite.position.set(...p);sprite.scale.setScalar(r)
    group.add(sprite)
    if(hot) flares.push(sprite)
  }
  const hull=loft([
    [-2.39,.009,.009,-.087],[-2.35,.208,.091,-.079],[-2.19,.384,.202,-.053],
    [-1.85,.553,.315,-.019],[-1.35,.664,.414,-.011],[-.62,.737,.495,-.008],
    [.04,.745,.512,-.01],[.62,.684,.477,-.019],[1.26,.505,.343,-.026],
    [1.84,.291,.171,-.041],[2.05,.208,.102,-.046],[2.084,.015,.015,-.048]
  ])
  band(hull,carbon,-2.39,2.084,-180,180,0,55,42)
  band(hull,white,-2.389,1.839,-124,124,.013,76,48)
  band(hull,metal,-2.31,1.87,125,235,.005,42,24)
  band(hull,orange,-2.388,-2.128,-120,120,.027,12,48)
  band(hull,carbon,-2.12,-2.102,-119,119,.018,2,40)
  band(hull,metal,1.85,2.075,-124,124,.014,12,42)
  band(hull,carbon,1.921,1.976,-123,123,.022,3,44)
  band(hull,tail,1.944,1.958,-81,81,.027,2,32)
  disk(carbon,0,-.048,2.074,.082,.062,.032)
  disk(tail,0,-.048,2.092,.041,.041,.006)
  disk(carbon,0,-.087,-2.392,.059,.078,.024)
  disk(ice,0,-.087,-2.406,.033,.033,.005)
  disk(core,0,-.087,-2.409,.018,.018,.003)
  // Continuous pressure canopy with a double gasket, metal edge, and rear arch.
  const canopy=(u,v,d)=>{
    let w=Math.pow(Math.max(0,Math.sin(Math.PI*u)),.44)
    const theta=v*(54-6*u)*w
    const q=hull(mix(-1.964,.431,u),theta,d)
    q[1]+=.266*Math.pow(w,2.18)*(1-v*v)
    return q
  }
  surface(carbon,39,22,(u,v)=>canopy(u,2*v-1,.031))
  surface(glass,39,28,(u,v)=>canopy(.012+.966*u,(2*v-1)*.935,.036))
  const frame=(u,v,h)=>canopy(.739+u+.101*v*v,v,h)
  surface(carbon,3,28,(u,v)=>frame(.036*u,(2*v-1)*.954,.042))
  surface(trim,2,28,(u,v)=>frame(.007+.016*u,(2*v-1)*.954,.049))
  surface(metal,3,32,(u,v)=>canopy(.953+.015*u,(2*v-1)*.956,.04))
  band(hull,carbon,.451,.474,-121,121,.022,2,44)
  band(hull,orange,.487,.596,-120,120,.025,4,42)
  band(hull,carbon,1.346,1.364,-124,124,.017,2,42)
  surface(decal,12,16,(u,v)=>hull(.701+.531*u,mix(-27,27,v),.022),false,(u,v)=>[v,1-u])
  // The wing's thickness tapers towards its swept, upturned tip.
  const wing=(u,v,s,side,d=0)=>{
    let x=.462+v*1.564
    let z=mix(-1.53+2.18*v+.29*v*v,1.087+.86*v-.21*v*v,u)
    let y=-.098+.03*v+.315*Math.pow(v,5)
    const thickness=(.126-.086*v)*Math.pow(Math.max(0,Math.sin(Math.PI*u)),.54)
    return [x*s,y+side*(d+thickness),z]
  }
  for(const s of [-1,1]){
    const stripe=(body,mat,z0,z1,a,b,d,n,m)=>band(body,mat,z0,z1,s*a,s*b,d,n,m)
    surface(trim,42,2,(u,v)=>canopy(.01+.98*u,s*(.951+v*.014),.038),s<0)
    stripe(hull,carbon,-2.3,1.816,91,111,.026,64,8)
    stripe(hull,orange,-2.22,1.803,111.5,122,.031,52,6)
    stripe(hull,carbon,-2.302,-1.69,66,95,.029,16,8)
    stripe(hull,core,-2.284,-1.752,73,81,.036,16,6)
    stripe(hull,glow,-2.266,-1.924,85,89,.036,9,3)
    flare(hull(-2.219,s*78,.037),0x61e8ff,.494)
    stripe(hull,glow,-1.637,-1.061,95,98,.03,12,3)
    stripe(hull,carbon,-1.639,-1.622,51,91,.018,2,8)
    stripe(hull,orange,-.643,.412,53,86,.018,18,8)
    stripe(hull,amber,-.713,-.666,55,85,.018,2,8)
    stripe(hull,carbon,.671,1.28,37,67,.02,14,6)
    for(let i=0;i<6;i++){
      const z=.693+.098*i
      stripe(hull,metal,z,z+.049,38,66,.034,3,7)
    }
    stripe(hull,orange,1.38,1.834,29,68,.022,12,8)
    for(let i=0;i<3;i++) stripe(hull,carbon,1.439+i*.088,1.475+i*.088,35,63,.027,2,8)
    for(const z of [-1.57,-.811,.637,1.293])rivet(metal,hull(z,s*63,.022),.016)
    surface(decal,12,8,(u,v)=>hull(-1.471+.614*u,s*(56+29*v),.024),s<0,(u,v)=>[s>0?1-u:u,1-v])
    const foil=(mat,a,b,c,d,h=0,side=1)=>surface(mat,Math.ceil((b-a)*12)+1,Math.ceil((d-c)*10)+1,(u,v)=>wing(mix(a,b,u),mix(c,d,v),s,side,h),s*side<0)
    foil(carbon,0,1,0,1,0,-1)
    foil(white,0,1,0,1)
    surface(carbon,13,1,(u,v)=>wing(u,1,s,1-2*v),s<0)
    foil(orange,0,.166,.044,.968,.004)
    foil(carbon,.175,.194,.044,.88,.003)
    foil(carbon,.754,.764,.027,.88,.002)
    foil(orange,.015,.976,.88,.995,.005)
    foil(carbon,.385,.874,.898,.96,.007)
    foil(glow,.419,.738,.915,.93,.009)
    flare(wing(.525,.926,s,1,.025),0x58edff,.3)
    // Twin rim-drive pods.
    const x=1.176*s,y=-.029
    const pod=loft([
      [-.936,.238,.235,y],[-.86,.307,.311,y],[-.587,.371,.376,y],
      [-.055,.402,.399,y],[.803,.39,.377,y],[1.335,.36,.356,y],
      [1.764,.345,.344,y],[1.949,.33,.33,y]
    ],x)
    band(pod,carbon,-.936,1.946,-180,180,0,40,40)
    band(pod,orange,-.909,-.555,-180,180,.013,10,40)
    band(pod,white,-.539,.814,-180,180,.013,24,40)
    band(pod,orange,.83,1.419,-180,180,.013,12,40)
    band(pod,white,1.435,1.603,-180,180,.015,6,40)
    for(const a of [-94,31,142]){
      stripe(pod,carbon,-.538,1.602,a,a+3,.019,28,2)
    }
    stripe(pod,orange,-.525,.811,-27,-13,.017,18,6)
    stripe(pod,carbon,-.522,.811,-11,-8,.018,18,3)
    stripe(pod,carbon,-.313,.749,50,75,.017,18,6)
    for(let i=0;i<7;i++){
      stripe(pod,metal,-.283+.144*i,-.219+.144*i,51,73,.032,3,6)
    }
    stripe(pod,carbon,-.239,.652,-1,23,.018,18,4)
    stripe(pod,glow,-.207,.46,4,8,.024,8,2)
    for(let i=0;i<3;i++) stripe(pod,amber,.478+i*.054,.505+i*.054,4,17,.024,2,4)
    for(let i=0;i<12;i++){
      let a=i*30
      band(pod,metal,1.695,1.873,a+1.4,a+28.6,.02,4,5)
      band(pod,trim,1.734,1.755,a+8,a+22,.024,2,3)
    }
    disk(black,x,y,-.914,.211,.267,.035)
    ring(trim,x,y,-.929,.229,.024)
    ring(glow,x,y,-.945,.199,.009)
    disk(metal,x,y,-.948,.055,.087,.058)
    disk(core,x,y,-.98,.041,.041,.005)
    for(let i=0;i<13;i++){
      const a=i*Math.PI*2/13
      add(metal,new T.BoxGeometry(.024,.136,.011).rotateY(.48).rotateZ(a+.26).translate(x-Math.sin(a)*.122,y+Math.cos(a)*.122,-.941))
    }
    ring(carbon,x,y,1.921,.315,.035)
    ring(trim,x,y,1.95,.306,.018)
    disk(black,x,y,1.91,.314,.306,.061)
    disk(ice,x,y,1.945,.228,.234,.016)
    ring(glow,x,y,1.957,.268,.025)
    ring(core,x,y,1.967,.265,.009)
    ring(metal,x,y,1.955,.211,.018)
    ring(glow,x,y,1.958,.17,.018)
    disk(core,x,y,1.962,.135,.124,.023)
    flare([x,y,2.02],0x20eaff,1.56,true)
    // Canted stabilizer. The two flanks close along the chine.
    for(const side of [-1,1]){
      function fin(mat,l,h,a=0,b=1,off=0){
        surface(mat,Math.ceil((b-a)*10)+1,Math.ceil((h-l)*4)+1,(u,v)=>{
          u=mix(a,b,u);v=mix(l,h,v)
          let thick=(.079-.06*v)*Math.pow(Math.max(0,Math.sin(Math.PI*u)),.52)+(off*.002)
          return [s*(1.286+.338*v+side*thick),.213+.574*v-side*thick*.51,mix(.343+1.17*v,1.612+.19*v,u)]
        },s*side>0)
      }
      fin(carbon,0,1)
      fin(white,.043,.718,0,.86,1)
      fin(orange,.739,1,0,.94,1)
      fin(orange,.048,.704,0,.154,2)
      fin(carbon,.217,.266,.237,.695,2)
      fin(carbon,.309,.358,.237,.695,2)
    }
    // A translucent, tapered core behind each nozzle.
    const g=new T.CylinderGeometry(.012,.244,1,28,1,true)
    g.translate(0,.5,0).rotateX(Math.PI/2)
    const tint=texture(16,128,c=>{
      let grad=c.createLinearGradient(0,0,0,128)
      grad.addColorStop(0,'rgba(0,112,241,0)');grad.addColorStop(.6,'rgba(0,192,255,.21)');grad.addColorStop(1,'rgba(120,253,255,.91)')
      c.fillStyle=grad;c.fillRect(0,0,16,128)
    })
    const plume=new T.Mesh(g,new T.MeshBasicMaterial({map:tint,transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
    plume.position.set(x,y,1.969);group.add(plume);trails.push(plume)
  }
  for(const [mat,geos] of batches){
    const geometry=mergeGeometries(geos)
    // Bake local soft occlusion into the paint where the pods, wing and fuselage meet.
    if(mat.isMeshStandardMaterial && mat!==glass){
      const attr=geometry.attributes.position
      const rgb=new Float32Array(attr.count*3)
      for(let i=0;i<attr.count;i++){
        const x=Math.abs(attr.getX(i)),y=attr.getY(i),z=attr.getZ(i)
        const slot=Math.exp(-((x-.762)**2*14+y*y*9+(z-.165)**2*.65))
        const fin=Math.exp(-((x-1.385)**2*72+(y-.322)**2*47+(z-1)**2*4))
        const edge=Math.exp(-((x-1.53)**2*47+(y-.055)**2*13+(z-1.05)**2*3))
        const shade=.85*slot+.54*fin+.57*edge
        rgb.set([1-shade,1-shade*.94,1-shade*.89],i*3)
      }
      geometry.setAttribute('color',new T.BufferAttribute(rgb,3))
      mat.vertexColors=true
    }
    const mesh=new T.Mesh(geometry,mat)
    group.add(mesh)
    geos.forEach(g=>g.dispose())
  }
  batches.clear()
  return {group,repaint(hue,dark){
    orange.color.setHex(hue);orange.emissive.copy(orange.color).multiplyScalar(.18)
    amber.color.copy(orange.color).lerp(new T.Color(0xffffff),.16)
    amber.emissive.copy(orange.emissive)
    white.color.setHex(dark?0x1e3147:0xdde4ee)
    white.emissive.setHex(dark?0x02050b:0x17212d)
    white.metalness=dark?.66:.31
  },update(t,dt,boost=0){
    for(let i=0;i<2;i++){
      const wave=.037*Math.sin(t*32+i*3)+.045*Math.sin(t*51-i)
      trails[i].scale.z=(.48+boost*1.51)*(1+wave)
      flares[i].scale.setScalar(1.41+.59*boost+wave)
      flares[i].material.opacity=.73+.22*boost+wave
    }
  }}
}
