# @bluechip/web

The web app: the landing, the help center, the legal pages and the app itself, on TanStack Start. It ships as static
files: public pages prerendered with their head, and a single-page shell for everything else, served by Caddy. It calls
the server on its own domain (`VITE_API_URL`) and reads the chain through the server's `/api/rpc`.

```sh
pnpm --filter @bluechip/web dev            # localhost:3000, with the server through Vite's proxy
pnpm dev:preview                           # the app on a mock API in the browser (?preview=typical), no server
pnpm --filter @bluechip/web build          # production's settings from deploy/.env.production (--mode paper for paper)
```

`src/` is feature-first:

- `routes/`: route files only (params, loaders, the screen they render);
- `features/<feature>/`: a feature's `screens/`, `components/`, `hooks/`, `atoms/` and `model/` (pure logic and words);
- shared `components/`, `hooks/`, `atoms/`, `lib/` and `providers/` for what two features use;
- `preview/`: preview mode and the software passkey, loaded only in development.

It builds on `@bluechip/ui`. Development tools: `?preview` (a made-up world with god mode, ⌘.) and `?softPasskey` (a
real P-256 authenticator in the page, for driving the app without Touch ID). Conventions and the libraries each job
uses are in [AGENTS.md](../../AGENTS.md#web-app-layout).
