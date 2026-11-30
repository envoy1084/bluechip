# @bluechip/ui

bluechip's design system for the web app: Tailwind v4 theme, base components (shadcn on Base UI, restyled),
bluechip's product components, the halftone motion engine, illustrations, icons and logos. Private; consumed by
`apps/web`, shown with every state by `apps/uikit`.

The web app is the source of truth for every screen; this package holds the visuals two screens share. Components are
presentational: they take props and callbacks, never fetch data, and take a `state` (`ready`, `loading`, `error`)
where they can be in one. The voice for copy is the kit's Brand, Voice page (`apps/uikit`, `/brand/voice`).

| Import                                    | Contents                                                       |
| ----------------------------------------- | -------------------------------------------------------------- |
| `@bluechip/ui/styles.css`                 | Tailwind entry: theme tokens, base styles, surfaces, fonts     |
| `@bluechip/ui/lib/*`                      | `cn`, formatting, tickers, haptics                             |
| `@bluechip/ui/icons/icon`                 | `<Icon name="agent" />` over Hugeicons                         |
| `@bluechip/ui/components/*`               | Base components (button, dialog, select, …)                    |
| `@bluechip/ui/bluechip/*`                 | Product components (route breakdown, limit notice, plan card…) |
| `@bluechip/ui/layout/*`                   | Page sections and headers                                      |
| `@bluechip/ui/motion/*`                   | `<Halftone>`, number roll, seal, confetti, …                   |
| `@bluechip/ui/illustrations/illustration` | `<Illustration name="garden" variant="pixel" />`               |
| `@bluechip/ui/logos/*`                    | bluechip's logo, companies', USDC, Base and the venues         |
