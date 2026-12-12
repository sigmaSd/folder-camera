// No browser context menu (Reload, Inspect element…) outside text fields, where right-click keeps
// copy/paste (shell/electron/menu.ts).
document.addEventListener("contextmenu", (e) => {
  if (!(e.target as Element).closest?.("input, textarea, [contenteditable]")) e.preventDefault();
});

// A file dropped on the window must not replace the page.
document.addEventListener("dragover", (e) => e.preventDefault());
document.addEventListener("drop", (e) => e.preventDefault());

// macOS draws its window buttons on the left of the top bar (shell/electron/windows.ts): the bar keeps clear.
if (navigator.userAgent.includes("Macintosh")) document.documentElement.classList.add("mac");
