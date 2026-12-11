import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { pool } from './db.js';
import { auth } from './middleware/auth.js';
import { buildAssistantReply, derivePreferenceUpdates, isVagueRequest, nextStage } from './assistant.js';
import { getAnalytics } from './modules/analytics.js';

dotenv.config();
const app = express();
app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173' }));
app.use(express.json({ limit: '1mb' }));

const asyncRoute = fn => (req,res,next) => Promise.resolve(fn(req,res,next)).catch(next);
const tokenFor = user => jwt.sign({ id: user.id, email: user.email }, process.env.JWT_SECRET, { expiresIn: '7d' });

app.get('/api/health', (_req,res) => res.json({ status:'ok', service:'SIDEKICK API' }));

app.post('/api/auth/register', asyncRoute(async (req,res) => {
  const { name, email, password } = req.body;
  if (!name?.trim() || !email?.trim() || !password || password.length < 8)
    return res.status(400).json({ error:'Name, email and password (8+ characters) are required.' });
  const hash = await bcrypt.hash(password, 12);
  const result = await pool.query(
    'INSERT INTO users(name,email,password_hash) VALUES($1,$2,$3) RETURNING id,name,email',
    [name.trim(), email.toLowerCase().trim(), hash]
  );
  const user = result.rows[0];
  await pool.query('INSERT INTO profiles(user_id) VALUES($1)', [user.id]);
  res.status(201).json({ token:tokenFor(user), user });
}));

app.post('/api/auth/login', asyncRoute(async (req,res) => {
  const { email, password } = req.body;
  const result = await pool.query('SELECT * FROM users WHERE email=$1', [email?.toLowerCase().trim()]);
  const user = result.rows[0];
  if (!user || !(await bcrypt.compare(password || '', user.password_hash)))
    return res.status(401).json({ error:'Invalid email or password' });
  res.json({ token:tokenFor(user), user:{id:user.id,name:user.name,email:user.email} });
}));

app.get('/api/auth/me', auth, asyncRoute(async (req,res) => {
  const r = await pool.query('SELECT id,name,email FROM users WHERE id=$1',[req.user.id]);
  if (!r.rows[0]) return res.status(404).json({error:'User not found'});
  res.json({user:r.rows[0]});
}));

app.get('/api/profile', auth, asyncRoute(async (req,res) => {
  const r = await pool.query('SELECT u.id,u.name,u.email,p.* FROM users u JOIN profiles p ON p.user_id=u.id WHERE u.id=$1',[req.user.id]);
  res.json(r.rows[0]);
}));
app.put('/api/profile', auth, asyncRoute(async (req,res) => {
  const { goal, communication_style, preferred_detail_level, learning_style, working_style } = req.body;
  const r = await pool.query(
    `UPDATE profiles SET goal=COALESCE($2,goal), communication_style=COALESCE($3,communication_style),
    preferred_detail_level=COALESCE($4,preferred_detail_level), learning_style=COALESCE($5,learning_style),
    working_style=COALESCE($6,working_style), updated_at=NOW() WHERE user_id=$1 RETURNING *`,
    [req.user.id,goal,communication_style,preferred_detail_level,learning_style,working_style]
  );
  res.json(r.rows[0]);
}));

app.get('/api/tasks', auth, asyncRoute(async (req,res) => {
  const r = await pool.query('SELECT * FROM tasks WHERE user_id=$1 ORDER BY completed, due_date NULLS LAST, created_at DESC',[req.user.id]);
  res.json(r.rows);
}));
app.post('/api/tasks', auth, asyncRoute(async (req,res) => {
  const { title, description='', category='Learning', due_date=null } = req.body;
  if (!title?.trim()) return res.status(400).json({error:'Task title is required'});
  const r = await pool.query('INSERT INTO tasks(user_id,title,description,category,due_date) VALUES($1,$2,$3,$4,$5) RETURNING *',
    [req.user.id,title.trim(),description,category,due_date || null]);
  res.status(201).json(r.rows[0]);
}));
app.patch('/api/tasks/:id', auth, asyncRoute(async (req,res) => {
  const r = await pool.query('UPDATE tasks SET completed=$3 WHERE id=$1 AND user_id=$2 RETURNING *',
    [req.params.id,req.user.id,Boolean(req.body.completed)]);
  if (!r.rows[0]) return res.status(404).json({error:'Task not found'});
  res.json(r.rows[0]);
}));

const demoQuestions = topic => [
  { question:`Which habit is most useful when learning ${topic}?`, options:['Practice consistently','Avoid mistakes','Only read theory','Skip revision'], answer:0, explanation:'Consistent practice and review build durable skill.' },
  { question:`When stuck on a ${topic} problem, what is a sensible first step?`, options:['Give up','Break it into smaller parts','Copy an answer blindly','Ignore the error'], answer:1, explanation:'Decomposition makes problems easier to reason about.' },
  { question:`How should progress in ${topic} be checked?`, options:['By time spent only','By measurable exercises and review','By guessing','Never check'], answer:1, explanation:'Use observable outcomes such as completed exercises and quiz results.' }
];

