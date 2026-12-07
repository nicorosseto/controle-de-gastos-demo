export function animateComposer(dialog, button, closing = false) {
  if (!button || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const source = button.getBoundingClientRect();
  const target = dialog.getBoundingClientRect();
  const dx = source.left + source.width / 2 - target.left - target.width / 2;
  const dy = source.top + source.height / 2 - target.top - target.height / 2;
  const small = { transform: `translate(${dx}px, ${dy}px) scale(.12)` };
  const full = { transform: "none" };
  return dialog.animate(closing ? [full, small] : [small, full], {
    duration: 240, easing: "ease-in-out", fill: closing ? "forwards" : "none",
  });
}

export async function retractEntryComposer(originId) {
  const dialog = document.getElementById("entry-composer");
  if (!dialog) return;
  dialog.inert = true;
  const button = document.getElementById(originId);
  await animateComposer(dialog, button, true)?.finished.catch(() => {});
  dialog.close();
}
