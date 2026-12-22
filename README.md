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
the four voice routes before they are passed on (see Voice below).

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

When the chat opens it opens the conversation with the API at once (which loads the chat
model) and asks `GET /api/voice` once what the API has set up. If speech-to-text is
available it then calls `POST /api/voice/warm` once, so that the speech-to-text engine is
loading while the customer reads the greeting. Any failure of that call, including the
404 of a back end without the route, is ignored and shown nowhere; the first turn is
then slower. The one voice
control is the waveform button "Talk to Izwi" beside the message box, before the send
button (its label and tooltip say so; the header has no voice control), shown only when both
`speech_to_text` and `text_to_speech` are true and the browser has `AudioContext`,
WebAssembly and `getUserMedia`. Otherwise the chat is typing only. There is no
push-to-talk and no read-aloud switch for the text chat: replies are read aloud only in
the voice chat, which reads them by itself. Word error rate is measured on the back end,
not here.

### Talking to Izwi

Pressing "Talk to Izwi" turns the chat into a voice view until the voice chat ends:

- **Typing is off.** The message box, the send button and the suggested questions give
  way to a voice bubble, a closed caption and the line "Typing is off while you talk to
  Izwi", with a button to end the voice chat and type. When it ends, the message box
  comes back with the keyboard in it.
- **The bubble shows what is happening** (`data-testid="voice-bubble"`, `data-state`):
  `listening` (a slow breath), `hearing` (ripples and moving bars while speech is
  detected), `transcribing` and `thinking` (a turning ring), `speaking` (bars moving while
  Izwi's reply plays), and `starting` while the microphone opens. The animation is CSS;
  it is not driven by the sound level. With `prefers-reduced-motion` nothing moves.
- **Closed captions** under the bubble show the customer's words once they have been
  turned into text, then each sentence of the reply as Izwi starts to speak it. They are
  for the eye only (hidden from screen readers, which hear the replies from the chat's
  announcer), and nothing in them is logged or stored. The whole exchange is in the
  conversation above as usual.
- **Listening:** Silero VAD (v5) runs in the browser on the microphone and decides when
  the customer starts and stops speaking. It counts the speech as ended after a pause of
  0.7 seconds (`END_OF_SPEECH_PAUSE_MS` in `src/lib/voice/speech-detector.ts`).
- **Sending:** the utterance (16 kHz mono from the detector) is encoded as WAV, sent to
  `POST /api/chat/sessions/{id}/voice/transcribe`, and the words that come back are sent
  as the customer's message at once, with no step to check them. An utterance longer than
  a second short of the API's limit is not sent; a note asks for shorter parts.
- **Replying:** the reply is cut into sentences with its Markdown marks removed; each goes
  to `POST /api/chat/sessions/{id}/voice/speak` (at most 600 characters, a longer one is
  cut at a clause or between words) and they are played in order, the next fetched while
  one plays. Only the reply is read: not cards, buttons or status lines. If a reply is
  withdrawn and written again, what was queued or playing from the withdrawn text is
  dropped. The back end
  checks a reply before it sends it and sends it whole, so the first sentence is spoken
  only once the whole reply exists, not while the model is still writing it. (The mock
  streams its replies word by word, so in mock mode reading can start sooner.)
- **Barge-in:** if the customer starts speaking while a reply is being read, the reading
  stops at once and the sentences waiting are dropped; what they say is the next message.
  Izwi's own voice must not be taken for the customer's. That rests on the browser's echo
  cancellation and on a stricter detector: while a reply plays it asks for stronger
  evidence of speech (a probability of 0.8 in place of 0.5, and 600 ms of speech in place
  of 300). If Izwi's voice still gets through on loud speakers, it stops the reply and is
  sent as a message. How often that happens has not been measured; headphones avoid it.
- **While Izwi works out a reply**, or while the last utterance is still being turned into
  text, speech is not sent: a note asks the customer to wait. The reply is not lost. If it
  arrives while they are still talking it waits until they stop, and is then read, with a
  note that what they said was not sent. If the chat has started on another message by the
  time the words come back (only "Try again" on a failed turn can do that, since typing is
  off), they are not sent on top of it; a note says so.
- **Ending:** "End voice chat and type" under the bubble, Escape or closing the chat,
  starting a new conversation, or the API answering 503. Each ends the voice view,
  brings typing back and lets the microphone go.
- **When it fails:** a microphone that is refused or missing ends the voice view with a
  message, and typing carries on. Words that could not be turned into text (422, 429,
  500, a timeout) or were not heard give a short note and listening carries on. A reply
  that cannot be spoken (a busy voice service, 429, or a failure) is left unread without
  a message; it is still on the screen. If the API answers that voice is not set up
  (503), a note says so and "Talk to Izwi" goes away until the chat is next opened.
- **Time to first audio:** counted from the moment the detector decides the speech has
  ended, which is 0.7 seconds after the customer stops talking. The 0.7 s pause comes
  before the figure and is not in it, so a figure is always given with it beside it: what
  the customer waits from their last word is the figure plus 0.7 s. For each turn the voice
  view (`data-testid="voice-conversation"`) carries, in whole milliseconds,
  `data-time-to-first-audio-ms` (from the detector's end-of-speech decision to the first
  sentence of the reply starting to play), and its parts `data-transcribe-ms`,
  `data-reply-ms` (sending the text to the whole reply arriving) and
  `data-first-speech-fetch-ms`, with `data-timing-turn` and `data-end-of-speech-pause-ms`
  (the 0.7 s pause, 700). With `localStorage.cg_voice_debug = "1"` each turn's figures are also
  written to the console. No figure has been taken from a
  real microphone.

### Privacy, checks and permissions

- **The audio and the transcript are not stored by the web app.** An utterance is held in
  memory until it has been sent, then dropped; speech is held until it has played. None of
  them is written to `localStorage` or `sessionStorage`. The
  speech comes from the API with `Cache-Control: no-store`, which the rewrite passes on
  unchanged (the app cannot add headers to a forwarded response), and the chat asks for
  the voice status without caching. What the API keeps is its own matter.
- **Waiting:** the rewrite to the back end waits up to 170 seconds for an answer: the
  API's worst case for turning speech into text is about 140 (30 waiting for the
  recording before it, 20 in ffmpeg, 90 in whisper), and the other 30 are for the upload
  and the steps between, so that the API gives up first and says so.
