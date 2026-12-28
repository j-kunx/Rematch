/** Clicks the element when its key is pressed. */
export const shortcut = (node, params) => {
  const handler = (e) => {
    if (params.code !== e.code) return;
    // Leaves browser shortcuts like Ctrl+R alone, and keys that are meant for an open dialog.
    if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector("dialog[open]")) return;
    if (!params.default) e.preventDefault();
    node.click();
  };
  window.addEventListener("keydown", handler);
  return {
    update: (next) => (params = next),
    destroy: () => window.removeEventListener("keydown", handler),
  };
};
