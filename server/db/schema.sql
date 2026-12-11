CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS profiles (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  goal TEXT DEFAULT 'Prepare for campus placements',
  communication_style TEXT DEFAULT 'direct and practical',
  preferred_detail_level TEXT DEFAULT 'balanced',
  learning_style TEXT DEFAULT 'examples and hands-on practice',
  working_style TEXT DEFAULT 'step-by-step',
  confirmed_preferences JSONB DEFAULT '[]'::jsonb,
  tentative_preferences JSONB DEFAULT '[]'::jsonb,
  session_count INTEGER NOT NULL DEFAULT 0,
  adaptation_summary TEXT DEFAULT 'No explicit preferences have been learned yet.',
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS session_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS adaptation_summary TEXT DEFAULT 'No explicit preferences have been learned yet.';
CREATE TABLE IF NOT EXISTS tasks (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(220) NOT NULL,
  description TEXT DEFAULT '',
  category VARCHAR(80) DEFAULT 'Learning',
  due_date DATE,
  completed BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS conversations (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role VARCHAR(20) NOT NULL CHECK (role IN ('user','assistant')),
  content TEXT NOT NULL,
  session_id INTEGER,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS session_id INTEGER;
CREATE TABLE IF NOT EXISTS feedback (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  what_worked TEXT DEFAULT '',
  what_did_not_work TEXT DEFAULT '',
  requested_change TEXT DEFAULT '',
  classification VARCHAR(30) DEFAULT 'IMPROVEMENT',
  adaptation_applied TEXT DEFAULT '',
  applied_preferences JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE feedback ADD COLUMN IF NOT EXISTS applied_preferences JSONB DEFAULT '{}'::jsonb;

CREATE TABLE IF NOT EXISTS assistant_sessions (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  session_number INTEGER NOT NULL,
  goal TEXT,
  stage VARCHAR(20) NOT NULL DEFAULT 'clarify'
    CHECK (stage IN ('clarify','plan','execute','practice','review','improve')),
  status VARCHAR(20) NOT NULL DEFAULT 'active'
    CHECK (status IN ('active','completed','paused')),
  completed_activities JSONB NOT NULL DEFAULT '[]'::jsonb,
  pending_activities JSONB NOT NULL DEFAULT '[]'::jsonb,
  important_decisions JSONB NOT NULL DEFAULT '[]'::jsonb,
  blockers JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, session_number)
);
ALTER TABLE assistant_sessions ADD COLUMN IF NOT EXISTS completed_activities JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE assistant_sessions ADD COLUMN IF NOT EXISTS pending_activities JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE assistant_sessions ADD COLUMN IF NOT EXISTS important_decisions JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE assistant_sessions ADD COLUMN IF NOT EXISTS blockers JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE assistant_sessions DROP CONSTRAINT IF EXISTS assistant_sessions_stage_check;
ALTER TABLE assistant_sessions ADD CONSTRAINT assistant_sessions_stage_check
  CHECK (stage IN ('clarify','plan','execute','practice','review','improve'));
ALTER TABLE assistant_sessions DROP CONSTRAINT IF EXISTS assistant_sessions_status_check;
ALTER TABLE assistant_sessions ADD CONSTRAINT assistant_sessions_status_check
  CHECK (status IN ('active','completed','paused'));
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'conversations_session_id_fkey'
  ) THEN
    ALTER TABLE conversations
      ADD CONSTRAINT conversations_session_id_fkey
      FOREIGN KEY (session_id) REFERENCES assistant_sessions(id) ON DELETE SET NULL;
  END IF;
END $$;
CREATE TABLE IF NOT EXISTS quizzes (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  topic VARCHAR(150) NOT NULL,
  questions JSONB NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS quiz_attempts (
  id SERIAL PRIMARY KEY,
  quiz_id INTEGER NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  score INTEGER NOT NULL,
  total INTEGER NOT NULL,
  answers JSONB DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS goals (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(220) NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  deadline DATE,
  priority VARCHAR(20) NOT NULL DEFAULT 'medium'
    CHECK (priority IN ('low','medium','high')),
  status VARCHAR(20) NOT NULL DEFAULT 'active'
    CHECK (status IN ('active','completed','paused','cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS milestones (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  goal_id INTEGER NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
  title VARCHAR(220) NOT NULL,
  due_date DATE,
  completed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_tasks_user ON tasks(user_id);
CREATE INDEX IF NOT EXISTS idx_conversations_user_created ON conversations(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_feedback_user ON feedback(user_id);
CREATE INDEX IF NOT EXISTS idx_assistant_sessions_user ON assistant_sessions(user_id, session_number DESC);
CREATE INDEX IF NOT EXISTS idx_conversations_session ON conversations(session_id, created_at);
CREATE INDEX IF NOT EXISTS idx_goals_user_status ON goals(user_id, status, deadline);
CREATE INDEX IF NOT EXISTS idx_milestones_user_goal ON milestones(user_id, goal_id, completed);
