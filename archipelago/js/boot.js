/* Front door. The painted map is the overview. The 3D walk loads when an era
   is entered, or for the reachability audit. */
const refreshBtn = document.getElementById("refresh-btn");
if (refreshBtn) {
  refreshBtn.addEventListener("click", () => {
    location.reload();
  });
}
const q = new URLSearchParams(location.search);
if (q.has("audit") || q.get("view") === "3d") {
  await import("./main.js");
} else {
  await import("./plates.js");
}
