import * as T from 'three'
import {pass,uniform,uv,vec2,float,perspectiveDepthToViewZ} from 'three/tsl'
import {bloom} from 'three/addons/tsl/display/BloomNode.js'
import {studio} from './Studio.js'
import {height,parking,tunnel} from '../world/Layout.js'
export class Effects{
 constructor(scene){
  this.scene=scene;this.hemi=new T.HemisphereLight(0xc5ddff,0x826aca,.85)
  this.sun=new T.DirectionalLight(0xa0eaff,1.35);this.sun.castShadow=true
  Object.assign(this.sun.shadow.camera,{left:-13,right:13,top:13,bottom:-13,near:.3,far:125})
  this.sun.shadow.camera.updateProjectionMatrix();this.sun.shadow.normalBias=.018;this.sun.shadow.bias=-.00045
  this.sun.shadow.mapSize.set(1024,1024)
  this.pink=new T.PointLight(0xff197a,34,14)
  this.beam=new T.SpotLight(0xc3f6ff,630,66,.54,.75,1.6)
  scene.add(this.sun,this.sun.target,this.hemi,this.pink,this.beam,this.beam.target)
  studio(scene)
 }
 lights(s,sky,hour){
  const {x,z,yaw}=s,y=height(x,z),a=Math.sin(yaw),b=Math.cos(yaw),night=sky.night,day=1-night
  this.scene.environmentIntensity=.78+day*.35
  this.sun.position.set(x+Math.cos(hour*Math.PI/12)*34,y+34,z+21);this.sun.target.position.set(x,y,z)
  this.sun.color.setHex(day>.55?0xffe0be:0x87d9ff);this.sun.intensity=(1.42+day*2.6)*(1-sky.rain*.7)+sky.flash*3
  this.hemi.intensity=.87+day*1.44+sky.flash*6
  this.pink.position.set(x-3.5*b,y+2,z-3.5*a);this.pink.intensity=night*25
  this.beam.position.set(x+2.26*a,y+.72,z-2.26*b);this.beam.target.position.set(x+14*a,y-.65,z-14*b);this.beam.intensity=night*556+65
  if(tunnel(x,z)||parking(x,z)){this.beam.intensity=700;this.sun.intensity=.08;this.hemi.intensity=.47}
 }
 bind(renderer,camera){
  this.post=new T.PostProcessing(renderer)
  const main=pass(this.scene,camera),image=main.getTextureNode(),glow=bloom(image,.29,.34,.98)
  // Four extra color samples. Vary the radius by view depth in the garage and speed on the road.
  this.focus=uniform(0);this.streak=uniform(0)
  const dist=main.getViewZNode().negate(),radius=dist.sub(9).div(18).clamp().mul(this.focus)
  const dir=uv().sub(.5).mul(this.streak).mul(uv().sub(.5).length())
  let color=image.mul(.36)
  for(let i=0;i<4;i++)color=color.add(image.sample(uv().add(dir.mul(i/3)).add(vec2(i%2?1:-1,i<2?1:-1).mul(radius))).mul(.16))
  // Opposing depth samples cancel the slope of flat surfaces. Keep only nearby occlusion.
  const depth=main.getTextureNode('depth')
  const sampleDepth=offset=>perspectiveDepthToViewZ(depth.sample(uv().add(offset)).r,float(camera.near),float(camera.far)).negate()
  let shade=float(0)
  for(const [x,y] of [[.004,0],[0,.007],[.005,.009],[.005,-.009]]){
   const delta=vec2(x,y),a=dist.sub(sampleDepth(delta)),b=dist.sub(sampleDepth(delta.negate()))
   const local=a.abs().max(b.abs()).div(1.5).oneMinus().clamp()
   shade=shade.add(a.add(b).sub(.018).mul(3).clamp().mul(local))
  }
  this.post.outputNode=color.mul(shade.mul(.1).oneMinus()).add(glow)
 }
 render(renderer,camera,quality,menu,speed){
  if(quality===2&&!this.failed){
   try{
    if(!this.post)this.bind(renderer,camera)
    this.focus.value=menu?.00115:0;this.streak.value=menu?0:Math.max(0,Math.abs(speed)-26)*.00032
    this.post.render();return
   }catch(e){this.failed=true;console.warn('Post-processing unavailable',e.message);renderer.setRenderTarget(null)}
  }
  renderer.render(this.scene,camera)
 }
}
