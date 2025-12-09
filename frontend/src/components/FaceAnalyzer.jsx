import { useRef, useEffect, useState } from 'react'
import * as faceapi from 'face-api.js'

const FaceAnalyzer = ({ onEmotionUpdate, onAttentionUpdate }) => {
    const videoRef = useRef()
    const canvasRef = useRef()
    const [modelLoaded, setModelLoaded] = useState(false)
    const [error, setError] = useState(null)
    const [debugInfo, setDebugInfo] = useState("Initializing...")
    const [stats, setStats] = useState({ fps: 0, faces: 0, status: 'Idle' })

    useEffect(() => {
        const loadModels = async () => {
            try {
                setDebugInfo("Loading models...")
                const MODEL_URL = 'https://justadudewhohacks.github.io/face-api.js/models'
                await faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL)
                await faceapi.nets.faceExpressionNet.loadFromUri(MODEL_URL)
                setModelLoaded(true)
                setDebugInfo("Models loaded. Waiting for camera.")
            } catch (err) {
                console.error("Failed to load face-api models", err)
                setError("AI Models Missing")
            }
        }
        loadModels()
    }, [])

    const startVideo = () => {
        setDebugInfo("Requesting camera...")
        navigator.mediaDevices.getUserMedia({ video: {} })
            .then(stream => {
                if (videoRef.current) {
                    videoRef.current.srcObject = stream
                    setDebugInfo("Camera active.")
                }
            })
            .catch(err => {
                console.error(err)
                setError("Camera Permission Denied")
            })
    }

    // Removed internal startVideo logic as App.jsx handles it

    const handleVideoPlay = () => {
        const interval = setInterval(async () => {
            if (!videoRef.current || !canvasRef.current || !modelLoaded) {
                // setStats(s => ({ ...s, status: 'Waiting for Ref/Model' })) // Removed as per instruction
                return
            }

            if (videoRef.current.paused || videoRef.current.ended) {
                // setStats(s => ({ ...s, status: 'Video Paused' })) // Removed as per instruction
                return
            }

            try {
                // Ensure dimensions are valid
                if (videoRef.current.videoWidth === 0) {
                    // setStats(s => ({ ...s, status: 'Video Loading...' })) // Removed as per instruction
                    return
                }

                const detections = await faceapi.detectAllFaces(
                    videoRef.current,
                    new faceapi.TinyFaceDetectorOptions()
                ).withFaceExpressions()

                setStats(s => ({ ...s, status: 'Running', faces: detections ? detections.length : 0 }))

                if (detections && detections.length > 0) {
                    const d = detections[0]
                    const expressions = d.expressions
                    // Get dominant emotion
                    const dominant = Object.keys(expressions).reduce((a, b) => expressions[a] > expressions[b] ? a : b)

                    if (onEmotionUpdate) onEmotionUpdate(dominant, expressions)
                    if (onAttentionUpdate) onAttentionUpdate(1.0)

                    // Draw (Disabled as per user request to remove blue overlay)
                    const ctx = canvasRef.current.getContext('2d')
                    ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height)
                    // const dims = faceapi.matchDimensions(canvasRef.current, videoRef.current, true)
                    // faceapi.draw.drawDetections(canvasRef.current, faceapi.resizeResults(detections, dims))

                } else {
                    if (onEmotionUpdate) onEmotionUpdate('neutral', {})
                    if (onAttentionUpdate) onAttentionUpdate(0.0)
                    const ctx = canvasRef.current.getContext('2d')
                    ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height)
                }
            } catch (e) {
                console.error(e)
                // setStats(s => ({ ...s, status: `Error: ${ e.message } ` })) // Removed as per instruction
            }
        }, 100) // Faster interval for smoother tracking
        return () => clearInterval(interval)
    }

    // Force trigger play handler if video is already playing
    // This useEffect is removed as per instruction, as startVideo will handle stream
    // useEffect(() => {
    //     if (inputStream && videoRef.current && !videoRef.current.paused) {
    //         handleVideoPlay()
    //     }
    // }, [inputStream, modelLoaded])

    return (
        <div style={{
            width: '100%',
            height: '100%',
            position: 'relative',
            background: 'black',
            borderRadius: '8px',
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center'
        }}>
            {error && (
                <div style={{
                    position: 'absolute', top: '8px', left: '8px',
                    color: '#ef4444', zIndex: 10,
                    background: 'rgba(0,0,0,0.5)', padding: '2px 4px',
                    borderRadius: '4px', fontFamily: 'monospace', fontSize: '12px'
                }}>
                    {error}
                </div>
            )}

            {/* Debug Overlay Removed */}

            {!modelLoaded && !error && (
                <div style={{ position: 'absolute', color: 'rgba(255,255,255,0.5)', fontSize: '12px', fontFamily: 'monospace' }}>
                    {debugInfo}
                </div>
            )}

            <video
                ref={videoRef}
                autoPlay
                muted
                onPlay={handleVideoPlay}
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
            <canvas ref={canvasRef} style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }} />

            <button
                onClick={startVideo}
                style={{
                    position: 'absolute',
                    bottom: '16px',
                    right: '16px',
                    zIndex: 20,
                    padding: '6px 12px',
                    background: 'rgba(255,255,255,0.1)',
                    color: 'rgba(255,255,255,0.8)',
                    fontSize: '12px',
                    borderRadius: '4px',
                    border: '1px solid rgba(255,255,255,0.1)',
                    backdropFilter: 'blur(4px)',
                    cursor: 'pointer'
                }}
            >
                Start Camera
            </button>
        </div>
    )
}

export default FaceAnalyzer

