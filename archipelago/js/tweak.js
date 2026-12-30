/* Live tweak panel. Loaded only for ?tweak=1. */
const STEPS = { x: 0.1, y: 0.05, z: 0.1, rotationY: 0.05, tiltX: 0.05, targetSize: 0.05 };
const GLOBALS = [
  { key: "sun", label: "Sun", min: 0, max: 5, step: 0.05 },
  { key: "hemi", label: "Hemisphere", min: 0, max: 3, step: 0.05 },
  { key: "ambient", label: "Ambient", min: 0, max: 2, step: 0.05 },
  { key: "fogNear", label: "Fog near", min: 20, max: 800, step: 5 },
  { key: "fogFar", label: "Fog far", min: 80, max: 2400, step: 10 },
  { key: "skyBrightness", label: "Sky brightness", min: 0.2, max: 2.2, step: 0.02 },
  { key: "water", label: "Water level", min: -4, max: 6, step: 0.05 },
];
const ITEM = [
  { key: "x", label: "X", min: -220, max: 220, step: 0.1 },
  { key: "y", label: "Y", min: 6, max: 18, step: 0.05 },
  { key: "z", label: "Z", min: -220, max: 220, step: 0.1 },
  { key: "rotationY", label: "rotationY", min: -Math.PI, max: Math.PI, step: 0.05 },
  { key: "tiltX", label: "tiltX", min: -1.4, max: 1.4, step: 0.05 },
  { key: "targetSize", label: "targetSize", min: 0.4, max: 8, step: 0.05 },
];

function el(tag, attrs, kids) {
  const node = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (k === "className") node.className = v;
      else if (k === "text") node.textContent = v;
      else node.setAttribute(k, v);
    }
  }
  if (kids) kids.forEach((c) => node.appendChild(c));
  return node;
}

function fmt(n) {
  return String(Math.round(n * 1000) / 1000);
}

