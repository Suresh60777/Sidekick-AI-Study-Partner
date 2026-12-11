import React,{useEffect,useState} from 'react';
import {api,getToken} from './api';
import {
  ArrowUpRight,BookOpen,Brain,ChartNoAxesColumn,Check,CheckCircle2,ChevronRight,
  Clock3,Flame,LayoutDashboard,LogOut,Menu,MessageCircle,Plus,Send,Settings,
  Sparkles,Target,X
} from 'lucide-react';

const navigation=[
  ['Command Center',LayoutDashboard],
  ['My plan',Target],
  ['AI Workspace',MessageCircle],
  ['Learning Studio',BookOpen],
  ['Analytics',ChartNoAxesColumn],
  ['Preferences',Settings]
];

function App(){
  const [token,setToken]=useState(getToken());
  const [user,setUser]=useState(null);
  const [page,setPage]=useState('Command Center');
  const [mobileNav,setMobileNav]=useState(false);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState('');
  const [tasks,setTasks]=useState([]);
  const [analytics,setAnalytics]=useState(null);
  const [profile,setProfile]=useState(null);
  const [feedback,setFeedback]=useState([]);
  const [authMode,setAuthMode]=useState('login');
  const [auth,setAuth]=useState({name:'',email:'',password:''});
  const [newTask,setNewTask]=useState('');
  const [chat,setChat]=useState('');
  const [messages,setMessages]=useState([{role:'assistant',content:'Hi, I’m SIDEKICK. Tell me what you want to accomplish and I’ll clarify the goal before we plan.'}]);
  const [activeSession,setActiveSession]=useState(()=>localStorage.getItem('sidekick_session_id'));
  const [assistantState,setAssistantState]=useState(null);
  const [topic,setTopic]=useState('Java arrays');
  const [quiz,setQuiz]=useState(null);
  const [answers,setAnswers]=useState({});
  const [fb,setFb]=useState({what_worked:'',what_did_not_work:'',requested_change:''});

  async function refresh(){
    const [taskData,analyticsData,profileData,feedbackData]=await Promise.all([
      api('/tasks'),api('/analytics'),api('/profile'),api('/feedback')
    ]);
    setTasks(taskData);setAnalytics(analyticsData);setProfile(profileData);setFeedback(feedbackData);
  }

  useEffect(()=>{
    if(!token)return;
    api('/auth/me')
      .then(result=>{setUser(result.user);return refresh();})
      .catch(()=>{localStorage.removeItem('sidekick_token');setToken('')});
  },[token]);

  useEffect(()=>{
    if(!token||!activeSession)return;
    api(`/sessions/${activeSession}`).then(result=>{
      setAssistantState({
        id:result.session.id,
        number:result.session.session_number,
        stage:result.session.stage,
        goal:result.session.goal,
        status:result.session.status
      });
      setMessages(result.messages.length?result.messages:[messages[0]]);
    }).catch(()=>{
      localStorage.removeItem('sidekick_session_id');
      setActiveSession(null);
    });
  },[token,activeSession]);

  async function submitAuth(event){
    event.preventDefault();
    setError('');setLoading(true);
    try{
      const result=await api(`/auth/${authMode}`,{method:'POST',body:JSON.stringify(auth)});
      localStorage.setItem('sidekick_token',result.token);
      setToken(result.token);setUser(result.user);
    }catch(requestError){setError(requestError.message)}
    finally{setLoading(false)}
  }

  function logout(){
    localStorage.removeItem('sidekick_token');
    localStorage.removeItem('sidekick_session_id');
    setToken('');setUser(null);setActiveSession(null);
  }

  async function addTask(event){
    event.preventDefault();
    if(!newTask.trim())return;
    try{
      await api('/tasks',{method:'POST',body:JSON.stringify({title:newTask})});
      setNewTask('');await refresh();
    }catch(requestError){setError(requestError.message)}
  }

  async function toggleTask(task){
    try{
      await api(`/tasks/${task.id}`,{method:'PATCH',body:JSON.stringify({completed:!task.completed})});
      await refresh();
    }catch(requestError){setError(requestError.message)}
  }

  async function sendChat(event){
    event.preventDefault();
    if(!chat.trim())return;
    const content=chat;
    setMessages(current=>[...current,{role:'user',content}]);
    setChat('');
    try{
      const result=await api('/chat',{method:'POST',body:JSON.stringify({message:content,session_id:activeSession||undefined})});
      setMessages(current=>[...current,{role:'assistant',content:result.reply}]);
      setAssistantState(result.session);
      setActiveSession(result.session.id);
      localStorage.setItem('sidekick_session_id',result.session.id);
      await refresh();
    }catch(requestError){setError(requestError.message)}
  }

  function startNewSession(){
    localStorage.removeItem('sidekick_session_id');
    setActiveSession(null);setAssistantState(null);
    setMessages([{role:'assistant',content:'New session started. What outcome are you working toward? I’ll clarify the goal before we plan.'}]);
  }

  async function createQuiz(event){
    event.preventDefault();
    try{
      const result=await api('/quizzes',{method:'POST',body:JSON.stringify({topic})});
      setQuiz(result);setAnswers({});
    }catch(requestError){setError(requestError.message)}
  }

  async function submitQuiz(){
    try{
      const result=await api(`/quizzes/${quiz.id}/attempts`,{
        method:'POST',
        body:JSON.stringify({answers:Object.values(quiz.questions).map((_,index)=>answers[index]??-1)})
      });
      alert(`Your score: ${result.score}/${result.total}`);
      setQuiz(null);await refresh();
    }catch(requestError){setError(requestError.message)}
  }

  async function saveFeedback(event){
    event.preventDefault();
    try{
      await api('/feedback',{method:'POST',body:JSON.stringify(fb)});
      setFb({what_worked:'',what_did_not_work:'',requested_change:''});
      await refresh();
      alert('Feedback saved and applied to your persistent profile.');
    }catch(requestError){setError(requestError.message)}
  }

  async function saveProfile(event){
    event.preventDefault();
    try{
      await api('/profile',{method:'PUT',body:JSON.stringify(profile)});
      await refresh();
      alert('Preferences saved.');
    }catch(requestError){setError(requestError.message)}
  }

  if(!token){
    return <AuthScreen authMode={authMode} auth={auth} error={error} loading={loading}
      setAuth={setAuth} setAuthMode={setAuthMode} submitAuth={submitAuth}/>;
  }

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileNav?'mobile-open':''}`}>
        <div className="brand"><span><Sparkles size={18}/></span><b>SIDEKICK</b></div>
        <button className="mobile-close" onClick={()=>setMobileNav(false)}><X/></button>
        <p className="nav-label">WORKSPACE</p>
        <nav>
          {navigation.map(([label,Icon])=>(
            <button key={label} className={page===label?'nav-item active':'nav-item'}
              onClick={()=>{setPage(label);setMobileNav(false)}}><Icon size={18}/><span>{label}</span></button>
          ))}
        </nav>
        <div className="sidebar-user">
          <div className="avatar">{user?.name?.[0]?.toUpperCase()||'S'}</div>
          <div><b>{user?.name}</b><small>Personal workspace</small></div>
          <button onClick={logout} title="Sign out"><LogOut size={17}/></button>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div className="topbar-title">
            <button className="menu-button" onClick={()=>setMobileNav(true)}><Menu/></button>
            <div><span>PERSONAL AI WORKSPACE</span><h1>{page}</h1></div>
          </div>
          <div className="status-chip"><i/>System ready</div>
        </header>

        {error&&<div className="error-banner"><span>{error}</span><button onClick={()=>setError('')}>Dismiss</button></div>}

        {page==='Command Center'&&<CommandCenter analytics={analytics} tasks={tasks} profile={profile}
          setPage={setPage}/>}
        {page==='My plan'&&<PlanPage tasks={tasks} profile={profile} setProfile={setProfile}
          newTask={newTask} setNewTask={setNewTask} addTask={addTask} toggleTask={toggleTask}
          saveProfile={saveProfile}/>}
        {page==='AI Workspace'&&<WorkspacePage chat={chat} setChat={setChat} messages={messages}
          sendChat={sendChat} startNewSession={startNewSession} assistantState={assistantState}
          profile={profile} user={user}/>}
        {page==='Learning Studio'&&<LearningPage topic={topic} setTopic={setTopic} quiz={quiz}
          answers={answers} setAnswers={setAnswers} createQuiz={createQuiz} submitQuiz={submitQuiz}/>}
        {page==='Analytics'&&<AnalyticsPage analytics={analytics}/>}
        {page==='Preferences'&&<PreferencesPage profile={profile} setProfile={setProfile}
          saveProfile={saveProfile} feedback={feedback} fb={fb} setFb={setFb}
          saveFeedback={saveFeedback}/>}
      </main>
    </div>
  );
}

function AuthScreen({authMode,auth,error,loading,setAuth,setAuthMode,submitAuth}){
  return <div className="auth-shell">
    <div className="auth-card">
      <div className="brand"><span><Sparkles size={20}/></span><b>SIDEKICK</b></div>
      <p className="eyebrow">YOUR PERSONAL COLLABORATIVE AI AGENT</p>
      <h1>{authMode==='login'?'Welcome back.':'Create your workspace.'}</h1>
      <p className="auth-copy">A practical partner for learning, planning and measurable progress.</p>
      <form onSubmit={submitAuth}>
        {authMode==='register'&&<label>Name<input value={auth.name} onChange={event=>setAuth({...auth,name:event.target.value})} required/></label>}
        <label>Email<input type="email" value={auth.email} onChange={event=>setAuth({...auth,email:event.target.value})} required/></label>
        <label>Password<input type="password" minLength="8" value={auth.password} onChange={event=>setAuth({...auth,password:event.target.value})} required/></label>
        {error&&<p className="error">{error}</p>}
        <button className="primary full" disabled={loading}>{loading?'Please wait…':authMode==='login'?'Sign in':'Create account'}</button>
      </form>
      <p className="auth-switch">{authMode==='login'?'New to SIDEKICK?':'Already have an account?'}
        <button onClick={()=>setAuthMode(authMode==='login'?'register':'login')}>{authMode==='login'?'Create account':'Sign in'}</button>
      </p>
    </div>
  </div>;
}

function CommandCenter({analytics,tasks,profile,setPage}){
  const weekly=analytics?.weeklyActivity||[];
  const max=Math.max(...weekly.map(day=>day.count),1);
  const completion=analytics?.completionRate||0;
  const nextAction=analytics?.recommendedNextAction||'Start with one focused task';

  return <div className="page command-center">
    <section className="hero-panel">
      <div>
        <div className="eyebrow"><Sparkles size={14}/> COMMAND CENTER</div>
        <h2>Turn your goal into<br/><em>consistent progress.</em></h2>
        <p>{profile?.goal||'Prepare for campus placements'}</p>
        <button className="primary" onClick={()=>setPage('AI Workspace')}>Work with Sidekick <ArrowUpRight size={16}/></button>
      </div>
      <div className="goal-ring" style={{'--progress':`${completion}%`}}>
        <div><strong>{completion}%</strong><span>task completion</span></div>
      </div>
    </section>

    <section className="metrics-grid">
      <Metric icon={Target} label="Tasks completed" value={`${analytics?.tasks?.completed||0}/${analytics?.tasks?.total||0}`} detail={`${analytics?.tasks?.overdue||0} overdue`}/>
      <Metric icon={BookOpen} label="Quiz accuracy" value={analytics?.quizzes?.total?`${analytics.quizAccuracy}%`:'—'} detail={`${analytics?.quizzes?.attempts||0} attempts`}/>
      <Metric icon={Flame} label="Learning streak" value={`${analytics?.streak||0} days`} detail="Based on recorded activity"/>
      <Metric icon={MessageCircle} label="Sessions" value={analytics?.sessions?.count||0} detail={`${analytics?.sessions?.completed||0} completed`}/>
    </section>

    <section className="dashboard-grid">
      <div className="panel priorities-panel">
        <PanelHeader title="Daily priorities" subtitle="Your nearest unfinished actions"/>
        {(analytics?.priorities||[]).map(task=>(
          <div className="priority-row" key={task.id}>
            <span className={task.due_date&&new Date(task.due_date)<new Date()?'priority-dot overdue':'priority-dot'}/>
            <div><b>{task.title}</b><small>{task.due_date?`Due ${new Date(task.due_date).toLocaleDateString()}`:task.category}</small></div>
            <ChevronRight size={16}/>
          </div>
        ))}
        {!analytics?.priorities?.length&&<Empty text="No pending activities. Add your next action in My plan."/>}
      </div>

      <div className="panel activity-panel">
        <PanelHeader title="Weekly activity" subtitle="Recorded learning actions"/>
        <div className="bar-chart">
          {weekly.map(day=>{
            const date=new Date(`${day.date}T00:00:00`);
            return <div className="bar-column" key={day.date}>
              <span>{day.count}</span><i style={{height:`${Math.max(8,day.count/max*100)}%`}}/><small>{date.toLocaleDateString(undefined,{weekday:'short'}).slice(0,2)}</small>
            </div>;
          })}
        </div>
      </div>

      <div className="panel next-action">
        <div className="icon-badge"><Brain size={20}/></div>
        <span className="eyebrow">RECOMMENDED NEXT ACTION</span>
        <h3>{nextAction}</h3>
        <p>{analytics?.adaptationSummary||'Complete one focused task and then review the result with Sidekick.'}</p>
        <button className="secondary" onClick={()=>setPage('AI Workspace')}>Discuss this step <ArrowUpRight size={15}/></button>
      </div>

      <div className="panel recent-panel">
        <PanelHeader title="Recent interactions" subtitle="Latest persisted conversations"/>
        {(analytics?.recentInteractions||[]).slice(0,4).map((item,index)=>(
          <div className="interaction-row" key={`${item.created_at}-${index}`}>
            <span className={item.role==='assistant'?'interaction-icon assistant':'interaction-icon'}>{item.role==='assistant'?<Sparkles size={13}/>:<MessageCircle size={13}/>}</span>
            <div><b>{item.role==='assistant'?'Sidekick':'You'}</b><p>{item.content.slice(0,90)}{item.content.length>90?'…':''}</p></div>
            <small>{new Date(item.created_at).toLocaleDateString()}</small>
          </div>
        ))}
        {!analytics?.recentInteractions?.length&&<Empty text="Your saved conversations will appear here."/>}
      </div>

      <div className="panel milestones-panel">
        <PanelHeader title="Active milestones" subtitle="Goals with unfinished milestones"/>
        {(analytics?.milestones||[]).map(milestone=>(
          <div className="milestone-row" key={milestone.id}>
            <CheckCircle2 size={18}/><div><b>{milestone.title}</b><small>{milestone.goal_title}</small></div>
            <span>{milestone.due_date?new Date(milestone.due_date).toLocaleDateString():'No date'}</span>
          </div>
        ))}
        {!analytics?.milestones?.length&&<Empty text="No active milestones yet. Goal planning will populate this view."/>}
      </div>
    </section>
  </div>;
}

function Metric({icon:Icon,label,value,detail}){
  return <div className="metric-card"><div><span>{label}</span><Icon size={18}/></div><strong>{value}</strong><small>{detail}</small></div>;
}

function PanelHeader({title,subtitle}){
  return <div className="panel-header"><div><h3>{title}</h3><p>{subtitle}</p></div></div>;
}

function PlanPage({tasks,profile,setProfile,newTask,setNewTask,addTask,toggleTask,saveProfile}){
  const pending=tasks.filter(task=>!task.completed);
  return <div className="page">
    <PageIntro title="Turn your goal into action." copy="Create concrete tasks and keep your plan tied to measurable progress."/>
    <div className="two-column">
      <div className="panel"><PanelHeader title="Current goal" subtitle="This is used as context by Sidekick"/><form className="inline-form" onSubmit={saveProfile}><input value={profile?.goal||''} onChange={event=>setProfile({...profile,goal:event.target.value})}/><button className="primary">Save goal</button></form></div>
      <div className="panel"><PanelHeader title="Add an action" subtitle="Use one specific, observable outcome"/><form className="inline-form" onSubmit={addTask}><input value={newTask} onChange={event=>setNewTask(event.target.value)} placeholder="e.g. Solve 5 array problems"/><button className="primary"><Plus size={16}/>Add</button></form></div>
    </div>
    <div className="panel task-panel"><PanelHeader title="Your plan" subtitle={`${pending.length} unfinished actions`}/>{tasks.map(task=><TaskRow key={task.id} task={task} toggleTask={toggleTask}/>)}{!tasks.length&&<Empty text="Your plan is empty. Add one concrete next action."/>}</div>
  </div>;
}

function TaskRow({task,toggleTask}){
  return <div className="task-row"><button className={task.completed?'task-check done':'task-check'} onClick={()=>toggleTask(task)}>{task.completed&&<Check size={15}/>}</button><div><b className={task.completed?'completed':''}>{task.title}</b><small>{task.category} · {task.due_date?`Due ${new Date(task.due_date).toLocaleDateString()}`:'No deadline'}</small></div><span>{task.completed?'Completed':'In progress'}</span></div>;
}

function WorkspacePage({chat,setChat,messages,sendChat,startNewSession,assistantState,profile,user}){
  const stage=assistantState?.stage||'clarify';
  const prompts=stage==='practice'?['I completed the task','I got stuck','Give me a smaller task']:stage==='plan'?['I am ready to start','Change the plan','Give me a smaller first step']:stage==='review'?['My result was successful','I struggled with one part','Start a new goal']:['Create a 7-day placement plan','Explain Java arrays with examples','Help me identify weak topics'];
  return <div className="page workspace-layout">
    <section className="workspace-intro">
      <div className="eyebrow"><Sparkles size={14}/> COLLABORATIVE AI</div>
      <h2>Think it through.<br/><em>Then act.</em></h2>
      <p>Sidekick clarifies, plans, guides, and reviews with you—not just for you.</p>
      <div className="memory-card"><span>SESSION {assistantState?.number||Number(profile?.session_count||0)+1}</span><b>{stage[0].toUpperCase()+stage.slice(1)} stage</b><p>{profile?.adaptation_summary||'No preferences learned yet. Feedback will change future sessions.'}</p></div>
      <div className="suggestion-list">{prompts.map(prompt=><button key={prompt} onClick={()=>setChat(prompt)}>{prompt}<ArrowUpRight size={14}/></button>)}</div>
    </section>
    <section className="chat-panel">
      <div className="chat-header"><div className="icon-badge"><Sparkles size={17}/></div><div><b>Sidekick assistant</b><small>Persistent context · demo mode available</small></div><button onClick={startNewSession}>New conversation</button></div>
      <div className="messages">{messages.map((message,index)=><div key={index} className={`message ${message.role}`}><div className="message-avatar">{message.role==='assistant'?<Sparkles size={14}/>:user?.name?.[0]}</div><div className="bubble">{message.content}<small>{new Date(message.created_at||Date.now()).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}</small></div></div>)}</div>
      <form className="chat-input" onSubmit={sendChat}><input value={chat} onChange={event=>setChat(event.target.value)} placeholder="Tell Sidekick what you're working on…"/><button><Send size={18}/></button></form>
    </section>
  </div>;
}

function LearningPage({topic,setTopic,quiz,answers,setAnswers,createQuiz,submitQuiz}){
  return <div className="page"><PageIntro title="Practise. Measure. Improve." copy="Generate a focused quiz from your current topic and record real performance."/><div className="panel"><form className="inline-form" onSubmit={createQuiz}><input value={topic} onChange={event=>setTopic(event.target.value)} placeholder="Quiz topic"/><button className="primary"><Sparkles size={15}/>Generate quiz</button></form></div>{quiz&&<div className="panel quiz-panel"><PanelHeader title={`${quiz.topic} quiz`} subtitle={`${quiz.questions.length} questions`}/>{quiz.questions.map((question,index)=><div className="question" key={index}><b>{index+1}. {question.question}</b>{question.options.map((option,optionIndex)=><label key={option}><input type="radio" name={`question-${index}`} checked={answers[index]===optionIndex} onChange={()=>setAnswers({...answers,[index]:optionIndex})}/>{option}</label>)}</div>)}<button className="primary" onClick={submitQuiz}>Submit answers</button></div>}</div>;
}

function AnalyticsPage({analytics}){
  const accuracy=analytics?.quizAccuracy||0;
  const completion=analytics?.completionRate||0;
  return <div className="page"><PageIntro title="Evidence, not guesswork." copy="Every metric is calculated from your persisted tasks, quizzes, sessions and feedback."/><div className="metrics-grid"><Metric icon={Target} label="Task completion" value={`${completion}%`} detail={`${analytics?.tasks?.completed||0} completed`}/><Metric icon={BookOpen} label="Quiz accuracy" value={`${accuracy}%`} detail={`${analytics?.quizzes?.attempts||0} attempts`}/><Metric icon={MessageCircle} label="Session consistency" value={`${analytics?.sessions?.count||0}`} detail={`${analytics?.sessions?.completed||0} completed`}/><Metric icon={Clock3} label="Feedback" value={analytics?.feedback?.count||0} detail="Adaptation inputs"/></div><div className="panel"><PanelHeader title="Progress summary" subtitle="Current stored performance"/><div className="progress-list"><ProgressRow label="Tasks completed" value={completion}/><ProgressRow label="Quiz accuracy" value={accuracy}/></div></div></div>;
}

function ProgressRow({label,value}){
  return <div className="progress-row"><div><b>{label}</b><span>{value}%</span></div><div><i style={{width:`${value}%`}}/></div></div>;
}

function PreferencesPage({profile,setProfile,saveProfile,feedback,fb,setFb,saveFeedback}){
  return <div className="page"><PageIntro title="Make Sidekick work your way." copy="Preferences are persisted and visibly applied in later sessions."/><div className="two-column"><form className="panel form-stack" onSubmit={saveProfile}><PanelHeader title="Your preferences" subtitle="Edit explicit preferences"/><label>Learning goal<input value={profile?.goal||''} onChange={event=>setProfile({...profile,goal:event.target.value})}/></label><label>Communication style<input value={profile?.communication_style||''} onChange={event=>setProfile({...profile,communication_style:event.target.value})}/></label><label>Detail level<select value={profile?.preferred_detail_level||'balanced'} onChange={event=>setProfile({...profile,preferred_detail_level:event.target.value})}><option>concise</option><option>balanced</option><option>detailed</option></select></label><label>Learning style<input value={profile?.learning_style||''} onChange={event=>setProfile({...profile,learning_style:event.target.value})}/></label><label>Working style<input value={profile?.working_style||''} onChange={event=>setProfile({...profile,working_style:event.target.value})}/></label><button className="primary">Save preferences</button></form><form className="panel form-stack" onSubmit={saveFeedback}><PanelHeader title="Help Sidekick improve" subtitle="Clear requested changes become confirmed preferences"/><label>What worked well?<textarea value={fb.what_worked} onChange={event=>setFb({...fb,what_worked:event.target.value})}/></label><label>What did not work?<textarea value={fb.what_did_not_work} onChange={event=>setFb({...fb,what_did_not_work:event.target.value})}/></label><label>What should change?<textarea value={fb.requested_change} onChange={event=>setFb({...fb,requested_change:event.target.value})}/></label><button className="primary">Submit feedback</button></form></div><div className="panel"><PanelHeader title="Adaptation history" subtitle="Stored feedback and applied behavior"/>{feedback.map(item=><div className="history-row" key={item.id}><span>{item.classification}</span><div><b>{item.requested_change||item.what_did_not_work||item.what_worked}</b><p>{item.adaptation_applied}</p></div><small>{new Date(item.created_at).toLocaleDateString()}</small></div>)}{!feedback.length&&<Empty text="No feedback yet. Your adaptations will appear here."/>}</div></div>;
}

function PageIntro({title,copy}){
  return <div className="page-intro"><div className="eyebrow">SIDEKICK WORKSPACE</div><h2>{title}</h2><p>{copy}</p></div>;
}

function Empty({text}){return <div className="empty">{text}</div>}

export default App;
