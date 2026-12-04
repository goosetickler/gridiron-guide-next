// Collector exports are published on main. Share requests across preload and card views.
const ggHostedFeed = (() => {
  const base = "https://raw.githubusercontent.com/goosetickler/gridiron-guide-next/main/data/";
  const pending = new Map();
  const valid = data => data?.version === 1 && Array.isArray(data.games) &&
    Number.isFinite(Date.parse(data.generatedAt));
  async function load(name) {
    const key = "gg.hosted-feed.v1." + name;
    let cached;
    try { cached = JSON.parse(localStorage.getItem(key)); } catch {}
    const previous = valid(cached?.data) ? cached.data : null;
    if (previous && Date.now() - cached.checked >= 0 && Date.now() - cached.checked < 300000) return previous;
    if (navigator.onLine !== false) {
      try {
        const response = await fetch(base + name + ".json", {cache:"no-cache", signal:AbortSignal.timeout(5000)});
        if (!response.ok) throw Error("Feed HTTP " + response.status);
        const fresh = await response.json();
        if (!valid(fresh)) throw Error("Invalid collector export");
        const data = previous && Date.parse(previous.generatedAt) > Date.parse(fresh.generatedAt) ? previous : fresh;
        try { localStorage.setItem(key, JSON.stringify({checked:Date.now(), data})); } catch {}
        return data;
      } catch {}
    }
    if (previous) return previous;
    // Load the bundled copy as a script so file-based WKWebViews can use it offline.
    return new Promise((resolve,reject) => {
      const script = document.createElement("script");
      script.src = "./data/" + name + ".fallback.js";
      script.onload = () => {
        script.remove();
        const data = ggBundledFeeds[name];
        if (valid(data)) resolve(data); else reject(Error("Invalid bundled feed"));
      };
      script.onerror = () => { script.remove(); reject(Error("Bundled feed unavailable")); };
      document.head.append(script);
    });
  }
  return name => {
    if (!pending.has(name)) pending.set(name, load(name).finally(() => pending.delete(name)));
    return pending.get(name);
  };
})();
const ggBundledFeeds = Object.create(null);
