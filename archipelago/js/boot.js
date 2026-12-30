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
if (q.has("audit") || q.get("view") === "3d" || q.get("tweak") === "1") {
  await import("./main.js" + assetQuery);
} else {
  await import("./plates.js" + assetQuery);
}
