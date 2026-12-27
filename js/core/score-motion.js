// Keep the actual score available to refreshes and screen readers during the roll.
(() => {
  if (window.CSS?.registerProperty) {
    CSS.registerProperty({name:"--gg-points",syntax:"<integer>",inherits:false,initialValue:"0"});
    document.documentElement.classList.add("gg-css-counter");
  }
  const active = new WeakMap();
  function roll(el, from, to) {
    if (!el) return;
    const previous = active.get(el);
    if (previous) {
      if (previous.target === String(to)) return;
      previous.finish();
    }
    if (!/^\d+$/.test(from) || !/^\d+$/.test(to) || +to <= +from ||
        document.hidden || !el.closest(".live-game") || el.textContent !== String(to) ||
        matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const rect = el.getBoundingClientRect();
    if (!rect.width || rect.bottom <= 0 || rect.top >= innerHeight) return;
    const finish = () => {
      clearTimeout(timer);
      el.classList.remove("gg-score-rolling");
      el.style.removeProperty("--gg-from");
      el.style.removeProperty("--gg-to");
      active.delete(el);
    };
    const timer = setTimeout(finish, 1250);
    active.set(el, {target:String(to), finish});
    el.style.setProperty("--gg-from", from);
    el.style.setProperty("--gg-to", to);
    el.classList.add("gg-score-rolling");
  }
  // NFL cards in Today are scoped to a single game and only carry side IDs.
  const key = el => el.dataset.ggScoreKey || el.dataset.scoreSide;
  function snapshot(root) {
    return new Map([...root.querySelectorAll(".live-game [data-score-side]")].map(el => [key(el), el.textContent]));
  }
  function replay(root, previous) {
    for (const el of root.querySelectorAll(".live-game [data-score-side]")) {
      if (previous.has(key(el))) roll(el, previous.get(key(el)), el.textContent);
    }
  }
  window.ggScoreMotion = {roll, snapshot, replay};
})();
