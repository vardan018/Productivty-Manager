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
    EvaluationResponse, WorkloadHistory
)
from engine import (
    workload_estimator, policy_engine, 
    WorkloadLevel, NotificationDecision
)

app = FastAPI(title="Context-Aware Notification System")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

init_db()


class InteractionData(BaseModel):
    mouse_speed: float = 0.0
    typing_speed: float = 0.0
    error_rate: float = 0.0
    idle_time: float = 0.0
    task_mode: str = "Browsing"
    meeting_active: bool = False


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


class WorkloadResponse(BaseModel):
    level: str
    reasoning: str
    policy: str


@app.post("/api/interaction")
def log_interaction(data: InteractionData, db: Session = Depends(get_db)):
    """Log interaction sample from frontend."""
    sample = InteractionSample(
        mouse_speed=data.mouse_speed,
        typing_speed=data.typing_speed,
        error_rate=data.error_rate,
        idle_time=data.idle_time,
        task_mode=data.task_mode,
        meeting_active=data.meeting_active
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
        idle_time = data.idle_time
        task_mode = data.task_mode
        meeting_active = data.meeting_active
    else:
        avg_mouse = data.mouse_speed
        avg_typing = data.typing_speed
        avg_error = data.error_rate
        idle_time = data.idle_time
        task_mode = data.task_mode
        meeting_active = data.meeting_active
    
    level, reasoning = workload_estimator.estimate(
        avg_mouse, avg_typing, avg_error, 
        idle_time, task_mode, meeting_active
    )
    
    history = WorkloadHistory(
        workload_level=level.value,
        mouse_speed_avg=avg_mouse,
        typing_speed_avg=avg_typing,
        error_rate_avg=avg_error
    )
    db.add(history)
    db.commit()
    
    return {
        "status": "logged",
        "workload": {
            "level": level.value,
            "reasoning": reasoning,
            "policy": policy_engine.get_policy_description(level)
        }
    }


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
        idle_time = latest.idle_time
        task_mode = latest.task_mode
        meeting_active = latest.meeting_active
    else:
        avg_mouse = 0
        avg_typing = 0
        avg_error = 0
        idle_time = 60
        task_mode = "Browsing"
        meeting_active = False
    
    workload, _ = workload_estimator.estimate(
        avg_mouse, avg_typing, avg_error,
        idle_time, task_mode, meeting_active
    )
    
    decision, reason = policy_engine.decide(request.type, workload)
    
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
    """Get analytics summary."""
    notifications = db.query(Notification).all()
    evaluations = db.query(EvaluationResponse).all()
    workload_history = db.query(WorkloadHistory).order_by(
        WorkloadHistory.timestamp.desc()
    ).limit(100).all()
    
    total = len(notifications)
    allowed = len([n for n in notifications if n.decision == "allow"])
    batched = len([n for n in notifications if n.decision == "batch"])
    suppressed = len([n for n in notifications if n.decision == "suppress"])
    
    workload_counts = {"Low": 0, "Medium": 0, "High": 0}
    for w in workload_history:
        if w.workload_level in workload_counts:
            workload_counts[w.workload_level] += 1
    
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
        "workload_timeline": [
            {
                "timestamp": w.timestamp.isoformat(),
                "level": w.workload_level,
                "mouse_speed": w.mouse_speed_avg,
                "typing_speed": w.typing_speed_avg
            }
            for w in reversed(workload_history)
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
    """Get current workload estimate."""
    samples = db.query(InteractionSample).filter(
        InteractionSample.timestamp >= datetime.utcnow() - timedelta(seconds=60)
    ).all()
    
    if samples:
        avg_mouse = sum(s.mouse_speed for s in samples) / len(samples)
        avg_typing = sum(s.typing_speed for s in samples) / len(samples)
        avg_error = sum(s.error_rate for s in samples) / len(samples)
        latest = samples[-1]
        idle_time = latest.idle_time
        task_mode = latest.task_mode
        meeting_active = latest.meeting_active
    else:
        avg_mouse = 0
        avg_typing = 0
        avg_error = 0
        idle_time = 60
        task_mode = "Browsing"
        meeting_active = False
    
    level, reasoning = workload_estimator.estimate(
        avg_mouse, avg_typing, avg_error,
        idle_time, task_mode, meeting_active
    )
    
    return {
        "level": level.value,
        "reasoning": reasoning,
        "policy": policy_engine.get_policy_description(level),
        "metrics": {
            "avg_mouse_speed": avg_mouse,
            "avg_typing_speed": avg_typing,
            "avg_error_rate": avg_error,
            "idle_time": idle_time,
            "task_mode": task_mode,
            "meeting_active": meeting_active
        }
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
