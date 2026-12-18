import { useLayoutEffect, useRef, useState } from "react";
import { ArrowDown, ArrowRight, ArrowUp, Check, CheckCheck, ChevronDown, LockKeyhole, Menu, Send, X } from "lucide-react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import "lenis/dist/lenis.css";
import { presets, variables } from "../themes/catalog";
import { Wallpaper } from "../themes/Wallpaper";
import { Channels, Stories } from "./FeatureDemos";
import { Meadow } from "./Meadow";
import "../themes/themes.css";
import "./landing.css";
import "./transitions.css";
import { animateLetters, LettersShowcase } from "./LettersShowcase";

gsap.registerPlugin(ScrollTrigger);

const links = ["Features", "Themes", "Stories", "Channels", "Letters", "Privacy", "FAQ"];
function Brand(){
  return <a className="lp-logo" href="#home"><img width="44" height="44" src="/sunny.svg" alt=""/>Breev</a>;
}
function Header(){
  const [open,setOpen] = useState(false);
  return <header className="lp-header" onKeyDown={e=>{if(e.key==="Escape")setOpen(false)}}>
    <Brand/>
    <nav id="lp-links" data-open={open} aria-label="Main">
      {links.map(label=><a key={label} href={"#"+label.toLowerCase()} onClick={()=>setOpen(false)}>{label}</a>)}
    </nav>
    <div className="lp-actions">
      <a href="/auth/login">Log in</a>
      <a className="lp-button" href="/auth/register">Create account</a>
      <button aria-label={open?"Close menu":"Open menu"} aria-expanded={open} aria-controls="lp-links" onClick={()=>setOpen(!open)}>{open?<X/>:<Menu/>}</button>
    </div>
  </header>
}

