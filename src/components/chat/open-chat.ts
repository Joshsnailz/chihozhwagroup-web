const EVENT = "cg:open-chat";

/** Opens the chat window from anywhere on the page, optionally sending a first message. */
export function openChat(prompt?: string) {
  window.dispatchEvent(new CustomEvent<string | undefined>(EVENT, { detail: prompt }));
}

export function onOpenChat(handler: (prompt?: string) => void) {
  const listener = (event: Event) =>
    handler((event as CustomEvent<string | undefined>).detail);
  window.addEventListener(EVENT, listener);
  return () => window.removeEventListener(EVENT, listener);
}
