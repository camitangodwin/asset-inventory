# Asset Inventory: Design System (Master)

Chosen with the ui-ux-pro-max skill (style: Data-Dense Dashboard; palette: Analytics Dashboard;
fonts: "Dashboard Data" pairing). Page-specific overrides go in `pages/`.

## Style
- Flat, data-dense dashboard. No gradients, no heavy shadows. Borders separate surfaces.
- Dense spacing: 8–16px gaps, 12–16px card padding, 36–40px table rows, sticky table headers.
- Dark navy sidebar in both themes, so the app reads as a tool, not a marketing site.
- Motion: 150–200ms color/opacity transitions only. Respect `prefers-reduced-motion`.

## Typography
- Body/UI: **Fira Sans** (400/500/600). Base 14px in dense tables, 16px in forms.
- Data: **Fira Code** for asset tags, serials, hostnames and all KPI numbers (`tabular-nums`).

## Color tokens (light)
| Token | Hex | Use |
|---|---|---|
| primary | #1E40AF | buttons, links, active nav |
| primary-hover | #1E3A8A | |
| accent | #D97706 | warnings (warranty), highlights |
| bg | #F8FAFC | page |
| surface | #FFFFFF | cards |
| surface-2 | #F1F5F9 | table header, hover |
| border | #E2E8F0 | |
| text | #0F172A | |
| muted | #475569 | secondary text (4.5:1 on white) |
| danger | #DC2626 | |
| sidebar | #0B1B3F | nav background |

Dark: bg #020617, surface #0E1223, surface-2 #161B2E, border #263248, text #F1F5F9,
muted #94A3B8, primary #60A5FA, accent #F59E0B, sidebar #050B1F.

## Status colors (kept from the team's Excel chart)
Assigned #1F4E79 · IT Spare #ED7D31 · Loaned #2E7D32 · Vanilla #29A3DF · In Repair #B45309 · Retired #8A8F98.
Never show status by color alone: always pair with the label.

## Rules
- SVG icons only (no emoji). Icon-only buttons need `aria-label`.
- Every clickable element: `cursor-pointer`, visible `focus-visible` ring.
- Text contrast ≥ 4.5:1 in both themes.
- Responsive at 375 / 768 / 1024 / 1440. Tables scroll horizontally inside their card, never the page.
