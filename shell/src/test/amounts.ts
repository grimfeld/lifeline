/**
 * Amounts on a drawn page (spec #953): every amount of money is set in the
 * amounts' face (`font-amount`, which a theme may name), and never wraps or
 * gets cut. Reads the DOM a component test drew.
 */

/** An amount as the Apps write it, in whatever the runner's locale is: "€1,234.00", "1 234,00 €". */
const AMOUNT = /€\s?[−-]?\d|\d\s?€/u;

/** The text nodes under `root` that hold an amount a person can see. */
function amountNodes(root: Node): Text[] {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const out: Text[] = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const el = n.parentElement;
    if (!el || el.closest(".sr-only, style, script")) continue;
    if (AMOUNT.test(n.textContent ?? "")) out.push(n as Text);
  }
  return out;
}

/** How many amounts `root` shows: a check that finds none proves nothing. */
export const amountCount = (root: Node = document.body): number => amountNodes(root).length;

/** The amounts under `root` drawn outside the amounts' face, or free to wrap or be cut; empty when all is well. */
export function amountsOutsideFace(root: Node = document.body): string[] {
  return amountNodes(root).flatMap((n) => {
    const el = n.parentElement!;
    const wrong = [!el.closest(".font-amount") && "face", !el.closest(".whitespace-nowrap") && "wraps", el.closest(".truncate") && "cut"].filter(Boolean);
    return wrong.length ? [`${n.textContent} (${wrong.join(", ")})`] : [];
  });
}
