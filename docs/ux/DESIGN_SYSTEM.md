# Compass Design System 1.0

Reference methodology: CCC Connect adaptive navigation and PWA foundation, not its visual assets or brand. Preserve Compass semantic palette and mascot.

## Layout contract

- Compact: below 768 CSS px. Single content column, bottom navigation, full-screen conversation, compact page header.
- Tablet: 768 to 1023 CSS px. Bottom navigation, flexible content columns where available width permits, full-screen conversation.
- Wide: 1024 to 1279 CSS px. Default navigation rail, expandable sidebar, side panel or full-screen conversation.
- Expanded: 1280 CSS px and above. Sidebar by default. Preserve manually selected collapsed/expanded preference for the current session.
- Content columns depend on available container space, not device identity. Avoid UA-based layout. A tablet in split view must behave like any other narrow window.
- Safe areas and scrollable content are required. Never overlay a persistent action on readable content.

## Foundations

Use the semantic variables in globals.css. The shared design scale adds spacing (4, 8, 12, 16, 24, 32px), radius (12, 16, 20, pill), typography (body 16px, caption 13px, section 18px, responsive page title), 44px primary touch target, and motion duration (120, 180, 300ms). Compact controls may be smaller on precise-pointer desktop; coarse-pointer controls need space to operate. Avoid using opacity to make primary text look subtle. Color must not be the sole status signal.

## Components

- PageHeader is the standard for feature workspaces. Preserve a meaningful title, concise context and one primary action. Avoid decorative oversized type in functional views.
- CardTitle, Card, Pill, Segmented, Switch, Sheet, and .btn variants are shared. Primary means the main action, tint a secondary action, plain a quiet option. Keep one primary action per task.
- Short forms use fitContent Sheet; longer workflows scroll inside the existing panel. Confirmation stays visible or reachable and restores focus.
- Mobile navigation has four real page destinations: Today, Hub, Mail and More. The four-slot glass capsule follows CCC Connect's material and selected indicator, with Compass routing and theme resolution. Ask is a separate floating action, not a selected tab. More is a routable settings page. Keep bottom clearance and safe areas; do not claim a fixed floating action never overlaps intermediate scroll positions.
- Hub uses compact rows on narrow widths and a grid on larger screens. Selected section remains visible in the scrollable navigation. Preserve explicit section names and the route.
- AI composer keeps picture/tools together, mic and send separate. Do not repeat card data in prose. Never hide approval, sources, failures, or demo boundaries to reduce visual density.
- Prefer disclosure over deleting information. Animation communicates a change of state; respect reduced motion. No persistent wobble.

## Acceptance

Every new page: 320, 390, 768, 1024 and 1440 CSS px; light/dark, keyboard, zoom, orientation, safe area, touch, no accidental horizontal page scrolling. Verify actual task completion, not only geometry. Intentional scroll regions such as the calendar and hub section rail may scroll independently. Test real Safari/iOS/Android separately. Keep the public demo data boundary and deterministic approval rules.

This is the initial shared foundation, not certification that every existing component conforms. Migrate legacy surfaces incrementally.
