import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, Copy, Heart, ImagePlus, Palette, Pencil, Plus, Send, Share2, Trash2, X } from "lucide-react";
import { contrast, defaults, fonts, ink, presets, valid, variables, type Preferences, type Theme } from "./catalog";
import { Wallpaper } from "./Wallpaper";

async function wallpaper(file:Blob,limit=240000) {
  const bitmap=await createImageBitmap(file);
  try {
    const canvas=document.createElement("canvas");
    const ctx=canvas.getContext("2d")!;
    for(let side=1440;side>200;side*=.78) {
      const scale=Math.min(1,side/Math.max(bitmap.width,bitmap.height));
      canvas.width=Math.max(1,Math.round(bitmap.width*scale));
      canvas.height=Math.max(1,Math.round(bitmap.height*scale));
      ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
      const data=canvas.toDataURL("image/jpeg",.8);
      if(data.length<limit)return data;
    }
    throw Error("Choose a smaller wallpaper.");
  } finally {bitmap.close();}
}

function Preview({theme,motion}:{theme:Theme;motion:boolean}){
  return <div className="theme-canvas theme-live" style={variables(theme)}>
    <Wallpaper theme={theme} motion={motion}/>
    <div className="theme-live-top"><i/> <strong>{theme.name || "My theme"}</strong></div>
    <p>How about a picnic?</p>
    <p>I'll bring the snacks 🍓</p>
    <div className="theme-live-input">Message… <Send size={24}/></div>
  </div>;
}

function Editor({theme:t,change,upload}:{theme:Theme;change:(v:Partial<Theme>)=>void;upload:(file:File)=>void}) {
  return <div className="theme-fields">
    <label>Name<input value={t.name} maxLength={40} onChange={e=>change({name:e.target.value})}/></label>
    <div className="theme-field-grid">
      {([["sky","Background"],["horizon","Gradient end"],["outgoing","Sent bubble"],["outText","Sent text"],["incoming","Received bubble"],["inText","Received text"],["accent","Buttons"]] as const).map(([key,label])=>
        <label key={key}>{label}<input type="color" value={t[key]} onChange={e=>{
          const color=e.target.value;
          change({[key]:color,...(key==="outgoing"?{outText:ink(color)}:key==="incoming"?{inText:ink(color)}:{})});
        }}/></label>)}
      <button onClick={()=>change({horizon:t.sky})}>Solid background</button>
    </div>
    <label>Font<select value={t.font} onChange={e=>change({font:e.target.value})}>{Object.keys(fonts).map(f=><option key={f}>{f}</option>)}</select></label>
    <label>Bubble corners · {t.radius}px<input type="range" min={0} max={32} value={t.radius} onChange={e=>change({radius:+e.target.value})}/></label>
    <label>Artwork<select value={t.decorations?t.art:"none"} onChange={e=>change(e.target.value==="none"?{decorations:false}:{art:e.target.value,decorations:true})}>
      <option value="none">None</option>{presets.map(item=><option key={item.id} value={item.art}>{item.name}</option>)}</select></label>
    <label className="theme-upload"><ImagePlus size={17}/> {t.photo?"Replace wallpaper":"Upload wallpaper"}
      <input className="sr-only" type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>{
        const file=e.target.files?.[0];if(file)upload(file);e.target.value="";
      }}/></label>
    <small>Custom wallpapers are resized and saved to your account for device sync.</small>
    {t.photo && <>
      {([["blur","Blur",0,24],["brightness","Brightness",20,180],["opacity","Opacity",0,100]] as const).map(([key,label,min,max])=>
        <label key={key}>{label} · {t[key]}{key==="blur"?"px":"%"}<input type="range" min={min} max={max} value={t[key]} onChange={e=>change({[key]:+e.target.value})}/></label>)}
      <button onClick={()=>change({photo:undefined})}>Remove wallpaper</button>
    </>}
  </div>;
}

