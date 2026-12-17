import type { Theme } from "./catalog";

const scattered=(n:number,draw:(i:number)=>React.ReactNode)=>Array.from({length:n},(_,i)=>
  <g key={i} transform={`translate(${(i*193+27)%796} ${(i*71+17)%216})`}>{draw(i)}</g>);
function Stars(){return <g fill="#fde9af" className="sparkle">{scattered(44,i=>i%5?<circle r={i%3+1}/>:<path d="M0-9Q0 0 7 0Q0 0 0 9Q0 0-7 0Q0 0 0-9"/>)}</g>}
function Hills({a,b}:{a:string;b:string}){return <>
  <path d="M0 186Q135 111 325 202T800 163V320H0" fill={a}/>
  <path d="M0 238Q200 288 428 213T800 236V320H0" fill={b}/>
</>}
function Cloud({x,y}:{x:number;y:number}){return <path className="float-art" transform={`translate(${x} ${y})`} d="M0 0Q0-31 28-27C32-78 112-78 112-26Q147-30 150 0Z" fill="#fff" opacity=".83"/>}
function Blossom(){return <g fill="#fff4f5">{[0,72,144,216,288].map(r=><ellipse key={r} transform={"rotate("+r+")"} cy="-9" rx="7" ry="10"/>)}<circle r="4" fill="#f6b054"/></g>}
function Artwork({id}:{id:string}) {
  switch(id){
    case "berry": case "peach":return <>
      <Hills a={id==="berry"?"#f8bec8":"#ffc29e"} b={id==="berry"?"#ec9faf":"#fda583"}/>
      <Cloud x={370} y={120}/>
      {[80,210,615,726].map((x,i)=><g key={x} transform={`translate(${x} ${i%2?185:126}) rotate(${i%2?18:-23})`}>
        {id==="berry"?<>
          <path fill="#ef627b" d="M0 55C-84-16-34-43 0-32C37-44 76-12 0 55"/>
          <path d="M-24-13l2 5m20-6 2 5m20-5 2 5M-10 10l1 5m18-6 1 5M0 28v4" stroke="#ffe9b0" strokeWidth="5" strokeLinecap="round"/>
        </>:<><path d="M0 50C-82 22-48-56 0-35C54-60 76 23 0 50" fill="#ff946f"/><path d="M0-34Q24-15 4 24" fill="none" stroke="#f07b58" strokeWidth="4"/></>}
        <path fill="#529677" d="M0-29Q-8-63-41-55Q-28-24 0-29Q36-25 39-57Q9-61 0-29"/>
        <g transform="translate(61 4) scale(.7)"><Blossom/></g>
      </g>)}
    </>;
    case "sakura": return <>
      <path fill="none" stroke="#a27073" strokeWidth="9" d="M-20 258Q63 118 275 71M83 153L147 39M172 94l43 37M820 208Q686 76 578 83M685 105l-55-73"/>
      {[42,92,123,152,181,212,262,579,627,661,705,749,783].map((x,i)=><g key={x} transform={`translate(${x} ${i<7?182-i*19:60+(i-7)*13}) scale(1.55)`}><circle r="24" fill="#f5aac6"/><Blossom/></g>)}
      <g fill="#ee98b8" className="fall-art">{scattered(24,i=><ellipse rx="4" ry="9" transform={"rotate("+i*47+")"}/>)}</g>
    </>;
    case "lavender": case "candy":return <>
      {id==="candy"?["#f59cbc","#ffd68b","#98dac2","#a3bcef","#cb9adf"].map((fill,i)=><circle key={fill} cx="539" cy="253" fill="none" stroke={fill} strokeWidth="20" r={188-i*19}/>):<>
        <Stars/><path fill="#fff3ba" d="M570 40a77 77 0 1 0 99 96A82 82 0 0 1 570 40"/>
        {[100,180,275].map((x,i)=><path key={x} transform={`translate(${x} ${80+i%2*50}) rotate(-25)`} fill="#ac84da" d="M0 0C-49-62-43 12-20 6Q-11 34 0 0Q14 34 22 5C56 5 37-58 0 0"/>)}</>}
      {[0,125,238,380,520,650].map((x,i)=><Cloud key={x} x={x} y={185+i%2*34}/>)}
      <Hills a="#ffffff88" b="#fff9ff"/>
    </>;
    case "teddy":return <>
      <Hills a="#f1c89b" b="#dfac7c"/>
      {[124,674].map(x=><g key={x} transform={`translate(${x} 155)`}>
        {[-53,53].map(cx=><circle key={cx} cx={cx} cy="-51" r="27" fill="#efb887" stroke="#ad744d" strokeWidth="12"/>)}
        <ellipse rx="76" ry="68" fill="#c88958"/><ellipse cy="19" rx="32" ry="27" fill="#ffdfb6"/>
        <g fill="#49352c"><circle cx="-30" cy="-7" r="6"/><circle cx="30" cy="-7" r="6"/><ellipse cy="10" rx="10" ry="7"/></g>
        <path d="M0 13v10q-6 10-15 1m15-1q8 10 15 0" stroke="#49352c" strokeWidth="3" fill="none"/>
      </g>)}
      <path fill="#dd7d73" d="M400 147c-95-72-13-104 0-61 18-46 94-9 0 61"/>
    </>;
    case "city": return <>
      <Stars/><circle cx="607" cy="108" r="71" fill="#ef95b2"/>
      {Array.from({length:18},(_,i)=><g key={i} transform={`translate(${i*46} ${65+i*67%117})`}>
        <rect width="46" height="198" fill={i%2?"#293764":"#1a204c"}/>
        {Array.from({length:9},(_,j)=><rect key={j} x={j%3*13+5} y={Math.floor(j/3)*19+12} width="6" height="11" fill={(i+j)%3?"#699ae6":"#ffd098"}/>)}
      </g>)}
      <path fill="#10142d" d="M0 226H800V320H0Z"/><path stroke="#fcc683" strokeDasharray="70 32" strokeWidth="6" d="M0 253h800"/>
    </>;
    case "space":return <>
      <Stars/><g className="float-art"><circle cx="141" cy="134" r="74" fill="#9776f0"/><ellipse cx="141" cy="134" rx="123" ry="25" transform="rotate(-20 141 134)" stroke="#e0c1ff" strokeWidth="11" fill="none"/>
      <g transform="translate(640 142) rotate(22)" fill="#f1f3ff" stroke="#cdc7eb" strokeWidth="8" strokeLinecap="round">
        <path d="M-17 45l-9 47M15 45l8 47M-19 19l-41-21M22 16l44-16" strokeWidth="23"/><rect x="-29" width="58" height="63" rx="21"/><circle cy="-24" r="45"/><rect x="-31" y="-42" width="62" height="35" fill="#43356e" rx="16"/><path d="M-15-32h9"/></g></g>
    </>;
    case "racing":return <>
      <path fill="#bc3341" d="M0 275L360 57h98L0 320M432 310L800 40v33L512 310"/>
      {Array.from({length:60},(_,i)=><rect key={i} width="40" height="40" x={i%20*40} y={Math.floor(i/20)*40+178} fill={(i+Math.floor(i/20))%2?"#ddd":"#212328"} transform="skewY(-6)" opacity=".55"/>)}
    </>;
    case "mountain":return <>
      <path d="M0 173L185 29l150 135L433 75l79 75L652 13l148 156v150H0" fill="#839eaa"/>
      <path d="M101 94l84-65 88 79-70-29-23 35-24-34M560 103l92-90 91 96-66-34-26 22-18-38" fill="#fcfcff"/>
      <Hills a="#719687" b="#477063"/>{Array.from({length:22},(_,i)=><path key={i} transform={`translate(${i*39} ${117+i*43%80})`} d="M0 0l-32 90h19l-27 40h80L13 90h19Z" fill={i%2?"#29574f":"#366358"}/>)}
    </>;
    case "arcade":return <>
      <Stars/><circle cx="400" cy="146" r="82" fill="#ff689f"/>
      <path d="M0 177H800V320H0" fill="#311959"/>
      {Array.from({length:21},(_,i)=><path key={i} d={`M${i*40} 177L${i*100-600} 320 M0 ${177+i*i*2}h800`} stroke="#9964ff" strokeWidth="2"/>)}
      {[110,678].map(x=><path key={x} transform={"translate("+x+" 104)"} fill="#61ebf8" fillRule="evenodd" d="M-42 0h12v-12h12v-12h36v12h12v12h12v36h-12V24h-60v12h-12ZM-23 0v12h12V0ZM11 0v12h12V0Z"/>)}
    </>;
    case "ocean":return <>
      <g fill="none" stroke="#b5eeff" opacity=".55" strokeWidth="2">{scattered(24,i=><circle r={i%7+3}/>)}</g>
      <g className="float-art">{[100,204,570,712].map((x,i)=><g key={x} transform={`translate(${x} ${82+i%2*68})`}>
        <path fill={i%2?"#fdab7c":"#74ddd3"} d="M-30 0L-58-20V20L-30 0Q0-40 38 0Q0 40-30 0"/><circle cx="19" cy="-3" r="4" fill="#123143"/></g>)}</g>
      <Hills a="#1a7789" b="#15536c"/>
    </>;
    case "rain":return <>
      <Hills a="#94adba" b="#7e9daa"/>
      <g stroke="#fff" opacity=".6" className="fall-art" strokeWidth="3" strokeLinecap="round">{scattered(60,()=> <path d="M0 0l-9 25"/>)}</g>
      <path stroke="#577687" fill="none" strokeWidth="13" d="M160 0v310M640 0v310M0 172h800"/>
    </>;
    case "coffee":return <>
      <path d="M0 207H800V320H0" fill="#dab896"/>
      <g transform="translate(105 130)"><path d="M95 0h20a27 27 0 0 1 0 54H99" fill="none" stroke="#ae7354" strokeWidth="12"/><path d="M0-12h108q0 87-54 87T0-12" fill="#ae7354"/><ellipse cx="54" cy="-12" rx="51" ry="11" fill="#653a28"/>
        <path className="float-art" d="M30-40q18-11 0-35M65-40q18-11 0-35" fill="none" stroke="#c6a186" strokeWidth="7" strokeLinecap="round"/></g>
      {["#7da196","#d07f6e","#b78657"].map((fill,i)=><rect key={fill} x={580+i%2*16} width="156" height="30" rx="9" y={118+i*30} fill={fill}/>)}
    </>;
    case "sunset": case "island": case "garden": return <>
      <circle cx={id==="sunset"?550:380} cy="115" r="81" fill={id==="garden"?"#ef987f":"#ffd27f"}/>
      <Hills a={id==="garden"?"#93af85":id==="island"?"#43b9be":"#e68873"} b={id==="garden"?"#6d9175":id==="island"?"#ffe2ad":"#be685d"}/>
      {id==="sunset"?<path stroke="#ffdea0" strokeWidth="7" strokeLinecap="round" d="M466 183h139m-110 18h138m-113 21h47"/>:
        [80,706].map(x=>id==="garden"?<g key={x} transform={"translate("+x+" 0)"}>
        <path stroke="#527553" strokeDasharray="49 4" strokeWidth="16" d="M0 0v310M-18 0l-30 310"/><path fill="#688d60" d="M0 50q92-56 85-33M0 108q-58-85-79-75M0 164q34-77 79-70"/>
        <path stroke="#804534" strokeWidth="4" d="M40 109v65"/><ellipse cx="40" cy="153" rx="22" ry="29" fill="#e3755a"/></g>:
        <g key={x} transform={"translate("+x+" 84)"}><path fill="#a97351" d="M0 0q0 66 39 162H12Q-5 77 0 0"/><path fill="#32866a" d="M0 0q-80-29-92 51Q-51 5 0 0Q60 18 81 76Q93 3 0 0Q18-70 76-50Q36-93 0 0Q-39-76-81-48Q-20-42 0 0"/></g>)}
    </>;
    case "glass":return <g fill="#ffffff55" stroke="white">{scattered(15,i=><circle r={10+i%6*11}/>)}</g>;
    case "gold":case "mono":return <g fill="none" stroke={id==="gold"?"#d1aa69":"#a5a5a5"} opacity=".6">
      {Array.from({length:12},(_,i)=>id==="gold"?<ellipse key={i} cx="431" cy={302+i*11} rx="480" ry="196"/>:<path key={i} d={`M0 ${i*23}L400 ${i*23+100}L800 ${i*23}`}/>)}</g>;
    default:return null;
  }
}
export function Wallpaper({theme:t,motion=false}:{theme:Theme;motion?:boolean}) {
  return <div aria-hidden="true" className={"theme-art art-"+t.art+(motion?" animated-art":"")}>
    {t.photo && <img src={t.photo} alt="" style={{opacity:t.opacity/100,filter:"blur("+t.blur+"px) brightness("+t.brightness+"%)"}}/>}
    {t.decorations && (t.art==="meadow" ? <div className="meadow-art"/> :
      <svg viewBox="0 0 800 310"><Artwork id={t.art}/></svg>)}
    {t.decorations && t.art==="aurora" && <div className="northern-lights"/>}
  </div>;
}
