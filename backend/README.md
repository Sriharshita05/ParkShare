# ParkShare Backend (Auth)

Express + MongoDB (Mongoose). Passwords are hashed with bcrypt, logins return a signed JWT.

## Roles
- `admin`: exactly one. Created only by `npm run seed:admin`. A unique partial index makes MongoDB reject a second admin.
- `owner` and `driver`: everyone else. People pick one when they sign up at `/auth?mode=signup`.

## Setup
1. Get a MongoDB database. Pick one:
   - **Atlas (no install):** create a free cluster at mongodb.com/atlas, add a database user, allow your IP under Network Access, then copy the connection string.
   - **Local:** install MongoDB Community Server (it runs as a Windows service) and use `mongodb://127.0.0.1:27017/parkshare`.
2. In this folder:
   ```bash
   npm install
   copy .env.example .env      # macOS/Linux: cp .env.example .env
   ```
3. Edit `.env`:
   - `MONGODB_URI`: your connection string (Atlas needs your real password in it)
   - `JWT_SECRET`: at least 32 characters
   - `ADMIN_EMAIL` / `ADMIN_PASSWORD`: your own admin login (password 10+ characters)
4. Create the admin account:
   ```bash
   npm run seed:admin
   ```
5. Start the API:
   ```bash
   npm run dev
   ```
   Check http://localhost:5000/api/health shows `{"status":"ok"}`.

Collections and indexes are created automatically. There is no separate database setup step.

Then run the frontend (`npm install` and `npm run dev` in `frontend/`) and log in at http://localhost:5173/auth.

## Endpoints
| Method | Path | Body | Result |
|---|---|---|---|
| POST | `/api/auth/register` | `name, email, password, role` (`driver` or `owner`) | `201 { token, user }` |
| POST | `/api/auth/login` | `email, password, remember` | `{ token, user }` |
| GET | `/api/auth/me` | Bearer token | `{ user }` |
| POST | `/api/auth/forgot-password` | `email` | generic message (email sending not built yet) |

Errors come back as `{ "detail": "..." }`. Login and signup are rate limited.

## Spaces, search and bookings

- `GET /api/spaces?lat=&lng=&radiusKm=&maxPrice=&vehicle=&amenity=&sort=&q=` public search. With `lat`/`lng` every result carries `distanceM`.
- `POST/PATCH/DELETE /api/spaces` (owner): location `{lat,lng}` is required, photos go in `addPhotos` (data URLs, max 5, 1.5 MB each) and `removePhotos` (indexes). Photos are stored in MongoDB and served from `/api/spaces/:id/photos/:i`.
- `GET /api/spaces/:id/availability?date=YYYY-MM-DD` free/taken half hours for one day (IST).
- `POST /api/bookings { spaceId, startTime, hours, vehicle }` books a slot. Overlaps are checked under a short per-space lock, plus a re-check after saving, so a space can never be booked past its number of spots (409 when full).
- Booking status: `pending` (space needs owner approval, holds the slot), `confirmed`, `cancelled`, `completed`. `POST /api/bookings/:code/confirm` (owner) and `/cancel` (driver before start, owner any time before end). Confirmed bookings become completed after their end time, and pending ones still unanswered at their start time are cancelled; this happens on read, so no cron job is needed.
- Existing spaces without a map location do not appear in distance searches until the owner edits them and places the pin.
- `npm run seed:spaces -- owner@example.com` loads sample spaces with real locations.

### Tests

`npm test` runs the pure-logic tests. The API tests need a throwaway database:
`TEST_MONGODB_URI=mongodb://127.0.0.1:27017/parkshare_test npm test` (every collection in it is emptied).
