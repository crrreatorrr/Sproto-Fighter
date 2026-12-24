// Runs in the page: every word on the screen that speaks of what hub SDK 0.17.0 brings (src/hub/nextSdk.ts). With an older SDK
// there must be none. Goes away with that file.
export function newWords() {
  const seen = [...document.querySelectorAll('[id$=sign-in], #items, #account-dialog, #items-dialog')].filter(el => el.getClientRects().length).map(el => '#' + el.id);
  const all = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (all.nextNode()) {
    const el = all.currentNode.parentElement, text = all.currentNode.textContent.trim();
    if (el.getClientRects().length && /sign(ed)? in|sign out|create account|\bitems\b|(on|from) this device|duelist|session (has )?ended/i.test(text)) seen.push(text.slice(0, 80));
  }
  return seen;
}
