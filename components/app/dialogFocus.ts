const controls = [
  "a[href]", "button", "input:not([type=hidden])", "select", "textarea",
  "[tabindex]", "[contenteditable=true]",
].join(",");

export function dialogFocus(dialog: HTMLDivElement | null) {
  if (!dialog) return;
  const opener = document.activeElement;
  const available = () => Array.from(dialog.querySelectorAll<HTMLElement>(controls))
    .filter(el => el.tabIndex >= 0 && !el.matches(":disabled") &&
      !el.closest("[inert]") && el.getClientRects().length > 0 &&
      getComputedStyle(el).visibility !== "hidden");

  const focusFirst = () => (available()[0] ?? dialog).focus();
  function contain(event: FocusEvent) {
    if (event.target instanceof Node && !dialog?.contains(event.target)) focusFirst();
  }
  function cycle(event: KeyboardEvent) {
    if (event.key !== "Tab" || event.defaultPrevented) return;
    const items = available();
    const first = items[0];
    const last = items.at(-1);
    const active = document.activeElement;
    if (!first || active === dialog || active === (event.shiftKey ? first : last)) {
      event.preventDefault();
      (event.shiftKey ? last : first)?.focus();
    }
  }

  dialog.tabIndex = -1;
  focusFirst();
  document.addEventListener("keydown", cycle);
  document.addEventListener("focusin", contain);
  return () => {
    document.removeEventListener("keydown", cycle);
    document.removeEventListener("focusin", contain);
    if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
  };
}
