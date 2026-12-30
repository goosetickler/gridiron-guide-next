// US channel carriage, not event rights. Only match explicit linear feeds.
// https://support.fubo.tv/hc/en-us/articles/39163236714253
// https://www.sling.com/service/sling-orange and /service/sling-blue
window.ggBundles = (() => {
  const services = {
    fubo: {label:"Fubo", web:"https://www.fubo.tv/welcome/gamefinder"},
    sling: {label:"Sling", web:"https://www.sling.com/sports/schedules"}
  };
  const fubo = new Set(["ESPN","ESPN2","ESPNU","ESPNEWS","FS1","FS2","NFLNETWORK",
    "ACCNETWORK","ACCN","SECNETWORK","SECN","BTN","BIGTENNETWORK","BIG10NETWORK",
    "CBSSPORTSNETWORK","CBSSN","TENNISCHANNEL","ION","FUBOSPORTSNETWORK","NBCSN","NBCSPORTSNETWORK","NBATV","UNIVERSO"]);
  const orange = new Set(["ESPN","ESPN2"]);
  const blue = new Set(["FS1","NFLNETWORK","USA","USANET","USANETWORK","TNT","TBS","TRUTV"]);
  const pref = "gridironGuide.enabledProviders.settings.v5";
  const planKey = "gridironGuide.slingPlan.v1";
  const plan = document.getElementById("slingPlan");
  // Add new services once without resetting existing choices on later visits.
  try {
    const saved = JSON.parse(localStorage.getItem(pref) || "null");
    if (!localStorage.getItem("gridironGuide.bundles.v1")) {
      if (Array.isArray(saved) && saved.length)
        localStorage.setItem(pref,JSON.stringify([...new Set([...saved,...Object.keys(services)])]));
      localStorage.setItem("gridironGuide.bundles.v1","1");
    }
    if (!localStorage.getItem("gridironGuide.appleTV.v1")) {
      const current = JSON.parse(localStorage.getItem(pref) || "null");
      if (Array.isArray(current) && !current.includes("apple"))
        localStorage.setItem(pref,JSON.stringify([...current,"apple"]));
      localStorage.setItem("gridironGuide.appleTV.v1","1");
    }
    if (!localStorage.getItem("gridironGuide.hboMax.v1")) {
      const current = JSON.parse(localStorage.getItem(pref) || "null");
      if (Array.isArray(current) && !current.includes("hbomax"))
        localStorage.setItem(pref,JSON.stringify([...current,"hbomax"]));
      localStorage.setItem("gridironGuide.hboMax.v1","1");
    }
    const value = localStorage.getItem(planKey);
    if (["orange","blue","both"].includes(value)) plan.value = value;
  } catch {}
  plan.addEventListener("change",()=>localStorage.setItem(planKey,plan.value));
  function keys(names) {
    const channels = names.map(n=>String(n).toUpperCase().replace(/\s/g,"")
      .replace(/^FOXSPORTS([12])$/,"FS$1").replace(/^NFL(N|NET)$/,"NFLNETWORK"));
    const result = [];
    if (channels.some(c=>fubo.has(c))) result.push("fubo");
    if (channels.some(c=>(plan.value!=="blue" && orange.has(c)) ||
        (plan.value!=="orange" && blue.has(c)))) result.push("sling");
    return result;
  }
  function appleEnabled() {
    return document.querySelector('[data-provider="apple"]')?.classList.contains("active") ?? true;
  }
  const channels = {
    abc:["ABC","https://abc.com/watch-live"],
    tnt:["TNT","https://www.tntdrama.com/watchtnt"],
    tbs:["TBS","https://www.tbs.com/watchtbs"],
    trutv:["truTV","https://www.trutv.com/watchtrutv"],
    hbomax:["HBO Max","https://www.hbomax.com/"]
  };
  function channel(name){
    const key=String(name||"").toLowerCase().replace(/\s/g,"").replace(/^max$/,"hbomax").replace(/^espnonabc$/,"abc");
    if(!Object.hasOwn(channels,key))return null;
    const [label,url]=channels[key];
    return {label,url,network:label,key};
  }
  function namesFor(game,league){
    const names=[...(game.broadcasts||[])];
    // Official CFP simulcasts. Match both teams and kickoff, never infer rights from TNT alone.
    // https://collegefootballplayoff.com/documents/download/2026/12/7/2027_CFP_Bracket_Horizontal.pdf
    if(league==="cfb"){
      const kickoff=Date.parse(game.dateTime);
      const pair=game.awayAbbr+"-"+game.homeAbbr;
      if((pair==="BOIS-TEX" && kickoff===Date.parse("2026-12-19T20:30Z")) ||
         (pair==="TTU-MIA" && kickoff===Date.parse("2026-12-20T00:30Z")))
        names.push("TNT","TBS","truTV","HBO Max");
    }
    return [...new Set(names)];
  }
  function fallback(names){
    return names.filter(n=>typeof n==="string" && n.trim() && !/^(?:tv )?(?:tbd|tba|unknown|none|n\/a|mymi)$/i.test(n.trim()))
      .map(n=>n.trim()).join(" · ");
  }
  function extend(list, league) {
    list=list.map(p=>{const match=channel(p.label);return match?{...p,...match}:p});
    const max=document.querySelector('[data-provider="hbomax"]');
    if(max&&!max.classList.contains("active"))list=list.filter(p=>p.key!=="hbomax");
    else if(document.getElementById("preferredProvider").value==="hbomax")
      list.sort((a,b)=>Number(b.key==="hbomax")-Number(a.key==="hbomax"));
    const apple = p=>/^(apple tv|mls season pass)/i.test(p.label);
    if (!appleEnabled()) list=list.filter(p=>!apple(p));
    else if (document.getElementById("preferredProvider").value==="apple")
      list=[...list.filter(apple),...list.filter(p=>!apple(p))];
    const matches = keys(list.filter(p=>!p.regional).map(p=>p.raw || p.label));
    // A regional feed is an alternative in its footprint only, never the default.
    const bayArea = !matches.includes("fubo") && list.some(p=>p.regional && p.network==="NBC Sports Bay Area");
    if (bayArea) matches.push("fubo");
    // ESPN event IDs are not Fubo program IDs. Use the US league schedule.
    const premierLeague = league === "epl";
    if (premierLeague && !matches.includes("fubo") &&
        list.some(p=>/^(NBC|NBC Universo|Telemundo)$/i.test(p.label.trim()))) matches.push("fubo");
    // National NBA simulcasts only. Regional NBC Sports channels have separate rights.
    const nbaNBC = league === "nba" && list.some(p=>!p.regional && /^(NBC|NBCSN)$/.test(p.label));
    if (nbaNBC) {
      const usePeacock = document.querySelector('[data-provider="peacock"]')?.classList.contains("active");
      // NBCSN is a cable channel, not the local NBC affiliate returned by nbc.com/live.
      list = list.filter(p=>p.label!=="Peacock").map(p=>p.label==="NBCSN"
        ? {...p,url:"https://www.nbcsports.com/watch/schedule"} : p);
      if (usePeacock) list.unshift({key:"peacock",label:"Peacock",network:"Peacock",
        url:"https://www.peacocktv.com/sports/nba",regional:false,rank:0});
    }
    if (!matches.length) return list;
    const extra = matches.filter(key=>document.querySelector('[data-provider="'+key+'"]')?.classList.contains("active"))
      .map(key=>({key,label:key==="fubo" && bayArea ? "Fubo · Bay Area" : services[key].label,url:premierLeague && key==="fubo" ? "https://www.fubo.tv/welcome/leagues/3605402" : services[key].web}));
    const choice = document.getElementById("preferredProvider").value;
    const preferred = (nbaNBC && list[0]?.key==="peacock") || (bayArea && choice==="fubo") ? "" : choice;
    return [...extra.filter(p=>p.key===preferred),...list,...extra.filter(p=>p.key!==preferred)];
  }
  return {services,keys,extend,appleEnabled,channel,namesFor,fallback,channels};
})();
