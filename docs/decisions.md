# EarthQuest: product decisions and status

Written to preserve decisions made while building chat, clubs and profiles, so they do not
live only in a chat history. Secrets are never recorded here.

## How players connect (chat contacts)

Players can chat only if they share **an approved club** or **the same adventure access
code** (both need verified emails, and neither may have blocked the other). There are no
friend requests and no player search. Pending club members are not connected yet.

| Connection | Backend | In the app |
|---|---|---|
| Club | Done | **Done** (Club screen, real API) |
| Adventure code | Done (`/api/adventures/*`) | **Done** (Adventure groups screen) |

## Purchases, Game Mentors and adventure codes

This replaces the earlier "adventure groups" and "Game Mentor application" designs, which
were removed.

- **Everything is bought on the website** (Stripe). The app's storefront only redirects
  there: membership ($10), adventures, and free downloads such as the Player Handbook PDF
  (hosted on the website, not by the app).
- **Webhook:** `POST /api/payments/stripe/webhook` verifies Stripe's signature
  (`STRIPE_WEBHOOK_SECRET`) and handles `checkout.session.completed` when paid. The website
  must create each Checkout Session with `client_reference_id` = the buyer's EarthQuest
  user id (fallback: matching the customer email) and `metadata.kind` = `membership` or
  `adventure` (plus `metadata.adventureSlug`, e.g. `eq1`, for adventures).
  Fulfilment is idempotent (one `Purchase` row per session); payments that match no
  account or adventure are saved with `fulfilled: false` for an admin to resolve.
- **Membership** sets the account to member (a Game Mentor stays one).
- **Buying an adventure** gives the buyer a permanent **GM code**. EQ1, EQ2 and EQ3 all
  have `requiresGM`, so the buyer becomes a Game Mentor.
- **Two kinds of code**, both starting with the adventure's number (`1-...`, `2-...`):
  - **GM code** (8 characters, permanent): the Game Mentor shares it with club members. It
    lets them **view** the adventure and mission brief, not play. It can be paused or replaced.
  - **Adventure Code** (6 characters, temporary): created when the Game Mentor starts a
    session and **needed to play**. It stops when the Mentor ends the session, or after 12
    hours. Resuming issues a new code that players enter again; the group and its members
    stay. Finished codes are freed and may be issued again to anyone.
- Both codes work only for the Game Mentor and **approved members of their club**; unknown,
  expired and paused codes all answer "Invalid code". Leaving the club removes the right to play.
- **Not built:** saved game progress (which scenarios a group has reached). The play rule is
  enforced by the app's navigation; the hosted map page itself is not locked per adventure.
- **Map scenarios are switched on by the Game Mentor.** The Game Mentor sees every pin
  (faded when off); players see an empty map until a scenario is switched on, one at a
  time as the group arrives (the switch is on the pin's window and in the flag button's
  list). The server sends a player only the switched-on pins, so hidden scenarios never reach
  their device. Which are on is kept across sessions, so a resumed game keeps its place. Pins
  live in `backend/src/data/scenarioPins.js` (only F, C5 and E1 so far); players' maps check
  for changes every 4 seconds. Each pin icon shows the scenario's own code ("A", "A1").
- **Notifications:** stored per player (`Notification`, kept 60 days) and pushed live over the
  same socket chat uses, then shown as a banner over any screen, a 🔔 badge on the home
  screen, and a list. They cover: a request to join a club (to the GM and moderators), its
  approval or refusal, a scenario switched on or off, and a session ending. Chat messages are
  not stored there: each conversation keeps its own unread count and when each person last
  read it, which gives the unread badges and "Seen". These are in-app only; there are no
  push notifications to a phone that has the app closed (that needs Expo push tokens).
- **Player profiles for the GM:** `GET /api/club/people/:userId` (GM and moderators, only
  for people in or applying to their own club) returns about, game stats and SUBadge scores,
  never the email. Approve or decline sits on that screen.
