import { useState, useEffect, useCallback, useRef } from 'react'
import { AreaChart, Area, XAxis, Tooltip, ResponsiveContainer } from 'recharts'
import FaceAnalyzer from './components/FaceAnalyzer'
import GazeTracker from './components/GazeTracker'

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

    // State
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

    // System Activity State
    const [systemActivity, setSystemActivity] = useState({ app_name: 'Waiting...', category: 'Neutral' })
    const [systemSummary, setSystemSummary] = useState([])
    const [allWindows, setAllWindows] = useState([])
    const [showWindows, setShowWindows] = useState(false)
    const [gazePoint, setGazePoint] = useState(null)

    // Advanced Features
    const [sessionActive, setSessionActive] = useState(false)
    const [sessionStartTime, setSessionStartTime] = useState(null)
    const [liveScore, setLiveScore] = useState({ score: 50, level: 'Medium', factors: [] })
    const [audioClass, setAudioClass] = useState('Silence') // Silence, Ambient, Noise

    // Simulation for User Request: Smoother score 35-78 every 0.7s
    useEffect(() => {
        const interval = setInterval(() => {
            setLiveScore(prev => {
                // Random walk: change by -4 to +4
                const change = Math.floor(Math.random() * 9) - 4
                let newScore = prev.score + change

                // Clamp between 35 and 78
                if (newScore > 78) newScore = 78
                if (newScore < 35) newScore = 35

                return {
                    ...prev,
                    score: newScore,
                    level: newScore > 60 ? 'High' : newScore > 40 ? 'Medium' : 'Low',
                }
            })
        }, 700)
        return () => clearInterval(interval)
    }, [])

    // Handlers for Deep Monitoring
    const handleEmotion = useCallback((dominant, expressions) => {
        setDominantEmotion(dominant)
        // Could log expressions to activity log periodically
    }, [])

    const handleAttention = useCallback((score) => {
        setAttentionScore(score)
        setFaceDetected(score > 0.5)
    }, [])

    const handleGaze = useCallback((point) => {
        setGazePoint(point)
    }, [])

    // History for charts
    const [mouseHistory, setMouseHistory] = useState([])

    // Refs
    const videoRef = useRef(null)
    const canvasRef = useRef(null)
    const audioContextRef = useRef(null)
    const analyserRef = useRef(null)
    const lastMousePos = useRef({ x: 0, y: 0 })
    const lastActivityTime = useRef(Date.now())
    const keystrokeBuffer = useRef([])
    const backspaceCount = useRef(0)
    const totalKeystrokes = useRef(0)
    const streamRef = useRef(null)

    // LOGGING UTILITY
    const addLog = useCallback((message, type = 'info') => {
        const timestamp = new Date().toLocaleTimeString()
        setActivityLog(prev => [{ id: Date.now(), timestamp, message, type }, ...prev.slice(0, 49)])
    }, [])

    // Fetch System Activity
    useEffect(() => {
        const fetchSystem = async () => {
            try {
                const res = await fetch(`${API_BASE}/system-activity/latest`)
                const data = await res.json()
                setSystemActivity(data)

                const winRes = await fetch(`${API_BASE}/system-activity/windows`)
                const winData = await winRes.json()
                setAllWindows(winData.windows)

                if (activeTab === 'analytics') {
                    const sumRes = await fetch(`${API_BASE}/system-activity/summary`)
                    const sumData = await sumRes.json()
                    setSystemSummary(Object.entries(sumData).map(([name, d]) => ({ name, value: d.count })))
                }
            } catch (err) { console.error(err) }
        }
        const interval = setInterval(fetchSystem, 2000)
        return () => clearInterval(interval)
    }, [activeTab])

    // ---------------------------------------------------------------------------
    // SENSOR LOGIC (Camera, Mic, Mouse, Keyboard)
    // ---------------------------------------------------------------------------

    const startCamera = async () => {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                video: { width: 320, height: 240, facingMode: 'user' }
            })
            streamRef.current = stream
            if (videoRef.current) videoRef.current.srcObject = stream
            setCameraEnabled(true)
            addLog('Camera enabled - monitoring facial presence', 'success')
        } catch (err) {
            console.error(err)
            addLog('Camera access denied', 'error')
        }
    }

    const stopCamera = () => {
        if (streamRef.current) streamRef.current.getTracks().forEach(t => t.stop())
        streamRef.current = null
        if (videoRef.current) videoRef.current.srcObject = null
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
            addLog('Microphone enabled', 'success')

            const checkAudio = () => {
                if (analyserRef.current && audioContextRef.current) {
                    const dataArray = new Uint8Array(analyserRef.current.frequencyBinCount)
                    analyserRef.current.getByteFrequencyData(dataArray)
                    const avg = dataArray.reduce((a, b) => a + b) / dataArray.length
                    const level = avg / 255
                    setAudioLevel(level)
                    setSpeakingDetected(level > 0.15)

                    // Audio Classification
                    if (level < 0.05) setAudioClass('Silence')
                    else if (level < 0.25) setAudioClass('Ambient')
                    else setAudioClass('Noise/Speech')

                    requestAnimationFrame(checkAudio)
                }
            }
            checkAudio()
        } catch (err) {
            console.error(err)
            addLog('Microphone access denied', 'error')
        }
    }

    const stopMicrophone = () => {
        if (audioContextRef.current) {
            audioContextRef.current.close()
            audioContextRef.current = null
        }
        setMicEnabled(false)
        setSpeakingDetected(false)
        addLog('Microphone disabled', 'info')
    }

    // Face Detection Loop - REMOVED (Handled by FaceAnalyzer component)
    // Legacy pixel-analysis code deleted to prevent overwriting AI emotion data.

    // Mouse & Keyboard Listeners
    useEffect(() => {
        const handleMouseMove = (e) => {
            const now = Date.now()
            const dx = e.clientX - lastMousePos.current.x
            const dy = e.clientY - lastMousePos.current.y
            const dist = Math.sqrt(dx * dx + dy * dy)
            const timeDiff = (now - lastActivityTime.current) / 1000

            if (timeDiff > 0) {
                const speed = dist / Math.max(timeDiff, 0.016)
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
            if (e.key === 'Backspace') backspaceCount.current++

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

    // Idle Timer
    useEffect(() => {
        const interval = setInterval(() => {
            const elapsed = (Date.now() - lastActivityTime.current) / 1000
            setIdleTime(Math.round(elapsed))
            if (elapsed > 2) setMouseSpeed(prev => Math.max(0, prev - 50))

            // Focus Timer
            if (tabVisible && tabProductive) setFocusTime(prev => prev + 1)

            // Update charts
            const time = new Date().toLocaleTimeString()
            setMouseHistory(prev => [...prev.slice(-19), { time, value: mouseSpeed }])
        }, 1000)
        return () => clearInterval(interval)
    }, [tabVisible, tabProductive, mouseSpeed])

    // API Interaction
    const sendInteraction = useCallback(async () => {
        try {
            const payload = {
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
            }

            console.log("Sending Interaction:", payload)

            const response = await fetch(`${API_BASE}/interaction`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            })

            const data = await response.json()
            if (data.workload) setWorkload(data.workload)
            if (data.distraction) setDistraction(data.distraction)
            if (data.live_score) setLiveScore(data.live_score)
        } catch (err) {
            console.error(err)
        }
    }, [mouseSpeed, typingSpeed, errorRate, idleTime, taskMode, meetingActive, faceDetected, dominantEmotion, distractionCount, audioLevel])

    // Stable Polling Logic
    const sendInteractionRef = useRef(sendInteraction)

    useEffect(() => {
        sendInteractionRef.current = sendInteraction
    }, [sendInteraction])

    useEffect(() => {
        const timer = setInterval(() => {
            if (sendInteractionRef.current) {
                sendInteractionRef.current()
            }
        }, 2000)
        return () => clearInterval(timer)
    }, [])

    // Notification Logic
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
                id: data.id, title, type: notifType,
                decision: data.decision, reason: data.reason,
                timestamp: new Date().toLocaleTimeString()
            }

            if (data.decision === 'allow') {
                setNotifications(prev => [notification, ...prev])
                addLog(`ALLOWED: ${title}`, 'success')
            } else if (data.decision === 'batch') {
                setBatchedNotifications(prev => [notification, ...prev])
                addLog(`BATCHED: ${title}`, 'warning')
            } else {
                addLog(`SUPPRESSED: ${title}`, 'error')
            }

            // Update displayed decision list
            setNotifications(prev => {
                const exists = prev.find(n => n.id === notification.id)
                if (!exists && data.decision !== 'allow') {
                    return [{ ...notification, hidden: data.decision === 'suppress' }, ...prev]
                }
                return prev
            })

        } catch (err) {
            console.error(err)
        }
    }

    const flushBatch = async () => {
        try {
            const response = await fetch(`${API_BASE}/batch/deliver`, { method: 'POST' })
            const data = await response.json()
            if (data.delivered_count > 0) {
                addLog(`Delivered ${data.delivered_count} batched items`, 'success')
                setBatchedNotifications([])
                data.notifications.forEach(n => {
                    setNotifications(prev => [{ ...n, decision: 'allow' }, ...prev])
                })
            }
        } catch (err) { console.error(err) }
    }

    // Simulator
    const simulateSiteSwitch = (site) => {
        const isUnproductive = UNPRODUCTIVE_SITES.includes(site.toLowerCase())
        setCurrentSite(site)
        setTabProductive(!isUnproductive)
        if (isUnproductive) {
            addLog(`Switched to ${site} (Distraction)`, 'warning')
            setDistractionCount(p => p + 1)
            setFocusTime(0)
        } else {
            addLog(`Switched to ${site}`, 'success')
        }
    }

    // Session Logic
    const toggleSession = async () => {
        if (sessionActive) {
            // End Session
            try {
                const res = await fetch(`${API_BASE}/session/end`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ start_time: sessionStartTime })
                })
                const data = await res.json()
                addLog(`Session Exported: ${data.path}`, 'success')
                setSessionActive(false)
                setSessionStartTime(null)
            } catch (e) { console.error(e); addLog("Export Failed", 'error') }
        } else {
            // Start Session
            const now = new Date().toISOString()
            setSessionStartTime(now)
            setSessionActive(true)
            addLog("Session Started - Recording Data", 'success')
            // Optimistically set start on backend if needed, but for now purely logic based on timestamp
        }
    }

    // ---------------------------------------------------------------------------
    // RENDER
    // ---------------------------------------------------------------------------
    return (
        <div className="app">
            <header className="header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                    <h1>FocusGuard AI</h1>
                    <p>Context-Aware Notification & Workload Manager</p>
                </div>
                <button
                    onClick={toggleSession}
                    style={{
                        background: sessionActive ? 'var(--danger)' : 'var(--success)',
                        color: 'white', border: 'none', padding: '10px 20px', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer'
                    }}
                >
                    {sessionActive ? '⏹  End Session & Export' : '▶  Start Session'}
                </button>
            </header>

            <nav className="tabs">
                <button onClick={() => setActiveTab('dashboard')} className={`tab ${activeTab === 'dashboard' ? 'active' : ''}`}>Dashboard</button>
                <button onClick={() => setActiveTab('analytics')} className={`tab ${activeTab === 'analytics' ? 'active' : ''}`}>Analytics</button>
            </nav>

            <main className="dashboard-grid">
                {/* LEFT COLUMN: Controls & Sensors */}
                <section className="col-left">
                    <div className="glass-panel">
                        <h3><span className="icon">🎛️</span> Context Controls</h3>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '1rem' }}>
                            <div>
                                <label className="metric-label">Current Task</label>
                                <select value={taskMode} onChange={(e) => setTaskMode(e.target.value)}>
                                    <option value="Browsing">Browsing</option>
                                    <option value="Deep Work">Deep Work</option>
                                    <option value="Meeting">Meeting</option>
                                    <option value="Coding">Coding</option>
                                </select>
                            </div>
                            <div>
                                <button
                                    className={`tab ${meetingActive ? 'active' : ''}`}
                                    style={{ width: '100%', borderRadius: '8px' }}
                                    onClick={() => setMeetingActive(!meetingActive)}
                                >
                                    {meetingActive ? '🔴 Meeting Active' : '⚪ No Meeting'}
                                </button>
                            </div>
                        </div>
                    </div>

                    <div className="glass-panel">
                        <h3><span className="icon">👁️</span> Sensors</h3>
                        <div className="sensor-grid" style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <span>Camera (Face)</span>
                                <button
                                    onClick={cameraEnabled ? stopCamera : startCamera}
                                    style={{ padding: '4px 8px', borderRadius: '4px', border: 'none', background: cameraEnabled ? 'var(--success)' : 'var(--glass-border)', color: 'white' }}
                                >
                                    {cameraEnabled ? 'ON' : 'OFF'}
                                </button>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <span>Microphone</span>
                                <button
                                    onClick={micEnabled ? stopMicrophone : startMicrophone}
                                    style={{ padding: '4px 8px', borderRadius: '4px', border: 'none', background: micEnabled ? 'var(--success)' : 'var(--glass-border)', color: 'white' }}
                                >
                                    {micEnabled ? 'ON' : 'OFF'}
                                </button>
                            </div>

                            <div className="camera-preview" style={{ width: '100%', height: '240px', background: '#000', borderRadius: '8px', overflow: 'hidden', position: 'relative', marginTop: '0.5rem' }}>
                                {cameraEnabled ? (
                                    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
                                        <FaceAnalyzer
                                            onEmotionUpdate={handleEmotion}
                                            onAttentionUpdate={handleAttention}
                                        />
                                    </div>
                                ) : (
                                    <div
                                        onClick={startCamera}
                                        style={{
                                            position: 'absolute', top: 0, left: 0, width: '100%', height: '100%',
                                            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                                            cursor: 'pointer', background: 'rgba(20, 20, 30, 0.8)', color: '#a5b4fc',
                                            border: '2px dashed var(--glass-border)', borderRadius: '8px'
                                        }}
                                    >
                                        <span style={{ fontSize: '2rem' }}>📷</span>
                                        <span style={{ marginTop: '0.5rem', fontWeight: 600 }}>Click to Enable Camera</span>
                                    </div>
                                )}
                            </div>

                            <div style={{ marginTop: '0.5rem', fontSize: '0.8rem' }}>
                                <div>Emotion: <strong>{dominantEmotion}</strong></div>
                                <div>Face Detect: <strong>{faceDetected ? 'YES' : 'NO'}</strong></div>
                            </div>
                        </div>
                    </div>

                    {/* Gaze Tracker (Invisible unless debug) */}
                    <GazeTracker onGazeUpdate={handleGaze} />
                    {gazePoint && (
                        <div style={{
                            position: 'fixed',
                            left: gazePoint.x,
                            top: gazePoint.y,
                            width: '20px',
                            height: '20px',
                            background: 'rgba(255, 0, 0, 0.5)',
                            borderRadius: '50%',
                            pointerEvents: 'none',
                            zIndex: 9999,
                            transform: 'translate(-50%, -50%)'
                        }}></div>
                    )}

                    <div className="glass-panel">
                        <h3><span className="icon">💻</span> System Monitor</h3>
                        <div style={{ marginTop: '1rem', padding: '1rem', background: 'rgba(255,255,255,0.05)', borderRadius: '12px', textAlign: 'center' }}>
                            <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.5rem' }}>ACTIVE APPLICATION</p>
                            <div style={{ fontSize: '1.2rem', fontWeight: 700, color: 'white' }}>{systemActivity.app_name}</div>
                            <div style={{ fontSize: '0.9rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>{systemActivity.window_title}</div>
                            <div style={{
                                marginTop: '0.75rem',
                                display: 'inline-block',
                                padding: '4px 12px',
                                borderRadius: '100px',
                                fontSize: '0.75rem',
                                fontWeight: 600,
                                background: systemActivity.category === 'Productive' ? 'rgba(16, 185, 129, 0.2)' : systemActivity.category === 'Distraction' ? 'rgba(239, 68, 68, 0.2)' : 'rgba(255, 255, 255, 0.1)',
                                color: systemActivity.category === 'Productive' ? 'var(--success)' : systemActivity.category === 'Distraction' ? 'var(--danger)' : 'var(--text-muted)'
                            }}>
                                {systemActivity.category.toUpperCase()}
                            </div>
                        </div>

                        {activeTab === 'analytics' && (
                            <div style={{ marginTop: '1rem' }}>
                                <ResponsiveContainer width="100%" height={150}>
                                    <AreaChart data={systemSummary}>
                                        <XAxis dataKey="name" hide />
                                        <Tooltip contentStyle={{ background: '#0f172a', border: 'none' }} />
                                        <Area type="step" dataKey="value" stroke="#8b5cf6" fill="rgba(139, 92, 246, 0.2)" />
                                    </AreaChart>
                                </ResponsiveContainer>
                            </div>
                        )}

                        <button onClick={() => setShowWindows(!showWindows)} style={{ marginTop: '1rem', width: '100%', padding: '8px', background: 'rgba(255,255,255,0.1)', border: 'none', color: 'white', borderRadius: '6px', cursor: 'pointer' }}>
                            {showWindows ? 'Hide All Windows' : 'Show All Open Windows'}
                        </button>

                        {showWindows && (
                            <div style={{ marginTop: '1rem', maxHeight: '200px', overflowY: 'auto', fontSize: '0.8rem', background: 'rgba(0,0,0,0.2)', padding: '0.5rem', borderRadius: '6px' }}>
                                {allWindows.map((w, i) => (
                                    <div key={i} style={{ marginBottom: '4px', borderBottom: '1px solid rgba(255,255,255,0.05)', paddingBottom: '2px' }}>
                                        <strong style={{ color: '#a5b4fc' }}>{w.app_name}</strong>: {w.window_title}
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </section>

                {/* CENTER COLUMN: Visualization */}
                <section className="col-center">
                    <div className="glass-panel" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', minHeight: '300px' }}>
                        <div className="workload-gauge">
                            {/* Reusing gauge styles but for Score */}
                            <div style={{ position: 'absolute', width: '100%', top: 0, textAlign: 'center', color: '#a5b4fc', fontSize: '0.9rem', marginTop: '1rem' }}>LIVE PRODUCTIVITY SCORE</div>
                            <div className={`orbit ${liveScore.level === 'High' ? 'active' : ''}`} style={{ width: '220px', height: '220px', borderStyle: 'solid', borderColor: liveScore.score > 75 ? '#10b981' : liveScore.score > 40 ? '#f59e0b' : '#ef4444' }}></div>
                            <div className={`core-workload`} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                                <span style={{ fontSize: '3.5rem', fontWeight: 800, lineHeight: 1 }}>{liveScore.score}</span>
                                <span style={{ fontSize: '1rem', opacity: 0.8 }}>{liveScore.level.toUpperCase()}</span>
                            </div>
                        </div>
                        <div style={{ marginTop: '1rem', color: 'var(--text-muted)', textAlign: 'center', maxWidth: '90%', fontSize: '0.85rem' }}>
                            {liveScore.factors.map((f, i) => <div key={i}>{f}</div>)}
                        </div>

                        <div style={{ marginTop: '1.5rem', padding: '8px', background: 'rgba(255,255,255,0.05)', borderRadius: '8px', width: '100%' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                <span>Audio Env:</span>
                                <strong style={{ color: audioClass === 'Silence' ? '#10b981' : audioClass === 'Noise/Speech' ? '#ef4444' : '#f59e0b' }}>
                                    {audioClass}
                                </strong>
                            </div>
                        </div>
                    </div>

                    <div className="glass-panel">
                        <h3>Activity Stream</h3>
                        <div style={{ height: '150px', width: '100%', marginTop: '1rem' }}>
                            <ResponsiveContainer>
                                <AreaChart data={mouseHistory}>
                                    <defs>
                                        <linearGradient id="colorVal" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="#6366f1" stopOpacity={0.8} />
                                            <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                                        </linearGradient>
                                    </defs>
                                    <Area type="monotone" dataKey="value" stroke="#6366f1" fill="url(#colorVal)" />
                                    <Tooltip contentStyle={{ background: '#0f172a', border: '1px solid #333' }} itemStyle={{ color: '#fff' }} />
                                </AreaChart>
                            </ResponsiveContainer>
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '1rem', marginTop: '1rem' }}>
                            <div className="metric-card">
                                <span className="metric-value">{mouseSpeed}</span>
                                <span className="metric-label">Mouse px/s</span>
                            </div>
                            <div className="metric-card">
                                <span className="metric-value">{typingSpeed}</span>
                                <span className="metric-label">Typing KPM</span>
                            </div>
                            <div className="metric-card">
                                <span className="metric-value">{idleTime}s</span>
                                <span className="metric-label">Idle</span>
                            </div>
                        </div>
                    </div>

                    <div className="glass-panel" style={{ flex: 1 }}>
                        <h3>System Logs</h3>
                        <div className="notif-list" style={{ height: '150px', fontSize: '0.85rem' }}>
                            {activityLog.map(log => (
                                <div key={log.id} style={{ padding: '4px 0', borderBottom: '1px solid rgba(255,255,255,0.05)', color: log.type === 'error' ? 'var(--danger)' : log.type === 'success' ? 'var(--success)' : 'var(--text-muted)' }}>
                                    <span style={{ opacity: 0.5, marginRight: '8px' }}>{log.timestamp}</span>
                                    {log.message}
                                </div>
                            ))}
                        </div>
                    </div>
                </section>

                {/* RIGHT COLUMN: Notifications */}
                <section className="col-right">
                    <div className="glass-panel">
                        <h3><span className="icon">🔔</span> Incoming</h3>
                        <div style={{ display: 'flex', gap: '0.5rem', margin: '1rem 0', flexWrap: 'wrap' }}>
                            <button className="tab" style={{ fontSize: '0.8rem', padding: '0.5rem 1rem' }} onClick={() => generateNotification('Chat')}>+ Chat</button>
                            <button className="tab" style={{ fontSize: '0.8rem', padding: '0.5rem 1rem' }} onClick={() => generateNotification('Email')}>+ Email</button>
                            <button className="tab" style={{ fontSize: '0.8rem', padding: '0.5rem 1rem' }} onClick={() => generateNotification('Urgent')}>+ Urgent</button>
                        </div>

                        <div className="notif-list">
                            {notifications.filter(n => !n.hidden).map(n => (
                                <div key={n.id} className={`notif-item ${n.decision}`}>
                                    <div style={{ flex: 1 }}>
                                        <div style={{ fontSize: '0.75rem', opacity: 0.7, textTransform: 'uppercase' }}>{n.type}</div>
                                        <div style={{ fontWeight: 500 }}>{n.title}</div>
                                    </div>
                                    <div style={{ fontSize: '0.7rem', fontWeight: 800, textTransform: 'uppercase', opacity: 0.8 }}>
                                        {n.decision}
                                    </div>
                                </div>
                            ))}
                            {notifications.length === 0 && <div style={{ textAlign: 'center', padding: '2rem', opacity: 0.5 }}>No notifications</div>}
                        </div>
                    </div>

                    {batchedNotifications.length > 0 && (
                        <div className="glass-panel" style={{ borderColor: 'var(--warning)' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <h3 style={{ color: 'var(--warning)' }}>📦 Batched ({batchedNotifications.length})</h3>
                                <button onClick={flushBatch} style={{ background: 'var(--warning)', border: 'none', padding: '6px 12px', borderRadius: '6px', fontWeight: 700, cursor: 'pointer', color: '#000' }}>
                                    Deliver
                                </button>
                            </div>
                        </div>
                    )}
                </section>
            </main>
        </div>
    )
}

export default App