export function mountTweakPanel() {
  const arch = window.ARCH;
  if (!arch || !arch.world || !arch.world.tweak) return;
  const tw = arch.world.tweak;
  if (document.getElementById("tweak-panel")) return;

  const style = document.createElement("style");
  style.textContent = `
#tweak-panel, #tweak-panel * { -webkit-tap-highlight-color: transparent; }
#tweak-panel button, #tweak-panel input, #tweak-panel select, #tweak-panel textarea {
  -webkit-tap-highlight-color: transparent; outline: none; box-shadow: none;
}
#tweak-panel button:focus, #tweak-panel button:focus-visible,
#tweak-panel input:focus, #tweak-panel select:focus, #tweak-panel textarea:focus {
  outline: none; box-shadow: none;
}
#tweak-panel {
  position: fixed; z-index: 9; top: calc(56px + env(safe-area-inset-top));
  right: calc(10px + env(safe-area-inset-right)); width: min(320px, calc(100vw - 20px));
  max-height: calc(100dvh - 168px); display: flex; flex-direction: column;
  background: rgba(8, 10, 18, 0.92); color: #f6f3ec; border: 1px solid rgba(255,255,255,0.16);
  border-radius: 14px; font: 12px/1.35 system-ui, sans-serif; pointer-events: auto;
}
#tweak-panel[hidden] { display: none; }
#tweak-panel.collapsed { max-height: none; width: auto; }
#tweak-panel.collapsed .tweak-body { display: none; }
#tweak-panel .tweak-head {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  padding: 8px 10px; border-bottom: 1px solid rgba(255,255,255,0.12);
}
#tweak-panel.collapsed .tweak-head { border-bottom: 0; }
#tweak-panel .tweak-body { overflow: auto; padding: 8px 10px 12px; }
#tweak-panel h3 { margin: 10px 0 6px; font: 600 11px/1 system-ui; letter-spacing: 0.08em; color: #b7b6c8; }
#tweak-panel .tweak-expand {
  width: 100%; margin: 10px 0 6px; text-align: left;
  letter-spacing: 0.08em; font: 600 11px/1 system-ui;
}
#tweak-panel .tweak-globals[hidden] { display: none; }
#tweak-panel label.row { display: grid; grid-template-columns: 92px 1fr 58px; gap: 6px; align-items: center; margin: 0 0 6px; }
#tweak-panel input[type="range"] { width: 100%; }
#tweak-panel input[type="number"], #tweak-panel input[type="color"], #tweak-panel select, #tweak-panel textarea {
  width: 100%; background: #121624; color: #f6f3ec; border: 1px solid rgba(255,255,255,0.16); border-radius: 6px; padding: 4px 6px;
}
#tweak-panel .nudge { display: flex; gap: 4px; }
#tweak-panel button {
  border: 1px solid rgba(255,255,255,0.16); background: rgba(255,255,255,0.06); color: #f6f3ec;
  border-radius: 8px; padding: 5px 8px; font: 600 12px system-ui;
}
#tweak-panel .actions { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
#tweak-panel textarea { min-height: 72px; margin-top: 6px; font: 11px/1.35 ui-monospace, monospace; }
@media (max-width: 760px) {
  #tweak-panel {
    top: auto; left: 8px; right: 8px; width: auto;
    bottom: calc(92px + env(safe-area-inset-bottom) + var(--vv-bottom, 0px));
    max-height: 38dvh;
  }
}
`;
  document.head.appendChild(style);

  const panel = el("aside", { id: "tweak-panel", "aria-label": "World tweak panel" });
  const head = el("div", { className: "tweak-head" });
  head.appendChild(el("strong", { text: "Tweaks" }));
  const collapseBtn = el("button", { type: "button", text: "Hide" });
  head.appendChild(collapseBtn);
  const body = el("div", { className: "tweak-body" });
  panel.append(head, body);
  panel.hidden = true;
  document.body.appendChild(panel);

  const tweakBtn = document.getElementById("tweak-btn");
  function setOpen(open) {
    panel.hidden = !open;
    panel.classList.toggle("collapsed", !open);
    if (tweakBtn) tweakBtn.setAttribute("aria-expanded", open ? "true" : "false");
  }
  collapseBtn.addEventListener("click", () => setOpen(false));

  body.appendChild(el("h3", { text: "STATION / EXHIBIT" }));
  const select = el("select", { id: "tweak-station" });
  const groups = new Map();
  for (const st of tw.stations()) {
    if (!groups.has(st.era)) {
      const og = el("optgroup", { label: st.era });
      groups.set(st.era, og);
      select.appendChild(og);
    }
    groups.get(st.era).appendChild(el("option", { value: st.name, text: st.name }));
  }
  body.appendChild(select);

  const itemInputs = {};
  for (const spec of ITEM) {
    const range = el("input", { type: "range", min: spec.min, max: spec.max, step: spec.step });
    const num = el("input", { type: "number", step: spec.step });
    const minus = el("button", { type: "button", text: "−" });
    const plus = el("button", { type: "button", text: "+" });
    const nudge = el("div", { className: "nudge" });
    nudge.append(minus, num, plus);
    const wrap = el("div");
    wrap.append(range, nudge);
    const row = el("label", { className: "row" });
    row.style.gridTemplateColumns = "92px 1fr";
    row.append(el("span", { text: spec.label }), wrap);
    body.appendChild(row);
    itemInputs[spec.key] = { range, num, spec };
    const apply = (v) => {
      const name = select.value;
      const n = Number(v);
      if (!name || !isFinite(n)) return;
      range.value = n;
      num.value = fmt(n);
      tw.setStation(name, { [spec.key]: n });
      tw.highlight(name);
    };
    range.addEventListener("input", () => apply(range.value));
    num.addEventListener("change", () => apply(num.value));
    minus.addEventListener("click", () => apply(Number(num.value) - STEPS[spec.key]));
    plus.addEventListener("click", () => apply(Number(num.value) + STEPS[spec.key]));
  }

  const globalsBar = el("button", { type: "button", className: "tweak-expand", text: "Globals ▸" });
  globalsBar.setAttribute("aria-expanded", "false");
  const globalsBox = el("div", { className: "tweak-globals" });
  globalsBox.hidden = true;
  body.append(globalsBar, globalsBox);
  globalsBar.addEventListener("click", () => {
    const open = globalsBox.hidden;
    globalsBox.hidden = !open;
    globalsBar.setAttribute("aria-expanded", open ? "true" : "false");
    globalsBar.textContent = open ? "Globals ▾" : "Globals ▸";
  });
  const gState = tw.globals();
  const gInputs = {};
  for (const spec of GLOBALS) {
    const range = el("input", { type: "range", min: spec.min, max: spec.max, step: spec.step });
    const num = el("input", { type: "number", min: spec.min, max: spec.max, step: spec.step });
    range.value = gState[spec.key];
    num.value = fmt(gState[spec.key]);
    const row = el("label", { className: "row" });
    row.append(el("span", { text: spec.label }), range, num);
    globalsBox.appendChild(row);
    const apply = (v) => {
      const n = Number(v);
      if (!isFinite(n)) return;
      range.value = n;
      num.value = fmt(n);
      tw.setGlobals({ [spec.key]: n });
    };
    range.addEventListener("input", () => apply(range.value));
    num.addEventListener("change", () => apply(num.value));
    gInputs[spec.key] = { range, num };
  }
  const skyRow = el("label", { className: "row" });
  const skyColor = el("input", { type: "color", value: gState.skyColor || "#ffffff" });
  skyRow.append(el("span", { text: "Sky color" }), skyColor, el("span"));
  globalsBox.appendChild(skyRow);
  skyColor.addEventListener("input", () => tw.setGlobals({ skyColor: skyColor.value }));

  const actions = el("div", { className: "actions" });
  const resetItem = el("button", { type: "button", text: "Reset item" });
  const resetAll = el("button", { type: "button", text: "Reset all" });
  const copyBtn = el("button", { type: "button", text: "Copy values" });
  actions.append(resetItem, resetAll, copyBtn);
  body.appendChild(actions);
  const out = el("textarea", { id: "tweak-json", readonly: "readonly", spellcheck: "false" });
  body.appendChild(out);

  let selected = select.value;
  function fillItem(name) {
    const st = tw.get(name);
    if (!st) return;
    selected = name;
    select.value = name;
    tw.highlight(name);
    for (const spec of ITEM) {
      const ui = itemInputs[spec.key];
      ui.range.min = Math.min(Number(ui.range.min), st[spec.key] - 1);
      ui.range.max = Math.max(Number(ui.range.max), st[spec.key] + 1);
      ui.range.value = st[spec.key];
      ui.num.value = fmt(st[spec.key]);
    }
  }
  function fillGlobals() {
    const g = tw.globals();
    for (const spec of GLOBALS) {
      gInputs[spec.key].range.value = g[spec.key];
      gInputs[spec.key].num.value = fmt(g[spec.key]);
    }
    skyColor.value = g.skyColor || "#ffffff";
  }
  select.addEventListener("change", () => fillItem(select.value));
  resetItem.addEventListener("click", () => {
    tw.resetStation(select.value);
    fillItem(select.value);
  });
  resetAll.addEventListener("click", () => {
    tw.resetAll();
    fillGlobals();
    fillItem(select.value);
    out.value = "";
  });
  copyBtn.addEventListener("click", async () => {
    const json = tw.changedJSON();
    out.value = json;
    out.hidden = false;
    out.scrollIntoView({ block: "nearest" });
    try {
      await navigator.clipboard.writeText(json);
    } catch (err) {
      out.focus();
      out.select();
    }
  });

  fillItem(selected);
  setOpen(false);
  window.__TWEAK__ = {
    open: () => !panel.hidden,
    openPanel() { setOpen(true); },
    toggle() { setOpen(panel.hidden); },
    select(name) {
      if (!name) return;
      fillItem(name);
    },
    onPick(hit) {
      if (!hit || hit.type !== "event" || !hit.stop) return;
      fillItem(hit.stop.event.n);
    },
    json: () => tw.changedJSON(),
  };
}
