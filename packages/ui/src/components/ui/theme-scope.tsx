import { createContext, useContext, useMemo, type ComponentProps, type CSSProperties, type ReactElement } from "react";
import { Slot } from "radix-ui";
import { cn } from "../../lib/utils";

/** A theme's token values: kit token names without the leading `--` (`background`, `font-sans`), each a CSS value. */
export type ThemeTokens = Readonly<Record<string, string>>;

/**
 * A theme as the kit takes it: plain data, its tokens for each scheme. The kit
 * never imports Core; Core's `Theme` fits this shape. A theme with no light
 * version is worn dark in the light scheme too (`wornScheme`).
 */
export type ScopeTheme = { readonly id: string; readonly light?: ThemeTokens; readonly dark: ThemeTokens };

export type ThemeScheme = "dark" | "light";

/** The theme an area wears: `theme: null` is Lifeline's own (its tokens come from the CSS alone). */
export type ThemeScopeValue = { readonly theme: ScopeTheme | null; readonly scheme: ThemeScheme };

/** The id an area wearing Lifeline's own theme carries in `data-theme`. */
export const LIFELINE_THEME_ID = "lifeline";

/** The nearest `ThemeScope`, or `null` where there is none: then nothing is re-themed. */
const Scope = createContext<ThemeScopeValue | null>(null);

/**
 * The theme and scheme of the area around this component, or `null` outside any
 * `ThemeScope`. Portalled content (a dialog, a popover, the editor's key bar)
 * reads its opener's here, as it does its container's narrowness.
 */
export function useThemeScope(): ThemeScopeValue | null {
  return useContext(Scope);
}

/** The scheme a theme is worn in: the one asked for, or dark for a theme that has no light version yet. */
function wornScheme(theme: ScopeTheme | null, scheme: ThemeScheme): ThemeScheme {
  return theme && !theme.light ? "dark" : scheme;
}

/** What an element wearing a scope carries: `data-theme`, the scheme's class and the theme's tokens as custom properties. */
function scopeProps({ theme, scheme }: ThemeScopeValue): { "data-theme": string; className: string; style: CSSProperties } {
  const style: Record<string, string> = {};
  if (theme) for (const [name, value] of Object.entries(theme[scheme] ?? {})) style[`--${name}`] = value;
  return { "data-theme": theme?.id ?? LIFELINE_THEME_ID, className: scheme, style: style as CSSProperties };
}

/**
 * An area that wears a theme (ADR 0143): it re-declares the kit's tokens on the
 * element it renders, the light or dark set (the class `light` / `dark`) plus the
 * theme's own values, so everything below takes them. A theme with no light
 * version wears its dark one whatever the scheme asked for. Every overlay opened from
 * inside carries the same theme, though it still opens at the body (ADR 0133):
 * the kit's overlays wrap their portalled content in `ThemeScopeSlot`.
 */
export function ThemeScope({
  theme,
  scheme,
  asChild = false,
  className,
  style,
  children,
  ...props
}: ComponentProps<"div"> & ThemeScopeValue & { asChild?: boolean }) {
  // The worn scheme, so the overlays opened inside (`ThemeScopeSlot`) and `useThemeScope` see it too.
  const worn = wornScheme(theme, scheme);
  const value = useMemo(() => ({ theme, scheme: worn }), [theme, worn]);
  const scope = scopeProps(value);
  const Comp = asChild ? Slot.Root : "div";
  return (
    <Scope.Provider value={value}>
      <Comp data-slot="theme-scope" {...props} data-theme={scope["data-theme"]} className={cn(scope.className, className)} style={{ ...scope.style, ...style }}>
        {children}
      </Comp>
    </Scope.Provider>
  );
}

/**
 * Puts the surrounding scope on its one child, for content portalled out of the
 * area (an overlay's Content, the editor's key bar): `data-theme`, the scheme's
 * class and the theme's tokens, merged with the child's own class and style.
 * Outside any scope it adds nothing. Either way it hands on what its parent gives
 * it, the ref above all: a Radix Portal holds its content through the exit
 * animation by a ref to it, and without one an overlay leaves at once, its focus
 * scope with it.
 */
export function ThemeScopeSlot({ children, ...props }: ComponentProps<typeof Slot.Root> & { children: ReactElement }) {
  const scope = useThemeScope();
  return (
    <Slot.Root {...props} {...(scope ? scopeProps(scope) : {})}>
      {children}
    </Slot.Root>
  );
}