- **$0 testing:** `TEST_PURCHASES=true` shows $0 purchase buttons in the app
  (`POST /api/payments/test-purchase`). Ignored when `NODE_ENV=production`.
- **Clubs:** a member finds a club by name (`GET /api/club/search?q=`) and asks to join
  (`POST /api/club/join` with `clubId`); the GM approves or declines. A club code still works.
- Chat contacts are still club mates plus adventure co-players, so they are club mates in
  practice.
- Removed: the free `/codes` and `/purchase` routes, adventure groups, and the Game Mentor
  application, review and revoke flow with its code of conduct.
- App: Landing menu > "My adventures" (enter either code; Game Mentors start and end
  sessions and share codes). Club screen has search by name. The
  storefront opens the website (`EXPO_PUBLIC_STORE_URL`, default `https://earthquest.com`).
- **The website** lives in `backend/src/website/` and is served by the backend itself: `/` (about),
  `/storefront`, `/credits`, `/thank-you` (the page Stripe returns to). The storefront signs the
  player in with their EarthQuest account (token kept in `sessionStorage`), then calls
  `/api/payments/checkout`. The list comes from the public `GET /api/store/products`; an item
  shows Buy only when checkout would work for it (membership needs `STRIPE_MEMBERSHIP_PRICE_ID`,
  an adventure needs a price id and must not be coming-soon). The handbook, gamesheets, rulebook
  and screen are listed as "Coming soon" until they have prices and files. No prices are shown on
  the site: Stripe shows the price at checkout. Set the backend's `STORE_URL` and the app's
  `EXPO_PUBLIC_STORE_URL` to the same public address. In the app, the Landing "EarthQuest
  Storefront" button and the menu's "Website" item open it. The credits list is written twice
  (app `CreditsScreen.tsx`, website `credits.html`).
- **Starting a checkout:** `POST /api/payments/checkout` (signed in) with
  `{ kind: "membership" }` or `{ kind: "adventure", adventureSlug }` creates the Stripe
  Checkout Session and returns `{ url }`, with `client_reference_id` and `metadata` set as
  the webhook expects. The website calls it with the buyer's token and redirects to `url`.
  Needs `STRIPE_SECRET_KEY` and `STRIPE_MEMBERSHIP_PRICE_ID`; each adventure's price is
  `Adventure.stripePriceId` (empty = not for sale). Refused for coming-soon adventures and
  for adventures the buyer already owns. Stripe's error text is logged, not sent back.

## Chat

- One-to-one chat only. Live delivery over Socket.IO with a REST fallback; the same chat
  is reachable from the Landing menu (outside the game) and the Map menu (in the game).
- History is kept permanently. Messages are at most 1000 characters.
- The "can these two chat?" rule is re-checked on **every send**, so leaving a club or
  being kicked ends the chat for new messages (history stays readable).
- Not built: unread badges, push notifications, group chat.

## Block and report

- **Block = two-way silence.** Neither person can send or start a chat; both are hidden
  from each other's contacts; history stays readable. The blocked person is never told
  (error messages stay generic).
- **Report** a message by long-pressing it. A report stores the message plus a copy of
  the messages around it (4 before, 2 after). Each person can report a message once;
  reports are rate limited.
- **Admins** (accounts whose verified email is in `ADMIN_EMAILS`) review reports in the
  app ("Review chat reports" in the Landing menu) and mark them resolved.
- Privacy note: reports hold short copies of private chat text. Decide who may read them
  before real users arrive.

## Vanguardian profiles and sharing

- A player has up to **5 Vanguardians** (`Vanguardian` model, `/api/vanguardians`). Fields follow
  the design: name, picture, branch/level, home ecoregion, education, cultures/languages, eleven
  stats (whole numbers 0-99, or empty), academy, alliance, and four long text boxes. The player
  edits everything for now; if the Game Mentor should own Reputation, Resources or the other
  stats later, that is a change to make.
