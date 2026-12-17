import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { apiFetch } from "../../lib/api";
import { socket } from "../../lib/socket";
import { defaults, presets, valid, variables, type Preferences, type Theme } from "./catalog";
import { Wallpaper } from "./Wallpaper";
import { ThemePicker } from "./ThemePicker";
import "./themes.css";

type Snapshot={revision:number;preferences:Preferences};
type Request={local:boolean;invite?:Theme};
const Context=createContext({theme:presets[0],motion:true,open:(_local:boolean,_invite?:Theme)=>{}});
export const useChatTheme=()=>useContext(Context);
const path="/api/settings/chat-themes";

export function ThemeProvider({userId,chatId,chatName,demo,share,children}:{
  userId:string;chatId?:string;chatName:string;demo:boolean;share:(theme:Theme)=>Promise<void>;children:ReactNode;
}) {
  const key="demo.chatThemes."+userId;
  const [snapshot,setSnapshot]=useState<Snapshot>({revision:0,preferences:defaults});
  const [ready,setReady]=useState(false);
  const [request,setRequest]=useState<Request|null>(null);
  const [dark,setDark]=useState(false);
  const [notice,setNotice]=useState("");
  const prefs=snapshot.preferences;

  useEffect(()=>{
    let active=true;
    async function refresh(){
      try{
        const data:Snapshot=demo? JSON.parse(localStorage.getItem(key) || "null") : await apiFetch(path);
        if(!active)return;
        if(data?.preferences) setSnapshot(old=>old.revision<data.revision?data:old);
        setReady(true);
      }catch{if(active)setReady(false);}
    }
    void refresh();
    window.addEventListener("focus",refresh);
    if(!demo){socket.on("themes_changed",refresh);socket.on("connect",refresh);}
    return ()=>{
      active=false;
      window.removeEventListener("focus",refresh);
      socket.off("themes_changed",refresh);socket.off("connect",refresh);
    };
  },[key,demo,request]);
  useEffect(()=>{setRequest(null);},[chatId]);
  useEffect(()=>{
    if(!notice)return;
    const timeout=setTimeout(()=>setNotice(""),2600);
    return ()=>clearTimeout(timeout);
  },[notice]);
  useEffect(()=>{
    const system=matchMedia("(prefers-color-scheme: dark)");
    function check(){
      const hour=new Date().getHours();
      setDark(prefs.mode==="system"?system.matches:prefs.mode==="clock"&&(hour>=19||hour<7));
    }
    check(); system.addEventListener("change",check);
    const timer=prefs.mode==="clock"?setInterval(check,30000):undefined;
    return ()=>{system.removeEventListener("change",check);clearInterval(timer);};
  },[prefs.mode]);

  async function save(next:Preferences, revision:number){
    if(!ready)throw Error("Unable to sync. Check your connection and reopen Themes.");
    if(revision!==snapshot.revision)throw Error("Themes changed elsewhere. Reopen the picker.");
    const updated={preferences:next,revision:revision+1};
    if(demo)localStorage.setItem(key,JSON.stringify(updated));
    else await apiFetch(path,{method:"PUT",body:JSON.stringify({preferences:next,revision})});
    setSnapshot(old=>old.revision>updated.revision?old:updated);
    setRequest(null);
    setNotice("Chat themes saved");
  }
  const selected=(chatId && prefs.chats[chatId]) || (dark?prefs.night:prefs.day);
  const theme=[...presets,...prefs.custom].find(t=>t.id===selected) ?? presets[0];
  return <Context.Provider value={{theme,motion:prefs.motion,open:(local,invite)=>setRequest({local,invite})}}>
    {children}
    {request && <ThemePicker key={String(ready)} ready={ready} initial={snapshot} chatId={chatId} chatName={chatName}
      local={request.local} invite={request.invite} dark={dark}
      save={save} share={share} close={()=>setRequest(null)}/>}
    {notice && <div role="status" className="theme-toast">{notice}</div>}
  </Context.Provider>;
}

export function ConversationSurface({children,empty=false}:{children:ReactNode;empty?:boolean}) {
  const {theme,motion}=useChatTheme();
  const standard=theme.id==="meadow";
  return <div className={(empty?"empty-chat flex h-full flex-col items-center justify-center px-6 text-center":"chat-center-grid w-full")+" conversation-surface"+(standard?"":" styled-chat")}
    style={variables(theme)}>
    <Wallpaper theme={theme} motion={motion}/>
    {children}
  </div>;
}

export function ThemeInvitation({theme,own}:{theme:Theme;own:boolean}){
  const {open}=useChatTheme();
  if(!valid(theme))return <span>Theme unavailable</span>;
  return <div className="theme-invitation">
    <div className="theme-canvas" style={variables(theme)}><Wallpaper theme={theme}/></div>
    <strong>{theme.name}</strong>
    <button onClick={()=>open(true,theme)}>{own?"View theme":"Preview invitation"}</button>
  </div>;
}