app.post('/api/chat', auth, asyncRoute(async (req,res) => {
  const message = req.body.message?.trim();
  if (!message) return res.status(400).json({error:'Message is required'});
  const client = await pool.connect();
  let session;
  let profile;
  try {
    await client.query('BEGIN');
    profile = (await client.query('SELECT * FROM profiles WHERE user_id=$1 FOR UPDATE',[req.user.id])).rows[0] || {};
    if (req.body.session_id) {
      session = (await client.query(
        'SELECT * FROM assistant_sessions WHERE id=$1 AND user_id=$2',
        [req.body.session_id,req.user.id]
      )).rows[0];
      if (!session) {
        await client.query('ROLLBACK');
        return res.status(404).json({error:'Assistant session not found'});
      }
    } else {
      const sessionNumber = Number(profile.session_count || 0) + 1;
      session = (await client.query(
        `INSERT INTO assistant_sessions(user_id,session_number)
         VALUES($1,$2) RETURNING *`,
        [req.user.id,sessionNumber]
      )).rows[0];
      await client.query(
        'UPDATE profiles SET session_count=$2, updated_at=NOW() WHERE user_id=$1',
        [req.user.id,sessionNumber]
      );
      profile.session_count = sessionNumber;
    }

    const vague = isVagueRequest(message);
    const stage = vague
      ? 'clarify'
      : session.stage === 'clarify'
        ? 'plan'
        : nextStage(session.stage, message);
    const goal = !vague && (session.stage === 'clarify' || stage === 'plan' && session.stage === 'review')
      ? message
      : session.goal;
    session = (await client.query(
      `UPDATE assistant_sessions
       SET goal=COALESCE($3,goal), stage=$4, status=CASE WHEN $4='review' THEN 'completed' ELSE 'active' END,
           updated_at=NOW()
       WHERE id=$1 AND user_id=$2 RETURNING *`,
      [session.id,req.user.id,goal,stage]
    )).rows[0];
    await client.query(
      'INSERT INTO conversations(user_id,session_id,role,content) VALUES($1,$2,$3,$4)',
      [req.user.id,session.id,'user',message]
    );
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }

  const recentFeedback = (await pool.query(
    `SELECT what_worked,what_did_not_work,requested_change,adaptation_applied
     FROM feedback WHERE user_id=$1 ORDER BY created_at DESC LIMIT 5`,
    [req.user.id]
  )).rows;
  let reply;
  if (process.env.AI_API_KEY && !isVagueRequest(message)) {
    const history = await pool.query(
      'SELECT role,content FROM conversations WHERE session_id=$1 ORDER BY created_at ASC LIMIT 12',
      [session.id]
    );
    const messages = [
      {role:'system',content:`You are SIDEKICK, a collaborative coach. Ask before assuming when the request is vague. Guide the user through clarify, plan, practice and review stages. Use this learned profile: ${profile.communication_style}; ${profile.preferred_detail_level}; ${profile.learning_style}; ${profile.working_style}. Learned summary: ${profile.adaptation_summary}. Current stage: ${session.stage}. Session number: ${session.session_number}. Recent feedback: ${JSON.stringify(recentFeedback)}. Give one clear next step and do not invent progress.`},
      ...history.rows
    ];
    const response = await fetch(`${(process.env.AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/,'')}/chat/completions`,{
      method:'POST',headers:{'Content-Type':'application/json','Authorization':`Bearer ${process.env.AI_API_KEY}`},
      body:JSON.stringify({model:process.env.AI_MODEL || 'gpt-4o-mini',messages,temperature:0.5})
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error?.message || 'AI provider request failed');
    reply = data.choices?.[0]?.message?.content || 'I could not generate a response.';
  } else {
    reply = buildAssistantReply({message,profile,session,recentFeedback});
  }
  await pool.query(
    'INSERT INTO conversations(user_id,session_id,role,content) VALUES($1,$2,$3,$4)',
    [req.user.id,session.id,'assistant',reply]
  );
  res.json({
    reply,
    mode:process.env.AI_API_KEY ? 'ai' : 'demo',
    session:{id:session.id,number:session.session_number,stage:session.stage,goal:session.goal,status:session.status},
    adaptation:{summary:profile.adaptation_summary,sessionCount:profile.session_count}
  });
}));

app.get('/api/sessions/:id', auth, asyncRoute(async (req,res) => {
  const session = await pool.query(
    'SELECT * FROM assistant_sessions WHERE id=$1 AND user_id=$2',
    [req.params.id,req.user.id]
  );
  if (!session.rows[0]) return res.status(404).json({error:'Assistant session not found'});
  const messages = await pool.query(
    'SELECT role,content,created_at FROM conversations WHERE session_id=$1 ORDER BY created_at ASC',
    [req.params.id]
  );
  res.json({session:session.rows[0],messages:messages.rows});
}));

app.get('/api/feedback', auth, asyncRoute(async (req,res) => {
  const r = await pool.query('SELECT * FROM feedback WHERE user_id=$1 ORDER BY created_at DESC LIMIT 20',[req.user.id]);
  res.json(r.rows);
}));
app.post('/api/feedback', auth, asyncRoute(async (req,res) => {
  const { what_worked='', what_did_not_work='', requested_change='' } = req.body;
  const textAll = `${what_worked} ${what_did_not_work} ${requested_change}`.toLowerCase();
  let classification = 'IMPROVEMENT';
  if (requested_change) classification = 'PREFERENCE';
  else if (what_did_not_work) classification = 'NEGATIVE';
  else if (what_worked) classification = 'POSITIVE';
  const { updates, notes } = derivePreferenceUpdates(requested_change);
  const adaptation = notes.length
    ? `I will use ${notes.join(', ')} in future sessions.`
    : requested_change
      ? `I will keep this request in mind: ${requested_change}`
      : what_did_not_work ? `I will review and adjust the approach after: ${what_did_not_work}`
      : 'I will continue the approach that worked and check it again after the next milestone.';
  const r = await pool.query(
    'INSERT INTO feedback(user_id,what_worked,what_did_not_work,requested_change,classification,adaptation_applied,applied_preferences) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *',
    [req.user.id,what_worked,what_did_not_work,requested_change,classification,adaptation,JSON.stringify(updates)]
  );
  await pool.query(
    `UPDATE profiles SET
     preferred_detail_level=COALESCE($2,preferred_detail_level),
     learning_style=COALESCE($3,learning_style),
     working_style=COALESCE($4,working_style),
     communication_style=COALESCE($5,communication_style),
     confirmed_preferences=CASE WHEN $6::jsonb = '{}'::jsonb
       THEN confirmed_preferences ELSE COALESCE(confirmed_preferences,'[]'::jsonb) || $7::jsonb END,
     adaptation_summary=$8,
     updated_at=NOW()
     WHERE user_id=$1`,
    [req.user.id,updates.preferred_detail_level || null,updates.learning_style || null,
     updates.working_style || null,updates.communication_style || null,
     JSON.stringify(updates),JSON.stringify([{requested_change,updates}]),adaptation]
  );
  res.status(201).json(r.rows[0]);
}));

app.get('/api/quizzes', auth, asyncRoute(async (req,res) => {
  const r = await pool.query('SELECT id,topic,questions,created_at FROM quizzes WHERE user_id=$1 ORDER BY created_at DESC',[req.user.id]);
  res.json(r.rows);
}));
app.post('/api/quizzes', auth, asyncRoute(async (req,res) => {
  const topic = req.body.topic?.trim() || 'Placement fundamentals';
  const questions = demoQuestions(topic);
  const r = await pool.query('INSERT INTO quizzes(user_id,topic,questions) VALUES($1,$2,$3) RETURNING *',[req.user.id,topic,JSON.stringify(questions)]);
  res.status(201).json(r.rows[0]);
}));
app.post('/api/quizzes/:id/attempts', auth, asyncRoute(async (req,res) => {
  const q = await pool.query('SELECT * FROM quizzes WHERE id=$1 AND user_id=$2',[req.params.id,req.user.id]);
  if (!q.rows[0]) return res.status(404).json({error:'Quiz not found'});
  const questions=q.rows[0].questions, answers=Array.isArray(req.body.answers)?req.body.answers:[];
  const score=questions.reduce((n,item,i)=>n+(Number(answers[i])===item.answer?1:0),0);
  const r=await pool.query('INSERT INTO quiz_attempts(quiz_id,user_id,score,total,answers) VALUES($1,$2,$3,$4,$5) RETURNING *',
    [req.params.id,req.user.id,score,questions.length,JSON.stringify(answers)]);
  res.status(201).json(r.rows[0]);
}));
app.get('/api/analytics', auth, asyncRoute(async (req,res) => {
  res.json(await getAnalytics(pool, req.user.id));
}));

app.use((err,_req,res,_next) => {
  console.error(err);
  const databaseUnavailable = err?.code === 'ECONNREFUSED' || err?.code === 'ENOTFOUND' ||
    err?.code === 'ECONNRESET' || err?.code === '57P03';
  if (databaseUnavailable)
    return res.status(503).json({error:'Database unavailable. Start PostgreSQL and retry.'});
  res.status(500).json({error:err.message || 'Internal server error'});
});
const port=process.env.PORT || 5000;
app.listen(port,()=>console.log(`SIDEKICK API running on http://localhost:${port}`));
