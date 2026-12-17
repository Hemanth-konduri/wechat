// Keep the characters independent of the terrain so the scene can reflow on narrow screens.
function Friend({ bunny = false }: { bunny?: boolean }) {
  const fur = bunny ? "#fffaf0" : "#ffb55c";
  const shirt = bunny ? "#b3a0ee" : "#4ca995";
  const shade = bunny ? "#8f7ad2" : "#287c71";
  return <div className={"lp-friend " + (bunny ? "lp-bunny" : "lp-cat")}>
    <svg viewBox="0 0 320 350" fill={fur} strokeLinecap="round" strokeLinejoin="round">
      {!bunny && <g fill="none" strokeWidth="33">
        <path d="M103 312Q14 319 34 244" stroke={fur}/>
        <path d="M33 249Q30 260 32 269" stroke="#fff0cf"/>
        <path d="M36 285l3 6m16 14 5 3" stroke="#ec8842"/>
      </g>}
      <path d="M64 345Q65 208 162 201T267 345" fill={shirt}/>
      <path d="M63 342Q74 258 121 267L141 347M202 341Q218 256 246 265L274 340" fill={shade}/>
      <path d="M85 215Q65 235 104 252L148 263Q195 272 216 238" fill={shade}/>
      <g className="lp-head">
        {bunny ? <>
          <path d="M88 137C-3 -12 94 -57 142 119M161 114C144 -38 236 -22 212 133"/>
          <path d="M100 115C42 -1 94 17 124 110M177 106C172 5 208 12 196 113" fill="#ffc3b7"/>
        </> : <>
          <path d="M51 160Q45 68 64 67Q75 59 128 108M179 107Q236 54 246 71Q259 89 253 157"/>
          <path d="M67 134Q62 86 70 85L109 112M201 111Q236 76 238 90L240 136" fill="#f48666"/>
        </>}
        <path d="M48 159C65 67 233 61 262 153C293 222 231 246 162 246C80 246 24 225 48 159"/>
        {!bunny && <>
          <path d="M124 94Q139 142 141 91M155 90Q166 145 173 91M186 93Q190 135 202 98M45 171Q81 172 43 182M43 194Q75 190 47 204" fill="#e98339"/>
          <path d="M94 234Q109 200 153 193Q171 188 180 174Q191 193 211 197Q245 200 247 225Q208 256 129 244" fill="#fff1d6"/>
          <path d="M72 194l-43-6m44 17-39 10m217-25 31-10m-29 21 33 5" stroke="#854927" strokeWidth="4" fill="none"/>
        </>}
        <g fill="#ff887b" opacity=".76"><ellipse cx="108" cy="194" rx="17" ry="10"/><ellipse cx="243" cy="187" rx="14" ry="9"/></g>
        <g fill="#352f2b">
          <ellipse cx="132" cy="171" rx="8.3" ry="11"/><ellipse cx="224" cy="166" rx="8.3" ry="11"/>
          <path d="M169 182Q180 177 189 181Q191 184 180 191Q169 188 169 182"/>
        </g>
        <g fill="white"><circle cx="135" cy="167" r="3"/><circle cx="227" cy="162" r="3"/></g>
        <path d="M180 189Q177 203 165 196M180 189Q186 202 196 194" stroke="#45332a" strokeWidth="3.8" fill="none"/>
      </g>
      <path d="M138 254v31m22-30v22" stroke="#fffbe4" strokeWidth="5"/>
      <path d="M208 306Q218 248 251 261T266 321" fill={shirt}/>
      <g transform="rotate(14 217 270)">
        <rect x="183" y="226" width="67" height="109" rx="12" fill="#1d4949"/>
        <rect x="188" y="226" width="65" height="108" rx="11" fill="#325957"/>
        <rect x="227" y="233" width="19" height="32" rx="8" fill="#163737"/>
        <circle cx="236" cy="242" r="5" fill="#759698"/><circle cx="236" cy="255" r="5" fill="#759698"/>
        <path d="M210 281Q209 270 220 276Q231 270 230 281L220 291Z" fill="#fff0d2"/>
        <ellipse cx="253" cy="287" rx="14" ry="21"/>
      </g>
      <ellipse cx="176" cy="286" rx="25" ry="23"/>
      <path d="M102 286Q112 264 151 272Q175 285 170 322Q107 359 92 316" fill={shirt}/>
      <path d="M149 278Q164 288 163 314" stroke={shade} strokeWidth="10" fill="none"/>
    </svg>
    <div className="lp-speech">{bunny ? <svg viewBox="0 0 64 60"><path fill="#ff786d" d="M32 55C-27 23 13-12 32 12C56-11 87 23 32 55"/></svg> : <><i/><i/><i/></>}</div>
  </div>
}

function Flowers({right=false}:{right?:boolean}){
  return <svg className={right?"lp-bloom right":"lp-bloom"} viewBox="0 0 450 110">
    {[[36,54,1],[96,81,.65],[277,38,.78],[342,62,1.1],[410,78,.57]].map(([x,y,k],i)=>
      <g key={x} transform={`translate(${x} ${y}) scale(${k}) rotate(${i%2?11:-12})`}>
        <path d="M0 70V9" stroke="#38866b" strokeWidth="4"/>
        <path d="M0 55Q-24 54 -26 31Q-4 32 0 55M0 43Q1 21 22 20Q21 38 0 43" fill="#38866b"/>
        {[0,72,144,216,288].map(a=><ellipse key={a} rx="8" ry="12" cy="-11" transform={"rotate("+a+")"} fill={i===2||i===1?"#ff9275":"#fffbed"}/>)}
        <circle r="7" fill="#ffc14d"/>
      </g>)}
  </svg>
}

export function Meadow(){
  return <div className="lp-scene" aria-hidden="true">
    <img className="lp-sun" src="/sunny.svg" alt=""/>
    {[1,2,3,4].map(i=><svg key={i} className={"lp-cloud cloud"+i} viewBox="0 0 180 65">
      <path d="M1 62Q2 36 36 39C34 2 98-19 110 30Q141 16 149 45Q174 39 179 62Z" fill="#fffef7"/>
    </svg>)}
    <svg className="lp-birds" viewBox="0 0 175 88" stroke="#4b8277" strokeWidth="4.5" fill="none" strokeLinecap="round">
      <path d="M4 55q18-3 26 10q2-17 20-22M69 8q16-3 23 11q7-12 19-11M127 49q12-4 20 6q3-12 15-14"/>
    </svg>
    <svg className="lp-hills" preserveAspectRatio="none" viewBox="0 0 1440 310">
      <path fill="#c9e9cf" d="M0 10C235 2 490 233 821 171S1248 8 1440 25V310H0Z"/>
      <path fill="#a5dcc1" d="M0 112Q216 38 535 181T1140 139Q1325 50 1440 88V310H0Z"/>
      <path fill="#83c9a8" d="M0 195Q210 124 555 219T1146 198Q1306 146 1440 156V310H0Z"/>
    </svg>
    <Friend/><Friend bunny/>
    <svg className="lp-grass" viewBox="0 0 1440 128" preserveAspectRatio="none">
      <path fill="#66b994" d="M0 30Q178 9 403 68T892 92T1252 29Q1374 10 1440 35V130H0Z"/>
      <path d="M0 82Q213 43 376 108L480 130H0M1440 73Q1242 41 1012 130H1440" fill="#52a987"/>
    </svg>
    <Flowers/><Flowers right/>
  </div>
}
