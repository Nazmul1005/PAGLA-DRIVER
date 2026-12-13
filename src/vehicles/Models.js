import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const PI = Math.PI, V = T.Vector3, sides = [-1, 1]

function group(parent, x=0, y=0, z=0) {
  const g = new T.Group()
  g.position.set(x,y,z)
  parent.add(g)
  return g
}

// Falloff baked once for the LED halos and light reflected off the road.
let falloff
function halo(color) {
  if (!falloff) {
    const size=64, data=new Uint8Array(size*size*4)
    for(let i=0;i<size*size;i++) {
      const r=Math.hypot(i%size+.5-size/2,Math.floor(i/size)+.5-size/2)*2/size
      data.set([255,255,255,Math.round(255*Math.max(0,1-r)**2)],4*i)
    }
    falloff=new T.DataTexture(data,size,size)
    falloff.magFilter=T.LinearFilter
    falloff.needsUpdate=true
  }
  return new T.MeshBasicMaterial({color,map:falloff,transparent:true,depthWrite:false,
    blending:T.AdditiveBlending,toneMapped:false})
}

function carbonWeave() {
  const pixels = new Uint8Array(16*16*4)
  for(let i=0;i<256;i++) {
    const x=i%16, y=i>>4, row=((x>>2)+(y>>2))%4
    const v=[14,30,34,17][(row<2 ? x : y)%4]+(row<2 ? 2:0)
    pixels.set([v,v+3,v+10,255],i*4)
  }
  const map=new T.DataTexture(pixels,16,16)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.generateMipmaps=true
  map.minFilter=T.LinearMipmapLinearFilter
  map.repeat.set(12,3)
  map.colorSpace=T.SRGBColorSpace
  map.needsUpdate=true
  return new T.MeshStandardMaterial({map,metalness:.54,roughness:.38})
}

// Bake each rigid assembly by material. Keep the moving joints as ordinary groups.
function batch(parent) {
  const parts = new Map()
  function add(m, g, x=0, y=0, z=0, rx=0, ry=0, rz=0) {
    if (g.index) g = g.toNonIndexed()
    if (rx || ry || rz) g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx,ry,rz)))
    g.translate(x,y,z)
    if (!g.attributes.uv) g.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(g.attributes.position.count*2),2))
    if (!parts.has(m)) parts.set(m,[])
    parts.get(m).push(g)
  }
  function box(m,x,y,z,w,h,d,r=0,...rot) {
    add(m, r ? new RoundedBoxGeometry(w,h,d,1,r) : new T.BoxGeometry(w,h,d), x,y,z,...rot)
  }
  function bar(m,a,b,r,n=6) {
    const p = new V(...a), q = new V(...b), c = p.clone().lerp(q,.5)
    const g = new T.CylinderGeometry(r,r,p.distanceTo(q),n)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new V(0,1,0),q.sub(p).normalize()))
    add(m,g,c.x,c.y,c.z)
  }
  function strip(m, rows) {
    const g = new T.BufferGeometry(), indices = [], n = rows[0].length
    for (let i=1;i<rows.length;i++) for (let j=1;j<n;j++) {
      const k=i*n+j
      indices.push(k-n-1,k-n,k,k,k-1,k-n-1)
    }
    g.setAttribute('position',new T.Float32BufferAttribute(rows.flat(2),3))
    g.setIndex(indices)
    g.computeVertexNormals()
    add(m,g)
  }
  function finish() {
    for (const [m,p] of parts) {
      const mesh = new T.Mesh(mergeGeometries(p),m)
      mesh.castShadow = m.isMeshStandardMaterial && !m.transparent
      mesh.receiveShadow = false
      parent.add(mesh)
    }
    parts.clear()
  }
  return {add,box,bar,strip,finish}
}

// Nose and deck heights, canopy stations, half-track, wheelbase, and rear wing.
const shapes = [
  [.64,.87,1.32,-.29,.53,1.57,.856,1.34,1.09],
  [.67,.89,1.39,-.24,.68,1.76,.829,1.38,.95],
  [.52,.81,1.22,-.44,.28,1.36,.885,1.31,1.13],
  [.72,.91,1.43,-.37,.76,1.63,.846,1.41,1.03],
  [.49,.85,1.24,-.49,.36,1.45,.898,1.36,1.03]
]

