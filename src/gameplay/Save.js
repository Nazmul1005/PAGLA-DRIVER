import {defaults} from '../core/Input.js'
import {cars} from '../vehicles/Cars.js'
const slot='shuto-eden.1'
export const settings=()=>({quality:1,resolution:0,scale:1,shadows:true,reflections:true,volume:.48,mouse:1,cam:0,fov:60,weather:-1,hour:-1,keys:{...defaults}})
export const profile=()=>({started:false,credits:1800,index:0,owned:[0],level:cars.map(()=>0),colors:cars.map(c=>c.color),wins:[],best:{},found:[],place:[4,80,0]})
export function load(){
 let data
 try{data=JSON.parse(localStorage.getItem(slot))}catch{}
 const opt={...settings(),...data?.opt,keys:{...defaults,...data?.opt?.keys}}
 const player={...profile(),...data?.player}
 if(!cars[player.index]||!['level','place','found','colors','wins','owned'].every(k=>Array.isArray(player[k])))return {player:profile(),opt}
 return {player,opt}
}
export function save(g){
 const {player,opt,s}=g
 if(g.mode==='drive'&&!g.race)player.place=[s.x,s.z,s.yaw]
 try{localStorage.setItem(slot,JSON.stringify({player,opt}));return true}catch{return false}
}
export const landmarks=[[-880,122,'Glass Falls'],[-118,240,'The Underpass'],[320,1520,'Bluewater Pier'],[392,320,'Mirror Lake'],[1220,-320,'Freight Junction'],[-320,-1120,'Research Plaza']]
