// Names and usage of every design token in tokens.css, for the Design kit page
// and docs. A test checks each name here exists in tokens.css.

export type TokenDoc = { name: string; usage: string };

export const COLOR_GROUPS: { title: string; tokens: TokenDoc[] }[] = [
  {
    title: "Surfaces",
    tokens: [
      { name: "canvas", usage: "Page background behind everything. Warm ivory; near-black in dark." },
      { name: "surface", usage: "Cards, tables, inputs, menus." },
      { name: "surface-sunken", usage: "Hover rows, read-only areas, progress tracks, skeletons." },
      { name: "surface-raised", usage: "Menus, dialogs, toasts: anything floating. Pair with a shadow." },
      { name: "sidebar", usage: "The left navigation: a shade darker than the canvas so it stands apart." },
      { name: "sidebar-hover", usage: "Hover on sidebar items." },
      { name: "border", usage: "1px hairlines between and around surfaces." },
      { name: "border-strong", usage: "Edges of form controls. Meets 3:1." },
    ],
  },
  {
    title: "Text",
    tokens: [
      { name: "ink", usage: "Body text and headings." },
      { name: "ink-muted", usage: "Supporting text, labels, table headers. Passes 4.5:1 everywhere." },
      { name: "ink-disabled", usage: "Disabled controls only." },
    ],
  },
  {
    title: "Brand and accent",
    tokens: [
      { name: "brand", usage: "The one primary button per view, checked switches. Rosé in dark." },
      { name: "brand-hover", usage: "Hover on brand fills." },
      { name: "on-brand", usage: "Text and icons on brand fills." },
      { name: "brand-tint", usage: "Selected nav item, selected rows and tiles." },
      { name: "brand-ink", usage: "Page titles and selected labels." },
      { name: "accent", usage: "Coral marks for navigation: active nav bar, tab underline. Never body text, counts or alerts." },
      { name: "accent-ink", usage: "Links and coral text." },
      { name: "on-accent", usage: "Text on coral." },
      { name: "gold", usage: "Winners and awards." },
      { name: "focus-ring", usage: "Keyboard focus outline on every control." },
    ],
  },
  {
    title: "Pacing status",
    tokens: [
      { name: "critical", usage: "Critical: bars and dots." },
      { name: "critical-ink", usage: "Critical: text." },
      { name: "critical-tint", usage: "Critical: pill background." },
      { name: "over", usage: "Over pace: bars and dots." },
      { name: "over-ink", usage: "Over pace: text." },
      { name: "over-tint", usage: "Over pace: pill background." },
      { name: "under", usage: "Under pace: bars and dots." },
      { name: "under-ink", usage: "Under pace: text." },
      { name: "under-tint", usage: "Under pace: pill background." },
      { name: "on-track", usage: "On track: bars and dots." },
      { name: "on-track-ink", usage: "On track: text." },
      { name: "on-track-tint", usage: "On track: pill background." },
      { name: "critical-strong", usage: "Critical, strong: filled deep red for the few things red by design (budget mismatch)." },
      { name: "on-critical-strong", usage: "Text on critical-strong." },
      { name: "danger", usage: "Destructive buttons (Deactivate, Remove)." },
      { name: "on-danger", usage: "Text on danger buttons." },
    ],
  },
  {
    title: "Series",
    tokens: [1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({
      name: `series-${n}`,
      usage: n === 1 ? "Parts of a whole (budget split), in this order, never cycled. Not a status. Always with a label beside it." : `Series slot ${n}.`,
    })),
  },
];

export const TYPE_SCALE: { name: string; sample: string; usage: string }[] = [
  { name: "text-display", sample: "Sign in to Pacing", usage: "36/44 · 600. Sign-in only." },
  { name: "text-title", sample: "Thursday 10 December", usage: "26/32 · 600. Page title, once per page, in brand-ink." },
  { name: "text-title-2", sample: "Budget split", usage: "20/28 · 600. Dialog titles, major sections." },
  { name: "text-heading", sample: "Channel pacing", usage: "16/24 · 600. Card and table titles." },
  { name: "text-body-lg", sample: "Longer reading text sits at sixteen pixels.", usage: "16/24 · 400. Long reading." },
  { name: "text-body", sample: "Spend so far against each channel's plan.", usage: "14/20 · 400. Default UI text." },
  { name: "text-label", sample: "Monthly budget", usage: "14/20 · 500. Buttons, labels, tabs, nav." },
  { name: "text-small", sample: "From HubSpot. Changes here are logged.", usage: "12/16 · 400. Hints, metadata, table headers." },
  { name: "text-metric", sample: "$11,907", usage: "26/32 · 600, tabular figures. Headline numbers." },
];

export const SPACING = ["space-1", "space-2", "space-3", "space-4", "space-5", "space-6", "space-7", "space-8"];
export const RADII = ["radius-sm", "radius-md", "radius-lg", "radius-pill"];
export const SHADOWS = ["shadow-sm", "shadow-card", "shadow-md", "shadow-lg"];
export const MOTION: TokenDoc[] = [
  { name: "duration-fast", usage: "150ms. Hovers, presses, colour changes." },
  { name: "duration", usage: "250ms. Menus, switches, chevrons, theme change." },
  { name: "duration-slow", usage: "600ms. Content fading in on load." },
  { name: "duration-bar", usage: "900ms. Big progress bars growing in." },
  { name: "ease-out", usage: "Default easing." },
  { name: "ease-spring", usage: "Toasts and switch knobs: a small overshoot." },
];

export const ALL_TOKEN_NAMES = [
  ...COLOR_GROUPS.flatMap((g) => g.tokens.map((t) => t.name)),
  ...TYPE_SCALE.map((t) => t.name),
  ...SPACING,
  ...RADII,
  ...SHADOWS,
  ...MOTION.map((m) => m.name),
];
