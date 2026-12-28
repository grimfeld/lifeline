// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { ThemeScope, ThemeScopeSlot, useThemeScope, type ScopeTheme } from "./theme-scope";
import { Dialog, DialogContent, DialogTitle } from "./dialog";
import { AlertDialog, AlertDialogContent, AlertDialogTitle } from "./alert-dialog";
import { Sheet, SheetContent, SheetTitle } from "./sheet";
import { Popover, PopoverAnchor, PopoverContent } from "./popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger } from "./dropdown-menu";
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuTrigger } from "./context-menu";
import { Combobox } from "./combobox";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "./tooltip";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const paper: ScopeTheme = {
  id: "paper",
  light: { background: "oklch(0.97 0.02 90)", "font-sans": "Georgia" },
  dark: { background: "oklch(0.2 0.02 90)", "font-sans": "Georgia" },
};
const neon: ScopeTheme = {
  id: "neon",
  light: { background: "white", primary: "magenta" },
  dark: { background: "black", primary: "lime" },
};

beforeEach(() => {
  // A hovering pointer, so tooltips show; nothing else asks.
  window.matchMedia = ((q: string) => ({
    matches: /hover: hover/.test(q),
    media: q,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
  globalThis.ResizeObserver = class {
    observe() {}
    disconnect() {}
    unobserve() {}
  } as unknown as typeof ResizeObserver;
  // Radix Select and menus reach for these; jsdom has none.
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.releasePointerCapture ??= () => {};
  Element.prototype.scrollIntoView ??= () => {};
  globalThis.CSS ??= { escape: (s: string) => s } as unknown as typeof CSS;
});

let root: Root | null = null;
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
});

function render(node: ReactNode): HTMLElement {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(node));
  return host;
}

const slot = (name: string) => document.querySelector<HTMLElement>(`[data-slot=${name}]`)!;

/** What a themed element carries: its theme, its scheme class and the tokens it re-declares. */
function wears(el: HTMLElement) {
  return {
    theme: el.getAttribute("data-theme"),
    dark: el.classList.contains("dark"),
    light: el.classList.contains("light"),
    background: el.style.getPropertyValue("--background"),
  };
}

describe("ThemeScope", () => {
  it("re-declares the theme's tokens for its scheme on the element it renders", () => {
    const host = render(
      <ThemeScope theme={paper} scheme="light" className="flex" data-testid="area">
        <span>inside</span>
      </ThemeScope>,
    );
    const area = host.querySelector<HTMLElement>("[data-testid=area]")!;
    expect(wears(area)).toEqual({ theme: "paper", dark: false, light: true, background: "oklch(0.97 0.02 90)" });
    expect(area.style.getPropertyValue("--font-sans")).toBe("Georgia");
    expect(area.className).toContain("flex");
    expect(area.textContent).toBe("inside");
  });

  it("takes the dark tokens in the dark scheme", () => {
    const host = render(<ThemeScope theme={paper} scheme="dark" data-testid="area" />);
    expect(wears(host.querySelector<HTMLElement>("[data-testid=area]")!)).toEqual({
      theme: "paper",
      dark: true,
      light: false,
      background: "oklch(0.2 0.02 90)",
    });
  });

  it("wears a theme with no light version dark in the light scheme too, dark: variants and overlays included", () => {
    const night: ScopeTheme = { id: "night", dark: { background: "#121316" } };
    const host = render(
      <ThemeScope theme={night} scheme="light" data-testid="area">
        <Dialog open>
          <DialogContent aria-describedby={undefined}>
            <DialogTitle>Inside</DialogTitle>
          </DialogContent>
        </Dialog>
      </ThemeScope>,
    );
    const dark = { theme: "night", dark: true, light: false, background: "#121316" };
    expect(wears(host.querySelector<HTMLElement>("[data-testid=area]")!)).toEqual(dark);
    expect(wears(slot("dialog-content"))).toEqual(dark);
  });

  it("with no theme is Lifeline's: the scheme class and no tokens of its own", () => {
    const host = render(<ThemeScope theme={null} scheme="light" data-testid="area" />);
    const area = host.querySelector<HTMLElement>("[data-testid=area]")!;
    expect(wears(area)).toEqual({ theme: "lifeline", dark: false, light: true, background: "" });
  });

  it("leaves everything outside it alone", () => {
    const host = render(
      <div data-testid="outside">
        <ThemeScope theme={paper} scheme="dark" />
      </div>,
    );
    const outside = host.querySelector<HTMLElement>("[data-testid=outside]")!;
    expect(wears(outside)).toEqual({ theme: null, dark: false, light: false, background: "" });
  });

  it("hands its theme and scheme to useThemeScope below it, and nothing outside", () => {
    function Probe({ id }: { id: string }) {
      const scope = useThemeScope();
      return <span data-testid={id}>{scope ? `${scope.theme?.id ?? "lifeline"}/${scope.scheme}` : "none"}</span>;
    }
    const host = render(
      <>
        <Probe id="out" />
        <ThemeScope theme={neon} scheme="light">
          <Probe id="in" />
        </ThemeScope>
      </>,
    );
    expect(host.querySelector("[data-testid=out]")!.textContent).toBe("none");
    expect(host.querySelector("[data-testid=in]")!.textContent).toBe("neon/light");
  });

  it("asChild puts the scope on its child instead of a div of its own", () => {
    const host = render(
      <ThemeScope asChild theme={paper} scheme="dark">
        <section data-testid="area" />
      </ThemeScope>,
    );
    const area = host.querySelector<HTMLElement>("[data-testid=area]")!;
    expect(area.parentElement).toBe(host);
    expect(wears(area).theme).toBe("paper");
  });
});

