// Use the same palette as the team icon. Shared services keep the neutral badge.
function ggRadioTint(station) {
  const {palette,league,abbr,colors} = station;
  if (!palette && (!league || !abbr)) return "";
  const bundled = !palette && window.ggTeamPalette?.(league,abbr);
  const [base,accent] = palette || [0,1].map(i=>colors?.[i] || bundled?.[i]);
  const hex = c => /^#?[0-9a-f]{6}$/i.test(c) ? "#" + c.replace(/^#/,"") : "";
  const primary = hex(base);
  if (!primary) return "";
  return ' style="--radio-primary:'+primary+';--radio-accent:'+(hex(accent)||primary)+'"';
}
(() => {
  let current;
  function close() {
    if (!current) return;
    const {menu, button, control, observer} = current;
    current = null;
    observer.disconnect();
    menu.parentElement.remove();
    control.classList.remove("gg-open");
    button.setAttribute("aria-expanded","false");
    button.removeAttribute("aria-controls");
  }
  function position() {
    if (!current) return;
    const {menu,control} = current;
    const rect = control.getBoundingClientRect();
    if (!rect.width) return close();
    const viewport = window.visualViewport;
    const viewportTop = viewport?.offsetTop || 0;
    const top = Math.max(viewportTop + 10, (document.querySelector(".app-header")?.getBoundingClientRect().bottom || 0) + 4);
    const bottom = Math.min(viewportTop + (viewport?.height || innerHeight) - 10,
      (document.getElementById("ggUtilities")?.getBoundingClientRect().top ?? innerHeight) - 6);
    const gap = 4;
    const left = (viewport?.offsetLeft || 0) + 10;
    const frame = menu.parentElement;
    const available = (viewport?.width || innerWidth)-20;
    const width = Math.min(rect.width,available);
    frame.style.width = width+"px";
    const anchor = control.matches(".watch") ? rect.left : rect.right-width;
    frame.style.left = Math.max(left,Math.min(anchor,left+(viewport?.width || innerWidth)-20-width))+"px";
    // Align to the actual glyph centers for both paired and standalone controls.
    const menuLeft = frame.getBoundingClientRect().left + menu.clientLeft;
    for (const [name, selector] of [["logo", ".media-icon svg"], ["check", ".media-chevron"]]) {
      const icon = control.querySelector(selector)?.getBoundingClientRect();
      if (icon?.width) menu.style.setProperty("--"+name+"-center", (icon.left + icon.width/2 - menuLeft)+"px");
    }
    const below = bottom-rect.bottom-gap;
    const above = rect.top-top-gap;
    const up = below < menu.scrollHeight+2 && above > below;
    frame.toggleAttribute("data-opens-up",up);
    menu.style.maxHeight = Math.max(0,Math.min(bottom-top,up ? above : below))+"px";
    const height = menu.getBoundingClientRect().height;
    const y = up ? rect.top-height-gap : rect.bottom+gap;
    frame.style.top = Math.max(top,Math.min(bottom-height,y))+"px";
  }

  function logoFor(item,name) {
    const logos = window.ggMediaLogos || {};
    const key = name.toLowerCase().replace(/[^a-z0-9]/g,"");
    if (/^(the)?cw(tv|sports)?$/.test(key)) return logos["cwtv.com"];
    const aliases = {
      youtubetv:"tv.youtube",yttv:"tv.youtube",appletv:"tv.apple",mlsseasonpass:"tv.apple",
      westwood:"westwoodonesports",leaguepass:"nba",gamecenter:"nhl",
      iheart:"iheart",prime:"primevideo",tnt:"tntdrama",fox:"foxsports",
      max:"hbomax",radionet:"radio.net",peacock:"peacocktv",disney:"disneyplus",
      paramount:"paramountplus",tennischannel:"tennis"
    };
    const alias = Object.keys(aliases).find(k=>key.startsWith(k));
    if (alias) return logos[aliases[alias]+".com"] || logos[aliases[alias]];
    const domains = Object.keys(logos);
    const domain = domains.find(d=>key.startsWith(d.split(".")[0]) && !d.startsWith("tv."));
    if (domain) return logos[domain];
    const station = item?.querySelector("[data-station-url]")?.dataset.stationUrl;
    const host = station && /^https?:\/\//.test(station) ? new URL(station).hostname : item?.hostname;
    return host && logos[domains.find(d=>host===d || host.endsWith("."+d))];
  }
  // The bundled FOX Sports mark is black on transparent.
  function logoClass(src) {
    return src === window.ggMediaLogos?.["foxsports.com"] ? "gg-fox-mark" : "";
  }
  window.ggWatchLogo = (name,url) => {
    const link = document.createElement("a");
    if (url) link.href = url;
    const src = logoFor(link,name);
    return src ? '<img class="gg-watch-logo '+logoClass(src)+'" alt="" src="'+src+'">' : "";
  };
  window.ggStationLogo = (name,url) => {
    const link = document.createElement("a");
    if (url) link.href = url;
    const src = logoFor(link,name);
    return src ? '<img class="gg-station-logo" alt="" src="'+src+'">' : "";
  };
  function menuItem(item,selected) {
    // Preserve native anchors, provider callbacks and the original station index.
    const row = item.cloneNode(false);
    row.className = "gg-menu-item";
    row.removeAttribute("id");
    const label = document.createElement("span");
    label.textContent = item.querySelector("[data-station-name]")?.dataset.stationName || (item.querySelector(".media-name,.media-network-pill,.gg-network") || item)
      .textContent.replace(/↗|\s*\bdefault\b/gi,"").trim();
    if (label.textContent === "NFL+ · Home & Away Audio") label.textContent = "NFL+ Audio";
    const src = logoFor(item,label.textContent);
    if (src) {
      const mark = new Image();
      mark.alt = "";
      mark.className = logoClass(src);
      mark.src = src;
      row.append(mark);
    }
    row.append(label);
    if (selected) {
      row.setAttribute("aria-current","true");
      row.insertAdjacentHTML("beforeend",'<svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10l5 5 9-11"/></svg>');
    }
    return row;
  }
  window.ggToggleMedia = button => {
    const same = current?.button === button;
    close();
    if (same) return;
    const control = button.closest(".media-control");
    const type = control.classList.contains("watch") ? "watch" : "listen";
    const panel = control.closest(".media-actions").querySelector('.media-panel[data-panel="'+type+'"],.media-panel:not([data-panel])');
    if (!panel) return;
    const menu = document.createElement("div");
    menu.id = "gg-media-menu";
    menu.className = "gg-popup gg-" + type;
    menu.setAttribute("role","group");
    menu.setAttribute("aria-label",button.getAttribute("aria-label"));
    const primary = control.querySelector(".media-launch");
    if (primary) menu.append(menuItem(primary,true));
    for (const item of panel.querySelectorAll(".media-option")) menu.append(menuItem(item,false));
    const observer = new MutationObserver(() => {
      if (!button.isConnected || !panel.isConnected) close();
      else position();
    });
    current = {menu,button,control,observer};
    control.classList.add("gg-open");
    button.setAttribute("aria-expanded","true");
    button.setAttribute("aria-controls",menu.id);
    const frame=document.createElement("div");
    frame.className="gg-media-frame";
    frame.append(menu);
    document.body.append(frame);
    position();
    observer.observe(document.querySelector("#schedule") || control.parentNode,{childList:true,subtree:true});
    if (button.matches(":focus-visible")) menu.querySelector(".gg-menu-item")?.focus({preventScroll:true});
  };
  document.addEventListener("click", e => {
    if (!current || e.target.closest(".media-expand")) return;
    if (current.menu.contains(e.target)) {
      if (e.target.closest(".gg-menu-item")) queueMicrotask(close);
      return;
    }
    close();
    e.preventDefault();
    e.stopPropagation();
  },true);
  document.addEventListener("keydown", e => {
    if (current && e.key === "Escape") {
      const {button} = current;
      close();
      button.focus({preventScroll:true});
    }
  });
  document.addEventListener("scroll", e => {
    if (current && !current.menu.contains(e.target)) close();
  },true);
  window.visualViewport?.addEventListener("resize",position);
  window.visualViewport?.addEventListener("scroll",position);
  window.addEventListener("resize",position);
  window.addEventListener("pagehide",close);
})();
