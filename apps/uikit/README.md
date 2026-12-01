# @bluechip/uikit

The kit of the web app: every `@bluechip/ui` component the screens are built from, in the web app's own frame, by
product surface (brand, foundations, primitives, money, agents, account, showcase), each switched between its states
in place. Never a whole screen: the web app is the source of truth for those.

```sh
pnpm --filter @bluechip/uikit dev          # localhost:4000 (also part of pnpm dev)
```

Pages are listed in `src/kit/registry.ts`; a large page's sections sit in `src/pages/<page>/`. Its examples are marked
as examples. The `/social` page holds the web app's link previews and icons, which `node scripts/bin.ts og` renders into
`apps/web/public/`.
