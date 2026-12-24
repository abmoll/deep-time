/* Front door. The painted map is the overview. The 3D walk loads only for an era
   without a close-up, for Walk in 3D, or for the reachability audit. */
const q = new URLSearchParams(location.search);
if (q.has("audit") || q.get("view") === "3d") {
  await import("./main.js");
} else {
  await import("./plates.js");
}
