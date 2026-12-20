// The published schedule supplies viewing options. Only the selected day's
// singles matches determine whether a tournament is live or finished in Today.
async function ggTodayEvents(league,day,request,previous){
 // Some scoreboard hosts reject browser requests while the alternate
 // ESPN endpoint still provides the same event and competition IDs.
 async function scoreboard(url){
   if(!url.startsWith("https://site.api.espn.com/"))return request(url);
   const read=async endpoint=>{
     const data=await request(endpoint);
     if(!Array.isArray(data?.events))throw Error("Invalid event scoreboard");
     return data;
   };
   try{return await read(url)}
   catch{return read(url.replace("site.api.","site.web.api."))}
 }
 const games=await ggEventFetch(league,day,scoreboard,previous);
 if(!games.length||!["mma","tennis"].includes(league))return games;
 const prior=new Map(previous.filter(g=>g.status==="post").map(g=>[g.id,g]));
 if(league==="mma"){
   if(!games.some(g=>g.status!=="post"&&Date.parse(g.dateTime)<=Date.now()))return games.map(g=>prior.get(g.id)||g);
   const live=await ggEventLiveFetch(league,day,scoreboard).catch(()=>[]);
   const key=name=>String(name).toLowerCase().replace(/[^a-z0-9]/g,"");
   return games.map(g=>{
     if(g.status==="post")return g;
     if(prior.has(g.id))return prior.get(g.id);
     const match=live.find(e=>e.id===g.id||key(e.eventName)===key(g.eventName));
     if(!match||!["post","in"].includes(match.status))return g;
     return {...g,status:match.status,fights:match.fights.length?match.fights:g.fights};
   });
 }
 const feeds=new Map();
 async function singles(tour){
   const url="https://site.api.espn.com/apis/site/v2/sports/tennis/"+tour.toLowerCase()+"/scoreboard?dates="+day.replaceAll("-","");
   if(!feeds.has(url))feeds.set(url,scoreboard(url).then(data=>data.events||[]).catch(()=>[]));
   return feeds.get(url);
 }
 return Promise.all(games.map(async g=>{
   const matches=new Map((g.matches||[]).map(m=>[m.id,m]));
   for(const m of prior.get(g.id)?.matches||[])if(m.status==="post")matches.set(m.id,m);
   const tours=new Set([g.tour,...(g.matches||[]).map(m=>m.tour)].filter(t=>["ATP","WTA"].includes(t)));
   for(const tour of tours){
     for(const event of await singles(tour)){
       const courts=(event.groupings||[]).filter(x=>/singles/i.test(x.grouping?.slug||x.grouping?.displayName)).flatMap(x=>x.competitions||[]);
       if(g.id!=="tennis/"+tour.toLowerCase()+":"+event.id&&!courts.some(c=>matches.has(tour+":"+c.id)))continue;
       for(const c of courts){
         const id=tour+":"+c.id,old=matches.get(id),type=c.status?.type;
         if(!type||!c.id||c.timeValid===false||!c.date)continue;
         const players=c.competitors||[],winner=players.find(p=>p.winner),other=players.find(p=>p!==winner);
         const name=old?.name||players.map(p=>p.athlete?.displayName).filter(Boolean).join(" vs ");
         if(!name||/\b(TBD|TBA)\b/i.test(name))continue;
         const status=type.completed||type.state==="post"?"post":type.state;
         if(old?.status==="post"&&status!=="post")continue;
         const score=(winner?.linescores||[]).map((s,i)=>{
           const b=other?.linescores?.[i]?.value;
           return Number.isFinite(s.value)&&Number.isFinite(b)&&(s.value||b)?s.value+"–"+b:"";
         }).filter(Boolean).join(" ");
         matches.set(id,{...old,id,tour,name,dateTime:c.date,status,round:c.round?.displayName||old?.round,
           result:winner?.athlete?.displayName||old?.result||"",score:score||old?.score||""});
       }
     }
   }
   const daily=[...matches.values()].filter(m=>m.dateTime&&ggLocalDateKey(m.dateTime)===day);
   if(!daily.length)return {...g,status:g.status==="post"?"post":"pre",matches:[]};
   const status=daily.some(m=>m.status==="in")?"in":daily.every(m=>m.status==="post")?"post":"pre";
   return {...g,matches:daily,status,dateTime:daily[0].dateTime};
 }));
}