- **Checks before the back end:** `src/proxy.ts` passes on only `GET /api/voice`,
  `POST /api/voice/warm`, and `POST` to `.../voice/transcribe` and `.../voice/speak`, and refuses a recording that
  does not state its length (411) or is over 5 MiB (413). The recording and the speech
  are forwarded as bytes with their content types by the same `/api/*` rewrite as every
  other route; that the back end is on this machine is set by `API_ORIGIN`, not checked
  in code.
- **Microphone permission:** the site's `Permissions-Policy` header turns the microphone
  off everywhere except `/help`, where it is allowed for this site only. A page changed
  in place keeps the header it was first loaded with, so a link into `/help` from another
  page loads it afresh: the 404 page's link is a plain `<a>`, and the admin console's
  opens a new tab.

### Where the detector's files come from

`@ricky0123/vad-web` 0.0.31 (ISC) runs the Silero VAD v5 model (MIT, by Silero) on
`onnxruntime-web` 1.31 (MIT). The model, the audio worklet and the WebAssembly runtime are
served by this app from `/vad/`, so the browser fetches nothing from another site. They
are copied there from `node_modules` by `scripts/copy-vad-assets.mjs`, which `npm install`
runs (`postinstall`), and again before `dev` and `build`; `public/vad/` is not kept in git.
About 17 MB is fetched the first time a voice chat starts, and the library is loaded only
then.

### Tests

A headless browser has no voice for the detector to hear, so the tests in
`e2e/voice-conversation.spec.ts` put a stand-in detector in its place
(`window.__cgSpeechDetector`, read only in a mock build) that reports a start and an end
with a second of generated tone. One test loads the real detector and checks that its
files come from this site and that it lets the microphone go. The tests run only in
Chromium (the Playwright build, with its stand-in microphone); Safari and Firefox have not
been tried. The voice chat has also been tried by hand with a real microphone and the real
back end. It worked, and it also took speech from a television and from the room for the
customer's. How well it hears real speech was not measured. In mock mode
every recording is "heard" as the same sentence and speech is silence; the cookie
`cg_mock_voice` puts the mock into its other states (see `src/lib/mocks/voice.ts`).

## Layout

```
src/app/help                    public page
src/app/admin                   login and the console (route group "(console)" holds the guard)
src/app/api/[...path]/route.ts  mock API, active only with NEXT_PUBLIC_USE_MOCKS=1
src/components/chat             chat widget, state hook, cards, safe Markdown, reply-reading and voice-chat hooks, the voice view
src/components/admin            guard, tables, JSON viewer, turn timeline, chart
src/components/ui               TailAdmin primitives (Base UI)
src/lib/api                     typed client, SSE reader
src/lib/mocks                   invented data, the scripted chat and the stand-in voice routes
src/lib/voice                   sentence cutting and Markdown stripping for speech, WAV encoding, the speech detector, voice messages, limits
src/proxy.ts                    host check, and the checks on voice requests
scripts/copy-vad-assets.mjs     copies the speech detector's files into public/vad
e2e                             Playwright tests
```

The admin guard calls `GET /api/admin/me` and sends the visitor to the login page on a
401. It is for the visitor's benefit only; the API must refuse every admin call
without a valid session cookie.