export function createCar(index=0, paintHex=0xf2f6ff) {
  const [nose,tail,roof,front,rear,end,track,base,wing] = shapes[index]
  const root = new T.Group(), body = group(root)
  const b = batch(body), {box,bar,strip} = b
  const pbr = (color,metalness,roughness) => new T.MeshStandardMaterial({color,metalness,roughness,side:T.DoubleSide})
  const led = color => new T.MeshBasicMaterial({color,toneMapped:false,side:T.DoubleSide})
  const paint = pbr(paintHex,.49,.21), black = pbr(0x121723,.44,.31), tire = pbr(0x16171c,.02,.86)
  const chrome = pbr(0xaabbce,.86,.21), glass = pbr(0x283951,.42,.12)
  glass.transparent=true
  glass.opacity=.64
  glass.depthWrite=false
  const red = led(0xff1837), light = led(0xd2f9ff), cyan=led(0x1adfff)
  const glow=halo(0xff1837), beam=halo(0x96eaff), carbon=carbonWeave()
  const caliperColor=pbr(0xe53534,.25,.51)
  const bounce = batch(root)
  const wheels = [], w=track+.14, belt=.818
  const wind=front-.703, supercar=index===2 || index===4
  function skin(m,rows,s) { strip(m,s===1 ? rows.reverse() : rows) }
  for (const s of sides) {
    let wheelTemplate
    const stations = [-2.21,-2.17,-2.07,-1.99,wind,-.66,-.37,0,.31,.58,end,1.95,2.13,2.19]
    for (const f of sides) {
      for (let k=0;k<=24;k++) stations.push(f*base+.397*Math.sin(PI*k/24-PI/2))
      stations.push(f*base-.418,f*base+.418)
      const axle=group(root,track*s,.346,f*base), rim=group(axle)
      wheels.push({axle,rim,front:f===-1,side:s})
      const caliper=new T.Mesh(new RoundedBoxGeometry(.021,.165,.061,1,.01),caliperColor)
      caliper.position.set(.135*s,0,.184)
      axle.add(caliper)
      if(wheelTemplate) {
        rim.copy(wheelTemplate)
        continue
      }
      wheelTemplate=rim
      const r = batch(rim)
      const disc=(m,radius,x,d)=>r.add(m,new T.CylinderGeometry(radius,radius,d,36),x*s,0,0,0,0,PI/2)
      disc(tire,.346,0,.25)
      disc(chrome,.27,.123,.02)
      disc(black,.252,.13,.012)
      disc(chrome,.183,.133,.012)
      disc(black,.064,.138,.015)
      disc(chrome,.033,.15,.015)
      r.add(black,new T.TorusGeometry(.318,.009,5,32),.125*s,0,0,0,PI/2)
      r.add(chrome,new T.TorusGeometry(.255,.007,5,32),.141*s,0,0,0,PI/2)
      const count=[6,8,5,10,7][index]
      for (let j=0;j<count;j++) {
        const angle=2*PI*j/count
        for(const inset of sides) {
          const a=angle+inset*.09
          r.bar(index===1 ? chrome : black,[.146*s,.042*Math.cos(angle),.042*Math.sin(angle)],[.146*s,.258*Math.cos(a),.258*Math.sin(a)],.015)
        }
      }
      r.finish()
    }
    const rows=stations.sort((a,b)=>a-b).map(z=>{
      const d = Math.abs(z)-base, gap=Math.abs(d)<.3971
      const arch = gap ? .344 + Math.sqrt(Math.max(0,.397**2-d*d)) : .152
      const bulge = Math.exp(-4*d*d)
      const taper = .127*Math.max(0,(Math.abs(z)-1.97)/.24)**2
      const edge = w+.029*bulge-(supercar?.102:.061)*(1-bulge)-taper
      const y = z<wind ? T.MathUtils.lerp(nose,belt,(z+2.21)/(wind+2.21)) : z>end ? tail : T.MathUtils.lerp(belt,tail,(z-wind)/(end-wind))
      const height = Math.max(y-.022+.052*bulge,arch+.056)
      const pt=(a,b)=>[a*s,b,z]
      return {z,y,top:[pt(0,y+.014),pt(.44,y+.019),pt(.62,y+.011),pt(.79*edge,height+.003),pt(.912*edge,height)],
        side:[pt(.912*edge,height),pt(.976*edge,height-.022),pt(edge,height-.05),pt(edge-.009,arch+(height-arch)*.74),pt(edge-(gap?.01:supercar?.071:.036),arch+(height-arch)*.28),pt(edge-.024,arch)],
        sill:[pt(edge-.024,arch),pt(.653,arch)]}
    })
    skin(paint,rows.filter(row=>row.z<=wind).map(row=>row.top),s)
    skin(paint,rows.filter(row=>row.z>=end).map(row=>row.top),s)
    const cabin = rows.filter(row=>row.z>=wind && row.z<=end)
    skin(paint,cabin.map(row=>[[s*.82,row.y-.005,row.z],row.top[4]]),s)
    skin(paint,rows.map(row=>row.side),s)
    skin(black,rows.map(row=>row.sill),s)
    for(const f of sides) {
      // A dark inner fender closes the opening behind the tire, even at full lock.
      const arch=rows.filter(row=>Math.abs(row.z-f*base)<.4)
      skin(tire,arch.map(row=>[[s*.652,.175,row.z],row.sill[1]]),s)
    }
    const glassRows = [[wind,.808,belt],[front-.12,.725,roof-.069],[front,.691,roof-.017],[front+.19,.676,roof],
      [rear-.13,.684,roof],[rear,.693,roof-.015],[end,.848,tail]]
    const upper = glassRows.map(([z,width,y]) => [[0,y+.026,z],[.42*s,y+.022,z],[width*s,y,z]])
    skin(glass,upper.slice(0,3),s)
    skin(index===4?black:paint,upper.slice(2,6),s)
    skin(glass,upper.slice(5),s)
    const windows = glassRows.map(([z,width,y])=>[[width*s,y,z],[.843*s,T.MathUtils.lerp(belt,tail,(z-wind)/(end-wind)),z]])
    skin(glass,windows.slice(0,-1),s)
    skin(paint,windows.slice(-2),s)
    for(let i=1;i<windows.length;i++) {
      bar(black,windows[i-1][1],windows[i][1],.022)
      bar(paint,windows[i-1][0],windows[i][0],i<3?.033:.04)
    }
    bar(black,windows[4][0],windows[4][1],.037)
    box(carbon,.93*s,.158,0,.133,.09,1.99,.024)
    box(paint,.966*s,.217,0,.061,.052,1.89,.016)
    box(black,s*(w-(supercar?.094:.054)),.717,.435,.026,.038,.183,.011)
    // Door crease follows the varying plan width of the haunches.
    const doors = cabin.filter(row=>row.z>=-.66 && row.z<=.58)
    const edge = k => [k[0]+s*.002,k[1],k[2]]
    for(let i=1;i<doors.length;i++) {
      bar(black,edge(doors[i-1].side[4]),edge(doors[i].side[4]),.004)
    }
    for(const door of [doors[0],doors.at(-1)]) for(let i=2;i<=4;i++) {
      bar(black,edge(door.side[i-1]),edge(door.side[i]),.004)
    }
    if(supercar) {
      const x=s*(w-.066)
      strip(black,[[[x,.312,.276],[x,.589,.629]],[[s*w,.298,.87],[s*w,.662,.907]]])
      bar(paint,[x,.322,.276],[s*w,.65,.899],.023)
    }
    bar(black,[.84*s,.841,wind+.17],[1.005*s,.927,wind+.132],.027)
    box(paint,1.018*s,.942,wind+.132,.205,.092,.119,.043,0,-s*.24)
    box(chrome,1.018*s,.942,wind+.187,.162,.069,.012,.005,0,-s*.24)
  }
  box(black,0,.299,.02,1.37,.278,4.27,.07)
  box(paint,0,nose/2+.072,-2.106,1.75,nose-.16,.23,.064)
  box(paint,0,tail/2+.071,2.063,1.766,tail-.16,.292,.083)
  box(black,0,nose-.122,-2.215,1.646,.142,.052,.024)
  box(black,0,.269,-2.198,1.476,.19,.089,.042)
  box(carbon,0,.135,-2.104,1.855,.05,.39,.024)
  box(black,0,tail-.157,2.196,1.697,.176,.066,.031)
  box(black,0,.274,2.153,1.745,.289,.165,.073)
  box(carbon,0,.147,2.036,1.737,.062,.484,.026)
  for(let i=-3;i<=3;i++) box(black,i*.14,.151,2.129,.023,.135,.399,.006,.143)
  for(let i=-11;i<=11;i++) box(tire,i*.059,.269,-2.242,.012,.179,.017,0,0,0,.28)
  const jet = batch(group(body)), flame = led(0x79e8ff)
  flame.transparent=true
  flame.depthWrite=false
  flame.blending=T.AdditiveBlending
  // Plate, badge and contrasting side vents.
  box(black,0,.47,2.219,.427,.16,.046,.02)
  box(tire,0,.47,2.244,.395,.132,.012,.005)
  for(const s of sides) {
    box(black,s*.649,.478,2.213,.309,.083,.027,.013)
    for(let i=-2;i<3;i++) box(tire,s*(.65+i*.052),.474,2.229,.022,.064,.009,0,0,0,s*.34)
    box(chrome,s*.024,tail-.163,2.261,.031,.074,.014,0,0,0,-.47)
    box(black,s*.645,.301,-2.242,.187,.146,.038,.018)
    box(cyan,s*.653,.269,-2.264,.107,.012,.014)
    const hoodY=(z)=>nose+(.818-nose)*(z+2.21)/(wind+2.21)+.021
    const slope = -Math.atan2(.818-nose,wind+2.21)
    if(index===3) {
      box(black,s*.18,hoodY(-1.6),-1.6,.233,.013,1.203,.006,slope)
      box(black,s*.18,roof+.017,(rear+front)/2,.229,.023,rear-front-.12,.007)
    } else {
      const slots=index===1 ? 2 : index===2 ? 7 : 4
      for(let j=0;j<slots;j++) {
        const z=wind-.14-j*.051
        box(black,s*(.425+j*.009),hoodY(z),z,.259-.014*j,.017,.038,.008,slope)
      }
      bar(black,[s*.618,nose+.01,-2.19],[s*.6,.835,wind],.004)
    }
    const n = index===2 ? 1:2
    for(let j=0;j<n;j++) {
      const x=s*((supercar?.143:.596)+j*.133)
      bar(chrome,[x,.288,2.151],[x,.288,2.291],.061,18)
      bar(tire,[x,.288,2.291],[x,.288,2.295],.052,18)
      jet.add(flame,new T.ConeGeometry(.048,.27,12),x,.288,2.427,PI/2)
    }
  }
  jet.finish()
  const glyphs = ['111100110100111','110101101101110','111100110100111','101111111111101']
  glyphs.forEach((glyph,g)=>{
    for(let i=0;i<15;i++) if(glyph[i]==='1')
      box(light,((g-1.5)*4+i%3-1)*.019,.47+(2-Math.floor(i/3))*.017,2.252,.019,.017,.003)
  })
  if(index===0 || index===4) box(red,0,tail-.125,2.234,1.61,.028,.014)
  for(const s of sides) {
    b.add(glow,new T.PlaneGeometry(.98,.376),s*.597,tail-.144,2.279)
    b.add(beam,new T.PlaneGeometry(.886,.348),s*.621,nose-.105,-2.284,0,PI)
    bounce.add(glow,new T.PlaneGeometry(1.7,2.2),s*.579,.036,2.084,-PI/2)
    bounce.add(beam,new T.PlaneGeometry(2.28,4.3),s*.67,.04,-3.102,-PI/2)
    if(index===1) {
      for(let j=0;j<2;j++) {
        b.add(red,new T.TorusGeometry(.052,.015,6,24),s*(.537+.171*j),tail-.157,2.241)
        b.add(light,new T.TorusGeometry(.05,.012,6,24),s*(.537+.171*j),nose-.118,-2.242)
      }
    } else if(index===3) {
      for(let j=0;j<3;j++) {
        box(red,s*(.462+.122*j),tail-.153,2.234,.077,.115,.014,.006,0,0,-s*.24)
        box(light,s*(.471+.117*j),nose-.118,-2.242,.091,.061,.024,.012)
      }
    } else {
      box(light,s*.61,nose-.091,-2.244,.38,.026,.021,.01,0,0,.089*s)
      box(light,s*.735,nose-.128,-2.244,.114,.018,.021,.008)
      for(let j=0;j<4;j++) box(light,s*(.48+.049*j),nose-.147,-2.244,.026,.031,.021)
      if(index===0) box(red,s*.607,tail-.181,2.233,.381,.024,.01)
      else for(let j=0;j<11;j++) box(red,s*(.21+j*.055),tail-.169,2.24,.029,index===4?.048:.076+.044*Math.cos(j),.014,.005,0,0,s*.44)
    }
    if(index===1 || index===3) {
      box(paint,s*.425,wing-.059,2.074,.866,.093,.219,.036,-.23)
    } else {
      bar(black,[s*.484,tail,1.935],[s*.573,wing,2.062],.032)
      if(index!==4)box(black,s*.923,wing,2.033,.024,.129,.36,.011,-.13)
    }
  }
  if(index!==1 && index!==3) box(carbon,0,wing,2.032,1.86,.041,.274,.019,-.129)
  if(index===2 || index===3) for(let i=1;i<7;i++) {
    const z=rear+(end-rear)*i/7
    box(black,0,T.MathUtils.lerp(roof,tail,i/7)+.026,z,1.395,.028,.084,.01,.26)
  }
  const driver = buildCabin(body,b,roof,wind,{black,paint,cyan,chrome,tire,light})
  bounce.finish()
  b.finish()
  const eye = new V(-.399,1.09,.241)
  function update(s,dt,cockpit=false){
    body.position.y = s.heave || 0
    body.rotation.set(s.pitch||0,0,s.roll||0)
    const t=Math.tan(s.steer||0)
    for(const wheel of wheels) {
      if(wheel.front) wheel.axle.rotation.y = -Math.atan(t/(1-wheel.side*track*t/(2*base)))
      wheel.rim.rotation.x -= (s.speed||0)*dt/.346
    }
    red.color.set(s.brake>.05 ? 0xff8792 : 0xff163b)
    glow.opacity=s.brake>.05 ? .84 : .32
    beam.opacity=.285
    flame.opacity=s.shift>0 && s.throttle>.4 ? .94 : s.rpm>5500 && s.throttle>.76 ? .46+.161*Math.sin(s.rpm*.12):0
    flame.visible=flame.opacity>0
    glass.opacity=cockpit ? .025 : .64
    driver(s,cockpit)
    eye.set(-.399,Math.min(1.11,roof-.14)-.016,.292).applyQuaternion(body.quaternion).add(body.position)
  }
  update({},0)
  return {root,eye,update,setPaint(hex){paint.color.set(hex)}}
}

