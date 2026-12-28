/**
 * True when a key belongs to the page and not to the game: someone writes in
 * the chat, or presses the button reached with the keyboard.
 */
export function isPageKey(event: KeyboardEvent): boolean {
  const { target, key } = event;
  if (!(target instanceof Element)) return false;
  if (target.closest("textarea, select, [contenteditable], input")) return true;
  return (
    (key === " " || key === "Enter") && target.closest("button, a") !== null
  );
}