function Poll(){
  const [vote,setVote]=useState(-1);
  const options=["Picnic in the park","Movie night","Coffee & cake"];
  return <div className="lp-poll">
    <strong>Saturday plans?</strong>
    {options.map((item,i)=>{
      const n=[4,3,1][i]+Number(vote===i);
      return <button key={item} aria-pressed={vote===i} onClick={()=>setVote(i===vote?-1:i)}>
        <span style={{width:vote<0?"0%":100*n/9+"%"}}/>
        <i>{vote===i && <Check size={13}/>}</i>{item}<b>{vote<0?"":n}</b>
      </button>
    })}
    <small aria-live="polite">{vote<0?"Try it · Pick an option":"9 votes · You chose "+options[vote]}</small>
  </div>
}
function Features(){
  return <section className="lp-block" id="features">
    <div className="lp-petals" aria-hidden="true">{[0,1,2,3,4,5].map(i=><i key={i}/>)}</div>
    <h2>From “hey” to <em>“see you there.”</em></h2>
    <div className="lp-cards">
      <article>
        <h3>Say it your way</h3>
        <p>Drop a voice note, send a photo or find the sticker that says it all.</p>
        <div className="lp-note">
          <img src="/WEBP/Hello.webp" loading="lazy" alt=""/>
          <div><span>▶</span>{Array.from({length:27},(_,i)=><i key={i} style={{height:5+Math.abs(Math.sin(i*5.5)*Math.cos(i*.27))*26}}/>)} 0:08</div>
        </div>
      </article>
      <article>
        <h3>Make a plan</h3>
        <p>Take a poll, set up an event and share the meeting spot right in the chat.</p>
        <Poll/>
      </article>
      <article>
        <h3>Keep everyone close</h3>
        <p>Share a moment in Stories or start a channel for your whole community.</p>
        <div className="lp-stories" aria-hidden="true">
          <div><img loading="lazy" src="/WEBP/Coffee.webp" alt=""/></div>
          <div><img loading="lazy" src="/WEBP/Selfie.webp" alt=""/></div>
        </div>
      </article>
    </div>
  </section>
}
const samples=["meadow","berry","space","mountain","lavender","sunset"].map(id=>presets.find(p=>p.id===id)!);
function Themes(){
  const [theme,setTheme]=useState(samples[0]);
  return <section className="lp-block lp-split" id="themes">
    <div>
      <h2>Give every chat <em>its own world.</em></h2>
      <p>Choose from 24 themes or make your own with custom colors and wallpapers. Try a few here.</p>
      <div className="lp-samples">
        {samples.map(t=><button key={t.id} style={{background:t.outgoing}} title={t.name} aria-label={t.name} aria-pressed={theme===t} onClick={()=>setTheme(t)}>{theme===t && <Check color={t.outText}/>}</button>)}
      </div>
      <strong aria-live="polite">{theme.name}</strong>
    </div>
    <div className="lp-example theme-canvas" style={variables(theme)}>
      <Wallpaper key={theme.id} theme={theme} motion/>
      <div><img src="/sunny.svg" width="34" alt=""/>Weekend crew</div>
      <span>Meet by the lake?</span>
      <span>I'll bring the picnic blanket! <CheckCheck size={16}/></span>
      <span>See you at four 💛</span>
      <div>Message… <Send size={21}/></div>
    </div>
  </section>
}
const questions=[
  ["How do I get started?","Create an account, verify your email and sign in. Search for a friend by username to start a conversation."],
  ["Can I use a different theme for each chat?","Yes. Open the menu in any conversation and choose Change theme. Pick This chat to change just that conversation, or set your default in Settings under Appearance."],
  ["Can friends see my theme?","Your theme is personal. Send a theme invitation if you'd like a friend to preview it and decide whether to use it."],
  ["Can I use Breev on my phone?","Yes. Open this website in your phone’s browser and sign in to your account."]
];
export default function LandingPage(){
  const root=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    const media=gsap.matchMedia();
    media.add("(prefers-reduced-motion: no-preference)",()=>{
      const lenis=new Lenis({anchors:true,lerp:.105});
      const tick=(time:number)=>lenis.raf(time*1000);
      lenis.on("scroll",ScrollTrigger.update);
      gsap.ticker.add(tick);
      animateLetters();
      gsap.timeline({defaults:{ease:"power3.out"}})
        .from(".lp-title-line",{yPercent:95,opacity:0,duration:.8,stagger:.12})
        .from(".lp-intro > p,.lp-start",{y:20,opacity:0,duration:.6,stagger:.09},.38)
        .from(".lp-friend",{yPercent:60,duration:.9,stagger:.12},.05)
        .from(".lp-speech",{scale:0,duration:.56,ease:"back.out(2)",stagger:.16},.74)
        .from(".lp-line",{scaleX:0,transformOrigin:"left",duration:.6},.68);
      gsap.to(".lp-cloud",{x:28,y:-5,duration:6,repeat:-1,yoyo:true,stagger:.9,ease:"sine.inOut"});
      gsap.to(".lp-sun",{rotation:14,duration:3,yoyo:true,repeat:-1,ease:"sine.inOut"});
      gsap.to(".lp-speech i",{y:-5,duration:.4,repeat:-1,yoyo:true,stagger:.14,ease:"sine.inOut"});
      gsap.to(".lp-speech svg",{scale:1.12,duration:.7,repeat:-1,yoyo:true});
      gsap.to(".lp-hills",{yPercent:24,ease:"none",scrollTrigger:{trigger:".lp-hero",start:"top top",end:"bottom top",scrub:true}});
      gsap.to(".lp-petals i", {
        y: i => i % 2 ? -60 : -30, rotation: i => i % 2 ? 90 : -65,
        ease: "none", scrollTrigger: {trigger:"#features",start:"top bottom",end:"top top",scrub:true}
      });
      gsap.utils.toArray<HTMLElement>(".lp-demo-art").forEach((art,i)=>{
        gsap.fromTo(art, {y:40,rotation:i ? 5 : -6,scale:.92}, {
          y:-16,rotation:0,scale:1,ease:"none",
          scrollTrigger:{trigger:art.parentElement,start:"top 95%",end:"bottom 45%",scrub:.6}
        });
      });
      gsap.utils.toArray<HTMLElement>(".lp-block h2, .lp-example, .lp-faq details, .lp-lock").forEach(el=>{
        gsap.from(el,{y:46,opacity:0,duration:.78,ease:"power3.out",
          scrollTrigger:{trigger:el,start:"top 94%",once:true}});
      });
      gsap.utils.toArray<HTMLElement>(".lp-cards article").forEach((el,i)=>{
        gsap.from(el,{y:64,opacity:0,rotation:i%2?3:-3,duration:.85,ease:"power3.out",
          delay:window.innerWidth>880?i*.12:0,scrollTrigger:{trigger:el,start:"top 96%",once:true}});
      });
      return ()=>{gsap.ticker.remove(tick);lenis.destroy()};
    },root);
    // The landing page is lazy-loaded, so the browser can miss the initial anchor.
    const target = window.location.hash.slice(1);
    if (links.some(label => label.toLowerCase() === target)) {
      const section = document.getElementById(target);
      void document.fonts.ready.then(() => {
        if (section?.isConnected && window.location.hash === "#" + target && !window.scrollY) {
          section.scrollIntoView({ behavior: "instant" });
        }
      });
    }
    return ()=>media.revert();
  },[]);
  return <div className="landing" ref={root} id="home">
    <main>
      <section className="lp-hero">
        <Header/>
        <Meadow/>
        <div className="lp-intro">
          <h1>
            <span><span className="lp-title-line">Your people,</span></span>
            <span><span className="lp-title-line">a little closer.<svg aria-hidden="true" className="lp-line" viewBox="0 0 300 24" fill="#ffbf59"><path d="M4 16Q135-11 293 13Q305 16 295 20Q145 7 8 24Q-3 24 4 16"/></svg></span></span>
          </h1>
          <p>Chat, share stories, and make plans with the people who make your day.</p>
          <div className="lp-start"><a className="lp-button" href="/auth/register">Create account <ArrowRight size={21}/></a><a href="/auth/login">Log in</a></div>
        </div>
        <a className="lp-scroll" href="#features" aria-label="Scroll to features"><ArrowDown/></a>
      </section>
      <Features/>
      <div className="lp-pastels">
        <Themes/>
        <Stories/>
        <Channels/>
      </div>
      <LettersShowcase/>
      <section className="lp-block lp-private" id="privacy">
        <div className="lp-lock"><LockKeyhole size={42}/></div>
        <h2>Between <em>you and them.</em></h2>
        <p>Personal messages are end-to-end encrypted. For extra peace of mind, compare safety numbers with a friend to verify your connection.</p>
        <nav className="policy-links" aria-label="Your data"><a href="/legal/privacy">Privacy Policy</a><a href="/legal/terms">Terms and Conditions</a></nav>
      </section>
      <section className="lp-block lp-faq" id="faq">
        <h2>Good to <em>know.</em></h2>
        <div>{questions.map(([q,a])=><details key={q} onToggle={()=>ScrollTrigger.refresh()}>
          <summary>{q}<ChevronDown size={21}/></summary><p>{a}</p>
        </details>)}</div>
      </section>
      <section className="lp-block lp-final">
        <img alt="" width="84" src="/sunny.svg"/>
        <h2>Start with a hello.</h2>
        <a className="lp-button" href="/auth/register">Create account <ArrowRight size={21}/></a>
      </section>
    </main>
    <footer><Brand/><a href="/legal/privacy">Privacy</a><a href="/legal/terms">Terms</a><a href="/auth/login">Log in</a><a href="#home">Back to top <ArrowUp size={16}/></a></footer>
  </div>
}
