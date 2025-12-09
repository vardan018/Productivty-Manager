from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime, timedelta
import os

from models import (
    init_db, get_db, InteractionSample, Notification, 
    EvaluationResponse, WorkloadHistory, DistractionEvent, SystemActivity
)
from monitor import monitor
from scoring import scorer
from exporter import export_session_data
from engine import (
    workload_estimator, policy_engine, 
    WorkloadLevel, NotificationDecision, DistractionLevel
)

app = FastAPI(title="Context-Aware Notification System")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class SessionStart(BaseModel):
    start_time: str

@app.post("/api/session/start")
def start_session(data: SessionStart):
    # For now, simplistic approach: just logging start
    return {"status": "started", "timestamp": data.start_time}

@app.post("/api/session/end")
def end_session(data: SessionStart):
    # Trigger export
    path = export_session_data(data.start_time)
    if path:
        return {"status": "exported", "path": str(path)}
    raise HTTPException(status_code=500, detail="Export failed")

init_db()

@app.on_event("startup")
def startup_event():
    monitor.start()

@app.on_event("shutdown")
def shutdown_event():
    monitor.stop()


class InteractionData(BaseModel):
    mouse_speed: float = 0.0
    typing_speed: float = 0.0
    error_rate: float = 0.0
    idle_time: float = 0.0
    task_mode: str = "Browsing"
    meeting_active: bool = False
    face_detected: bool = True
    dominant_emotion: str = "neutral"
    attention_score: float = 1.0
    audio_level: float = 0.0
    speaking_detected: bool = False
    tab_visible: bool = True
    tab_productive: bool = True
    current_site_category: str = "productive"
    focus_time: float = 0.0
    distraction_count: int = 0


class NotificationRequest(BaseModel):
    title: str
    type: str


class EvaluationData(BaseModel):
    mental_demand: int = 3
    temporal_demand: int = 3
    effort: int = 3
    frustration: int = 3
    performance: int = 3
    usefulness_score: int = 3
    non_intrusiveness_score: int = 3
    overall_satisfaction: int = 3
    comments: Optional[str] = None


class DistractionData(BaseModel):
    event_type: str
    site_category: Optional[str] = None
    duration: float = 0.0



@app.get("/api/system-activity/summary")
def get_system_summary(db: Session = Depends(get_db)):
    # Get activity from last hour
    hour_ago = datetime.utcnow() - timedelta(hours=1)
    activities = db.query(SystemActivity).filter(SystemActivity.timestamp > hour_ago).all()
    
    summary = {}
    for act in activities:
        if act.app_name not in summary:
            summary[act.app_name] = {"count": 0, "category": act.category}
        summary[act.app_name]["count"] += 1
        
    return summary

@app.get("/api/system-activity/latest")
def get_latest_activity(db: Session = Depends(get_db)):
    latest = db.query(SystemActivity).order_by(SystemActivity.timestamp.desc()).first()
    if not latest:
        return {"app_name": "Waiting...", "window_title": "", "category": "Neutral"}
    return {
        "app_name": latest.app_name,
        "window_title": latest.window_title,
        "category": latest.category
    }

@app.get("/api/system-activity/windows")
def get_all_windows():
    return {"windows": monitor.last_windows}


