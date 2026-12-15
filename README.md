# Trip splitter

A small app for splitting trip expenses with friends. Everyone signs in with their own account (email and password). Keep as many trips as you like: the home page lists them, and each trip has its own people, expenses, currency and link (`/#/trip/<id>`). Add a person to a trip with their email, and the trip shows up in their list when they sign in with that email, whether they already have an account or create one later. One Node.js service serves the page and a JSON API, and stores everything in MongoDB. The code follows an MVC layout: Mongoose models, Express controllers and routes, and a single-page view.

If your database still has data from the single-trip version of the app, the app moves it into a trip of its own the first time it connects, and logs `Moved the existing trip … into the trips list.`

**Upgrading from the version without accounts:** trips made before accounts existed have no owner. The first account created takes them over (the server logs `The first account (…) now owns the N trip(s) …`), so create your own account first, then add your friends' emails to the people on each trip.

## Run it on your machine

You need Node.js 20.19 or newer and a MongoDB server. The quickest local MongoDB is Docker:

```bash
docker run -d --name trip-mongo -p 27017:27017 mongo:8
```

Then:

```bash
npm install
npm start            # http://localhost:3000
```

Without `MONGODB_URI` the app connects to `mongodb://127.0.0.1:27017/trip_splitter`. You can also point it at a free MongoDB Atlas cluster, as described below. For local runs you can put settings in a `.env` file in the project folder (it is git-ignored):

```bash
MONGODB_URI=mongodb+srv://user:password@cluster0.xxxxx.mongodb.net/
```

## Deploy on Vercel (+ MongoDB Atlas)

Vercel runs `app.js` as a single function and serves `public/` from its CDN. No `vercel.json` is needed.

