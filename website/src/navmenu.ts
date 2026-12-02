/** The top bar: a floating pill. On small screens the links fold into a menu that the button opens. */
export function initNavMenu(): void {
  const nav = document.querySelector<HTMLElement>(".nav");
  const toggle = nav?.querySelector<HTMLButtonElement>(".nav-toggle");
  const panel = nav?.querySelector<HTMLElement>(".nav-panel");
  if (!nav || !toggle || !panel) return;

  const small = window.matchMedia("(max-width: 52rem)");
  const setOpen = (open: boolean, focusToggle = false): void => {
    nav.dataset.open = String(open);
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    panel.toggleAttribute("inert", small.matches && !open);
    if (!open && focusToggle) toggle.focus();
  };
  setOpen(false);
  small.addEventListener("change", () => setOpen(false));

  toggle.addEventListener("click", () => setOpen(nav.dataset.open !== "true"));
  panel.addEventListener("click", (event) => {
    if ((event.target as Element).closest("a")) setOpen(false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && nav.dataset.open === "true") setOpen(false, true);
  });
  document.addEventListener("pointerdown", (event) => {
    if (nav.dataset.open === "true" && !nav.contains(event.target as Node)) setOpen(false);
  });
}
