# InsureSync AI — Smart Insurance Recommendations System

AI-powered healthcare workflow automation and intelligent insurance advisory platform, built for the CSE (Data Science) project synopsis. Full-stack, RBAC-secured, and fully runnable out of the box with demo data — no external API keys required.
https://lifelink-emergency-blood-donor-finder.onrender.com/#register
## What's inside

| Area | Implementation |
|---|---|
| Backend API | Python (FastAPI), REST + WebSocket |
| Structured data | SQLAlchemy ORM — SQLite by default, one-line swap to PostgreSQL |
| Unstructured documents | MongoDB client with automatic local-disk fallback |
| Auth | JWT (python-jose) + bcrypt password hashing |
| RBAC | `customer` / `provider` / `admin` roles enforced via FastAPI dependencies |
| ML risk classifiers | scikit-learn logistic regression (diabetes, hypertension, heart disease) |
| Recommendation engine | Insurance Recommendation Score (IRS) formula from the synopsis |
| LLM advisor | Pluggable — uses OpenAI if `OPENAI_API_KEY` is set, otherwise a rule-based fallback so the app always works |
| Real-time updates | WebSocket notifications on claim / prior-auth status changes |
| Frontend | React 18 + Vite + Tailwind CSS + Recharts + React Router |

## Insurance Recommendation Score (IRS)

```
RS = (w1 × CPF) + (w2 × BMS) + (w3 × CRS) − (w4 × PMC)
```

| Term | Meaning | Where it's computed |
|---|---|---|
| CPF | Coverage Fit Score | `app/services/irs_engine.py` — coverage limit & deductible vs. your ML-predicted health risk |
| BMS | Benefits Matching Score | Overlap between your preferred benefits and the plan's benefits |
| CRS | Claim Reliability Score | The insurer's historical approval rate & average turnaround |
| PMC | Premium Cost Factor (penalty) | How much the premium eats into your stated monthly budget |

Weights (`w1..w4` = 0.35 / 0.25 / 0.25 / 0.15) live in `WEIGHTS` at the top of `irs_engine.py` — tune them freely.

## Project structure

```
insuresync-ai/
├── backend/
│   ├── app/
│   │   ├── main.py            # FastAPI app + router wiring
│   │   ├── config.py          # env-driven settings
│   │   ├── database.py        # SQLAlchemy engine/session
│   │   ├── seed.py            # demo users + policy catalog
│   │   ├── core/               # security (JWT/RBAC), websocket manager
│   │   ├── models/             # SQLAlchemy models
│   │   ├── schemas/            # Pydantic request/response models
│   │   ├── services/           # IRS engine, ML risk, LLM advisor, analytics, Mongo client
│   │   ├── routers/             # auth, users, policies, recommendations, claims, prior-auth, analytics, advisor, ws
│   │   └── ml/                  # synthetic training data + risk model training
│   ├── requirements.txt
│   └── .env.example
└── frontend/
    ├── src/
    │   ├── pages/               # Login, Register, dashboards per role, Recommendations, Workflow, Advisor
    │   ├── components/          # Layout, ScoreLedger (IRS visual), Card, StatusBadge
    │   ├── context/AuthContext.jsx
    │   └── api/client.js
    ├── tailwind.config.js
    └── package.json
```

## Getting started

### 1. Backend

```bash
cd "C:\Users\Admin\Downloads\Smart-Insurence-recommandation-system-main\Smart-Insurence-recommandation-system-main"
deactivate
Remove-Item -Recurse -Force venv
cd backend
Remove-Item -Recurse -Force venv
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
python -m app.seed
uvicorn app.main:app --reload --port 8000
```

API docs (Swagger UI) are then live at `http://localhost:8000/docs`.

**Demo accounts** (seeded automatically, password for all: `password123`):
- `customer@insuresync.ai` — insurance customer
- `provider@insuresync.ai` — healthcare provider (claims/prior-auth review queue)
- `admin@insuresync.ai` — administrator (analytics dashboard)

