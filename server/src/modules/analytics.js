function calculateStreak(activityDates) {
  if (!activityDates.length) return 0;
  const dates = new Set(activityDates.map(value => value.toISOString().slice(0, 10)));
  const cursor = new Date();
  cursor.setUTCHours(0, 0, 0, 0);
  if (!dates.has(cursor.toISOString().slice(0, 10))) {
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  let streak = 0;
  while (dates.has(cursor.toISOString().slice(0, 10))) {
    streak += 1;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return streak;
}

export async function getAnalytics(pool, userId) {
  const [tasks, attempts, feedback, sessions, profile, weekly, priorities, milestones, interactions, activityDates] =
    await Promise.all([
      pool.query(
        `SELECT COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE completed)::int AS completed,
                COUNT(*) FILTER (WHERE NOT completed AND due_date < CURRENT_DATE)::int AS overdue
         FROM tasks WHERE user_id=$1`,
        [userId]
      ),
      pool.query(
        `SELECT COALESCE(SUM(score),0)::int AS score,
                COALESCE(SUM(total),0)::int AS total,
                COUNT(*)::int AS attempts
         FROM quiz_attempts WHERE user_id=$1`,
        [userId]
      ),
      pool.query('SELECT COUNT(*)::int AS count FROM feedback WHERE user_id=$1', [userId]),
      pool.query(
        `SELECT COUNT(*)::int AS count,
                COUNT(*) FILTER (WHERE status='completed')::int AS completed
         FROM assistant_sessions WHERE user_id=$1`,
        [userId]
      ),
      pool.query('SELECT goal, adaptation_summary FROM profiles WHERE user_id=$1', [userId]),
      pool.query(
        `WITH days AS (
           SELECT generate_series(CURRENT_DATE - INTERVAL '6 days', CURRENT_DATE, INTERVAL '1 day')::date AS activity_date
         ),
         activity AS (
           SELECT created_at::date AS activity_date, 1 AS activity FROM tasks WHERE user_id=$1
           UNION ALL
           SELECT created_at::date, 1 FROM quiz_attempts WHERE user_id=$1
           UNION ALL
           SELECT created_at::date, 1 FROM conversations WHERE user_id=$1
           UNION ALL
           SELECT created_at::date, 1 FROM feedback WHERE user_id=$1
         )
         SELECT days.activity_date,
                COUNT(activity.activity)::int AS count
         FROM days
         LEFT JOIN activity ON activity.activity_date=days.activity_date
         GROUP BY days.activity_date
         ORDER BY days.activity_date`,
        [userId]
      ),
      pool.query(
        `SELECT id,title,description,category,due_date,completed
         FROM tasks
         WHERE user_id=$1 AND NOT completed
         ORDER BY CASE WHEN due_date IS NULL THEN 1 ELSE 0 END, due_date, created_at
         LIMIT 4`,
        [userId]
      ),
      pool.query(
        `SELECT m.id,m.title,m.due_date,m.completed,g.title AS goal_title
         FROM milestones m
         JOIN goals g ON g.id=m.goal_id
         WHERE m.user_id=$1 AND NOT m.completed
         ORDER BY m.due_date NULLS LAST, m.created_at
         LIMIT 4`,
        [userId]
      ),
      pool.query(
        `SELECT c.role,c.content,c.created_at,s.session_number
         FROM conversations c
         LEFT JOIN assistant_sessions s ON s.id=c.session_id
         WHERE c.user_id=$1
         ORDER BY c.created_at DESC
         LIMIT 5`,
        [userId]
      ),
      pool.query(
        `WITH activity AS (
           SELECT created_at FROM tasks WHERE user_id=$1
           UNION ALL SELECT created_at FROM quiz_attempts WHERE user_id=$1
           UNION ALL SELECT created_at FROM conversations WHERE user_id=$1
           UNION ALL SELECT created_at FROM feedback WHERE user_id=$1
         )
         SELECT DISTINCT created_at::date AS activity_date
         FROM activity
         ORDER BY activity_date DESC`,
        [userId]
      )
    ]);

  const taskStats = tasks.rows[0];
  const quizStats = attempts.rows[0];
  const currentGoal = profile.rows[0]?.goal || 'Prepare for campus placements';
  const completionRate = taskStats.total
    ? Math.round(taskStats.completed / taskStats.total * 100)
    : 0;
  const quizAccuracy = quizStats.total
    ? Math.round(quizStats.score / quizStats.total * 100)
    : 0;

  return {
    tasks: taskStats,
    quizzes: quizStats,
    feedback: feedback.rows[0],
    sessions: sessions.rows[0],
    goal: currentGoal,
    adaptationSummary: profile.rows[0]?.adaptation_summary || '',
    completionRate,
    quizAccuracy,
    streak: calculateStreak(activityDates.rows.map(row => row.activity_date)),
    weeklyActivity: weekly.rows.map(row => ({
      date: row.activity_date,
      count: row.count
    })),
    priorities: priorities.rows,
    milestones: milestones.rows,
    recentInteractions: interactions.rows,
    recommendedNextAction: priorities.rows[0]?.title
      || (taskStats.overdue ? 'Review your overdue tasks' : 'Start your first focused task')
  };
}
