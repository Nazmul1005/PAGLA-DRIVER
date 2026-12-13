import * as T from 'three'
import {height,parking,tunnel,clamp} from '../world/Layout.js'
const {sin,cos,PI,atan2}=Math
const aim=new T.Vector3(),pos=new T.Vector3(),probe=new T.Vector3()
export const cameraNames=['Chase','Close chase','Cockpit','Hood','Cinematic']
export function pose(root,s){
 const {x,z,yaw}=s,a=sin(yaw),b=cos(yaw)
 root.position.set(x,height(x,z)+.022,z)
 root.rotation.set((height(x+a,z-b)-height(x-a,z+b))/2,-yaw,(height(x+b,z+a)-height(x-b,z-a))/2,'YXZ')
}
export class Rig{
 yaw=0;look=0;drag=false;fresh=true;elapsed=0
 update(cam,world,s,car,mode,opt,dt,time){
  const {x,z,speed,yaw}=s,y=height(x,z),a=sin(yaw),b=cos(yaw)
  const fast=Math.min(Math.abs(speed)/75,1),i=opt.cam,wide=cam.aspect
  let f=opt.fov+fast*12
  if(mode==='home'||mode==='garage'){
   const garage=mode==='garage',angle=(garage?time*.2+this.look:.64+.027*sin(time*.31)),distance=(garage?8.4:8.1)*Math.max(1,1.68/wide)
   const tx=sin(angle),tz=cos(angle)
   pos.set(4-tx*distance,garage?1.78:1.26+.06*cos(time*.31),80+tz*distance)
   const offset=distance*(garage?.134:.1)*wide
   aim.set(4-tz*offset,garage?1.1:1.43,80-tx*offset);f=36
  }else if(mode==='tour'){
   const stop=Math.floor(this.elapsed/10)%5,t=this.elapsed%10
   const [u,v,dir]=[[0,138,0],[-960,320,0],[240,-1120,PI/2],[1120,800,0],[-740,1440,PI/2]][stop]
   const d=sin(dir),e=cos(dir),h=stop===4?24:stop===0?9:48
   pos.set(u+d*t*32,h+4*cos(t*.4),v-e*t*32);aim.set(pos.x+d*80+e*10*sin(t*.5),h*.45,pos.z-e*80+d*10*sin(t*.5));f=68;this.elapsed+=dt
  }else if(i===2||i===3){
   pos.copy(i===2?car.eye:probe.set(0,1.02,-1.39)).applyQuaternion(car.root.quaternion).add(car.root.position)
   aim.set(pos.x+sin(yaw+this.look),pos.y+car.root.rotation.x-(i===2?.082:.054),pos.z-cos(yaw+this.look));f+=i===2?10:3
  }else{
   const follow=yaw+(speed< -1?PI:0)
   this.yaw=this.fresh?follow:this.yaw+atan2(sin(follow-this.yaw),cos(follow-this.yaw))*(1-Math.exp(-dt*7))
   const orbit=i===4,theta=this.yaw+this.look+(orbit?1.25*sin(time*.47):0),d=(orbit?9:i===1?5.25:7.1)+fast*.8
   const up=orbit?1.8+1.1*cos(time*.87):i===1?1.68:2.36
   aim.set(x+sin(this.yaw)*3,y+1.07+car.root.rotation.x*3,z-cos(this.yaw)*3)
   pos.set(x-sin(theta)*d,y+up-car.root.rotation.x*d*.7+s.heave,z+cos(theta)*d)
   for(let k=1;k<=20;k++){
    const u=k/20;probe.set(x,y+1,z).lerp(pos,u)
    if(world.blocked(probe.x,probe.y,probe.z)){pos.lerpVectors(probe.set(x,y+1,z),pos,Math.max(.28,u-.064));break}
   }
   pos.y=Math.max(pos.y,height(pos.x,pos.z)+.4)
   if(parking(x,z)||tunnel(x,z))pos.y=Math.min(pos.y,y+3.7)
  }
  if(!this.drag&&mode!=='garage')this.look*=Math.exp(-dt*5)
  cam.fov=this.fresh?f:cam.fov+(f-cam.fov)*(1-Math.exp(-dt*9));cam.position.copy(pos);cam.lookAt(aim);cam.updateProjectionMatrix();this.fresh=false
 }
}
