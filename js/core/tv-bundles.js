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
  function extend(list) {
    const apple = p=>/^(apple tv|mls season pass)/i.test(p.label);
    if (!appleEnabled()) list=list.filter(p=>!apple(p));
    else if (document.getElementById("preferredProvider").value==="apple")
      list=[...list.filter(apple),...list.filter(p=>!apple(p))];
    const matches = keys(list.filter(p=>!p.regional).map(p=>p.raw || p.label));
    // A regional feed is an alternative in its footprint only, never the default.
    const bayArea = !matches.includes("fubo") && list.some(p=>p.regional && p.network==="NBC Sports Bay Area");
    if (bayArea) matches.push("fubo");
    if (!matches.length) return list;
    const extra = matches.filter(key=>document.querySelector('[data-provider="'+key+'"]')?.classList.contains("active"))
      .map(key=>({key,label:key==="fubo" && bayArea ? "Fubo · Bay Area" : services[key].label,url:services[key].web}));
    const choice = document.getElementById("preferredProvider").value;
    const preferred = bayArea && choice==="fubo" ? "" : choice;
    return [...extra.filter(p=>p.key===preferred),...list,...extra.filter(p=>p.key!==preferred)];
  }
  return {services,keys,extend,appleEnabled};
})();