@app.post("/api/interaction")
def log_interaction(data: InteractionData, db: Session = Depends(get_db)):
    """Log interaction sample from frontend with multi-modal data."""
    print(f"[API] Received Interaction: Face={data.face_detected}, Audio={data.audio_level}, Mouse={data.mouse_speed}")
    sample = InteractionSample(
        mouse_speed=data.mouse_speed,
        typing_speed=data.typing_speed,
        error_rate=data.error_rate,
        idle_time=data.idle_time,
        task_mode=data.task_mode,
        meeting_active=data.meeting_active,
        face_detected=data.face_detected,
        dominant_emotion=data.dominant_emotion,
        attention_score=data.attention_score,
        audio_level=data.audio_level,
        speaking_detected=data.speaking_detected,
        tab_visible=data.tab_visible,
        tab_productive=data.tab_productive,
        current_site_category=data.current_site_category,
        focus_time=data.focus_time,
        distraction_count=data.distraction_count
    )
    db.add(sample)
    db.commit()
    
    samples = db.query(InteractionSample).filter(
        InteractionSample.timestamp >= datetime.utcnow() - timedelta(seconds=60)
    ).all()
    
    if samples:
        avg_mouse = sum(s.mouse_speed for s in samples) / len(samples)
        avg_typing = sum(s.typing_speed for s in samples) / len(samples)
        avg_error = sum(s.error_rate for s in samples) / len(samples)
        avg_attention = sum(s.attention_score for s in samples) / len(samples)
    else:
        avg_mouse = data.mouse_speed
        avg_typing = data.typing_speed
        avg_error = data.error_rate
        avg_attention = data.attention_score
    
    level, reasoning = workload_estimator.estimate(
        avg_mouse, avg_typing, avg_error, 
        data.idle_time, data.task_mode, data.meeting_active,
        data.face_detected, data.dominant_emotion, data.attention_score,
        data.audio_level, data.speaking_detected,
        data.tab_visible, data.tab_productive, data.current_site_category,
        data.focus_time, data.distraction_count
    )
    
    distraction_level, productivity_score = workload_estimator.get_distraction_info()
    
    history = WorkloadHistory(
        workload_level=level.value,
        mouse_speed_avg=avg_mouse,
        typing_speed_avg=avg_typing,
        error_rate_avg=avg_error,
        attention_score=avg_attention,
        productivity_score=productivity_score,
        distraction_level=distraction_level.value
    )
    db.add(history)
    db.commit()
    
    # Calculate Live Score
    # Fetch full system activity (including window title for context)
    latest_system_record = get_latest_activity(db)
    # Ensure it's a dictionary (since get_latest_activity returns a dict)
    system_data = latest_system_record if isinstance(latest_system_record, dict) else {
        "category": "Neutral", "app_name": "", "window_title": ""
    }
    
    score_result = scorer.calculate(data.dict(), system_data)
    print(f"[API] Live Score: {score_result['score']} | {score_result['factors']}")
    
    return {
        "status": "logged",
        "workload": {
            "level": level.value,
            "reasoning": reasoning,
            "policy": policy_engine.get_policy_description(level, distraction_level)
        },
        "distraction": {
            "level": distraction_level.value,
            "productivity_score": productivity_score
        },
        "live_score": score_result
    }


@app.post("/api/distraction")
def log_distraction(data: DistractionData, db: Session = Depends(get_db)):
    """Log distraction event."""
    event = DistractionEvent(
        event_type=data.event_type,
        site_category=data.site_category,
        duration=data.duration
    )
    db.add(event)
    db.commit()
    
    return {"status": "logged", "id": event.id}


@app.post("/api/notification")
def process_notification(request: NotificationRequest, db: Session = Depends(get_db)):
    """Process incoming notification and return decision."""
    samples = db.query(InteractionSample).filter(
        InteractionSample.timestamp >= datetime.utcnow() - timedelta(seconds=60)
    ).all()
    
    if samples:
        avg_mouse = sum(s.mouse_speed for s in samples) / len(samples)
        avg_typing = sum(s.typing_speed for s in samples) / len(samples)
        avg_error = sum(s.error_rate for s in samples) / len(samples)
        latest = samples[-1]
        
        workload, _ = workload_estimator.estimate(
            avg_mouse, avg_typing, avg_error,
            latest.idle_time, latest.task_mode, latest.meeting_active,
            latest.face_detected, latest.dominant_emotion, latest.attention_score,
            latest.audio_level, latest.speaking_detected,
            latest.tab_visible, latest.tab_productive, latest.current_site_category,
            latest.focus_time, latest.distraction_count
        )
    else:
        workload = WorkloadLevel.LOW
    
    distraction_level, _ = workload_estimator.get_distraction_info()
    decision, reason = policy_engine.decide(request.type, workload, distraction_level)
    
    notification = Notification(
        title=request.title,
        type=request.type,
        decision=decision.value,
        workload_level=workload.value,
        delivered_at=datetime.utcnow() if decision == NotificationDecision.ALLOW else None
    )
    db.add(notification)
    db.commit()
    
    return {
        "id": notification.id,
        "decision": decision.value,
        "reason": reason,
        "workload_level": workload.value
    }