interface PickerProps {
  ready:boolean;initial:{revision:number;preferences:Preferences};chatId?:string;chatName:string;
  local:boolean;invite?:Theme;dark:boolean;save:(next:Preferences,revision:number)=>Promise<void>;
  share:(theme:Theme)=>Promise<void>;close:()=>void;
}
export function ThemePicker({ready,initial,chatId,chatName,local,invite,dark,save,share,close}:PickerProps){
  const dialog=useRef<HTMLDialogElement>(null);
  const [revision]=useState(initial.revision);
  const [prefs,setPrefs]=useState(initial.preferences);
  const [target,setTarget]=useState<"chat"|"day"|"night">(local?"chat":dark?"night":"day");
  const [category,setCategory]=useState("All");
  const [edit,setEdit]=useState<Theme|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [inviting,setInviting]=useState(false);
  const [offered,setOffered]=useState<Theme|undefined>(invite);
  useEffect(()=>{const el=dialog.current!;el.showModal();return ()=>el.close();},[]);
  const all=[...presets,...prefs.custom];
  const globalId=dark && prefs.mode!=="manual"?prefs.night:prefs.day;
  const inherited=target==="chat" && chatId && !prefs.chats[chatId];
  const current=target==="chat" && chatId?prefs.chats[chatId] || globalId:target==="night"?prefs.night:prefs.day;
  const theme=edit ?? offered ?? all.find(t=>t.id===current) ?? presets[0];
  const list=all.filter(t=>category==="All" || t.group===category || (category==="Favorites" && prefs.favorites.includes(t.id)));
  const invalid=contrast(theme.inText,theme.incoming)<4.5 || contrast(theme.outText,theme.outgoing)<4.5;
  const custom=theme.group==="Custom";
  function choose(id:string,base=prefs){
    setError("");setOffered(undefined);
    if(target==="chat" && chatId) {
      const chats={...base.chats};
      if(id)chats[chatId]=id;else delete chats[chatId];
      setPrefs({...base,chats});
    } else setPrefs({...base,[target]:id});
  }
  function start(item:Theme,copy:boolean){
    setError("");
    setEdit({...item,group:"Custom",id:copy?crypto.randomUUID():item.id,
      name:copy?(item.name.slice(0,32)+" copy"):item.name});
  }
  function storeEdit(){
    if(!edit || !valid(edit) || invalid){setError("Check the name and text contrast.");return;}
    const custom=[...prefs.custom.filter(t=>t.id!==edit.id),{...edit,name:edit.name.trim()}];
    choose(edit.id,{...prefs,custom});setEdit(null);setCategory("Custom");
  }
  function remove(){
    if(!confirm("Delete this theme? Chats using it will return to the default when you save."))return;
    const id=theme.id;
    setPrefs({...prefs,custom:prefs.custom.filter(t=>t.id!==id),favorites:prefs.favorites.filter(k=>k!==id),
      day:prefs.day===id?defaults.day:prefs.day,night:prefs.night===id?defaults.night:prefs.night,
      chats:Object.fromEntries(Object.entries(prefs.chats).filter(([,k])=>k!==id))});
  }
  async function run(task:()=>Promise<void>){
    setError("");setBusy(true);
    try{await task();}catch(err){setError(err instanceof Error?err.message:"Could not save changes.");}
    finally{setBusy(false);}
  }
  async function apply(){
    if(offered && chatId){
      const match=presets.find(t=>JSON.stringify(t)===JSON.stringify(offered));
      const t=match || {...offered,id:crypto.randomUUID(),group:"Custom"};
      await save({...prefs,custom:match?prefs.custom:[...prefs.custom,t],chats:{...prefs.chats,[chatId]:t.id}},revision);
    }else await save(prefs,revision);
  }
  function exit(){
    if(busy)return;
    if(inviting){setInviting(false);return;}
    if(edit){setEdit(null);setError("");return;}
    close();
  }
  async function send(){
    let photo=theme.photo;
    if(photo && photo.length>40000){
      const bytes=Uint8Array.from(atob(photo.split(",")[1]),c=>c.charCodeAt(0));
      photo=await wallpaper(new Blob([bytes],{type:"image/jpeg"}),40000);
    }
    await share({...theme,id:custom?"shared":theme.id,photo});
    close();
  }
  return <dialog className="theme-picker" aria-labelledby="theme-title" ref={dialog} onCancel={e=>{e.preventDefault();exit();}}>
    <header>{(edit || inviting) && <button aria-label="Back" onClick={exit}><ArrowLeft size={19}/></button>}
      <h2 id="theme-title">{edit?"Customize theme":inviting?"Invite to use this theme":offered?"Theme invitation":"Chat themes"}</h2>
      <button aria-label="Close themes" disabled={busy} onClick={close}><X size={20}/></button>
    </header>
    <fieldset disabled={busy} className="theme-body">
      <div className="theme-preview-side">
        <Preview theme={theme} motion={prefs.motion}/>
        {!edit && !offered && !inviting && <div className="theme-tools">
          <button onClick={()=>start(theme,!custom)}><Pencil size={15}/>{custom?"Edit":"Customize"}</button>
          {custom && <><button aria-label="Duplicate theme" onClick={()=>start(theme,true)}><Copy size={16}/></button><button aria-label="Delete theme" onClick={remove}><Trash2 size={16}/></button></>}
          {chatId && target==="chat" && <button onClick={()=>setInviting(true)}><Share2 size={15}/>Invite</button>}
        </div>}
      </div>
      <div className="theme-content thin-scroll">
        {inviting || offered ? <div className="theme-info">
          <Palette size={32}/><h3>{theme.name}</h3>
          <p>{inviting?"Send an invitation to "+chatName+"? Everyone can choose whether to use it. Sending won’t apply unsaved settings.":"Accept to use this theme in "+chatName+". Your other chats will stay the same."}</p>
          {theme.photo && <p>{inviting?"The invitation includes a copy of your wallpaper.":"Accepting saves the included wallpaper to your account."}</p>}
        </div> : edit ? <Editor theme={edit} change={patch=>setEdit({...edit,...patch})} upload={file=>void run(async()=>{
          const photo=await wallpaper(file);setEdit(t=>t?{...t,photo,decorations:false}:null);
        })}/> : <>
          <div className="theme-target">
            {chatId && <button aria-pressed={target==="chat"} onClick={()=>setTarget("chat")}>This chat</button>}
            <button aria-pressed={target==="day"} onClick={()=>setTarget("day")}>{prefs.mode==="manual"?"All chats":"Day"}</button>
            {prefs.mode!=="manual" && <button aria-pressed={target==="night"} onClick={()=>setTarget("night")}>Night</button>}
          </div>
          {target==="chat" ? <div className="theme-line"><span>{chatName}</span><button aria-pressed={!!inherited} onClick={()=>choose("")}>{inherited?"Following default":"Use default"}</button></div> :
            <label className="theme-line">Switch themes<select value={prefs.mode} onChange={e=>{
              const mode=e.target.value as Preferences["mode"];setPrefs({...prefs,mode});if(mode==="manual")setTarget("day");
            }}><option value="manual">Manually</option><option value="system">With device</option><option value="clock">Night 7 pm – 7 am</option></select></label>}
          <div className="theme-categories">{["All","Cute","Cool","Nature","Minimal","Favorites","Custom"].map(cat=>
            <button key={cat} aria-pressed={category===cat} onClick={()=>setCategory(cat)}>{cat}</button>)}</div>
          <div className="theme-library">
            <button className="theme-new" onClick={()=>start({...theme,id:crypto.randomUUID(),name:"My theme",decorations:false},false)}><Plus size={22}/>Create theme</button>
            {list.map(item=><div key={item.id} className="theme-tile">
              <button className="theme-select" aria-pressed={current===item.id} onClick={()=>choose(item.id)}>
                <div className="theme-canvas" style={variables(item)}>
                  <Wallpaper theme={item}/><i/><i/>{current===item.id && <Check size={19}/>}
                </div>{item.name}
              </button>
              <button className="theme-heart" aria-label={"Favorite "+item.name} aria-pressed={prefs.favorites.includes(item.id)}
                onClick={()=>setPrefs({...prefs,favorites:prefs.favorites.includes(item.id)?prefs.favorites.filter(k=>k!==item.id):[...prefs.favorites,item.id]})}>
                <Heart size={14} fill={prefs.favorites.includes(item.id)?"currentColor":"none"}/>
              </button>
            </div>)}
          </div>
          {!list.length && <p>{category==="Favorites"?"Tap a heart to save a favorite.":"Create your own theme from any preset."}</p>}
        </>}
      </div>
    </fieldset>
    {(error || invalid || !ready) && <p role="alert">{error || (invalid?"Choose more contrast between the text and bubbles.":"Waiting for theme sync. Reopen if unavailable.")}</p>}
    <footer>
      {!inviting && !offered && !edit && <><label><input type="checkbox" checked={prefs.motion} onChange={e=>setPrefs({...prefs,motion:e.target.checked})}/> Motion</label>
        <button onClick={()=>{if(target==="chat")choose("");else {setTarget("day");setPrefs({...prefs,day:defaults.day,night:defaults.night,mode:"manual"});}}}>Reset</button></>}
      {(offered || inviting) && <button onClick={exit}>{offered?"Decline":"Cancel"}</button>}
      <button className="theme-apply" disabled={busy || invalid || !ready} onClick={()=>edit?storeEdit():void run(inviting?send:apply)}>
        {busy?"Working…":edit?"Done":inviting?"Send invitation":offered?"Accept theme":"Apply & save"}
      </button>
    </footer>
  </dialog>;
}