### 2. Frontend

```bash
cd "C:\Users\Admin\Downloads\Smart-Insurence-recommandation-system-main\Smart-Insurence-recommandation-system-main\frontend"
Remove-Item -Recurse -Force node_modules
npm install
npm run dev
```

Visit `http://localhost:5173`. The dev server proxies `/api` and `/ws` to `http://localhost:8000`, so both servers need to be running.

### 3. Optional: switch to PostgreSQL

In `backend/.env`:
```
DATABASE_URL=postgresql+psycopg2://insuresync:insuresync@localhost:5432/insuresync
```
Then re-run `python -m app.seed` against the new database.

### 4. Optional: connect a real MongoDB

In `backend/.env`:
```
MONGO_URI=mongodb://localhost:27017
```
If MongoDB isn't reachable, `services/mongo_client.py` automatically falls back to a local JSON document store — the rest of the app is unaffected either way.

### 5. Optional: enable the real LLM advisor

In `backend/.env`:
```
OPENAI_API_KEY=sk-...
OPENAI_MODEL=gpt-4o-mini
```
Without a key, `/api/advisor/chat` uses a rule-based template engine so the advisor still works for demos and grading.

## Key flows to demo

1. **Sign up / log in** as any role (or use a demo account).
2. **Customer:** fill out *Health Profile* → ML classifiers estimate diabetes / hypertension / heart-disease risk → *Recommendations* ranks the policy catalog with a full IRS ledger breakdown per plan → submit a *Claim* or *Prior Authorization* and watch its status update live via WebSocket.
3. **Provider:** review the claims/prior-auth queue and transition statuses (`submitted → under_review → approved → paid`, etc.) — the customer's notification bell updates instantly.
4. **Admin:** view the *Analytics* dashboard — claims by status, prior-auth by status, average IRS term breakdown, and user engagement by role.
5. **AI Advisor:** ask about deductibles, premiums, claims, prior authorization, or your recommendation score from any role.

## Security notes for production use

This is a project/demo scaffold. Before real deployment: rotate `JWT_SECRET`, restrict `/api/auth/register`'s `role` field (don't let anyone self-register as `admin`), add rate limiting, and put the API behind HTTPS.

## Voice assistant (AI Advisor page)

- Tap the **mic** to ask by voice. The question is sent when you pause, and the answer is read aloud. Typed questions stay silent (use **Listen** on any reply to hear it).
- **Hands-free** keeps listening after every answer; **Voice on/off** mutes spoken replies; **Stop** interrupts speech.
- Uses the browser's built-in Web Speech API (Chrome, Edge, Safari). No extra packages or keys. Recognition language is English (India).
- Answers come from `backend/app/services/llm_advisor.py`, grounded in the signed-in user's real profile, risks, claims, prior authorizations and ranked plans.
  Without `OPENAI_API_KEY` the built-in knowledge engine answers; with a key, the LLM answers from the same data and the engine remains the fallback.

## Voice assistant & AI Advisor

- **Talk or type**: tap the mic on the AI Advisor page, speak, and the question is sent when you pause. Replies are read aloud (mute with *Voice on*, interrupt with *Stop*). *Hands-free* re-opens the mic after each answer.
- Uses the browser Web Speech API (Chrome / Edge / Safari; needs mic permission, HTTPS or localhost). Firefox has no speech recognition, so typing still works there.
- **Grounded answers**: `POST /api/advisor/chat` builds the user's real context (documents-derived profile, ML risks, ranked plans, claims, prior auths) and answers from it. Without `OPENAI_API_KEY` a built-in knowledge engine answers; with a key the LLM gets the same data plus conversation history, and falls back to the engine on any error. Medical-emergency and self-harm messages are always handled by the deterministic engine.
- **Page backdrops**: `components/PageBackdrop.jsx` (animated SVG scenes per page; respects `prefers-reduced-motion`).
