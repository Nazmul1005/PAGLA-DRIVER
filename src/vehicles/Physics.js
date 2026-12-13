import {height,clamp,surface} from '../world/Layout.js'
import {cars} from './Cars.js'
export const step=1/120
// Body-frame dynamic bicycle. Yaw is clockwise from north. Forces in N, lengths in m.
export class Physics {
 constructor(spec=cars[0]){this.spec=spec;this.reset()}
 reset(x=4,z=80,yaw=0){Object.assign(this,{x,z,yaw,speed:0,side:0,omega:0,steer:0,roll:0,pitch:0,heave:0,bounce:0,rpm:850,gear:1,shift:0,brake:0,throttle:0,slip:0,impact:0,ax:0,travel:0})}
 tick(input,world,traffic=[],wet=0){
  const dt=step,c=this.spec,m=c.mass,u=this.speed,v=this.side,r=this.omega,V=Math.abs(u),sign=Math.sign(u),limit=c.top/3.6
  const sa=Math.sin(this.yaw),ca=Math.cos(this.yaw),road=surface(this.x,this.z),mu=c.grip*road*(1-.21*wet)
  const hand=input.hand, target=input.turn*(.53/(1+.00195*u*u))
  this.steer+=clamp(target-this.steer,-1.55*dt,1.55*dt)*(1-.36*Math.min(1,V/40))
  const pedal=input.gas-input.stop
  this.brake=Math.max(hand?1:0,sign*pedal<0&&V>.2?Math.abs(pedal):0)
  this.throttle=sign*pedal<0&&V>.2?0:Math.abs(pedal)
  const ratio=V/limit,gear=u<-.3?-1:Math.min(6,1+Math.floor(ratio*6)),red=gear<0?13:limit*gear/6
  if(this.gear!==gear){this.gear=gear;this.shift=.105}
  this.shift=Math.max(0,this.shift-dt)
  this.rpm+=(Math.min(8050,850+V/red*6560+this.throttle*430+this.slip*950)-this.rpm)*dt*15
  const drag=.00065*u*u+.17+2.3*(1-road)
  const power=pedal>0?c.acc*(1-.58*ratio)+(.00065*limit*limit+.17-c.acc*.42)*ratio**3:5*(1-V/13)
  const drive=this.throttle*Math.sign(pedal)*Math.max(0,power)*(this.shift?.38:1)
  const resist=Math.min(V/dt,drag+this.brake*(hand?5.5:c.braking))
  const a=1.22,b=1.43,L=a+b
  const Fz=clamp((9.81*b-.45*this.ax)/L,2,8)
  const nf=mu*Fz,nr=mu*(9.81-Fz)*(hand?.37:1)
  const fx=clamp(drive-sign*resist,-(nf+nr),nf+nr)
  const budget=Math.sqrt(Math.max(.21,1-(fx/(nf+nr))**2))
  const front=Math.atan2(u*Math.tan(this.steer)-v-a*r,Math.max(V,3))
  const rear=Math.atan2(b*r-v,Math.max(V,3))
  const fy=nf*budget*Math.tanh(front*9),ry=nr*budget*Math.tanh(rear*10/c.drift)
  const yTorque=m*(fy*a-ry*b),inertia=m*1.72*(.8+.2*m/1350)
  this.omega+=dt*(yTorque/inertia-r*(hand?.32:1.05+Math.abs(v)*.32))
  this.side+=dt*(fy+ry-u*r-v*(hand?.34:.94))
  const slope=(height(this.x+sa,this.z-ca)-height(this.x-sa,this.z+ca))/2
  this.ax=fx-9.81*slope
  this.speed=clamp(u+dt*(this.ax+v*r),-13,limit)
  this.slip=clamp((Math.abs(rear)-.085)*2.4+(hand?.45:0)+(Math.abs(drive-fx)>.5&&this.throttle?.25:0),0,1)
  this.yaw+=this.omega*dt
  let vx=this.speed*sa+this.side*ca,vz=-this.speed*ca+this.side*sa
  this.x+=vx*dt;this.z+=vz*dt;this.travel+=V*dt
  // Two discs approximate the chassis and resolve wall-normal impulses.
  this.impact=Math.max(0,this.impact-45*dt)
  for(let end=-1;end<=1;end+=2){
   const x=this.x+sa*end*1.14,z=this.z-ca*end*1.14
   for(const wall of world.near(x,z)){
    let dx=x-clamp(x,wall.l,wall.r),dz=z-clamp(z,wall.t,wall.b),d=Math.hypot(dx,dz)
    if(d>=1||d===0)continue
    dx/=d;dz/=d;this.x+=dx*(1-d);this.z+=dz*(1-d)
    const j=Math.max(0,-vx*dx-vz*dz);vx+=dx*j*1.19;vz+=dz*j*1.19
    this.impact=Math.max(this.impact,j);this.omega*=.75
   }
  }
  for(const t of traffic){
   let dx=this.x-t.x,dz=this.z-t.z,ds=dx*dx+dz*dz
   if(ds>=8.41||ds===0)continue
   const d=Math.sqrt(ds);dx/=d;dz/=d
   this.x+=dx*(2.9-d)*.5;this.z+=dz*(2.9-d)*.5
   const j=Math.max(0,(t.vx-vx)*dx+(t.vz-vz)*dz)*1.6*1350/(1350+m)
   vx+=dx*j;vz+=dz*j;this.impact=Math.max(this.impact,j)
  }
  this.speed=vx*sa-vz*ca;this.side=vx*ca+vz*sa
  this.roll+=dt*8*((fy+ry)*.0055-this.roll)
  this.pitch+=dt*9*(this.ax*.0045-this.pitch)
  this.bounce+=dt*(Math.sin(this.travel*2)*V*(1.04-road)*.55-180*this.heave-15*this.bounce)
  this.heave+=this.bounce*dt
 }
}
