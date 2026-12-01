/** The top bar: a floating pill. On small screens the links fold into a menu that the button opens. */
export function initNavMenu() {
    const nav = document.querySelector(".nav");
    const toggle = nav?.querySelector(".nav-toggle");
    const panel = nav?.querySelector(".nav-panel");
    if (!nav || !toggle || !panel)
        return;
    const small = window.matchMedia("(max-width: 52rem)");
    const setOpen = (open, focusToggle = false) => {
        nav.dataset.open = String(open);
        toggle.setAttribute("aria-expanded", String(open));
        toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
        panel.toggleAttribute("inert", small.matches && !open);
        if (!open && focusToggle)
            toggle.focus();
    };
    setOpen(false);
    small.addEventListener("change", () => setOpen(false));
    toggle.addEventListener("click", () => setOpen(nav.dataset.open !== "true"));
    panel.addEventListener("click", (event) => {
        if (event.target.closest("a"))
            setOpen(false);
    });
    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && nav.dataset.open === "true")
            setOpen(false, true);
    });
    document.addEventListener("pointerdown", (event) => {
        if (nav.dataset.open === "true" && !nav.contains(event.target))
            setOpen(false);
    });
}
