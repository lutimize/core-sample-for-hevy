# Core Sample for Hevy

Your Hevy history laid out like a drill core in a core tray.

Every band is one exercise, in the order you logged it. The wider the band, the more working sets. Rows are quarters on one shared scale, so a busy spring is visibly longer than a quiet winter, and an empty stretch of ten days or more gets a spacer block with the number of days on it.

An independent companion for Hevy. Not made, run or endorsed by Hevy.

## What you can do

- **Follow a muscle.** Pick Legs and everything else turns to plain rock. You get its share of your sets, its longest gap and the last four weeks against the usual.
- **Look closely.** Hover, tap or use the arrow keys to cut out one session and see it enlarged. Spirals mark bests you have not beaten yet.
- **See where training changed.** The core is cut into layers wherever the weekly sets or sessions shifted for three weeks or more, with what went up and what went down.
- **Bring an exercise back.** Tick exercises you have not logged for six weeks. The app builds a routine from the exact sets you last logged and saves it to Hevy when you press the button.
- **Save a picture** of the whole tray, drawn in your browser.
- Daylight and ultraviolet views, kg and lb, phone and desktop.

Without a Hevy account it runs on sample data from a made-up lifter, labelled as such.

## Run it

Node 22.18 or newer.

```
npm install
npm run build
npm start          # http://localhost:4173, sample data only
npm test           # calculations and sign-in
npm run e2e        # connected mode against a local stand-in for the Hevy API
npm run shots      # layout checks and screenshots
```

`e2e` and `shots` use an installed Chrome, or the browser in `CHROME_PATH`.

## Connect it to Hevy

1. Create an OAuth app at https://developers.hevy.com/apps with the scopes `read-workout`, `read-exercise` and `modify-routine`, and the redirect URI `https://YOUR-DOMAIN/api/auth/callback`.
2. Set the four variables from `.env.example` on the host: `HEVY_CLIENT_ID`, `HEVY_CLIENT_SECRET`, `SESSION_SECRET`, `APP_ORIGIN`.
3. Deploy. On Vercel, `vercel.json` and `api/` are picked up as they are. Any other Node host can run `npm run build` and `npm start` (set `HOST=0.0.0.0` and `PORT`).

For local use put the variables in `.env` and run `node --env-file=.env server/node.js`.

## How it uses the Hevy API

| Call | Why |
| --- | --- |
| `GET /v1/workouts` | All pages, 10 workouts each, five at a time |
| `GET /v1/exercise_templates` | The primary muscle of each exercise, custom ones included |
| `POST /v1/routines` | One comeback routine, only when the user presses the button |

## Privacy

- Workouts go from Hevy to the browser tab and stay in memory there. The server never sees them and there is no database.
- The server only does the OAuth exchange. The refresh token is kept in an encrypted, HttpOnly cookie in the user's own browser and is never given to page scripts.
- No analytics, no AI service, nothing shared between users.

## How the numbers work

- Working sets are all sets except warm-ups.
- Bests use the Epley estimate, sets of 1 to 10 reps, exercises logged in at least 6 sessions.
- Layers come from optimal partitioning of weekly sets per muscle and sessions per week, on a square root scale so that large muscles do not drown small ones.
- Each exercise counts for its primary muscle only.

## Built with

TypeScript, Vite, canvas, no UI framework. Archivo (SIL Open Font License) and Phosphor icons (MIT). Built with Claude Code.