function buildCabin(body,b,roof,wind,{black,paint,cyan,chrome,tire,light}) {
  const {box,bar} = b
  const height=Math.min(1.11,roof-.14)
  // Door cards, sills, bucket seats, rear shelf, center tunnel and dash.
  for(const side of sides) {
    const x=side*.399
    box(black,.81*side,.61,.095,.115,.45,2.06,.047)
    box(cyan,.75*side,.763,.075,.008,.008,1.28)
    box(chrome,.749*side,.701,-.273,.032,.029,.171,.012)
    box(black,x,.474,.202,.47,.127,.475,.056)
    box(tire,x,.735,.478,.454,.562,.136,.054,.19)
    box(black,x,1.045,.538,.25,.179,.141,.061,.13)
    for(const j of sides) {
      box(black,x+j*.18,.709,.433,.104,.479,.186,.044,.23)
      box(paint,x+j*.18,.76,.344,.019,.353,.026,.009,.23)
      box(black,x+j*.187,.52,.228,.079,.148,.39,.038)
    }
  }
  box(black,0,.66,1.204,1.617,.297,1.18,.051)
  box(black,0,.573,.032,.221,.281,1.135,.04)
  box(tire,0,.657,(wind-.411)/2,1.705,.327,-wind-.382,.062)
  box(black,0,.707,-.391,1.529,.168,.087,.024)
  box(chrome,0,.726,-.345,1.512,.008,.015)
  box(cyan,0,.731,-.336,1.491,.004,.007)
  for(let i=0;i<5;i++) box(chrome,.383,.744+.011*i,-.346,.349,.004,.009)
  for(let i=0;i<3;i++) {
    bar(chrome,[-.106+i*.106,.668,-.35],[-.106+i*.106,.668,-.334],.028,16)
    bar(tire,[-.106+i*.106,.668,-.334],[-.106+i*.106,.668,-.323],.022,16)
    box(light,-.106+i*.106,.682,-.321,.004,.009,.003)
  }
  // Floating instrument binnacle with a tachometer and illuminated ticks.
  box(black,-.399,.817,-.407,.39,.137,.142,.049)
  box(tire,-.399,.823,-.332,.303,.097,.024,.012)
  for(let i=0;i<19;i++) box(i<16 ? light : cyan,-.526+.014*i,.861,-.318,.002,i%3 ? .005:.011,.002)
  const tach = new T.Mesh(new T.BoxGeometry(1,.013,.004),cyan)
  tach.position.set(-.526,.839,-.317)
  body.add(tach)
  for(const side of sides) for(let i=0;i<5;i++) {
    box(light,-.4+side*.086,.809+i*.005,-.318,.041+i*.005,.0018,.002)
  }
  const column = group(body,-.399,.743,-.132), wheel=group(column)
  column.rotation.x=-.25
  bar(black,[-.399,.676,-.46],[-.399,.743,-.132],.047,16)
  const hub=batch(wheel)
  hub.add(black,new T.TorusGeometry(.161,.0175,10,44))
  hub.box(black,0,0,0,.135,.108,.059,.027)
  hub.box(chrome,0,0,.03,.056,.036,.007,.003)
  hub.box(cyan,0,.16,.001,.015,.038,.038,.007)
  hub.bar(black,[0,0,0],[0,-.151,0],.016)
  for(const i of sides) {
    hub.bar(black,[0,0,0],[i*.16,0,0],.022)
    hub.box(cyan,i*.091,.011,.023,.021,.006,.004)
    hub.box(light,i*.091,-.006,.023,.021,.006,.004)
    hub.box(tire,i*.157,.029,.017,.061,.095,.069,.029)
    hub.box(chrome,i*.156,.029,.051,.04,.029,.007,.003)
    hub.box(cyan,i*.156,.025,.056,.021,.004,.003)
    hub.box(tire,i*.132,.044,.025,.029,.047,.036,.013,0,0,-.53*i)
  }
  hub.finish()
  // Helmet, reflective visor, suit, boots, two shoulder belts.
  const torso=group(body,-.399,.536,.263), suit=batch(torso)
  const head=group(torso,0,height-.536,-.046), helmet=batch(head)
  helmet.bar(tire,[0,.885-height,.05],[0,0,0],.078,10)
  helmet.add(paint,new T.SphereGeometry(.125,20,12).scale(.94,1.08,1.04))
  helmet.add(black,new T.SphereGeometry(.125,20,12).scale(.912,.64,.855),0,.004,-.046)
  helmet.box(cyan,0,.046,-.142,.105,.006,.007,.002)
  helmet.finish()
  suit.box(black,0,.185,0,.36,.41,.216,.086,.147)
  for (const i of sides) {
    suit.box(chrome,.104*i,.176,-.104,.046,.345,.019,.009,.16)
    suit.bar(black,[.091*i,0,0],[.108*i,.018,-.341],.072,9)
    suit.bar(tire,[.108*i,.018,-.341],[.108*i,-.072,-.52],.054,9)
  }
  suit.finish()
  // Two-link IK in chassis space. Each elbow stays on its arm's bend plane
  // as the corresponding glove rotates with the steering wheel.
  const up=new V(0,1,0), direction=new V(), axis=new V(), shoulder=new V(), target=new V(), elbow=new V()
  function bone(r) {
    const sleeve=new T.Mesh(new T.CylinderGeometry(r*.78,r,1,9),black)
    body.add(sleeve)
    return sleeve
  }
  function connect(mesh,a,b) {
    mesh.position.copy(a).lerp(b,.5)
    mesh.scale.y=direction.subVectors(b,a).length()+.032
    mesh.quaternion.setFromUnitVectors(up,direction.normalize())
  }
  const arms=sides.map(i=>({i,upper:bone(.062),lower:bone(.048)}))
  return (s,cockpit)=>{
    head.visible=!cockpit
    head.rotation.y=-(s.steer||0)*.74
    torso.rotation.z=(s.roll||0)*1.2
    torso.rotation.x=(s.pitch||0)*.88
    wheel.rotation.z=-Math.atan((s.steer||0)*4.7)
    tach.scale.x=.25*Math.min(1,(s.rpm||850)/8100)
    tach.position.x=-.526+tach.scale.x*.5
    for (const {i,upper,lower} of arms) {
      shoulder.set(.175*i,.327,.009).applyQuaternion(torso.quaternion).add(torso.position)
      target.set(.157*i,.029,.017).applyQuaternion(wheel.quaternion).applyQuaternion(column.quaternion).add(column.position)
      const d=axis.subVectors(target,shoulder).length()
      axis.normalize()
      direction.set(.26*i,-1,.25)
      direction.addScaledVector(axis,-axis.dot(direction)).normalize()
      elbow.copy(shoulder).lerp(target,.5).addScaledVector(direction,Math.sqrt(Math.max(0,.293**2-d*d*.25)))
      connect(upper,shoulder,elbow)
      connect(lower,elbow,target)
    }
  }
}