describe("ThemeScopeSlot", () => {
  it("is its child unchanged outside any scope", () => {
    const host = render(
      <ThemeScopeSlot>
        <span data-testid="x" className="a" />
      </ThemeScopeSlot>,
    );
    const x = host.querySelector<HTMLElement>("[data-testid=x]")!;
    expect(x.outerHTML).toBe('<span data-testid="x" class="a"></span>');
  });

  it("puts the scope on its child inside one, keeping the child's class and style", () => {
    const host = render(
      <ThemeScope theme={paper} scheme="light">
        <ThemeScopeSlot>
          <span data-testid="x" className="a" style={{ color: "red" }} />
        </ThemeScopeSlot>
      </ThemeScope>,
    );
    const x = host.querySelector<HTMLElement>("[data-testid=x]")!;
    expect(wears(x)).toEqual({ theme: "paper", dark: false, light: true, background: "oklch(0.97 0.02 90)" });
    expect(x.classList.contains("a")).toBe(true);
    expect(x.style.color).toBe("red");
  });
});

/**
 * An overlay's Portal (Radix Presence) holds its content until the exit animation
 * ends, through a ref to the element; the slot must hand that ref on, or the
 * overlay leaves at once and its focus scope with it (a dialog opened as a
 * popover closes then loses its focus).
 */
describe("a closing overlay, through ThemeScopeSlot", () => {
  const animated = ["popover-content", "dialog-content", "dialog-overlay"];
  let real: typeof window.getComputedStyle;
  beforeEach(() => {
    real = window.getComputedStyle;
    // jsdom runs no CSS animations: an animated slot reports one while it is closed.
    window.getComputedStyle = ((el: Element, pseudo?: string | null) => {
      const slotName = el.getAttribute("data-slot");
      if (!slotName || !animated.includes(slotName)) return real(el, pseudo);
      return {
        get animationName() {
          return el.getAttribute("data-state") === "closed" ? "exit" : "none";
        },
        display: "block",
      } as unknown as CSSStyleDeclaration;
    }) as typeof window.getComputedStyle;
  });
  afterEach(() => {
    window.getComputedStyle = real;
  });

  const cases: { kind: string; slots: string[]; overlay: (open: boolean) => ReactNode }[] = [
    {
      kind: "popover",
      slots: ["popover-content"],
      overlay: (open) => (
        <Popover open={open}>
          <PopoverAnchor />
          <PopoverContent>Body</PopoverContent>
        </Popover>
      ),
    },
    {
      kind: "dialog",
      slots: ["dialog-content", "dialog-overlay"],
      overlay: (open) => (
        <Dialog open={open}>
          <DialogContent aria-describedby={undefined}>
            <DialogTitle>Title</DialogTitle>
          </DialogContent>
        </Dialog>
      ),
    },
  ];

  describe.each(cases)("$kind", ({ slots, overlay }) => {
    it.each([
      ["outside any scope", (n: ReactNode) => n],
      ["in a themed area", (n: ReactNode) => <ThemeScope theme={paper} scheme="light">{n}</ThemeScope>],
    ])("%s, stays until its exit animation ends", (_where, wrap) => {
      render(wrap(overlay(true)));
      act(() => root!.render(wrap(overlay(false))));
      for (const name of slots) expect(slot(name), `${name} plays its exit`).toBeTruthy();
      for (const name of slots) {
        const el = slot(name);
        act(() => {
          el.dispatchEvent(Object.assign(new Event("animationend"), { animationName: "exit" }));
        });
      }
      for (const name of slots) expect(document.querySelector(`[data-slot=${name}]`), `${name} has gone`).toBeNull();
    });
  });
});