@app.get("/api/batch")
def get_batched_notifications(db: Session = Depends(get_db)):
    """Get all batched notifications ready for delivery."""
    batched = db.query(Notification).filter(
        Notification.decision == "batch",
        Notification.delivered_at == None
    ).all()
    
    return {
        "count": len(batched),
        "notifications": [
            {
                "id": n.id,
                "title": n.title,
                "type": n.type,
                "created_at": n.created_at.isoformat()
            }
            for n in batched
        ]
    }


@app.post("/api/batch/deliver")
def deliver_batched_notifications(db: Session = Depends(get_db)):
    """Mark all batched notifications as delivered."""
    batched = db.query(Notification).filter(
        Notification.decision == "batch",
        Notification.delivered_at == None
    ).all()
    
    now = datetime.utcnow()
    for n in batched:
        n.delivered_at = now
    
    db.commit()
    
    return {
        "delivered_count": len(batched),
        "notifications": [
            {
                "id": n.id,
                "title": n.title,
                "type": n.type
            }
            for n in batched
        ]
    }


@app.post("/api/evaluation")
def submit_evaluation(data: EvaluationData, db: Session = Depends(get_db)):
    """Store evaluation form responses."""
    evaluation = EvaluationResponse(
        mental_demand=data.mental_demand,
        temporal_demand=data.temporal_demand,
        effort=data.effort,
        frustration=data.frustration,
        performance=data.performance,
        usefulness_score=data.usefulness_score,
        non_intrusiveness_score=data.non_intrusiveness_score,
        overall_satisfaction=data.overall_satisfaction,
        comments=data.comments
    )
    db.add(evaluation)
    db.commit()
    
    return {"status": "saved", "id": evaluation.id}


@app.get("/api/summary")
def get_summary(db: Session = Depends(get_db)):
    """Get analytics summary with distraction data."""
    notifications = db.query(Notification).all()
    evaluations = db.query(EvaluationResponse).all()
    workload_history = db.query(WorkloadHistory).order_by(
        WorkloadHistory.timestamp.desc()
    ).limit(100).all()
    distractions = db.query(DistractionEvent).order_by(
        DistractionEvent.timestamp.desc()
    ).limit(50).all()
    
    total = len(notifications)
    allowed = len([n for n in notifications if n.decision == "allow"])
    batched = len([n for n in notifications if n.decision == "batch"])
    suppressed = len([n for n in notifications if n.decision == "suppress"])
    
    workload_counts = {"Low": 0, "Medium": 0, "High": 0}
    distraction_counts = {"Low": 0, "Medium": 0, "High": 0}
    for w in workload_history:
        if w.workload_level in workload_counts:
            workload_counts[w.workload_level] += 1
        if hasattr(w, 'distraction_level') and w.distraction_level in distraction_counts:
            distraction_counts[w.distraction_level] += 1
    
    avg_productivity = 1.0
    if workload_history:
        scores = [w.productivity_score for w in workload_history if hasattr(w, 'productivity_score')]
        if scores:
            avg_productivity = sum(scores) / len(scores)
    
    avg_eval = None
    if evaluations:
        avg_eval = {
            "mental_demand": sum(e.mental_demand for e in evaluations) / len(evaluations),
            "temporal_demand": sum(e.temporal_demand for e in evaluations) / len(evaluations),
            "effort": sum(e.effort for e in evaluations) / len(evaluations),
            "frustration": sum(e.frustration for e in evaluations) / len(evaluations),
            "performance": sum(e.performance for e in evaluations) / len(evaluations),
            "usefulness": sum(e.usefulness_score for e in evaluations) / len(evaluations),
            "non_intrusiveness": sum(e.non_intrusiveness_score for e in evaluations) / len(evaluations),
            "satisfaction": sum(e.overall_satisfaction for e in evaluations) / len(evaluations),
        }
    
    return {
        "notifications": {
            "total": total,
            "allowed": allowed,
            "batched": batched,
            "suppressed": suppressed,
            "percentages": {
                "allowed": (allowed / total * 100) if total > 0 else 0,
                "batched": (batched / total * 100) if total > 0 else 0,
                "suppressed": (suppressed / total * 100) if total > 0 else 0,
            }
        },
        "workload_distribution": workload_counts,
        "distraction_distribution": distraction_counts,
        "avg_productivity": avg_productivity,
        "workload_timeline": [
            {
                "timestamp": w.timestamp.isoformat(),
                "level": w.workload_level,
                "mouse_speed": w.mouse_speed_avg,
                "typing_speed": w.typing_speed_avg,
                "attention": getattr(w, 'attention_score', 1.0),
                "productivity": getattr(w, 'productivity_score', 1.0)
            }
            for w in reversed(workload_history)
        ],
        "distractions": [
            {
                "id": d.id,
                "timestamp": d.timestamp.isoformat(),
                "event_type": d.event_type,
                "site_category": d.site_category,
                "duration": d.duration
            }
            for d in distractions[:20]
        ],
        "evaluations": {
            "count": len(evaluations),
            "averages": avg_eval,
            "responses": [
                {
                    "id": e.id,
                    "timestamp": e.timestamp.isoformat(),
                    "mental_demand": e.mental_demand,
                    "usefulness": e.usefulness_score,
                    "satisfaction": e.overall_satisfaction,
                    "comments": e.comments
                }
                for e in evaluations[-10:]
            ]
        }
    }


