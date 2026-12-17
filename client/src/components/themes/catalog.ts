import type { CSSProperties } from "react";

export type Theme = {
  id:string; name:string; group:string; art:string;
  sky:string; horizon:string; outgoing:string; incoming:string; outText:string; inText:string;
  accent:string; radius:number; font:string; blur:number; brightness:number; opacity:number;
  decorations:boolean; photo?:string;
};
export type Preferences = {
  day:string; night:string; mode:"manual"|"system"|"clock"; motion:boolean;
  chats:Record<string,string>; favorites:string[]; custom:Theme[];
};
export const defaults:Preferences = {day:"meadow",night:"black",mode:"manual",motion:true,chats:{},favorites:[],custom:[]};

function luminance(hex:string) {
  const [r,g,b]=[1,3,5].map(i=>{
    const n=parseInt(hex.slice(i,i+2),16)/255;
    return n<=.04045 ? n/12.92 : ((n+.055)/1.055)**2.4;
  });
  return .2126*r+.7152*g+.0722*b;
}
export function contrast(a:string,b:string) {
  const x=luminance(a)+.05,y=luminance(b)+.05;
  return Math.max(x/y,y/x);
}
export function ink(bg:string) {
  return contrast(bg,"#ffffff")>=4.5 ? "#ffffff" : contrast(bg,"#17262e")>=4.5 ? "#17262e" : "#000000";
}
function make(group:string,art:string,name:string,sky:string,horizon:string,outgoing:string,accent:string,incoming="#ffffff",radius=22):Theme {
  return {id:art,name,art,group,sky,horizon,outgoing,accent,incoming,radius,
    inText:ink(incoming),outText:ink(outgoing),font:"Rounded",blur:0,brightness:100,opacity:100,decorations:true};
}
export const presets:Theme[] = [
  make("Nature","meadow","Sunny Meadow","#fffbf2","#fcf3e4","#28766d","#26756b"),
  make("Cute","berry","Strawberry Milk","#fff6f2","#ffd9de","#b83f61","#c14363","#fffdf8",28),
  make("Cute","sakura","Cherry Blossom","#fffafa","#f6dce8","#a74170","#af4170"),
  make("Cute","lavender","Lavender Dreams","#f6f2ff","#d7d0fa","#7158af","#7250af","#fffaff",26),
  make("Cute","peach","Peach Paradise","#fff8eb","#ffd5b7","#ac4c34","#a54727"),
  make("Cute","teddy","Teddy Bears","#fff9eb","#f1d4ac","#81513a","#96603b","#fffff6",26),
  make("Cute","candy","Candy Clouds","#e5f6ff","#fee0f4","#8e5097","#8e5097","#fffaff",28),
  make("Cool","city","Midnight Drive","#10132d","#2b416b","#305cba","#355ec7","#243453",15),
  make("Cool","space","Cosmic Space","#100d2c","#44357c","#6e4bcb","#6745b6","#2e2757"),
  make("Cool","racing","Racing Club","#15181d","#33363f","#bc2f42","#b32330","#303339",10),
  make("Cool","mountain","Mountain Escape","#e6eff1","#b8d3cb","#27534b","#27534b","#f8fbfa",15),
  make("Cool","arcade","Retro Arcade","#190e36","#43246d","#6641b3","#6633bc","#302355",7),
  make("Cool","ocean","Ocean Depths","#092443","#135678","#116784","#006584","#133d58"),
  make("Nature","rain","Rainy Window","#dae4ed","#a9c6c9","#416479","#37586c","#f9fdff"),
  make("Nature","coffee","Warm Coffee","#fdf6e9","#ebd4bb","#794836","#744630","#fffcf6",17),
  make("Nature","sunset","Golden Sunset","#fff2db","#f8b882","#a34938","#9e432a"),
  make("Nature","garden","Japanese Garden","#faf8e7","#cfdfc5","#4b6744","#455d32","#fffef8",16),
  make("Nature","island","Tropical Island","#e2faff","#a4e4da","#056c79","#006575"),
  make("Minimal","light","Pure Light","#ffffff","#f0f2f5","#394557","#344255","#ffffff",18),
  make("Minimal","black","Midnight Black","#000000","#000000","#40434c","#40434c","#202126",16),
  make("Minimal","glass","Soft Glass","#e4edff","#bcdce5","#386398","#365e98","#fafcff",25),
  make("Minimal","gold","Champagne","#fffdf4","#f4e4cb","#866028","#795727","#fffefa",15),
  make("Minimal","mono","Monochrome","#f4f4f4","#dedede","#242426","#202022","#ffffff",8),
  make("Minimal","aurora","Aurora","#0b1531","#16525d","#5743a8","#5b42ae","#1c3046",24),
];
export const fonts:Record<string,string>={Rounded:'"Nunito Variable",sans-serif',Classic:"Georgia,serif",Modern:"Arial,sans-serif",Mono:"ui-monospace,monospace"};
export function valid(t:Theme) {
  return !!t && typeof t.name==="string" && !!t.name.trim() && t.name.length<=40 &&
    typeof t.id==="string" && /^[a-z0-9-]{1,50}$/.test(t.id) && typeof t.group==="string" &&
    Object.keys(t).every(k=>k==="photo" || Object.hasOwn(presets[0],k)) &&
    typeof t.decorations==="boolean" && presets.some(p=>p.id===t.art) && typeof t.font==="string" && Object.hasOwn(fonts,t.font) &&
    [t.sky,t.horizon,t.incoming,t.outgoing,t.accent,t.inText,t.outText].every(s=>typeof s==="string" && /^#[a-f0-9]{6}$/i.test(s)) &&
    [t.radius,t.blur,t.brightness,t.opacity].every(n=>Number.isFinite(n)&&n>=0&&n<=180) &&
    t.radius<=32 && t.blur<=24 && t.opacity<=100 &&
    (t.photo===undefined || (typeof t.photo==="string" && t.photo.length<250000 && /^data:image\/jpeg;base64,[a-zA-Z0-9+/]+=*$/.test(t.photo)));
}
export function variables(t:Theme) {
  const dark = luminance(t.sky)<.18;
  const paper=dark ? "#171c28" : "#fffefa";
  return {
    "--sky":t.sky,"--ground":t.horizon,"--out":t.outgoing,"--in":t.incoming,
    "--out-text":t.outText,"--in-text":t.inText,"--primary":t.accent,"--on-primary":ink(t.accent),
    "--chat-paper":paper,"--chat-ink":dark?"#f7f9ff":"#203238","--chat-sub":dark?"#c4cddd":"#526267",
    "--chat-soft":dark?"#303747":"color-mix(in srgb,"+t.accent+" 10%, white)",
    "--round":t.radius+"px","--corner":Math.round(t.radius*.4)+"px","--chat-font":fonts[t.font],
  } as CSSProperties;
}