// Today shares the NFL shell's native controls and the individual league renderers.
(()=>{
 const $=id=>document.getElementById(id);
 const menu=$("previewSportMenu"),trigger=$("previewSport");
 const shortcut=document.createElement("button");
 shortcut.type="button";shortcut.dataset.combined="today";
 shortcut.innerHTML='<svg class="gg-league-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M3 5h18v16H3zM3 10h18M8 3v4m8-4v4M8 15h2m4 0h2"/></svg><span>Today</span>';
 menu.prepend(shortcut);
 shortcut.onclick=()=>{
   menu.hidden=true;trigger.setAttribute("aria-expanded","false");
   if(window.ggToday)return;
   const url=new URL("./index.html",location.href);
   url.search="?v=mobile20&league=today&switch=1";
   window.webkit?.messageHandlers?.sportHeader?.postMessage(document.querySelector(".preview-selectors").getBoundingClientRect().bottom);
   location.href=url.href;
 };
 // Widget and waiver taps still belong to the full NFL dashboard.
 const query=new URLSearchParams(location.search);
 // Keep direct links intact. An internal switch selects this document only.
 if(query.get("switch")==="1"&&!query.has("ggOpen")){
   try{history.replaceState(history.state,"","?v=mobile20")}catch{}
 }
 if(!window.ggToday){
   if(query.get("league")==="nfl"&&query.has("ggOpen")){
     const target=query.get("ggOpen");
     query.delete("ggOpen");
     try{history.replaceState(null,"","?"+query)}catch{}
     // The dashboard needs its season schedule before choosing a week.
     const openTarget=()=>{
       if(!allGames.length)return;
       ready.disconnect();
       if(target==="waivers")window.gridironGuideOpenWaiversFromNotification();
       else if(target)window.gridironGuideOpenGame(target);
     };
     const ready=new MutationObserver(openTarget);
     ready.observe($("schedule"),{childList:true,subtree:true});
     openTarget();
   }
   return;
 }
 function openNFL(target){
   const url=new URL("./index.html",location.href);
   url.searchParams.set("league","nfl");
   url.searchParams.set("ggOpen",target);
   location.replace(url.href);
   return true;
 }
 window.gridironGuideOpenGame=openNFL;
 window.gridironGuideOpenWaiversFromNotification=()=>openNFL("waivers");
 document.body.classList.add("combined-mode");
 const leagues=[...menu.querySelectorAll("[data-gg-league]")];
 for(const item of leagues)item.classList.remove("active");
 shortcut.classList.add("active");
 trigger.firstElementChild.innerHTML=shortcut.innerHTML;
 trigger.setAttribute("aria-label","Today");
 const picker=document.createElement("button"),days=document.createElement("div");
 picker.type="button";picker.className="selector-trigger";
 picker.setAttribute("aria-controls","todayDays");
 picker.innerHTML='<span></span><span class="selector-grab-handle" aria-hidden="true"></span>';
 const stamp=picker.firstElementChild;
 days.id="todayDays";days.className="results-nav-menu";
 $("previewWeek").after(picker,days);
 function setOpen(open){
   picker.setAttribute("aria-expanded",String(open));
   days.hidden=!open;
 }
 setOpen(false);
 picker.onclick=()=>setOpen(days.hidden);
 document.addEventListener("click",e=>{
   if(!picker.contains(e.target)&&!days.contains(e.target))setOpen(false);
 },true);
 document.addEventListener("keydown",e=>{
   if(e.key==="Escape"&&!days.hidden){setOpen(false);picker.focus()}
 });
 let calendarStart="",selected="";
 function syncDays(){
   const now=new Date(),today=date(now);
   if(calendarStart!==today){
     calendarStart=today;
     setOpen(false);
     days.replaceChildren();
     // Local noon keeps calendar arithmetic independent of daylight saving.
     now.setHours(12,0,0,0);
     // End on Monday so Monday Night Football stays with the weekend.
     const daysUntilMonday=(8-now.getDay())%7;
     for(let n=0;n<=daysUntilMonday;n++,now.setDate(now.getDate()+1)){
       const option=document.createElement("button"),key=date(now);
       option.type="button";option.dataset.day=key;
       option.textContent=now.toLocaleDateString("en-US",{weekday:"short",month:"short",day:"numeric"});
       if(key===today)option.setAttribute("aria-current","date");
       option.onclick=()=>{
         setOpen(false);picker.focus();
         if(date(new Date())!==calendarStart){load();return}
         if(day===key)return;
         selected=key;filter="all";load();resetPageScrollForNavigation();
       };
       days.append(option);
     }
   }
   const active=[...days.children].find(b=>b.dataset.day===selected)||days.firstElementChild;
   selected=active.dataset.day;
   for(const b of days.children){
     b.classList.toggle("active",b===active);
     b.setAttribute("aria-pressed",String(b===active));
   }
   stamp.textContent=active.textContent;
   return selected;
 }
 const feed=$("schedule"),nav=document.createElement("nav");
 nav.className="preview-filters combined-filters";
 nav.setAttribute("aria-label","Today's games");
 document.querySelector(".preview-filters").after(nav);
 let filter="all",day="",generation=0,busy=false;
 const rows=new Map(),contexts=new Map(),failures=new Set();
 const date=ggDiscovery.key;
 const note=document.createElement("p");
 note.className="combined-note";
 note.setAttribute("role","status");
 feed.after(note);
 const buttons={};
 for(const [key,label] of Object.entries({all:"All",live:"Live",favorites:"Favorites",results:"Results"})){
   const btn=document.createElement("button");
   btn.type="button";btn.dataset.todayFilter=key;
   btn.innerHTML=label+" <span></span>";
   btn.onclick=()=>{filter=key;render();resetPageScrollForNavigation()};
   buttons[key]=btn;nav.append(btn);
 }
 function context(id){
   if(!contexts.has(id))contexts.set(id,ggCardContext(id,{
     get games(){return rows.get(id)||[]},
     get radioVisible(){return showRadioBroadcasts},
     broadcastFilter:"all"
   }));
   return contexts.get(id);
 }
 function render(){
   const lists={all:[],live:[],favorites:[],results:[]};
   let favorites=[];
   try{favorites=JSON.parse(localStorage.getItem("gridironGuide.favoriteTeams.v1")||"[]")}catch{}
   for(const [id,games] of rows){
     for(const g of games){
       const item={id,g};
       if(["post","completed","final"].includes(g.status))lists.results.push(item);
       else if(ggDiscovery.remaining(g,id)){
         lists.all.push(item);
         if(["in","live"].includes(g.status))lists.live.push(item);
       }else continue;
       if(favorites.some(t=>t.league===id.toUpperCase()&&(id==="f1"||[g.homeAbbr,g.awayAbbr].includes(t.id))))lists.favorites.push(item);
     }
   }
   for(const [key,btn] of Object.entries(buttons)){
     btn.classList.toggle("active",key===filter);
     btn.setAttribute("aria-pressed",String(key===filter));
     btn.firstElementChild.textContent=lists[key].length;
   }
   const list=lists[filter].sort((a,b)=>Date.parse(a.g.dateTime)-Date.parse(b.g.dateTime)||a.id.localeCompare(b.id));
   const previous=new Map([...feed.children].map(el=>[el.dataset.todayKey,el]));
   let index=0;
   for(const {id,g} of list){
     const key=id+":"+g.id;
     let group=previous.get(key);
     try{
       const html=id==="nfl"?renderGameCard(g):context(id).card(g);
       if(!group){
         group=document.createElement("div");
         group.dataset.todayKey=key;group.dataset.sport=id;
         group.className=id==="nfl"?"combined-nfl":"combined-sport gg-soccer-mode gg-"+id+"-mode";
       }
       if(group.original!==html){
         group.innerHTML=html;group.original=html;
         const expanded=group.querySelector('.gg-leader-toggle[aria-expanded=true]');
         if(expanded)context(id).fillLeaders(expanded.closest(".gg-leaders"));
       }
       if(feed.children[index]!==group)feed.insertBefore(group,feed.children[index]||null);
       previous.delete(key);index++;
     }catch(error){console.error("Today card",id,error);failures.add(id)}
   }
   previous.forEach(el=>el.remove());
   const empty={all:"No upcoming or live events for this day.",live:"No live events right now.",favorites:"No favorite teams playing on this day. Choose teams in Settings.",results:"No completed events yet."};
   note.textContent=busy?(index?"":"Loading games…"):failures.size?"Couldn’t refresh "+[...failures].map(id=>({cfb:"NCAA",epl:"Premier League"}[id]||id.toUpperCase())).join(", ")+".":index?"":empty[filter];
   note.hidden=!note.textContent;
 }
 feed.addEventListener("click",e=>{
   const group=e.target.closest(".combined-sport");
   if(!group)return;
   const media=e.target.closest(".media-expand");
   if(media){ggToggleMedia(media);return}
   const toggle=e.target.closest(".gg-leader-toggle");
   if(!toggle)return;
   const el=toggle.closest(".gg-leaders"),body=el.querySelector(".gg-leader-body");
   const ctx=context(group.dataset.sport),open=body.hidden;
   body.hidden=!open;toggle.setAttribute("aria-expanded",String(open));
   if(open){ctx.leaderOpen.add(el.dataset.leaderId);ctx.fillLeaders(el)}
   else ctx.leaderOpen.delete(el.dataset.leaderId);
 });
 async function schedule(id,d,request){
   if(id==="f1"){
     if(typeof ggF1Fetch==="function")return ggF1Fetch(d);
     return f1WeekendsFor(ggDiscovery.monday(d)).filter(([start])=>start<=d&&Date.parse(d)-Date.parse(start)<=172800000)
       .map(([start,place])=>({dateTime:start+"T12:00:00",date:start,id:"f1:"+start,raceName:place+" Grand Prix",session:"Race weekend",venue:place,status:"calendar",sessions:[]}));
   }
   if(ggEventSport(id))return ggTodayEvents(id,d,request,rows.get(id)||[]);
   if(id==="nfl"){
     const url=GG_LEAGUES.nfl.scoreboard+"?dates="+d.replaceAll("-","");
     const raw=await ggScoreboardRequest(url,request);
     if(!Array.isArray(raw.events))throw Error("Invalid NFL schedule");
     return normalizeEspn(raw,new Set()).filter(g=>date(g.dateTime)===d);
   }
   const games=await ggSoccerFetch(id,d,request);
   if(id==="nba")ggNbaMergeOfficial(games,await ggNbaOfficialGames(request));
   if(id==="nhl")ggNhlMergeOfficial(games,await ggNhlOfficialGames(request));
   return games;
 }
 function nflRows(){
   const games=allGames.filter(g=>date(g.dateTime)===day);
   if(games.length&&!rows.has("nfl"))rows.set("nfl",games);
   render();
 }
 // Keep one week of day-specific results apart from tournament-wide caches.
 function eventSnapshot(id,d,games){
   const key="gridironGuide.today.results.v1."+id;
   try{
     const saved=JSON.parse(localStorage.getItem(key)||"{}");
     if(!games)return Array.isArray(saved[d])?saved[d]:[];
     const finished=games.filter(g=>g.status==="post");
     if(!finished.length)return;
     for(const old of Object.keys(saved))if(old<date(new Date()))delete saved[old];
     saved[d]=finished;
     const data=JSON.stringify(saved);
     if(localStorage.getItem(key)!==data)localStorage.setItem(key,data);
   }catch{}
   return [];
 }
 async function load(fresh=false){
   // A suspended request may still be pending when iOS resumes. Give the
   // new batch its own deduplication map and ignore older generations.
   const request=fresh?createScheduleRequest():ggScheduleRequest;
   const token=++generation,d=syncDays(),ids=leagues.map(b=>b.dataset.ggLeague);
   if(day!==d)rows.clear();
   day=d;busy=true;failures.clear();
   nav.setAttribute("aria-label","Games for "+stamp.textContent);
   for(const id of ids){
     if(id==="mma"||id==="tennis"){
       const saved=eventSnapshot(id,d);
       if(!rows.has(id)&&saved.length)rows.set(id,saved);
       if(id==="tennis")continue;
     }
     const cache=ggDiscovery.cachedRows(id,ggDiscovery.week());
     if(!rows.has(id)&&cache?.length)rows.set(id,cache.filter(g=>date(g.dateTime)===day));
   }
   nflRows();
   // Show the first available sports without waiting for a slow feed.
   let paint=0;
   async function worker(){
     while(ids.length&&token===generation){
       const id=ids.shift();
       try{
         const games=await schedule(id,d,request);
         if(token!==generation)continue;
         if(id==="nfl"){
           const updates=new Map(games.map(g=>[String(g.id),g]));
           allGames=allGames.filter(g=>!updates.has(String(g.id))).concat(games).sort(sortByDate);
           ensureSeasonalStreamingRights();
         }
         if(id==="mma"||id==="tennis")eventSnapshot(id,d,games);
         rows.set(id,games);
         if(!paint)paint=setTimeout(()=>{
           paint=0;
           if(token===generation&&busy)render();
         },150);
       }catch(error){if(token===generation)failures.add(id)}
     }
   }
   await Promise.all(Array.from({length:4},worker));
   clearTimeout(paint);
   if(token===generation){
     busy=false;render();
     hydrateFantasyBlocks(rows.get("nfl")||[]);
   }
 }
 window.addEventListener("gg-today-nfl",nflRows);
 let lastResume=-Infinity;
 function resume(){
   if(document.hidden){lastResume=-Infinity;return}
   const now=performance.now();
   // WebKit can deliver visibility and native activation together.
   if(now-lastResume<1000&&calendarStart===date(new Date()))return;
   lastResume=now;
   load(true);
 }
 window.addEventListener("pageshow",event=>{if(event.persisted)resume()});
 const refresh=()=>{if(!document.hidden&&(calendarStart!==date(new Date())||(!busy&&navigator.onLine!==false)))load()};
 $("refreshBtn").setAttribute("aria-label","Refresh games");
 $("refreshBtn").addEventListener("click",e=>{e.stopImmediatePropagation();
   const button=e.currentTarget;
   if(button.disabled)return;
   button.disabled=true;button.setAttribute("aria-busy","true");
   load(true).finally(()=>{button.disabled=false;button.removeAttribute("aria-busy")})},true);
 document.addEventListener("visibilitychange",resume);
 window.addEventListener("online",resume);
 window.addEventListener("gridironGuideNativeResume",resume);
 new MutationObserver(()=>{if($("settingsOverlay").getAttribute("aria-hidden")==="true")render()})
   .observe($("settingsOverlay"),{attributes:true,attributeFilter:["aria-hidden"]});
 setInterval(refresh,60000);
 load();
})();

