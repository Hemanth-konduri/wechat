import { useState } from "react";
import { Globe, LockKeyhole, Pencil, Radio, Sticker, Type } from "lucide-react";

const tools = [
  { label: "Caption", Icon: Type },
  { label: "Drawing", Icon: Pencil },
  { label: "Sticker", Icon: Sticker },
];

export function Stories() {
  const [layers, setLayers] = useState([true, true, true]);
  return <section className="lp-block lp-split lp-story-demo" id="stories">
    <div>
      <strong className="lp-kicker">Stories</strong>
      <h2>A little piece <em>of your day.</em></h2>
      <p>Turn a photo into a story with a caption, a doodle or a sticker. Choose who sees it before you share.</p>
      <div className="lp-switches" role="group" aria-label="Story preview layers">
        {tools.map(({label,Icon},i)=><button key={label} aria-pressed={layers[i]}
          onClick={()=>setLayers(prev=>prev.map((on,j)=>i===j?!on:on))}>
          <Icon size={17}/>{label}
        </button>)}
      </div>
      <small>Try switching the layers on and off.</small>
    </div>
    <div className="lp-deck lp-demo-art" aria-hidden="true">
      <div className="lp-snapshot">
        <img src="/WEBP/Flowers.webp" loading="lazy" alt=""/>
        {layers[0] && <b>Sunday blooms!</b>}
        {layers[1] && <svg viewBox="0 0 260 330" stroke="#fffdf6" strokeWidth="5" strokeLinecap="round" fill="none">
          <path d="M38 93l-18-5m24-5L31 65m24 11-3-17M190 245q44-19 43-66m-12 12 12-15 10 20M60 299q56-17 141-15"/>
        </svg>}
        {layers[2] && <img className="lp-sun-sticker" src="/sunny.svg" alt=""/>}
      </div>
    </div>
  </section>;
}

export function Channels() {
  const [isPublic,setPublic] = useState(true);
  const Icon = isPublic ? Globe : LockKeyhole;
  return <section className="lp-block lp-split lp-channel-demo" id="channels">
    <div>
      <strong className="lp-kicker">Channels</strong>
      <h2>One update. <em>Your whole crew.</em></h2>
      <p>Post a new walking route, announce a meetup or share news with everyone who follows your channel.</p>
      <div className="lp-switches" role="group" aria-label="Channel visibility preview">
        <button aria-pressed={isPublic} onClick={()=>setPublic(true)}><Globe size={17}/>Public</button>
        <button aria-pressed={!isPublic} onClick={()=>setPublic(false)}><LockKeyhole size={17}/>Private</button>
      </div>
      <small aria-live="polite">{isPublic ? "Anyone can find and follow the channel." : "Hidden from search. Only followers and admins can read posts."}</small>
    </div>
    <div className="lp-broadcast lp-demo-art">
      <img src="/channel-radio.svg" width="340" alt="" loading="lazy"/>
      <div className="lp-update">
        <strong><Radio size={22}/>Sunday Walks <Icon size={19} aria-label={isPublic?"Public":"Private"}/></strong>
        <p>New trail this week! Meet at the lake at 9 on Sunday. Bring a friend.</p>
      </div>
    </div>
  </section>;
}
