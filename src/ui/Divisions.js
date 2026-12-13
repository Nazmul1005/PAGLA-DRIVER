import {city, divisions} from '../world/Bangladesh.js'
// Silhouettes for the route cards, drawn at the same scale as the river foreground.
const views={
  dhaka:'M6 55V29H17V55M22 55V22H33V55M40 55V14L34 3M49 55V14L43 3M58 55V14L52 3M35 3H52M68 55V22H79V55M84 55V29H95V55',
  chattogram:'M14 54L24 12H32L43 54M6 20H96L26 6L6 20M38 20L51 45H86L96 32H49M83 19V28M44 54H93M29 25L18 44',
  rajshahi:'M10 55V22L26 9L42 22V55M42 22L58 9L74 22V55M74 22L83 14L94 22V55M20 55V30H32V55M51 55V30H64V55M8 22H95M5 55H99',
  khulna:'M4 29L88 33L98 23L89 49H18ZM33 30V12H69V32M42 12V4H63V12M43 22H59M4 55Q14 49 24 55T44 55T64 55T84 55T99 55',
  sylhet:'M34 55V21L50 4L66 21V55M30 21H70M29 44H71M14 55H86M50 26A7 7 0 1 0 50.1 26M50 30V34L54 36',
  barishal:'M9 31H80L96 25L83 48H16ZM22 31V16H73V31M14 16H80M39 16V6H59V16M33 23H37M46 23H50M59 23H63M4 55Q14 49 24 55T44 55T64 55T84 55T99 55',
  rangpur:'M6 54V28H30L50 17L70 28H94V54ZM40 20Q40 7 50 5Q60 7 60 20M30 28H70M35 28V47H65V28M45 28V47M55 28V47M16 37V44M84 37V44M26 54L35 47M74 54L65 47',
  mymensingh:'M6 54V21H28L50 9L72 21H94V54ZM26 54V21H74V54M37 54V37Q50 21 63 37V54M14 32V42M85 32V42M50 8V2M10 21V15H23V21M77 21V15H90V21',
}
const colors=['#6bf1c9','#ffbb64','#ff8b87','#73d5ff','#bcea78','#6ededd','#efb87c','#f799ba']
export function divisionCards(){
  return '<div class="destinations">'+divisions.map((d,i)=>
    '<button data-act="travel" data-val="'+d.id+'" aria-current="'+(d===city)+'" style="--ink:'+colors[i]+'">'+
    '<svg aria-hidden="true" viewBox="0 0 102 62"><circle cx="68" cy="21" r="19"/><path d="'+views[d.id]+'"/></svg>'+
    '<span><strong>'+d.name+'</strong> <b lang="bn">'+d.bn+'</b><small>'+d.tag+'</small></span>'+
    (d===city?'<i>Here</i>':'')+'</button>').join('')+'</div>'
}