1. In [MongoDB Atlas](https://www.mongodb.com/atlas), under **Network Access**, allow `0.0.0.0/0`, because Vercel's outgoing IP addresses change. Copy the connection string, which looks like `mongodb+srv://user:password@cluster0.xxxxx.mongodb.net/`.
2. Push this folder to a GitHub repository and import it at [vercel.com/new](https://vercel.com/new). Vercel detects Express; leave the build settings as they are.
3. Under **Environment Variables**, add `MONGODB_URI` (the connection string).
4. Deploy and open the URL. The first request after a quiet spell takes a moment while it connects to MongoDB; after that the connection is reused.

Or deploy from the terminal with the Vercel CLI:

```bash
npm i -g vercel
vercel link                   # create or pick the Vercel project
vercel env add MONGODB_URI    # paste the Atlas connection string, choose Production
vercel --prod                 # deploy
```

The CLI uploads everything except what `.vercelignore` lists (it does not read `.gitignore`), so `.vercelignore` keeps your `.env` out of the upload. If you change an environment variable later, redeploy for it to take effect.

## Deploy on Render or another Node host

1. Create the Atlas cluster as in step 1 above.
2. On Render, create a **Web Service** from the repository:
   - Build command: `npm install`
   - Start command: `npm start`
   - Environment variable `MONGODB_URI`: the connection string
3. Open the service URL and share it with your friends.

Railway, Fly.io, a VPS or any host that runs Node 20.19+ works the same way: install, set `MONGODB_URI`, run `npm start`. The app listens on `PORT` if the host sets it.

## Android app

`mobile/` is a [Capacitor](https://capacitorjs.com) shell that opens the live site (`server.url` in `mobile/capacitor.config.json`), so app users always get the latest deploy. The launcher icon is a vector in `mobile/android/app/src/main/res/drawable/`.

Needs a JDK and the Android SDK (`ANDROID_HOME`). Then:

```
cd mobile
npm install
npm run apk
```

The APK lands in `mobile/android/app/build/outputs/apk/debug/app-debug.apk`. It is debug-signed, which is fine for installing on your own phones.

To share the app, build a signed release instead with `npm run apk:release`, which writes `mobile/android/app/build/outputs/apk/release/app-release.apk`. Signing reads `mobile/android/keystore.properties`, a git-ignored file that names the keystore and its passwords. Without that file, the release APK comes out unsigned and won't install. Back up the keystore and that file: every update must be signed with the same key, or it won't install over the old app.

## Configuration

| Variable | Purpose |
| --- | --- |
| `MONGODB_URI` | MongoDB connection string. Defaults to `mongodb://127.0.0.1:27017/trip_splitter`. If the string has no database name (Atlas strings usually don't), the app uses `trip_splitter`. |
| `PORT` | Port to listen on. Defaults to 3000. |

## Project layout

```
server.js                 entry for npm start: prepares the database, starts the server
app.js                    Express app: middleware, routes, static page, errors (Vercel's entry)
config/
  index.js                settings read from environment variables
  db.js                   Mongoose connection
models/                   M: schemas, validation and queries
  User.js                 accounts: name, email, password hash
  Session.js              sign-in sessions (hashed tokens, expire after 30 days)
  Trip.js                 a trip's name, currency and owner, and who can see it
  Member.js               people on a trip, with an optional email
  Expense.js              expenses and settlements
  plugins/tripScoped.js   adds tripId to members and expenses, keeps ids inside their trip
controllers/              C: one file per resource
  authController.js       sign up, sign in, sign out, who is signed in
  tripController.js       list, open, create/rename and delete trips
  memberController.js     add, edit and remove people
  expenseController.js    add, edit and delete expenses
routes/api.js             maps /api URLs to controllers
middleware/
  requireUser.js          401 unless someone is signed in
  ensureDb.js             waits for the database before API requests
  loadTrip.js             404 for trips that don't exist or aren't shared with you
  errorHandler.js         turns unexpected errors into a 500 response
utils/
  setup.js                connects to MongoDB once per process and runs the migration
  migrate.js              moves single-trip data into a trip (runs once)
  session.js              the sign-in cookie
  password.js             scrypt password hashing
  http.js, validate.js    shared helpers
public/index.html         V: the page people use (trips list and trip page)
.vercelignore             keeps .env out of Vercel CLI uploads
```

## How it works

- Data lives in `trips`, `members` and `expenses`, plus `users` and `sessions` for accounts. Members and expenses carry the `tripId` of the trip they belong to. Each trip, member and expense `_id` is the id the page generates, and the API returns it as `id`.
- **Accounts.** Passwords are hashed with scrypt (built into Node, no extra packages). Signing in sets an HttpOnly, SameSite=Lax cookie holding a random token; the database stores only the token's SHA-256 hash. A session lasts 30 days and renews itself while you keep using the app. Signing out ends it on the server.
- **Who sees a trip.** The person who created it (its owner), and anyone whose account email matches the email of one of its people. The match is checked on every request, so it doesn't matter whether the account existed before they were added. Take someone's email off the trip and it leaves their list. Everyone else gets a 404, even if they have the link.
- **Who can change what.** Anyone who can see a trip can rename it, change its currency, and add, edit or remove people and expenses. Only the owner can delete the trip. The person who creates a trip is added to it automatically, with their account's name and email.
- Emails are not verified: whoever signs up with an email address sees the trips that address was added to. That's fine for a group of friends; anyone with the URL can create an account.
- Amounts are stored in paise or cents as whole numbers, so splits always add up exactly.
- The server validates every write: shares must add up to the total, names and emails must be unique within a trip (ignoring case), an expense can only name people on its own trip, and a person who is part of an expense can't be removed.
- A trip has three pages, each with its own link: **Expenses** (`/#/trip/<id>`: the people and the expense log), **Balances** (`/#/trip/<id>/balances`: who owes whom and the payments that settle up) and **Spending** (`/#/trip/<id>/spending`: what the trip cost each person, with their share of every expense). Switching pages doesn't reload the trip, and Back returns to the trips list.
- Open pages check for changes every few seconds, so everyone's view stays current.

Everything under `/api/trips` needs a signed-in session and only reaches trips you can see.

| Method | Path | Body |
| --- | --- | --- |
| POST | `/api/auth/signup` | `{ name, email, password }` creates an account and signs in |
| POST | `/api/auth/login` | `{ email, password }` |
| POST | `/api/auth/logout` | ends the session |
| GET | `/api/auth/me` | `{ user }`, or `{ user: null }` when signed out |
| GET | `/api/trips` | your trips with people, expense count, total spent, `mine` and `ownerName` |
| GET | `/api/trips/:tripId` | one trip with its members and expenses |
| PUT / DELETE | `/api/trips/:tripId` | `{ name, currency }` creates (you become the owner) or renames; DELETE (owner only) removes the trip and everything in it |
| PUT / DELETE | `/api/trips/:tripId/members/:id` | `{ name, email, createdAt }`; `email` is optional |
| PUT / DELETE | `/api/trips/:tripId/expenses/:id` | expense or settlement |
| GET | `/healthz` | health check for your host |

## Starting fresh

Delete trips from the page with **Delete this trip** at the bottom of each one. To wipe everything at once, drop the database (in `mongosh`: `use trip_splitter` then `db.dropDatabase()`, or delete it from the Atlas UI).
