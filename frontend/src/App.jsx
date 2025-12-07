import { useState, useEffect, useCallback, useRef } from 'react'
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, AreaChart, Area } from 'recharts'

const API_BASE = '/api'

const NOTIFICATION_TITLES = {
  Chat: ['New message from Alex', 'Team chat: Project update', 'Sarah sent you a message', 'Group chat notification'],
  Email: ['Newsletter from TechDaily', 'Meeting invitation', 'Weekly report available', 'Invoice received'],
  System: ['System update available', 'Backup completed', 'Storage almost full', 'Security alert'],
  Urgent: ['URGENT: Server down!', 'Critical: Action required', 'Emergency meeting in 5 min', 'Priority: Review needed']
}

const UNPRODUCTIVE_SITES = ['netflix', 'youtube', 'tiktok', 'instagram', 'twitter', 'facebook', 'reddit', 'twitch', 'discord']
const PRODUCTIVE_SITES = ['github', 'stackoverflow', 'docs', 'notion', 'figma', 'vscode', 'replit', 'coursera', 'udemy']

function App() {
  const [activeTab, setActiveTab] = useState('dashboard')
  const [mouseSpeed, setMouseSpeed] = useState(0)
  const [typingSpeed, setTypingSpeed] = useState(0)
  const [errorRate, setErrorRate] = useState(0)
  const [idleTime, setIdleTime] = useState(0)
  const [taskMode, setTaskMode] = useState('Browsing')
  const [meetingActive, setMeetingActive] = useState(false)
  
  const [cameraEnabled, setCameraEnabled] = useState(false)
  const [micEnabled, setMicEnabled] = useState(false)
  const [faceDetected, setFaceDetected] = useState(false)
  const [dominantEmotion, setDominantEmotion] = useState('neutral')
  const [attentionScore, setAttentionScore] = useState(1.0)
  const [audioLevel, setAudioLevel] = useState(0)
  const [speakingDetected, setSpeakingDetected] = useState(false)
  
  const [tabVisible, setTabVisible] = useState(true)
  const [tabProductive, setTabProductive] = useState(true)
  const [currentSite, setCurrentSite] = useState('productive')
  const [focusTime, setFocusTime] = useState(0)
  const [distractionCount, setDistractionCount] = useState(0)
  
  const [workload, setWorkload] = useState({ level: 'Low', reasoning: 'No activity detected', policy: 'Allow all' })
  const [distraction, setDistraction] = useState({ level: 'Low', productivity_score: 1.0 })
  const [notifications, setNotifications] = useState([])
  const [batchedNotifications, setBatchedNotifications] = useState([])
  const [activityLog, setActivityLog] = useState([])
  const [mouseHistory, setMouseHistory] = useState([])
  const [typingHistory, setTypingHistory] = useState([])
  const [attentionHistory, setAttentionHistory] = useState([])
  
  const [showOverlay, setShowOverlay] = useState(true)
  const [overlayMinimized, setOverlayMinimized] = useState(false)
  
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
  
  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const audioContextRef = useRef(null)
  const analyserRef = useRef(null)
  const lastMousePos = useRef({ x: 0, y: 0 })
  const lastActivityTime = useRef(Date.now())
  const keystrokeBuffer = useRef([])
  const backspaceCount = useRef(0)
  const totalKeystrokes = useRef(0)
  const focusStartTime = useRef(Date.now())
  const streamRef = useRef(null)

  const addLog = useCallback((message, type = 'info') => {
    const timestamp = new Date().toLocaleTimeString()
    setActivityLog(prev => [{timestamp, message, type}, ...prev.slice(0, 49)])
  }, [])

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { width: 320, height: 240, facingMode: 'user' } 
      })
      streamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
      }
      setCameraEnabled(true)
      addLog('Camera enabled - monitoring facial expressions', 'success')
    } catch (err) {
      console.error('Camera access denied:', err)
      addLog('Camera access denied', 'error')
    }
  }

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop())
      streamRef.current = null
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
    setCameraEnabled(false)
    setFaceDetected(false)
    addLog('Camera disabled', 'info')
  }

  const startMicrophone = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      audioContextRef.current = new (window.AudioContext || window.webkitAudioContext)()
      const source = audioContextRef.current.createMediaStreamSource(stream)
      analyserRef.current = audioContextRef.current.createAnalyser()
      analyserRef.current.fftSize = 256
      source.connect(analyserRef.current)
      setMicEnabled(true)
      addLog('Microphone enabled - monitoring audio levels', 'success')
      
      const checkAudio = () => {
        if (analyserRef.current && audioContextRef.current) {
          const dataArray = new Uint8Array(analyserRef.current.frequencyBinCount)
          analyserRef.current.getByteFrequencyData(dataArray)
          const average = dataArray.reduce((a, b) => a + b) / dataArray.length
          const normalizedLevel = average / 255
          setAudioLevel(normalizedLevel)
          setSpeakingDetected(normalizedLevel > 0.15)
          requestAnimationFrame(checkAudio)
        }
      }
      checkAudio()
    } catch (err) {
      console.error('Microphone access denied:', err)
      addLog('Microphone access denied', 'error')
    }
  }

  const stopMicrophone = () => {
    if (audioContextRef.current) {
      audioContextRef.current.close()
      audioContextRef.current = null
    }
    setMicEnabled(false)
    setAudioLevel(0)
    setSpeakingDetected(false)
    addLog('Microphone disabled', 'info')
  }

  useEffect(() => {
    let frameId
    const detectFace = () => {
      if (cameraEnabled && videoRef.current && canvasRef.current) {
        const video = videoRef.current
        const canvas = canvasRef.current
        const ctx = canvas.getContext('2d')
        
        if (video.readyState === video.HAVE_ENOUGH_DATA) {
          canvas.width = video.videoWidth || 320
          canvas.height = video.videoHeight || 240
          ctx.drawImage(video, 0, 0)
          
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height)
          const data = imageData.data
          
          let skinPixels = 0
          const totalPixels = data.length / 4
          
          for (let i = 0; i < data.length; i += 4) {
            const r = data[i], g = data[i+1], b = data[i+2]
            if (r > 95 && g > 40 && b > 20 && 
                r > g && r > b && 
                Math.abs(r - g) > 15 && 
                r - g > 15) {
              skinPixels++
            }
          }
          
          const skinRatio = skinPixels / totalPixels
          const detected = skinRatio > 0.05
          setFaceDetected(detected)
          
          if (detected) {
            const centerX = canvas.width / 2
            const centerY = canvas.height / 2
            let faceX = 0, faceY = 0, facePixels = 0
            
            for (let y = 0; y < canvas.height; y++) {
              for (let x = 0; x < canvas.width; x++) {
                const i = (y * canvas.width + x) * 4
                const r = data[i], g = data[i+1], b = data[i+2]
                if (r > 95 && g > 40 && b > 20 && r > g && r > b) {
                  faceX += x
                  faceY += y
                  facePixels++
                }
              }
            }
            
            if (facePixels > 0) {
              faceX /= facePixels
              faceY /= facePixels
              const distFromCenter = Math.sqrt(
                Math.pow(faceX - centerX, 2) + 
                Math.pow(faceY - centerY, 2)
              )
              const maxDist = Math.sqrt(centerX * centerX + centerY * centerY)
              const attention = Math.max(0, 1 - (distFromCenter / maxDist) * 1.5)
              setAttentionScore(Math.min(1, attention + 0.3))
            }
            
            const emotions = ['neutral', 'happy', 'focused', 'surprised', 'tired']
            const brightness = (data[0] + data[1] + data[2]) / 3
            let emotion = 'neutral'
            if (brightness > 150) emotion = 'happy'
            else if (brightness < 80) emotion = 'tired'
            else if (skinRatio > 0.15) emotion = 'focused'
            setDominantEmotion(emotion)
          } else {
            setAttentionScore(0)
          }
        }
      }
      frameId = requestAnimationFrame(detectFace)
    }
    
    if (cameraEnabled) {
      detectFace()
    }
    
    return () => {
      if (frameId) cancelAnimationFrame(frameId)
    }
  }, [cameraEnabled])

  useEffect(() => {
    const handleVisibilityChange = () => {
      const visible = !document.hidden
      setTabVisible(visible)
      
      if (!visible) {
        addLog('Tab switched away - tracking distraction', 'warning')
        setDistractionCount(prev => prev + 1)
      } else {
        addLog('Tab returned - resuming focus', 'success')
      }
    }
    
    document.addEventListener('visibilitychange', handleVisibilityChange)
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange)
  }, [addLog])

  useEffect(() => {
    const interval = setInterval(() => {
      if (tabVisible && tabProductive) {
        setFocusTime(prev => prev + 1)
      }
    }, 1000)
    return () => clearInterval(interval)
  }, [tabVisible, tabProductive])

  const simulateSiteSwitch = (site) => {
    const isUnproductive = UNPRODUCTIVE_SITES.includes(site.toLowerCase())
    setCurrentSite(site)
    setTabProductive(!isUnproductive)
    
    if (isUnproductive) {
      addLog(`Switched to unproductive site: ${site}`, 'warning')
      setDistractionCount(prev => prev + 1)
      setFocusTime(0)
    } else {
      addLog(`Switched to productive site: ${site}`, 'success')
    }
  }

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
          meeting_active: meetingActive,
          face_detected: faceDetected,
          dominant_emotion: dominantEmotion,
          attention_score: attentionScore,
          audio_level: audioLevel,
          speaking_detected: speakingDetected,
          tab_visible: tabVisible,
          tab_productive: tabProductive,
          current_site_category: tabProductive ? 'productive' : 'entertainment',
          focus_time: focusTime,
          distraction_count: distractionCount
        })
      })
      const data = await response.json()
      if (data.workload) {
        setWorkload(data.workload)
      }
      if (data.distraction) {
        setDistraction(data.distraction)
      }
    } catch (err) {
      console.error('Failed to send interaction:', err)
    }
  }, [mouseSpeed, typingSpeed, errorRate, idleTime, taskMode, meetingActive, faceDetected, dominantEmotion, attentionScore, audioLevel, speakingDetected, tabVisible, tabProductive, focusTime, distractionCount])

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
      
      const time = new Date().toLocaleTimeString()
      setMouseHistory(prev => [...prev.slice(-29), { time, value: mouseSpeed }])
      setTypingHistory(prev => [...prev.slice(-29), { time, value: typingSpeed }])
      setAttentionHistory(prev => [...prev.slice(-29), { time, value: Math.round(attentionScore * 100) }])
    }, 2000)

    return () => clearInterval(interactionInterval)
  }, [sendInteraction, mouseSpeed, typingSpeed, attentionScore])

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
        addLog(`ALLOWED: ${title} (${notifType})`, 'success')
      } else if (data.decision === 'batch') {
        setBatchedNotifications(prev => [notification, ...prev])
        addLog(`BATCHED: ${title} (${notifType})`, 'warning')
      } else {
        addLog(`SUPPRESSED: ${title} (${notifType})`, 'error')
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
        addLog(`Delivered ${data.delivered_count} batched notifications`, 'success')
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
      addLog('Evaluation submitted successfully', 'success')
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

  const FloatingOverlay = () => (
    <div className={`floating-overlay ${overlayMinimized ? 'minimized' : ''}`}>
      <div className="overlay-header" onClick={() => setOverlayMinimized(!overlayMinimized)}>
        <span className="overlay-title">
          <span className={`status-dot ${workload.level.toLowerCase()}`}></span>
          Focus Monitor
        </span>
        <button className="overlay-toggle">{overlayMinimized ? '+' : '-'}</button>
      </div>
      
      {!overlayMinimized && (
        <div className="overlay-content">
          <div className="overlay-metric">
            <span className="metric-label">Workload</span>
            <span className={`metric-value ${workload.level.toLowerCase()}`}>{workload.level}</span>
          </div>
          
          <div className="overlay-metric">
            <span className="metric-label">Attention</span>
            <div className="mini-bar">
              <div className="mini-bar-fill" style={{width: `${attentionScore * 100}%`}}></div>
            </div>
          </div>
          
          <div className="overlay-metric">
            <span className="metric-label">Productivity</span>
            <span className={`metric-value ${distraction.productivity_score > 0.7 ? 'high' : distraction.productivity_score > 0.4 ? 'medium' : 'low'}`}>
              {Math.round(distraction.productivity_score * 100)}%
            </span>
          </div>
          
          <div className="overlay-metric">
            <span className="metric-label">Focus Time</span>
            <span className="metric-value">{Math.floor(focusTime / 60)}m {focusTime % 60}s</span>
          </div>
          
          <div className="overlay-metric">
            <span className="metric-label">Distractions</span>
            <span className={`metric-value ${distractionCount > 5 ? 'high' : distractionCount > 2 ? 'medium' : 'low'}`}>
              {distractionCount}
            </span>
          </div>
          
          {batchedNotifications.length > 0 && (
            <div className="overlay-batch">
              <span>{batchedNotifications.length} batched</span>
              <button onClick={flushBatch}>Deliver</button>
            </div>
          )}
          
          <div className="overlay-sensors">
            {faceDetected && <span className="sensor-badge camera">Face</span>}
            {speakingDetected && <span className="sensor-badge mic">Speaking</span>}
            {!tabVisible && <span className="sensor-badge warning">Away</span>}
            {!tabProductive && <span className="sensor-badge danger">Distracted</span>}
          </div>
        </div>
      )}
    </div>
  )

  return (
    <div className="app">
      {showOverlay && <FloatingOverlay />}
      
      <header className="header">
        <h1>Context-Aware Notification System</h1>
        <p>Adaptive notification delivery with multi-modal monitoring</p>
        <button 
          className={`overlay-btn ${showOverlay ? 'active' : ''}`}
          onClick={() => setShowOverlay(!showOverlay)}
        >
          {showOverlay ? 'Hide' : 'Show'} Overlay
        </button>
      </header>

      <nav className="tabs">
        <button className={`tab ${activeTab === 'dashboard' ? 'active' : ''}`} onClick={() => setActiveTab('dashboard')}>
          Dashboard
        </button>
        <button className={`tab ${activeTab === 'sensors' ? 'active' : ''}`} onClick={() => setActiveTab('sensors')}>
          Sensors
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
                <AreaChart data={mouseHistory}>
                  <defs>
                    <linearGradient id="colorMouse" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.8}/>
                      <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <Area type="monotone" dataKey="value" stroke="#3b82f6" fillOpacity={1} fill="url(#colorMouse)" />
                  <Tooltip contentStyle={{ background: '#1e293b', border: 'none' }} />
                </AreaChart>
              </ResponsiveContainer>
            </div>

            <div className="controls">
              <div className="control-row">
                <label>Task Mode:</label>
                <select value={taskMode} onChange={(e) => setTaskMode(e.target.value)}>
                  <option value="Browsing">Browsing</option>
                  <option value="Email">Email</option>
                  <option value="Writing">Writing</option>
                  <option value="Coding">Coding</option>
                  <option value="Studying">Studying</option>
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
                  {meetingActive ? 'Active' : 'Inactive'}
                </button>
              </div>
            </div>

            <textarea 
              className="typing-area" 
              placeholder="Type here to simulate activity..."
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

            <div className="distraction-display">
              <div className="distraction-header">
                <span>Distraction Level</span>
                <span className={`distraction-badge ${distraction.level.toLowerCase()}`}>{distraction.level}</span>
              </div>
              <div className="productivity-bar">
                <div 
                  className="productivity-fill" 
                  style={{width: `${distraction.productivity_score * 100}%`}}
                ></div>
                <span className="productivity-label">{Math.round(distraction.productivity_score * 100)}% Productive</span>
              </div>
            </div>

            <div className="policy-display">
              <div className="policy-label">Current Policy</div>
              <div className="policy-value">{workload.policy}</div>
            </div>

            <div className="focus-stats">
              <div className="focus-stat">
                <span className="stat-icon">⏱️</span>
                <span className="stat-value">{Math.floor(focusTime / 60)}m {focusTime % 60}s</span>
                <span className="stat-label">Focus Time</span>
              </div>
              <div className="focus-stat">
                <span className="stat-icon">⚡</span>
                <span className="stat-value">{distractionCount}</span>
                <span className="stat-label">Distractions</span>
              </div>
            </div>
          </div>

          <div className="panel">
            <h2>Notification Simulator</h2>
            
            <div className="notification-actions">
              <button className="btn btn-primary" onClick={() => generateNotification()}>
                Random
              </button>
              <button className="btn btn-danger" onClick={() => generateNotification('Urgent')}>
                Urgent
              </button>
              <button className="btn btn-secondary" onClick={() => generateNotification('Chat')}>
                Chat
              </button>
              <button className="btn btn-secondary" onClick={() => generateNotification('Email')}>
                Email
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
                <div className="empty-state">No notifications yet</div>
              )}
            </div>

            {batchedNotifications.length > 0 && (
              <div className="batch-panel">
                <div className="batch-header">
                  <span>Batched</span>
                  <span className="batch-count">{batchedNotifications.length}</span>
                </div>
                <button className="btn btn-success" onClick={flushBatch}>
                  Deliver All
                </button>
              </div>
            )}
          </div>

          <div className="panel">
            <h2>Site Simulator</h2>
            <p className="panel-desc">Simulate switching to different sites to test distraction detection</p>
            
            <div className="site-buttons">
              <div className="site-section">
                <h4>Productive Sites</h4>
                <div className="site-grid">
                  {PRODUCTIVE_SITES.slice(0, 6).map(site => (
                    <button 
                      key={site} 
                      className={`site-btn productive ${currentSite === site ? 'active' : ''}`}
                      onClick={() => simulateSiteSwitch(site)}
                    >
                      {site}
                    </button>
                  ))}
                </div>
              </div>
              
              <div className="site-section">
                <h4>Unproductive Sites</h4>
                <div className="site-grid">
                  {UNPRODUCTIVE_SITES.slice(0, 6).map(site => (
                    <button 
                      key={site} 
                      className={`site-btn unproductive ${currentSite === site ? 'active' : ''}`}
                      onClick={() => simulateSiteSwitch(site)}
                    >
                      {site}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="current-site">
              <span>Current: </span>
              <span className={tabProductive ? 'productive' : 'unproductive'}>{currentSite}</span>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'sensors' && (
        <div className="sensors-grid">
          <div className="panel sensor-panel">
            <h2>Camera Monitoring</h2>
            <p className="panel-desc">Tracks facial presence, expressions, and attention level</p>
            
            <div className="camera-container">
              <video ref={videoRef} autoPlay muted playsInline className="camera-feed" />
              <canvas ref={canvasRef} style={{display: 'none'}} />
              
              {!cameraEnabled && (
                <div className="camera-placeholder">
                  <span className="placeholder-icon">📷</span>
                  <span>Camera Off</span>
                </div>
              )}
            </div>
            
            <div className="sensor-controls">
              <button 
                className={`btn ${cameraEnabled ? 'btn-danger' : 'btn-primary'}`}
                onClick={cameraEnabled ? stopCamera : startCamera}
              >
                {cameraEnabled ? 'Disable Camera' : 'Enable Camera'}
              </button>
            </div>
            
            <div className="sensor-metrics">
              <div className="sensor-metric">
                <span className="metric-label">Face Detected</span>
                <span className={`metric-indicator ${faceDetected ? 'active' : ''}`}>
                  {faceDetected ? 'Yes' : 'No'}
                </span>
              </div>
              <div className="sensor-metric">
                <span className="metric-label">Emotion</span>
                <span className="metric-value emotion">{dominantEmotion}</span>
              </div>
              <div className="sensor-metric">
                <span className="metric-label">Attention Score</span>
                <div className="attention-bar">
                  <div className="attention-fill" style={{width: `${attentionScore * 100}%`}}></div>
                </div>
                <span className="metric-percent">{Math.round(attentionScore * 100)}%</span>
              </div>
            </div>
          </div>

          <div className="panel sensor-panel">
            <h2>Microphone Monitoring</h2>
            <p className="panel-desc">Monitors audio levels and detects speaking</p>
            
            <div className="audio-visualizer">
              <div className="audio-bars">
                {[...Array(20)].map((_, i) => (
                  <div 
                    key={i} 
                    className="audio-bar"
                    style={{
                      height: `${Math.min(100, audioLevel * 200 * (1 + Math.random() * 0.5))}%`,
                      backgroundColor: audioLevel > 0.15 ? '#22c55e' : '#3b82f6'
                    }}
                  />
                ))}
              </div>
            </div>
            
            <div className="sensor-controls">
              <button 
                className={`btn ${micEnabled ? 'btn-danger' : 'btn-primary'}`}
                onClick={micEnabled ? stopMicrophone : startMicrophone}
              >
                {micEnabled ? 'Disable Microphone' : 'Enable Microphone'}
              </button>
            </div>
            
            <div className="sensor-metrics">
              <div className="sensor-metric">
                <span className="metric-label">Audio Level</span>
                <div className="audio-level-bar">
                  <div className="audio-level-fill" style={{width: `${audioLevel * 100}%`}}></div>
                </div>
                <span className="metric-percent">{Math.round(audioLevel * 100)}%</span>
              </div>
              <div className="sensor-metric">
                <span className="metric-label">Speaking Detected</span>
                <span className={`metric-indicator ${speakingDetected ? 'active' : ''}`}>
                  {speakingDetected ? 'Yes' : 'No'}
                </span>
              </div>
            </div>
          </div>

          <div className="panel sensor-panel">
            <h2>Tab & Focus Tracking</h2>
            <p className="panel-desc">Monitors browser tab visibility and productivity</p>
            
            <div className="tab-status">
              <div className={`tab-indicator ${tabVisible ? 'visible' : 'hidden'}`}>
                <span className="indicator-icon">{tabVisible ? '👁️' : '🚫'}</span>
                <span className="indicator-text">{tabVisible ? 'Tab Visible' : 'Tab Hidden'}</span>
              </div>
              
              <div className={`tab-indicator ${tabProductive ? 'productive' : 'unproductive'}`}>
                <span className="indicator-icon">{tabProductive ? '✅' : '⚠️'}</span>
                <span className="indicator-text">{tabProductive ? 'Productive' : 'Unproductive'}</span>
              </div>
            </div>
            
            <div className="focus-timeline">
              <ResponsiveContainer width="100%" height={100}>
                <AreaChart data={attentionHistory}>
                  <defs>
                    <linearGradient id="colorAttention" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#22c55e" stopOpacity={0.8}/>
                      <stop offset="95%" stopColor="#22c55e" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <Area type="monotone" dataKey="value" stroke="#22c55e" fillOpacity={1} fill="url(#colorAttention)" />
                  <Tooltip contentStyle={{ background: '#1e293b', border: 'none' }} formatter={(v) => [`${v}%`, 'Attention']} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            
            <div className="sensor-metrics">
              <div className="sensor-metric">
                <span className="metric-label">Current Site</span>
                <span className="metric-value">{currentSite}</span>
              </div>
              <div className="sensor-metric">
                <span className="metric-label">Focus Time</span>
                <span className="metric-value">{Math.floor(focusTime / 60)}m {focusTime % 60}s</span>
              </div>
              <div className="sensor-metric">
                <span className="metric-label">Distraction Count</span>
                <span className={`metric-value ${distractionCount > 5 ? 'danger' : ''}`}>{distractionCount}</span>
              </div>
            </div>
          </div>

          <div className="panel">
            <h2>Activity Log</h2>
            <div className="activity-log">
              {activityLog.map((entry, i) => (
                <div key={i} className={`log-entry ${entry.type}`}>
                  <span className="log-time">{entry.timestamp}</span>
                  <span className="log-message">{entry.message}</span>
                </div>
              ))}
              {activityLog.length === 0 && (
                <div className="empty-state">No activity yet</div>
              )}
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
              <label>Performance: How successful were you?</label>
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
              <label>Overall Satisfaction: How satisfied are you with the system?</label>
              <LikertScale 
                value={evaluation.overall_satisfaction} 
                onChange={(v) => setEvaluation(prev => ({...prev, overall_satisfaction: v}))}
                labels={['Very Dissatisfied', 'Dissatisfied', 'Neutral', 'Satisfied', 'Very Satisfied']}
              />
            </div>

            <div className="likert-item">
              <label>Additional Comments:</label>
              <textarea 
                className="comments-input"
                value={evaluation.comments}
                onChange={(e) => setEvaluation(prev => ({...prev, comments: e.target.value}))}
                placeholder="Share any additional feedback..."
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

              <div className="analytics-row">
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
                  <h3>Productivity Score</h3>
                  <div className="productivity-big">
                    <div className="productivity-circle">
                      <span className="productivity-value">{Math.round((analytics.avg_productivity || 1) * 100)}%</span>
                    </div>
                    <span className="productivity-text">Average Productivity</span>
                  </div>
                </div>
              </div>

              <div className="chart-container">
                <h3>Activity Timeline</h3>
                <div style={{height: '200px'}}>
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={analytics.workload_timeline.slice(-30)}>
                      <XAxis dataKey="timestamp" tick={false} />
                      <YAxis />
                      <Tooltip contentStyle={{ background: '#1e293b', border: 'none' }} />
                      <Line type="monotone" dataKey="typing_speed" stroke="#3b82f6" strokeWidth={2} name="Typing" dot={false} />
                      <Line type="monotone" dataKey="attention" stroke="#22c55e" strokeWidth={2} name="Attention" dot={false} />
                      <Line type="monotone" dataKey="productivity" stroke="#f59e0b" strokeWidth={2} name="Productivity" dot={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="evaluation-list">
                <h3>Evaluation Responses ({analytics.evaluations.count})</h3>
                {analytics.evaluations.responses.map((eval_) => (
                  <div key={eval_.id} className="eval-item">
                    <div className="eval-header">
                      <span>Response #{eval_.id}</span>
                      <span style={{color: '#64748b'}}>{new Date(eval_.timestamp).toLocaleString()}</span>
                    </div>
                    <div className="eval-scores">
                      <span>Mental: {eval_.mental_demand}/5</span>
                      <span>Usefulness: {eval_.usefulness}/5</span>
                      <span>Satisfaction: {eval_.satisfaction}/5</span>
                    </div>
                    {eval_.comments && <p className="eval-comment">{eval_.comments}</p>}
                  </div>
                ))}
                {analytics.evaluations.responses.length === 0 && (
                  <div className="empty-state">No evaluations yet</div>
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