@app.get("/api/workload")
def get_current_workload(db: Session = Depends(get_db)):
    """Get current workload estimate with multi-modal metrics."""
    samples = db.query(InteractionSample).filter(
        InteractionSample.timestamp >= datetime.utcnow() - timedelta(seconds=60)
    ).all()
    
    if samples:
        avg_mouse = sum(s.mouse_speed for s in samples) / len(samples)
        avg_typing = sum(s.typing_speed for s in samples) / len(samples)
        avg_error = sum(s.error_rate for s in samples) / len(samples)
        latest = samples[-1]
        
        level, reasoning = workload_estimator.estimate(
            avg_mouse, avg_typing, avg_error,
            latest.idle_time, latest.task_mode, latest.meeting_active,
            latest.face_detected, latest.dominant_emotion, latest.attention_score,
            latest.audio_level, latest.speaking_detected,
            latest.tab_visible, latest.tab_productive, latest.current_site_category,
            latest.focus_time, latest.distraction_count
        )
        
        distraction_level, productivity_score = workload_estimator.get_distraction_info()
        
        return {
            "level": level.value,
            "reasoning": reasoning,
            "policy": policy_engine.get_policy_description(level, distraction_level),
            "distraction": {
                "level": distraction_level.value,
                "productivity_score": productivity_score
            },
            "metrics": {
                "avg_mouse_speed": avg_mouse,
                "avg_typing_speed": avg_typing,
                "avg_error_rate": avg_error,
                "idle_time": latest.idle_time,
                "task_mode": latest.task_mode,
                "meeting_active": latest.meeting_active,
                "face_detected": latest.face_detected,
                "attention_score": latest.attention_score,
                "dominant_emotion": latest.dominant_emotion,
                "tab_visible": latest.tab_visible,
                "tab_productive": latest.tab_productive
            }
        }
    
    return {
        "level": "Low",
        "reasoning": "No recent activity",
        "policy": "Allow all",
        "distraction": {"level": "Low", "productivity_score": 1.0},
        "metrics": {}
    }


frontend_path = os.path.join(os.path.dirname(__file__), "..", "frontend", "dist")
if os.path.exists(frontend_path):
    app.mount("/assets", StaticFiles(directory=os.path.join(frontend_path, "assets")), name="assets")
    
    @app.get("/{full_path:path}")
    async def serve_frontend(full_path: str):
        file_path = os.path.join(frontend_path, full_path)
        if os.path.isfile(file_path):
            return FileResponse(file_path)
        return FileResponse(os.path.join(frontend_path, "index.html"))


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