- The **SUBadge** shown on a Vanguardian is the player's own score (one per player, as before).
- **Pictures:** tapping the picture uploads one (Player Profile and each Vanguardian). The app
  crops it square and shrinks it to 512 px; the server accepts only real JPEG/PNG/WebP files and
  stores them under `uploads/avatars/` with random names. Replacing or deleting removes the old
  file. The folder must be on persistent disk when the server is hosted.
- **Sharing is off by default, with a switch per profile:** one for the Player Profile and one for
  each Vanguardian. Approved members of the owner's club (GM and moderators included) can then
  read it, read-only; pending applicants and outsiders get "not found". A shared Player Profile
  shows name, username, picture, about me, language, country, Discord, level and SUBadge, and
  never age, gender, race or email. Club mates open it from Clubs > a person > "Shared profile".
  Staff keep their existing full "Profile" view of members, which is unchanged.

## Usernames and profile

- A username is **required at signup** and can be **changed any time**.
  Rules: 3-20 characters, letters, numbers and underscore; stored lowercase, unique
  without regard to case.
- Accounts created before this change have no username and set one in Profile >
  Account Details.
- The profile screen shows the real account. Still sample data: the Vanguardian page and
  the Achievements chips.

## Clubs

- Only **Game Masters** can create a club, **one club each**; a player belongs to **one
  club at a time**.
- Join by club code; the GM or a moderator approves or declines. A pending player sees
  only the club name, never the roster.
- Roles are decided by your role in your own club: GM, moderator, member. Moderators can
  approve requests and remove or ban ordinary members, but not the GM or other moderators.
  Only the GM appoints moderators, edits club info (name, bio, Discord link), or deletes
  the club. The GM cannot leave; they delete the club.
- Not built: club images, transferring GM ownership, join-request notifications.

## Known gaps (from the code review)

- Admin-uploaded scenario images are stored on local disk and will disappear on hosts
  with ephemeral storage; move to object storage before deploying.
- Verification emails use Gmail SMTP (a daily sending cap); use a transactional email
  provider before real users sign up.
- Any logged-in user can obtain an ArcGIS token for the shared account; scope that
  account tightly or proxy the requests.

## Setup notes (no secrets)

- Backend config lives in `backend/.env` (see `backend/.env.example`); the frontend needs
  `EXPO_PUBLIC_API_URL` in `frontend/earthquest-app/.env`.
- **Database name:** the connection string must name the database
  (`...mongodb.net/earthquest`). Without a name MongoDB silently uses a `test` database.
- **Passwords with special characters** (such as `@`) must be URL-encoded in the
  connection string (`@` becomes `%40`).
- **Email:** `EMAIL_PASS` must be a Gmail **App Password** (16 characters), not the normal
  password, and 2-step verification must be on.
- **ngrok free tunnels change address on every restart.** Update `EXPO_PUBLIC_API_URL`
  and restart Expo with `npx expo start -c` after any change. `MapScreen.tsx` also holds
  the backend URL, which must match `ARCGIS_REFERER`.
- **Expo Go on iPhone supports only the latest SDK**; the project is on SDK 58.
- Run the checks with `cd backend && npm test` and, in the app,
  `npx tsc --noEmit && npx expo-doctor`.
- Admin access is by `ADMIN_EMAILS` (content and chat-report review) and by
  `ADMIN_API_KEY` (promoting members/GMs). Restart the backend after changing `.env`.

## Next steps

1. Website: call `POST /api/payments/checkout` and redirect to the returned `url`; register
   the webhook in Stripe; create the Prices and set `STRIPE_MEMBERSHIP_PRICE_ID` and each
   adventure's `stripePriceId`.
2. Run `npm run seed:adventures` once so existing databases pick up `requiresGM`.
3. Optional: unread badges, push notifications, club images, a blocked-players list.

## Continuing later

Open a terminal in the project folder and run `claude --resume` (or `claude --continue`)
to reopen a previous Claude Code session with its history. Restart the backend and
Expo yourself afterwards.
