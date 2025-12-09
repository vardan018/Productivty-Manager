import { useEffect, useState } from 'react'

const GazeTracker = ({ onGazeUpdate }) => {
    const [calibrating, setCalibrating] = useState(false)

    useEffect(() => {
        // Load WebGazer from window if managed by script tag, or import if installed
        const loadWebGazer = async () => {
            if (!window.webgazer) {
                console.warn("WebGazer not found on window (might need <script> tag if npm failed)")
                return
            }

            await window.webgazer.setRegression('ridge')
                .setGazeListener((data, clock) => {
                    if (data == null) return;
                    if (onGazeUpdate) onGazeUpdate({ x: data.x, y: data.y })
                })
                .begin()

            window.webgazer.showVideoPreview(true)
                .showPredictionPoints(true)
                .applyKalmanFilter(true)

            console.log("WebGazer started")
        }

        // Delay slightly to ensure script load if any
        setTimeout(loadWebGazer, 1000)

        return () => {
            if (window.webgazer) window.webgazer.end()
        }
    }, [])

    return (
        <div className="gaze-tracker-controls">
            {/* Calibration dots could be added here overlaying the screen */}
        </div>
    )
}

export default GazeTracker