// Pull invokes the same action as the toolbar. Never capture normal scrolling,
// multi-touch, open menus, or gestures that start partway down the list.
(()=>{
 const button=document.getElementById("refreshBtn");
 if(!button)return;
 const hint=document.createElement("div");
 hint.id="ggPullHint";
 hint.hidden=true;
 hint.setAttribute("role","status");
 document.body.append(hint);
 const threshold=76;
 let start=null,armed=false;
 function reset(){
   start=null;armed=false;hint.hidden=true;
   document.removeEventListener("touchmove",move);
 }
 function move(e){
   if(!start||e.touches.length!==1||scrollY>1||!e.cancelable)return reset();
   const t=e.touches[0],dy=t.clientY-start.y,dx=Math.abs(t.clientX-start.x);
   if(dy<0||dx>Math.max(7,dy))return reset();
   if(dy<4&&!armed){hint.hidden=true;return}
   e.preventDefault();
   armed=dy>=threshold;
   hint.hidden=false;
   hint.textContent=armed?"Release to refresh":"Pull to refresh";
   hint.style.transform="translate(-50%,"+Math.min(32,dy*.38)+"px)";
 }
 document.addEventListener("touchstart",e=>{
   reset();
   if(e.touches.length!==1||scrollY>1||button.disabled||button.getAttribute("aria-busy")==="true"||
      !e.target.closest("#schedule,main,.app-header,.combined-note")||
      e.target.closest("input,select,textarea,.results-nav-menu,.media-panel,.settings-scroll-body")||
      document.querySelector('#settingsOverlay[aria-hidden="false"],.results-nav-menu:not([hidden]),.media-control.expanded'))return;
   const t=e.touches[0];
   start={x:t.clientX,y:t.clientY};
   hint.style.top=(document.querySelector(".app-header")?.getBoundingClientRect().bottom||60)+"px";
   document.addEventListener("touchmove",move,{passive:false});
 },{passive:true});
 document.addEventListener("touchend",e=>{
   const run=armed&&!e.touches.length&&scrollY<=1;
   reset();
   if(run){if(e.cancelable)e.preventDefault();button.click()}
 },{passive:false});
 document.addEventListener("touchcancel",reset,{passive:true});
 document.addEventListener("visibilitychange",reset);
})();
