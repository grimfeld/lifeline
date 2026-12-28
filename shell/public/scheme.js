// The first paint's light or dark (#850): run before the app loads, from a
// file because the security policy blocks a script written in the page. It
// reads the choice the app remembered for this device's current Workspace
// (shell/src/theme/pageScheme.ts: keep the key, its values and the colours in
// step; the current Workspace's key is packages/core/src/workspaces.ts's) and puts it on the page root and the browser's theme colour. Nothing
// remembered, or storage refused: dark, as index.html says.
(function () {
  try {
    var id = localStorage.getItem("lifeline.workspace.current") || "first";
    var scheme = localStorage.getItem("lifeline:scheme:" + id);
    if (scheme === "device") scheme = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    if (scheme !== "light") return;
    document.documentElement.classList.remove("dark");
    document.documentElement.classList.add("light");
    var colour = document.querySelector('meta[name="theme-color"]');
    if (colour) colour.setAttribute("content", "#ffffff");
  } catch {
    // Dark, as index.html says.
  }
})();
