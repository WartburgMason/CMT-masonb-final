# AutoCare — PostgreSQL + Render

AutoCare is a full-stack vehicle maintenance tracker. The browser UI is served by the Express backend, and all account, vehicle, completed-maintenance, and scheduled-maintenance data is stored in PostgreSQL. Sessions are stored in PostgreSQL as well.

## Requirements

- Node.js 18 or newer
- PostgreSQL 14 or newer for local development
- A Render account for cloud deployment

## Run locally

1. Create a PostgreSQL database named `autocare`.
2. In this `backend` folder, install dependencies:

   ```bash
   npm install
   ```

3. Copy `.env.example` to `.env` and set `DATABASE_URL` to your local PostgreSQL connection string. Set a long random `SESSION_SECRET`.
4. Start the backend:

   ```bash
   npm start
   ```

5. Open `http://localhost:3000`. The backend serves the frontend and API on the same origin. The project can also be opened through VS Code Live Server at `http://127.0.0.1:5500`; in that case, the API uses `http://localhost:3000` and the configured CORS origins allow the Live Server origin.

The tables and indexes are created automatically at startup. The app requires `DATABASE_URL`; SQLite is no longer used.

## Deploy to Render (Blueprint)

The repository-root `render.yaml` provisions:

- A Node web service named `autocare`
- A managed PostgreSQL database named `autocare-db`
- `DATABASE_URL` wired from the database's internal connection string
- A generated `SESSION_SECRET`
- `/api/health` as the deployment health check

Steps:

1. Push the entire project to a GitHub repository. Keep `render.yaml` at the repository root and keep the frontend files in `frontend/`.
2. In Render, choose **New → Blueprint**, connect the GitHub repository, review the web service and PostgreSQL resources, and apply the Blueprint.
3. Wait for the database and web service to finish provisioning. Open the web service URL; the frontend and API are served from the same URL.
4. Verify `https://YOUR-SERVICE.onrender.com/api/health` returns `{"status":"ok","database":"postgresql"}`.
5. Create an account and add a vehicle. Refresh the page and sign in again to verify data persists.

Do not commit `.env`, database passwords, or session secrets. Render injects `DATABASE_URL` and generates `SESSION_SECRET` through the Blueprint. The web service uses Render's `PORT` automatically and trusts the Render proxy for secure session cookies.

## Frontend/API configuration

`frontend/api.js` automatically uses `http://localhost:3000` when the page is opened from localhost/127.0.0.1, and uses the current origin when deployed on Render. For a separately hosted frontend, set `window.AUTOCARE_API_URL` before `api.js` loads to the full backend origin, and set the backend's `FRONTEND_ORIGIN` environment variable to the exact frontend origin(s), comma-separated.

## Authentication and data ownership

- Accounts use name, unique username, and password only. Email is not collected.
- Passwords are hashed with bcrypt; plaintext passwords are never stored.
- Sessions use HTTP-only cookies and are stored in PostgreSQL.
- Every vehicle and maintenance row has a `user_id` foreign key.
- The snapshot API only reads/writes the signed-in user's rows. Composite foreign keys prevent maintenance records from referencing another user's vehicle.
- Browser `localStorage` is used only for a one-time import of legacy records when a newly signed-in account has no server data. After that, PostgreSQL is authoritative.

## API

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/health` | PostgreSQL health check |
| POST | `/api/auth/register` | Create account and sign in |
| POST | `/api/auth/login` | Sign in with username/password |
| GET | `/api/auth/me` | Current session |
| POST | `/api/auth/logout` | Sign out |
| GET | `/api/data` | Load the signed-in user's full data snapshot |
| PUT | `/api/data/snapshot` | Atomically save the signed-in user's vehicles and maintenance data |

The snapshot API accepts arrays named `vehicles`, `maintenanceRecords`, and `scheduledMaintenance`. The existing UI keeps its current field names (such as `vehicleID`, `date`, `scheduleType`, and `dueMileage`).

## Troubleshooting

- **`DATABASE_URL is required`:** Set `DATABASE_URL` in `.env` locally or verify the Render Blueprint connected the PostgreSQL database.
- **Database connection refused locally:** Ensure PostgreSQL is running and the database/user in the connection string exist.
- **Login works but browser says unauthenticated:** Use the same site/origin for frontend and API, enable credentials in CORS, and avoid opening the HTML as a `file://` URL. Render's default deployment serves both from one origin.
- **CORS error with Live Server:** Add the exact Live Server origin (including port) to `FRONTEND_ORIGIN`, e.g. `http://127.0.0.1:5500,http://localhost:5500`.
- **Changes do not save:** Check the browser console and `/api/health`; confirm the session is still valid and that the PostgreSQL database is available.
- **Render deploy fails health check:** Inspect the service logs for a missing `DATABASE_URL`, PostgreSQL connection issue, or schema initialization error.

## Notes

The browser currently sends a complete data snapshot after each change. This is straightforward for the course project's expected data size; a larger production application should use individual CRUD endpoints and database migrations. Existing SQLite account records are not automatically copied into PostgreSQL; create new accounts on the PostgreSQL deployment. Legacy browser-stored vehicle/maintenance data can be imported once into an empty account when that browser signs in.