/** Each overlay kind, opened; `slot` names the element that must carry the theme. */
const overlays: { kind: string; slots: string[]; open: () => ReactNode; afterRender?: () => void }[] = [
  {
    kind: "dialog",
    slots: ["dialog-content", "dialog-overlay"],
    open: () => (
      <Dialog open>
        <DialogContent aria-describedby={undefined}>
          <DialogTitle>Rename</DialogTitle>
        </DialogContent>
      </Dialog>
    ),
  },
  {
    kind: "alert dialog",
    slots: ["alert-dialog-content", "alert-dialog-overlay"],
    open: () => (
      <AlertDialog open>
        <AlertDialogContent aria-describedby={undefined}>
          <AlertDialogTitle>Delete?</AlertDialogTitle>
        </AlertDialogContent>
      </AlertDialog>
    ),
  },
  {
    kind: "Sheet",
    slots: ["sheet-content", "sheet-overlay"],
    open: () => (
      <Sheet open>
        <SheetContent aria-describedby={undefined}>
          <SheetTitle>Menu</SheetTitle>
        </SheetContent>
      </Sheet>
    ),
  },
  {
    kind: "popover",
    slots: ["popover-content"],
    open: () => (
      <Popover open>
        <PopoverAnchor />
        <PopoverContent>Panel</PopoverContent>
      </Popover>
    ),
  },
  {
    kind: "select",
    slots: ["select-content"],
    open: () => (
      <Select open value="a">
        <SelectTrigger>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="a">A</SelectItem>
        </SelectContent>
      </Select>
    ),
  },
  {
    kind: "dropdown menu and its sub-menu",
    slots: ["dropdown-menu-content", "dropdown-menu-sub-content"],
    open: () => (
      <DropdownMenu open modal={false}>
        <DropdownMenuTrigger>Open</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem>One</DropdownMenuItem>
          <DropdownMenuSub open>
            <DropdownMenuSubTrigger>More</DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              <DropdownMenuItem>Two</DropdownMenuItem>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        </DropdownMenuContent>
      </DropdownMenu>
    ),
  },
  {
    kind: "context menu",
    slots: ["context-menu-content"],
    open: () => (
      <ContextMenu modal={false}>
        <ContextMenuTrigger data-testid="ctx">Right-click</ContextMenuTrigger>
        <ContextMenuContent>
          <ContextMenuItem>One</ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
    ),
    afterRender: () => {
      const trigger = document.querySelector("[data-testid=ctx]")!;
      act(() => {
        trigger.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 10, clientY: 10 }));
      });
    },
  },
  {
    kind: "combobox",
    slots: ["combobox-content"],
    open: () => (
      <Combobox aria-label="Person" value={null} onValueChange={() => {}} query="An" options={[{ value: "ann", label: "Ann" }]} autoFocus />
    ),
  },
  {
    kind: "tooltip",
    slots: ["tooltip-content"],
    open: () => (
      <TooltipProvider>
        <Tooltip open>
          <TooltipTrigger>i</TooltipTrigger>
          <TooltipContent>Info</TooltipContent>
        </Tooltip>
      </TooltipProvider>
    ),
  },
];

describe.each(overlays)("$kind", ({ slots, open, afterRender }) => {
  it("opened from a themed area, carries its theme at the body", () => {
    const host = render(
      <ThemeScope theme={paper} scheme="light">
        {open()}
      </ThemeScope>,
    );
    afterRender?.();
    for (const name of slots) {
      const el = slot(name);
      expect(el, name).toBeTruthy();
      expect(host.contains(el), `${name} opens at the body`).toBe(false);
      expect(wears(el), name).toEqual({ theme: "paper", dark: false, light: true, background: "oklch(0.97 0.02 90)" });
    }
  });

  it("opened outside any scope, is as today", () => {
    render(open());
    afterRender?.();
    for (const name of slots) {
      const el = slot(name);
      expect(el, name).toBeTruthy();
      expect(wears(el), name).toEqual({ theme: null, dark: false, light: false, background: "" });
    }
  });
});

describe("two themed areas at once", () => {
  it("each keeps its own theme, and so does what each opens", () => {
    const host = render(
      <>
        <ThemeScope theme={paper} scheme="light" data-testid="a">
          <Popover open>
            <PopoverAnchor />
            <PopoverContent data-testid="pa">A</PopoverContent>
          </Popover>
        </ThemeScope>
        <ThemeScope theme={neon} scheme="dark" data-testid="b">
          <Popover open>
            <PopoverAnchor />
            <PopoverContent data-testid="pb">B</PopoverContent>
          </Popover>
        </ThemeScope>
      </>,
    );
    const get = (id: string) => document.querySelector<HTMLElement>(`[data-testid=${id}]`)!;
    expect(wears(get("a"))).toEqual({ theme: "paper", dark: false, light: true, background: "oklch(0.97 0.02 90)" });
    expect(wears(get("b"))).toEqual({ theme: "neon", dark: true, light: false, background: "black" });
    expect(wears(get("pa"))).toEqual({ theme: "paper", dark: false, light: true, background: "oklch(0.97 0.02 90)" });
    expect(wears(get("pb"))).toEqual({ theme: "neon", dark: true, light: false, background: "black" });
    expect(get("pb").style.getPropertyValue("--primary")).toBe("lime");
    expect(host.contains(get("pa"))).toBe(false);
  });

  it("a nested area wears its own theme, and what it opens too", () => {
    render(
      <ThemeScope theme={paper} scheme="light">
        <ThemeScope theme={neon} scheme="dark">
          <Popover open>
            <PopoverAnchor />
            <PopoverContent data-testid="p">B</PopoverContent>
          </Popover>
        </ThemeScope>
      </ThemeScope>,
    );
    expect(wears(document.querySelector<HTMLElement>("[data-testid=p]")!).theme).toBe("neon");
  });
});
