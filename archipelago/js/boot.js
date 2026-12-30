/* Front door. The painted map is the overview. The 3D walk loads when an era
   is entered, or for the reachability audit. */
const refreshBtn = document.getElementById("refresh-btn");
if (refreshBtn) {
  let refreshing = false;
  const hardRefresh = (event) => {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    if (refreshing) return;
    refreshing = true;
    const url = new URL(window.location.href);
    url.searchParams.set("_r", String(Date.now()));
    window.location.replace(url.toString());
  };
  refreshBtn.addEventListener("click", hardRefresh);
  refreshBtn.addEventListener("pointerup", (event) => {
    if (event.pointerType === "touch" || event.pointerType === "pen") hardRefresh(event);
  });
}
function pinChromeToVisualViewport() {
  const vv = window.visualViewport;
  let gap = 0;
  if (vv) gap = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
  document.documentElement.style.setProperty("--vv-bottom", gap + "px");
}
pinChromeToVisualViewport();
window.addEventListener("resize", pinChromeToVisualViewport);
if (window.visualViewport) {
  window.visualViewport.addEventListener("resize", pinChromeToVisualViewport);
  window.visualViewport.addEventListener("scroll", pinChromeToVisualViewport);
}
const q = new URLSearchParams(location.search);
const assetQuery = q.get("_r") ? ("?_r=" + encodeURIComponent(q.get("_r"))) : "";
if (q.has("audit") || q.get("view") === "3d") {
  await import("./main.js" + assetQuery);
} else {
  await import("./plates.js" + assetQuery);
}
if (q.get("tweak") === "1") {
  const tweakBtn = document.getElementById("tweak-btn");
  if (tweakBtn) {
    tweakBtn.hidden = false;
    tweakBtn.addEventListener("click", async () => {
      if (window.__TWEAK__ && window.__TWEAK__.toggle) {
        window.__TWEAK__.toggle();
        return;
      }
      const plate = document.getElementById("plate");
      if (plate) plate.hidden = true;
      document.body.classList.remove("plate-mode");
      document.body.classList.add("view-3d");
      if (!window.ARCH) {
        await import("./main.js" + assetQuery);
        await window.ARCH.ready;
      } else if (window.ARCH.wake) window.ARCH.wake();
      for (let i = 0; i < 40 && !window.__TWEAK__; i++) await new Promise((resolve) => setTimeout(resolve, 50));
      if (window.__TWEAK__ && window.__TWEAK__.openPanel) window.__TWEAK__.openPanel();
    });
  }
}
