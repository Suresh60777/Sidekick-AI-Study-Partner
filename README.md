# SIDEKICK – Personal Collaborative AI Agent

A hackathon-ready full-stack starter for an adaptive student/placement-preparation assistant.

## Stack
- Frontend: React + Vite + Tailwind CSS
- Backend: Node.js + Express
- Database: PostgreSQL
- Authentication: JWT + bcrypt
- AI: OpenAI-compatible chat endpoint (optional; app works in demo mode without a key)

## Requirements
- Node.js 20+
- PostgreSQL 14+

## 1. Configure the database
Create a PostgreSQL database named `sidekick`, then run:

```bash
psql -U postgres -d sidekick -f server/db/schema.sql
```

## 2. Start the backend
```bash
cd server
cp .env.example .env
npm install
npm run dev
```

Edit `server/.env` with your database credentials and a strong JWT secret.
Optional AI configuration:
- `AI_API_KEY`
- `AI_BASE_URL` (defaults to `https://api.openai.com/v1`)
- `AI_MODEL` (defaults to `gpt-4o-mini`)

Without an AI key, the assistant returns a clearly labelled demo response.

## 3. Start the frontend
In another terminal:
```bash
cd client
npm install
npm run dev
```
Open the Vite URL shown in the terminal (normally http://localhost:5173).

## Included starter functionality
- Register/login and JWT-protected profile
- Student dashboard and placement goal planner
- Task creation and completion
- AI chat endpoint with optional OpenAI-compatible provider
- Feedback capture and profile preference updates
- Session history and adaptation log
- Quiz generation demo and quiz attempt recording
- Basic progress analytics
- Clarifying follow-up questions before the assistant assumes a goal
- Four-stage collaborative guidance: clarify, plan, practice and review
- Persistent per-user session memory and visible preference adaptation

## Flagship Phase 1-2 architecture
- `server/src/modules/analytics.js` calculates dashboard metrics from persisted records.
- `server/db/migrations/` contains idempotent PostgreSQL upgrades; run `npm run migrate`.
- `server/scripts/migrate.js` tracks applied migrations transactionally.
- The Command Center uses real tasks, quiz attempts, sessions, feedback and milestones.
- The existing chat, task, quiz, profile and feedback APIs remain backward compatible.

The next implementation phases are: Memory Center and agent monitor, Goal/Learning Studios,
registered tool execution, advanced memory retrieval, and audit/security hardening.

## Demonstrating adaptation across sessions
1. Start a session and ask a vague request such as “Can you help me?”
2. Confirm the goal and move through the plan and practice stages.
3. In **Preferences**, submit “Keep responses concise and use hands-on practice.”
4. Start a new session. The chat header shows the new session number and the learned adaptation.
5. By session 5, the assistant visibly prefixes its reply with “Session 5 memory” and applies the stored preferences.

The server stores session numbers, stage, conversation history, feedback and confirmed preferences in PostgreSQL. The session-1/session-5 behavior is covered by the server's focused tests.

## API overview
- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/auth/me`
- `GET/PUT /api/profile`
- `GET/POST /api/tasks`
- `PATCH /api/tasks/:id`
- `POST /api/chat`
- `GET/POST /api/feedback`
- `GET/POST /api/quizzes`
- `GET /api/analytics`

## Important implementation notes
This is a functional starter, not a production deployment. Before real users:
- add rate limiting, email verification, password reset and stronger validation;
- configure HTTPS, secure cookie/token handling and secrets management;
- add proper AI safety controls, prompt-injection defenses and usage limits;
- add automated tests, migrations and backup/retention policies;
- review privacy and consent before storing conversation history or learning preferences.

## Suggested next milestones
1. Polish dashboard/UI and add onboarding.
2. Add a robust agent tool registry (planner, quiz, task and progress tools).
3. Add retrieval over user-owned learning materials.
4. Add evaluation tests for adaptation across sessions.
5. Deploy frontend, API and PostgreSQL.
