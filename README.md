# AutoCare

AutoCare is a full-stack car maintenance tracker built with HTML, CSS, JavaScript, Node.js, Express, and PostgreSQL.

## Features

- Create accounts and sign in using a name, username, and password (no email required).
- Add, edit, and delete vehicles.
- Add, categorize, edit, filter, and delete completed maintenance records.
- Schedule maintenance by date or mileage, edit/delete tasks, and mark tasks complete.
- View maintenance costs and upcoming/overdue maintenance.
- Store each user's data in PostgreSQL, isolated by account.

## Local setup

1. Install Node.js 18+ and PostgreSQL.
2. Create a PostgreSQL database named `autocare`.
3. Copy `backend/.env.example` to `backend/.env` and set `DATABASE_URL` and a strong `SESSION_SECRET`.
4. Run:

   ```bash
   cd backend
   npm install
   npm start
   ```

5. Open `http://localhost:3000`. Alternatively, use VS Code Live Server on port 5500; the API will connect to `http://localhost:3000`.

## Render deployment

The root `render.yaml` is a Render Blueprint for a Node web service and managed PostgreSQL database. Push the repository to GitHub, create a new Blueprint in Render, connect the repository, and apply it. Render provisions PostgreSQL, injects `DATABASE_URL`, generates `SESSION_SECRET`, and serves both the frontend and API from the web service URL.

After deployment, check `/api/health`, create an account, and add a vehicle. Full setup, environment variables, endpoints, and troubleshooting are in [`backend/README.md`](backend/README.md).

## Project structure

- `frontend/` — browser pages, styles, and JavaScript.
- `backend/src/server.js` — Express app, sessions, static frontend serving, and API routing.
- `backend/src/db.js` — PostgreSQL pool and schema initialization.
- `backend/src/routes/auth.js` — account registration, login, session, and logout.
- `backend/src/routes/data.js` — authenticated, account-scoped data loading and saving.
- `render.yaml` — Render deployment blueprint.

## Important deployment note

The app sends the current account's data as a complete snapshot after each change. This is suitable for the small datasets expected in this project. PostgreSQL is authoritative; browser storage is only used for a one-time import of legacy browser data into an empty account.


## Guest mode

AutoCare can be used without creating an account. From the account page, select **Continue as Guest**. Guest mode supports the same vehicle, completed-maintenance, and scheduled-maintenance workflows as an account.

- Guest data is stored in this browser's `localStorage` under separate `autocare_guest_*` keys.
- Guest mode does not call the authentication or data API and never sends guest changes to PostgreSQL.
- Guest data is local to the browser and device. Clearing browser site data removes it.
- Signing in or creating an account exits guest mode. Guest data is kept separate and is not automatically imported into the account.

The deployed frontend files are in `frontend/`; root-level copies are kept in sync for local workflows.
