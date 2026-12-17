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
see the browser's, and this check holds it in the app instead. The same file checks
the three voice routes before they are passed on (see Voice below).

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

## Voice

This is speech-to-text and text-to-speech on the text chat. It is not the voice channel
in the design: no voice activity detection, no barge-in, and no measurement of word error
rate or time to first audio.

When the chat opens it asks `GET /api/voice` once what the API has
set up, and shows only what works: the microphone when `speech_to_text` is true, the
"Read replies aloud" switch when `text_to_speech` is true. A browser with no
`MediaRecorder` or `getUserMedia` gets no microphone button. With neither, the chat is
typing only.

- **Speaking a message:** press the microphone button to start and again to stop; the
  recording also stops by itself two seconds short of the API's longest length, so at
  28 of the 30 seconds. The API refuses a recording over its limit, measured from the
  audio itself, and the margin covers the app's clock, which is checked five times a
  second and only once a second in a background tab. Cancel throws it away. The recording goes to
  `POST /api/chat/sessions/{id}/voice/transcribe` as raw bytes with the recorder's
  own content type, and the words that come back are put in the message box.
- **The transcript is always shown before it is sent.** The customer reads it,
  corrects it and presses send themselves; nothing is sent to the assistant for them.
  If nothing was heard, the chat says so and the box is left as it was.
- **Waiting:** turning a recording into text can take a good many seconds on a busy
  machine. The chat shows the seconds passing, Cancel still works, and the request is
  not timed out by the browser. The rewrite to the back end waits up to 170 seconds
  for an answer: the API's worst case is about 140 (30 waiting for the recording
  before it, 20 in ffmpeg, 90 in whisper), and the other 30 are for the upload and
  the steps between, so that the API gives up first and says so.
- **Reading replies aloud:** off until switched on, and remembered in `localStorage`.
  A reply is cut into sentences as it streams, with its Markdown marks removed; each
  sentence goes to `POST /api/chat/sessions/{id}/voice/speak` (at most 600 characters,
  a longer one is cut at a clause or between words) and they are played in order.
  Only the assistant's reply is read: not cards, buttons or status lines. If a reply
  is withdrawn and written again, what was queued or playing from the withdrawn text
  is dropped. Starting a recording, sending a message, switching it off or closing the
  chat stops the reading at once.
- **When it fails:** a refused microphone, an unreadable or over-long recording, or a
  busy voice service (429) or a failure (500) shows a short message in the chat and typing carries on. If the
  API answers that voice is not set up (503), the microphone and the switch are taken
  away until the chat is next opened, and a recording under way is thrown away with
  them. A reply that cannot be spoken is left unread without a message.
- **The audio and the transcript are not stored by the web app.** A recording is held
  in memory until it has been sent, then dropped; speech is held until it has played;
  the transcript is only ever in the message box. None of them is written to
  `localStorage` or `sessionStorage` (the read-aloud switch is), and the microphone is let go as soon as a
  recording ends, is cancelled, or the chat closes. The speech comes from the API with
  `Cache-Control: no-store`, which the rewrite passes on unchanged (the app cannot add
  headers to a forwarded response), and the chat asks for the voice status without
  caching. What the API keeps is its own matter.
- **Checks before the back end:** `src/proxy.ts` passes on only `GET /api/voice` and
  `POST` to `.../voice/transcribe` and `.../voice/speak`, and refuses a recording
  that does not state its length (411) or is over 5 MiB (413). The recording and the
  speech are forwarded as bytes with their content types by the same `/api/*` rewrite
  as every other route; that the back end is on this machine is set by `API_ORIGIN`,
  not checked in code.
- **Microphone permission:** the site's `Permissions-Policy` header turns the
  microphone off everywhere except `/help`, where it is allowed for this site only. A
  page changed in place keeps the header it was first loaded with, so a link into
  `/help` from another page loads it afresh: the 404 page's link is a plain `<a>`, and
  the admin console's opens a new tab.

Recording was checked in Chromium 160 only (the Playwright build, with the browser's
stand-in microphone), where the format is `audio/webm;codecs=opus`. The code asks the
browser for WebM, then MP4, then Ogg, so Safari should record `audio/mp4` and Firefox
WebM or Ogg, but neither has been run, and no real microphone has been used. In mock
mode every recording is "heard" as the same sentence and speech is silence; the cookie
`cg_mock_voice` puts the mock into its other states (see `src/lib/mocks/voice.ts`).

## Layout

```
src/app/help                    public page
src/app/admin                   login and the console (route group "(console)" holds the guard)
src/app/api/[...path]/route.ts  mock API, active only with NEXT_PUBLIC_USE_MOCKS=1
src/components/chat             chat widget, state hook, cards, safe Markdown, recording and read-aloud hooks
src/components/admin            guard, tables, JSON viewer, turn timeline, chart
src/components/ui               TailAdmin primitives (Base UI)
src/lib/api                     typed client, SSE reader
src/lib/mocks                   invented data, the scripted chat and the stand-in voice routes
src/lib/voice                   sentence cutting and Markdown stripping for speech, limits
src/proxy.ts                    host check, and the checks on voice requests
e2e                             Playwright tests
```

The admin guard calls `GET /api/admin/me` and sends the visitor to the login page on a
401. It is for the visitor's benefit only; the API must refuse every admin call
without a valid session cookie.
