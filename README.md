# LinkList

LinkList connects customers with local professionals. Providers publish services and respond to callback requests. The customer who submitted a callback sees the provider’s contact number after acceptance.

## Local setup

Install Python 3.11 or 3.12 and Node.js 22.12 or newer.

### API

From the repository root:

~~~shell
python -m venv .venv
# Activate the virtual environment for your shell, then:
python -m pip install -r backend/requirements-dev.txt
python -m uvicorn --app-dir backend app.main:app --port 8000
~~~

The local API creates a SQLite database on startup. Set DATABASE_URL for PostgreSQL. Existing prototype schemas get the missing account columns and new session tables on startup.

### Web

~~~shell
cd Frontend
npm ci
npm run dev
~~~

Visit http://127.0.0.1:3000. Vite forwards /api to the local backend.

To run the regression tests from the repository root, set PYTHONPATH to backend and run:

~~~shell
python -m unittest discover -s backend/tests -v
~~~

## Staging on Render

The staging Blueprint defines a free Docker web service. It builds React and serves it from FastAPI so browser sessions and application requests use the same origin. Render checks /api/health before routing traffic.

Use a dedicated Supabase Postgres role with permission to create tables in the private linklist_staging schema. Set DATABASE_URL in Render to the Supabase shared session pooler connection string on port 5432, with sslmode=verify-full and sslrootcert=/app/certs/supabase-root-2021.crt. The container bundles the public CA used by Supabase Studio. Keep the schema outside the Supabase Data API and remove schema access for public API roles. The backend enables row-level security when it creates application tables, and applies authorization before it returns account and callback data. [Supabase database SSL guide](https://supabase.com/docs/guides/platform/ssl-enforcement)

Use synthetic accounts and listings in staging. Before moving production traffic, verify backup and restore on the intended production database, rotate the credentials disclosed in the old prototype, and verify the production domain and authentication settings.

Email and password are enabled by default. Google sign-in requires the four VITE_FIREBASE_* web settings listed in Frontend/.env.example, a newly issued service-account credential as a Render secret file, and FIREBASE_CREDENTIALS pointing to that secret at runtime. Allow the deployed hostname in Firebase Authentication. The prototype console OTP has been retired and SMS sign-in is currently unavailable.

The new sessions use expiring server-side records and an HttpOnly cookie. Existing users sign in again after a production rollout. Existing bcrypt password hashes remain supported.
