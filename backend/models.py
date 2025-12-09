from sqlalchemy import create_engine, Column, Integer, Float, String, Boolean, DateTime, JSON
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker
from datetime import datetime

DATABASE_URL = "sqlite:///./notification_system.db"

engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


class InteractionSample(Base):
    __tablename__ = "interaction_samples"
    
    id = Column(Integer, primary_key=True, index=True)
    timestamp = Column(DateTime, default=datetime.utcnow)
    mouse_speed = Column(Float, default=0.0)
    typing_speed = Column(Float, default=0.0)
    error_rate = Column(Float, default=0.0)
    idle_time = Column(Float, default=0.0)
    task_mode = Column(String, default="Browsing")
    meeting_active = Column(Boolean, default=False)
    
    face_detected = Column(Boolean, default=False)
    dominant_emotion = Column(String, default="neutral")
    attention_score = Column(Float, default=1.0)
    
    audio_level = Column(Float, default=0.0)
    speaking_detected = Column(Boolean, default=False)
    
    tab_visible = Column(Boolean, default=True)
    tab_productive = Column(Boolean, default=True)
    current_site_category = Column(String, default="productive")
    focus_time = Column(Float, default=0.0)
    distraction_count = Column(Integer, default=0)


class Notification(Base):
    __tablename__ = "notifications"
    
    id = Column(Integer, primary_key=True, index=True)
    title = Column(String, nullable=False)
    type = Column(String, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    decision = Column(String, nullable=False)
    delivered_at = Column(DateTime, nullable=True)
    workload_level = Column(String, default="Low")


class EvaluationResponse(Base):
    __tablename__ = "evaluation_responses"
    
    id = Column(Integer, primary_key=True, index=True)
    timestamp = Column(DateTime, default=datetime.utcnow)
    mental_demand = Column(Integer, default=3)
    temporal_demand = Column(Integer, default=3)
    effort = Column(Integer, default=3)
    frustration = Column(Integer, default=3)
    performance = Column(Integer, default=3)
    usefulness_score = Column(Integer, default=3)
    non_intrusiveness_score = Column(Integer, default=3)
    overall_satisfaction = Column(Integer, default=3)
    comments = Column(String, nullable=True)


class WorkloadHistory(Base):
    __tablename__ = "workload_history"
    
    id = Column(Integer, primary_key=True, index=True)
    timestamp = Column(DateTime, default=datetime.utcnow)
    workload_level = Column(String, nullable=False)
    mouse_speed_avg = Column(Float, default=0.0)
    typing_speed_avg = Column(Float, default=0.0)
    error_rate_avg = Column(Float, default=0.0)
    attention_score = Column(Float, default=1.0)
    productivity_score = Column(Float, default=1.0)
    distraction_level = Column(String, default="Low")


class DistractionEvent(Base):
    __tablename__ = "distraction_events"
    
    id = Column(Integer, primary_key=True, index=True)
    timestamp = Column(DateTime, default=datetime.utcnow)
    event_type = Column(String, nullable=False)
    site_category = Column(String, nullable=True)
    duration = Column(Float, default=0.0)


class SystemActivity(Base):
    __tablename__ = "system_activity"
    
    id = Column(Integer, primary_key=True, index=True)
    timestamp = Column(DateTime, default=datetime.utcnow)
    app_name = Column(String, nullable=False)
    window_title = Column(String, nullable=True)
    category = Column(String, default="Neutral")


def init_db():
    Base.metadata.create_all(bind=engine)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
