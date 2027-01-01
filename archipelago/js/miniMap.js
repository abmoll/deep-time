/* Top-down island mini map. Not mounted in the island walk; kept for a future Long Walk view. */

export function placeIslandMiniMap(el) {
  if (!el || el.hidden) return;
  const tools = document.querySelector(".hud-tools");
  const topBar = document.querySelector(".top");
  let top = 68;
  if (topBar) top = Math.max(top, topBar.getBoundingClientRect().bottom + 8);
  if (tools) top = Math.max(top, tools.getBoundingClientRect().bottom + 8);
  el.style.top = Math.round(top) + "px";
}

export function drawIslandMiniMap(canvas, opts) {
  if (!canvas || !opts || !opts.era) return;
  const era = opts.era;
  const stops = opts.stops || [];
  const traveler = opts.traveler;
  const selected = opts.selected || null;
  const outline = typeof opts.outline === "function" ? opts.outline(era) : opts.outline || [];
  const ctx = canvas.getContext("2d");
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  const mine = stops.filter((stop) => stop.era === era);
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  const consider = (x, z) => {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minZ = Math.min(minZ, z);
    maxZ = Math.max(maxZ, z);
  };
  for (const p of outline) consider(p.x, p.z);
  for (const stop of mine) consider(stop.position.x - era.cx, stop.position.z - era.cz);
  if (traveler) consider(traveler.x - era.cx, traveler.z - era.cz);
  if (!isFinite(minX)) return;
  const pad = 14;
  const span = Math.max(8, maxX - minX, maxZ - minZ);
  const scale = (Math.min(w, h) - pad * 2) / span;
  const ox = (w - (maxX + minX) * scale) / 2;
  const oz = (h - (maxZ + minZ) * scale) / 2;
  const mapX = (x) => ox + x * scale;
  const mapZ = (z) => oz + z * scale;
  ctx.beginPath();
  outline.forEach((p, i) => {
    const x = mapX(p.x);
    const y = mapZ(p.z);
    if (i) ctx.lineTo(x, y);
    else ctx.moveTo(x, y);
  });
  ctx.closePath();
  ctx.fillStyle = "rgba(255, 255, 255, 0.12)";
  ctx.fill();
  ctx.strokeStyle = era.color || "#d7e4ff";
  ctx.lineWidth = 3;
  ctx.stroke();
  for (const stop of mine) {
    const x = mapX(stop.position.x - era.cx);
    const y = mapZ(stop.position.z - era.cz);
    ctx.beginPath();
    ctx.arc(x, y, stop === selected ? 3.4 : 2.3, 0, Math.PI * 2);
    ctx.fillStyle = stop === selected ? "#fff" : era.color;
    ctx.fill();
  }
  if (traveler) {
    const wx = mapX(traveler.x - era.cx);
    const wz = mapZ(traveler.z - era.cz);
    ctx.beginPath();
    ctx.arc(wx, wz, 4.2, 0, Math.PI * 2);
    ctx.fillStyle = "#7eb6ff";
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = "#fff";
    ctx.stroke();
  }
}
