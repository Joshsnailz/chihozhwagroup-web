# chihozhwa-web

The web front end for Chihozhwa Group, a fictional UK telecom. It has two parts:

- a public help page with a support chat, and
- an admin console where each conversation can be audited turn by turn.

Every company detail, customer and conversation in it is invented.

Built with Next.js 16 (App Router), React 19 and Tailwind CSS 4, starting from the
free TailAdmin Next.js dashboard (MIT, see `LICENSE`).

## Run it

You need Node 20 or later.

Install:

```
npm install
```

Run with the mock API (no back end needed):

```
NEXT_PUBLIC_USE_MOCKS=1 npm run dev
```

Run against the real API on `http://127.0.0.1:8770`:

```
npm run dev
```

Open http://127.0.0.1:3000 (or http://localhost:3000). `/` redirects to `/help`.

`dev` and `start` listen on 127.0.0.1 only, so the app (and the back end behind its
`/api/*` rewrite) cannot be reached from the network. `src/proxy.ts` answers 421 to
any request whose `Host` is not `127.0.0.1:<port>` or `localhost:<port>`: the rewrite
replaces the `Host` on its way to the back end, so the back end's own host check cannot
see the browser's, and this check holds it in the app instead.

The Outfit font comes from `next/font/google`: it is fetched once at build time and
served from the app itself, so the browser contacts no other host.

Other commands:

| Command | What it does |
|---|---|
| `npm run build` | Production build |
| `npm run start` | Serve the build |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` (strict) |
| `npx playwright install chromium` | One-off: fetch the browser the tests use |
| `npx playwright test` | End-to-end tests against the mocks; starts its own dev server on 127.0.0.1:3107. On failure, traces are in `test-results/` and a report in `playwright-report/` (`npx playwright show-report`) |

## Environment

See `.env.example`.

| Variable | Default | Meaning |
|---|---|---|
| `NEXT_PUBLIC_USE_MOCKS` | unset | `1` serves every `/api/*` route from `src/lib/mocks`. Read at build time. |
| `API_ORIGIN` | `http://127.0.0.1:8770` | Where `/api/*` is sent when mocks are off (a same-origin rewrite, so cookies and SSE work without CORS). Fixed at build time for `build`/`start`; read at start-up for `dev`. |
| `E2E_PORT` | `3107` | Port of the test dev server. |

## Pages

| Path | What it is |
|---|---|
| `/help` | About Chihozhwa Group: mobile, broadband, roaming, devices, help topics. The chat button sits bottom right. |
| `/admin/login` | Admin sign-in. In mock mode: `admin@chihozhwa.test` / `demo-password`. |
| `/admin` | Stat cards, conversations per day, decisions by kind, flags and hand-overs. |
| `/admin/conversations` | Search, filter by flag or decision, paginated. Filters live in the URL. |
| `/admin/conversations/[id]` | The transcript beside an audit of each turn. Each turn shows its decision, flags with explanations, and timings. Each step (model, search, tool, identity, hand-off) expands to show its request and response as JSON. Search steps also list the ranked documents. |
| `/admin/customers` | Test customers, with a drawer showing the details the chat asks for. |

## The chat

The chat opens as a dialog: 400 x 640 on a desktop, full screen on a phone. It traps
focus, and Esc closes it.

- **Starting:** opening the chat calls `POST /api/chat/sessions` and shows the
  greeting. The session id is kept in `sessionStorage`, and a reload restores the
  conversation from `GET /api/chat/sessions/{id}`.
- **Sending:** Enter sends and Shift+Enter adds a new line. A message goes to
  `POST /api/chat/sessions/{id}/messages`, which answers with Server-Sent Events:
  - `status` shows a line such as "Searching our help pages…";
  - `token` streams the reply;
  - `done` carries the final reply, any `pending_confirmations` and `handed_to`.
- **Markdown:** replies are rendered with raw HTML off, no images, and links kept
  only when they point to this site.
- **Changes to the account:** a change needs the customer's yes. It shows as a card
  with Approve and Decline, which calls
  `POST /api/chat/sessions/{id}/confirmations/{cid}`. A hand-over shows its own card.
- **Errors:** a failed turn offers "Try again".
- **Screen readers:** a polite live region announces each whole reply, not each
  token.

## Layout

```
src/app/help                    public page
src/app/admin                   login and the console (route group "(console)" holds the guard)
src/app/api/[...path]/route.ts  mock API, active only with NEXT_PUBLIC_USE_MOCKS=1
src/components/chat             chat widget, state hook, cards, safe Markdown
src/components/admin            guard, tables, JSON viewer, turn timeline, chart
src/components/ui               TailAdmin primitives (Base UI)
src/lib/api                     typed client, SSE reader
src/lib/mocks                   invented data and the scripted chat
e2e                             Playwright tests
```

The admin guard calls `GET /api/admin/me` and sends the visitor to the login page on a
401. It is for the visitor's benefit only; the API must refuse every admin call
without a valid session cookie.
