import { useState, useEffect, useCallback, useRef } from 'react'
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts'

const API_BASE = '/api'

const NOTIFICATION_TITLES = {
  Chat: ['New message from Alex', 'Team chat: Project update', 'Sarah sent you a message', 'Group chat notification'],
  Email: ['Newsletter from TechDaily', 'Meeting invitation', 'Weekly report available', 'Invoice received'],
  System: ['System update available', 'Backup completed', 'Storage almost full', 'Security alert'],
  Urgent: ['URGENT: Server down!', 'Critical: Action required', 'Emergency meeting in 5 min', 'Priority: Review needed']
}

function App() {
  const [activeTab, setActiveTab] = useState('dashboard')
  const [mouseSpeed, setMouseSpeed] = useState(0)
  const [typingSpeed, setTypingSpeed] = useState(0)
  const [errorRate, setErrorRate] = useState(0)
  const [idleTime, setIdleTime] = useState(0)
  const [taskMode, setTaskMode] = useState('Browsing')
  const [meetingActive, setMeetingActive] = useState(false)
  
  const [workload, setWorkload] = useState({ level: 'Low', reasoning: 'No activity detected', policy: 'Allow all' })
  const [notifications, setNotifications] = useState([])
  const [batchedNotifications, setBatchedNotifications] = useState([])
  const [activityLog, setActivityLog] = useState([])
  const [mouseHistory, setMouseHistory] = useState([])
  const [typingHistory, setTypingHistory] = useState([])
  
  const [evaluation, setEvaluation] = useState({
    mental_demand: 3,
    temporal_demand: 3,
    effort: 3,
    frustration: 3,
    performance: 3,
    usefulness_score: 3,
    non_intrusiveness_score: 3,
    overall_satisfaction: 3,
    comments: ''
  })
  const [evalSubmitted, setEvalSubmitted] = useState(false)
  
  const [analytics, setAnalytics] = useState(null)
  
  const lastMousePos = useRef({ x: 0, y: 0 })
  const lastActivityTime = useRef(Date.now())
  const keystrokeBuffer = useRef([])
  const backspaceCount = useRef(0)
  const totalKeystrokes = useRef(0)

  const addLog = useCallback((message) => {
    const timestamp = new Date().toLocaleTimeString()
    setActivityLog(prev => [{timestamp, message}, ...prev.slice(0, 49)])
  }, [])

  const sendInteraction = useCallback(async () => {
    try {
      const response = await fetch(`${API_BASE}/interaction`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mouse_speed: mouseSpeed,
          typing_speed: typingSpeed,
          error_rate: errorRate,
          idle_time: idleTime,
          task_mode: taskMode,
          meeting_active: meetingActive
        })
      })
      const data = await response.json()
      if (data.workload) {
        setWorkload(data.workload)
      }
    } catch (err) {
      console.error('Failed to send interaction:', err)
    }
  }, [mouseSpeed, typingSpeed, errorRate, idleTime, taskMode, meetingActive])

  useEffect(() => {
    const handleMouseMove = (e) => {
      const now = Date.now()
      const dx = e.clientX - lastMousePos.current.x
      const dy = e.clientY - lastMousePos.current.y
      const distance = Math.sqrt(dx * dx + dy * dy)
      const timeDiff = (now - lastActivityTime.current) / 1000
      
      if (timeDiff > 0) {
        const speed = distance / Math.max(timeDiff, 0.016)
        setMouseSpeed(prev => Math.round(prev * 0.7 + speed * 0.3))
      }
      
      lastMousePos.current = { x: e.clientX, y: e.clientY }
      lastActivityTime.current = now
      setIdleTime(0)
    }

    const handleKeyDown = (e) => {
      lastActivityTime.current = Date.now()
      setIdleTime(0)
      
      keystrokeBuffer.current.push(Date.now())
      totalKeystrokes.current++
      
      if (e.key === 'Backspace') {
        backspaceCount.current++
      }
      
      const oneMinuteAgo = Date.now() - 60000
      keystrokeBuffer.current = keystrokeBuffer.current.filter(t => t > oneMinuteAgo)
      setTypingSpeed(keystrokeBuffer.current.length)
      
      if (totalKeystrokes.current > 0) {
        setErrorRate(backspaceCount.current / totalKeystrokes.current)
      }
    }

    window.addEventListener('mousemove', handleMouseMove)
    window.addEventListener('keydown', handleKeyDown)

    return () => {
      window.removeEventListener('mousemove', handleMouseMove)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [])

  useEffect(() => {
    const idleInterval = setInterval(() => {
      const elapsed = (Date.now() - lastActivityTime.current) / 1000
      setIdleTime(Math.round(elapsed))
      
      if (elapsed > 5) {
        setMouseSpeed(prev => Math.max(0, prev - 20))
      }
    }, 1000)

    return () => clearInterval(idleInterval)
  }, [])

  useEffect(() => {
    const interactionInterval = setInterval(() => {
      sendInteraction()
      
      setMouseHistory(prev => [...prev.slice(-29), { time: new Date().toLocaleTimeString(), value: mouseSpeed }])
      setTypingHistory(prev => [...prev.slice(-29), { time: new Date().toLocaleTimeString(), value: typingSpeed }])
    }, 2000)

    return () => clearInterval(interactionInterval)
  }, [sendInteraction, mouseSpeed, typingSpeed])

  useEffect(() => {
    backspaceCount.current = 0
    totalKeystrokes.current = 0
  }, [taskMode])

  const generateNotification = async (type = null) => {
    const types = ['Chat', 'Email', 'System', 'Urgent']
    const notifType = type || types[Math.floor(Math.random() * types.length)]
    const titles = NOTIFICATION_TITLES[notifType]
    const title = titles[Math.floor(Math.random() * titles.length)]

    try {
      const response = await fetch(`${API_BASE}/notification`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, type: notifType })
      })
      const data = await response.json()
      
      const notification = {
        id: data.id,
        title,
        type: notifType,
        decision: data.decision,
        reason: data.reason,
        timestamp: new Date().toLocaleTimeString()
      }
      
      if (data.decision === 'allow') {
        setNotifications(prev => [notification, ...prev.slice(0, 19)])
        addLog(`ALLOWED: ${title} (${notifType})`)
      } else if (data.decision === 'batch') {
        setBatchedNotifications(prev => [notification, ...prev])
        addLog(`BATCHED: ${title} (${notifType})`)
      } else {
        addLog(`SUPPRESSED: ${title} (${notifType})`)
      }
      
      setNotifications(prev => {
        const exists = prev.find(n => n.id === notification.id)
        if (!exists && data.decision !== 'allow') {
          return [{ ...notification, hidden: data.decision === 'suppress' }, ...prev.slice(0, 19)]
        }
        return prev
      })
      
    } catch (err) {
      console.error('Failed to generate notification:', err)
    }
  }

  const flushBatch = async () => {
    try {
      const response = await fetch(`${API_BASE}/batch/deliver`, { method: 'POST' })
      const data = await response.json()
      
      if (data.delivered_count > 0) {
        addLog(`Delivered ${data.delivered_count} batched notifications`)
        setBatchedNotifications([])
        
        data.notifications.forEach(n => {
          setNotifications(prev => [{
            ...n,
            decision: 'allow',
            timestamp: new Date().toLocaleTimeString()
          }, ...prev.slice(0, 19)])
        })
      }
    } catch (err) {
      console.error('Failed to flush batch:', err)
    }
  }

  const submitEvaluation = async () => {
    try {
      await fetch(`${API_BASE}/evaluation`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(evaluation)
      })
      setEvalSubmitted(true)
      addLog('Evaluation submitted successfully')
      setTimeout(() => setEvalSubmitted(false), 3000)
    } catch (err) {
      console.error('Failed to submit evaluation:', err)
    }
  }

  const fetchAnalytics = async () => {
    try {
      const response = await fetch(`${API_BASE}/summary`)
      const data = await response.json()
      setAnalytics(data)
    } catch (err) {
      console.error('Failed to fetch analytics:', err)
    }
  }

  useEffect(() => {
    if (activeTab === 'analytics') {
      fetchAnalytics()
    }
  }, [activeTab])

  const LikertScale = ({ value, onChange, labels = ['1', '2', '3', '4', '5'] }) => (
    <div className="likert-scale">
      {labels.map((label, i) => (
        <button
          key={i}
          className={value === i + 1 ? 'selected' : ''}
          onClick={() => onChange(i + 1)}
        >
          {label}
        </button>
      ))}
    </div>
  )

  return (
    <div className="app">
      <header className="header">
        <h1>Context-Aware Notification System</h1>
        <p>Adaptive notification delivery based on cognitive workload estimation</p>
      </header>

      <nav className="tabs">
        <button className={`tab ${activeTab === 'dashboard' ? 'active' : ''}`} onClick={() => setActiveTab('dashboard')}>
          Dashboard
        </button>
        <button className={`tab ${activeTab === 'evaluation' ? 'active' : ''}`} onClick={() => setActiveTab('evaluation')}>
          Evaluation
        </button>
        <button className={`tab ${activeTab === 'analytics' ? 'active' : ''}`} onClick={() => setActiveTab('analytics')}>
          Analytics
        </button>
      </nav>

      {activeTab === 'dashboard' && (
        <div className="main-grid">
          <div className="panel">
            <h2>Live Activity Monitor</h2>
            
            <div className="metrics-grid">
              <div className="metric-card">
                <div className="label">Mouse Speed</div>
                <div className="value">{mouseSpeed}<span className="unit">px/s</span></div>
              </div>
              <div className="metric-card">
                <div className="label">Typing Speed</div>
                <div className="value">{typingSpeed}<span className="unit">KPM</span></div>
              </div>
              <div className="metric-card">
                <div className="label">Error Rate</div>
                <div className="value">{(errorRate * 100).toFixed(1)}<span className="unit">%</span></div>
              </div>
              <div className="metric-card">
                <div className="label">Idle Time</div>
                <div className="value">{idleTime}<span className="unit">sec</span></div>
              </div>
            </div>

            <div className="timeline-chart">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={mouseHistory}>
                  <Line type="monotone" dataKey="value" stroke="#3b82f6" strokeWidth={2} dot={false} />
                  <Tooltip contentStyle={{ background: '#1e293b', border: 'none' }} />
                </LineChart>
              </ResponsiveContainer>
            </div>

            <div className="controls">
              <div className="control-row">
                <label>Task Mode:</label>
                <select value={taskMode} onChange={(e) => setTaskMode(e.target.value)}>
                  <option value="Browsing">Browsing</option>
                  <option value="Email">Email</option>
                  <option value="Writing">Writing</option>
                  <option value="Deep Work">Deep Work</option>
                  <option value="Meeting">Meeting</option>
                </select>
              </div>
              <div className="control-row">
                <label>Meeting:</label>
                <button 
                  className={`toggle-btn ${meetingActive ? 'active' : 'inactive'}`}
                  onClick={() => setMeetingActive(!meetingActive)}
                >
                  {meetingActive ? 'Active (Mic/Cam On)' : 'Inactive'}
                </button>
              </div>
            </div>

            <textarea 
              className="typing-area" 
              placeholder="Type here to simulate activity and test keyboard metrics..."
            />
          </div>

          <div className="panel">
            <h2>Workload & Policy</h2>
            
            <div className="workload-display">
              <div className={`workload-level ${workload.level.toLowerCase()}`}>
                {workload.level} Workload
              </div>
              <div className="workload-reasoning">{workload.reasoning}</div>
            </div>

            <div className="policy-display">
              <div className="policy-label">Current Policy</div>
              <div className="policy-value">{workload.policy}</div>
            </div>

            <div className="activity-log">
              <h4 style={{marginBottom: '8px', color: '#94a3b8'}}>Activity Log</h4>
              {activityLog.map((entry, i) => (
                <div key={i} className="log-entry">
                  <span style={{color: '#64748b'}}>{entry.timestamp}</span> - {entry.message}
                </div>
              ))}
              {activityLog.length === 0 && (
                <div className="log-entry">No activity yet. Generate some notifications!</div>
              )}
            </div>
          </div>

          <div className="panel">
            <h2>Notification Simulator</h2>
            
            <div className="notification-actions">
              <button className="btn btn-primary" onClick={() => generateNotification()}>
                Generate Random
              </button>
              <button className="btn btn-secondary" onClick={() => generateNotification('Urgent')}>
                Urgent
              </button>
              <button className="btn btn-secondary" onClick={() => generateNotification('Chat')}>
                Chat
              </button>
            </div>

            <div className="notification-list">
              {notifications.filter(n => !n.hidden).map((notif) => (
                <div key={notif.id} className={`notification-item ${notif.decision}`}>
                  <span className={`type-badge ${notif.type}`}>{notif.type}</span>
                  <span className="title">{notif.title}</span>
                  <span className={`decision ${notif.decision}`}>{notif.decision}</span>
                </div>
              ))}
              {notifications.length === 0 && (
                <div style={{textAlign: 'center', color: '#64748b', padding: '20px'}}>
                  No notifications yet. Click a button above to generate one.
                </div>
              )}
            </div>
          </div>

          <div className="panel">
            <h2>Batched Notifications</h2>
            
            <div className="batch-panel">
              <div className="batch-header">
                <span>Pending Delivery</span>
                <span className="batch-count">{batchedNotifications.length}</span>
              </div>
              
              {batchedNotifications.length > 0 && (
                <button className="btn btn-success" onClick={flushBatch} style={{width: '100%', marginBottom: '12px'}}>
                  Deliver All Batched
                </button>
              )}
              
              <div className="notification-list" style={{maxHeight: '150px'}}>
                {batchedNotifications.map((notif) => (
                  <div key={notif.id} className="notification-item batch">
                    <span className={`type-badge ${notif.type}`}>{notif.type}</span>
                    <span className="title">{notif.title}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'evaluation' && (
        <div className="panel" style={{maxWidth: '800px', margin: '0 auto'}}>
          <h2>Evaluation Forms</h2>
          
          {evalSubmitted && (
            <div className="success-message">Evaluation submitted successfully!</div>
          )}

          <div className="form-section">
            <h3>NASA-TLX Inspired Assessment</h3>
            
            <div className="likert-item">
              <label>Mental Demand: How mentally demanding was the task?</label>
              <LikertScale 
                value={evaluation.mental_demand} 
                onChange={(v) => setEvaluation(prev => ({...prev, mental_demand: v}))}
                labels={['Very Low', 'Low', 'Medium', 'High', 'Very High']}
              />
            </div>

            <div className="likert-item">
              <label>Temporal Demand: How hurried or rushed was the pace?</label>
              <LikertScale 
                value={evaluation.temporal_demand} 
                onChange={(v) => setEvaluation(prev => ({...prev, temporal_demand: v}))}
                labels={['Very Low', 'Low', 'Medium', 'High', 'Very High']}
              />
            </div>

            <div className="likert-item">
              <label>Effort: How hard did you have to work?</label>
              <LikertScale 
                value={evaluation.effort} 
                onChange={(v) => setEvaluation(prev => ({...prev, effort: v}))}
                labels={['Very Low', 'Low', 'Medium', 'High', 'Very High']}
              />
            </div>

            <div className="likert-item">
              <label>Frustration: How insecure, discouraged, or stressed were you?</label>
              <LikertScale 
                value={evaluation.frustration} 
                onChange={(v) => setEvaluation(prev => ({...prev, frustration: v}))}
                labels={['Very Low', 'Low', 'Medium', 'High', 'Very High']}
              />
            </div>

            <div className="likert-item">
              <label>Performance: How successful were you in accomplishing what you were asked to do?</label>
              <LikertScale 
                value={evaluation.performance} 
                onChange={(v) => setEvaluation(prev => ({...prev, performance: v}))}
                labels={['Poor', 'Fair', 'Good', 'Very Good', 'Excellent']}
              />
            </div>
          </div>

          <div className="form-section">
            <h3>System Satisfaction</h3>
            
            <div className="likert-item">
              <label>Usefulness: How useful was the adaptive notification system?</label>
              <LikertScale 
                value={evaluation.usefulness_score} 
                onChange={(v) => setEvaluation(prev => ({...prev, usefulness_score: v}))}
                labels={['Not Useful', 'Slightly', 'Moderately', 'Very', 'Extremely']}
              />
            </div>

            <div className="likert-item">
              <label>Non-Intrusiveness: How non-intrusive was the notification handling?</label>
              <LikertScale 
                value={evaluation.non_intrusiveness_score} 
                onChange={(v) => setEvaluation(prev => ({...prev, non_intrusiveness_score: v}))}
                labels={['Very Intrusive', 'Intrusive', 'Neutral', 'Non-Intrusive', 'Very Non-Intrusive']}
              />
            </div>

            <div className="likert-item">
              <label>Overall Satisfaction: How satisfied are you with the system overall?</label>
              <LikertScale 
                value={evaluation.overall_satisfaction} 
                onChange={(v) => setEvaluation(prev => ({...prev, overall_satisfaction: v}))}
                labels={['Very Dissatisfied', 'Dissatisfied', 'Neutral', 'Satisfied', 'Very Satisfied']}
              />
            </div>

            <div className="likert-item">
              <label>Additional Comments (optional):</label>
              <textarea 
                className="comments-input"
                value={evaluation.comments}
                onChange={(e) => setEvaluation(prev => ({...prev, comments: e.target.value}))}
                placeholder="Share any additional feedback about the notification system..."
              />
            </div>
          </div>

          <button className="submit-btn" onClick={submitEvaluation}>
            Submit Evaluation
          </button>
        </div>
      )}

      {activeTab === 'analytics' && (
        <div>
          {analytics ? (
            <>
              <div className="analytics-grid">
                <div className="stat-card allowed">
                  <div className="stat-value">{analytics.notifications.allowed}</div>
                  <div className="stat-label">Allowed ({analytics.notifications.percentages.allowed.toFixed(1)}%)</div>
                </div>
                <div className="stat-card batched">
                  <div className="stat-value">{analytics.notifications.batched}</div>
                  <div className="stat-label">Batched ({analytics.notifications.percentages.batched.toFixed(1)}%)</div>
                </div>
                <div className="stat-card suppressed">
                  <div className="stat-value">{analytics.notifications.suppressed}</div>
                  <div className="stat-label">Suppressed ({analytics.notifications.percentages.suppressed.toFixed(1)}%)</div>
                </div>
              </div>

              <div className="chart-container">
                <h3>Notification Distribution</h3>
                <div style={{height: '200px'}}>
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={[
                          { name: 'Allowed', value: analytics.notifications.allowed, fill: '#22c55e' },
                          { name: 'Batched', value: analytics.notifications.batched, fill: '#f59e0b' },
                          { name: 'Suppressed', value: analytics.notifications.suppressed, fill: '#ef4444' }
                        ]}
                        cx="50%"
                        cy="50%"
                        outerRadius={80}
                        dataKey="value"
                        label={({name, percent}) => `${name} ${(percent * 100).toFixed(0)}%`}
                      />
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="chart-container">
                <h3>Workload Timeline</h3>
                <div style={{height: '200px'}}>
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={analytics.workload_timeline.slice(-30)}>
                      <XAxis dataKey="timestamp" tick={false} />
                      <YAxis />
                      <Tooltip contentStyle={{ background: '#1e293b', border: 'none' }} />
                      <Line type="monotone" dataKey="typing_speed" stroke="#3b82f6" strokeWidth={2} name="Typing Speed" />
                      <Line type="monotone" dataKey="mouse_speed" stroke="#22c55e" strokeWidth={2} name="Mouse Speed" />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="evaluation-list">
                <h3>Evaluation Responses ({analytics.evaluations.count} total)</h3>
                {analytics.evaluations.responses.map((eval_) => (
                  <div key={eval_.id} className="eval-item">
                    <div className="eval-header">
                      <span>Response #{eval_.id}</span>
                      <span style={{color: '#64748b'}}>{new Date(eval_.timestamp).toLocaleString()}</span>
                    </div>
                    <div className="eval-scores">
                      <span>Mental Demand: {eval_.mental_demand}/5</span>
                      <span>Usefulness: {eval_.usefulness}/5</span>
                      <span>Satisfaction: {eval_.satisfaction}/5</span>
                    </div>
                    {eval_.comments && <p style={{marginTop: '8px', color: '#94a3b8'}}>{eval_.comments}</p>}
                  </div>
                ))}
                {analytics.evaluations.responses.length === 0 && (
                  <p style={{color: '#64748b', textAlign: 'center', padding: '20px'}}>
                    No evaluation responses yet. Submit one in the Evaluation tab!
                  </p>
                )}
              </div>
            </>
          ) : (
            <div className="panel" style={{textAlign: 'center', padding: '40px'}}>
              <p>Loading analytics...</p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export default App
