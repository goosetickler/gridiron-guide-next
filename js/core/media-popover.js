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
    const top = (viewport?.offsetTop || 0) + 10;
    const bottom = top + (viewport?.height || innerHeight) - 20;
    // The option fill is inset another 1.5px for a total visual gap of 3px.
    const gap = 1.5;
    const below = bottom - rect.bottom - gap;
    const above = rect.top - top - gap;
    const frame=menu.parentElement;
    frame.style.width = rect.width + "px";
    const up = below < menu.scrollHeight && above > below;
    frame.toggleAttribute("data-opens-up",up);
    menu.style.maxHeight = Math.max(0,up ? above : below) + "px";
    frame.style.left = rect.left + "px";
    const height=menu.getBoundingClientRect().height;
    const y=up ? rect.top-height-gap : rect.bottom+gap;
    frame.style.top=y+"px";
    // Align the panel with the card's padding box. Continue its edge into
    // the panel without restarting the gradient at the menu's left edge.
    const card=control.closest(".game-card");
    if(card){
      const bounds=card.getBoundingClientRect();
      const edge=(up ? y+height-8 : y)-bounds.top-card.clientTop;
      frame.style.setProperty("--card-fill",getComputedStyle(card).backgroundImage);
      frame.style.setProperty("--card-size",card.clientWidth+"px "+card.clientHeight+"px");
      frame.style.setProperty("--card-x",(bounds.left+card.clientLeft-rect.left+8)+"px");
      frame.style.setProperty("--card-y",-Math.min(card.clientHeight-8,Math.max(0,edge))+"px");
      frame.style.setProperty("--panel-scale",String((height-2)/8));
    }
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
    for (const item of panel.children) {
      const row = item.cloneNode(true);
      if (row.matches(".media-option")) {
        row.className = "gg-choice";
        if (type === "watch") row.querySelector("small")?.remove();
        const label = document.createElement("span");
        label.className = "gg-choice-label";
        label.append(...row.childNodes);
        row.append(control.querySelector(".media-icon").cloneNode(true),label);
      }
      menu.append(row);
    }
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
    const backdrop=document.createElement("div");
    backdrop.className="gg-media-backdrop";
    frame.append(backdrop,menu);
    document.body.append(frame);
    position();
    observer.observe(document.querySelector("#schedule") || control.parentNode,{childList:true,subtree:true});
    if (button.matches(":focus-visible")) menu.querySelector(".gg-choice")?.focus({preventScroll:true});
  };
  document.addEventListener("click", e => {
    if (!current || e.target.closest(".media-expand")) return;
    if (current.menu.contains(e.target)) {
      if (e.target.closest(".gg-choice")) queueMicrotask(close);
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
  window.addEventListener("resize",position);
  window.addEventListener("pagehide",close);
})();
