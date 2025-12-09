import os
import csv
from datetime import datetime
from sqlalchemy.orm import Session
from models import InteractionSample, SystemActivity, Notification, SessionLocal

def export_session_data(start_time_iso: str):
    """
    Exports all data since start_time to a new folder in 'data/'
    Returns the absolute path to the folder.
    """
    db: Session = SessionLocal()
    try:
        # Create output directory
        base_dir = os.path.join(os.getcwd(), "data")
        timestamp = datetime.now().strftime("%Y-%m-%d_%H-%M-%S")
        output_dir = os.path.join(base_dir, f"session_{timestamp}")
        os.makedirs(output_dir, exist_ok=True)
        
        # Parse start time
        try:
            # Frontend sends ISO string (e.g., 2023-10-27T10:00:00.000Z)
            # SQLite stores naive UTC. We must ensure start_dt is naive.
            if start_time_iso.endswith('Z'):
                start_time_iso = start_time_iso[:-1]
            start_dt = datetime.fromisoformat(start_time_iso)
            # Remove tzinfo if present to match naive DB timestamps
            start_dt = start_dt.replace(tzinfo=None)
        except Exception as e:
            print(f"[Export] Time parse error: {e}, falling back to 1 hour ago")
            from datetime import timedelta
            start_dt = datetime.utcnow() - timedelta(hours=1)

        # 1. Export Interactions
        interactions = db.query(InteractionSample).filter(InteractionSample.timestamp >= start_dt).all()
        print(f"[Export] Found {len(interactions)} interaction samples to export")
        if interactions:
            path = os.path.join(output_dir, "interactions.csv")
            with open(path, "w", newline="") as f:
                writer = csv.writer(f)
                headers = [c.name for c in InteractionSample.__table__.columns]
                writer.writerow(headers)
                for row in interactions:
                    writer.writerow([getattr(row, c) for c in headers])
            print(f"[Export] Saved {path}")

        # 2. Export System Activity
        activities = db.query(SystemActivity).filter(SystemActivity.timestamp >= start_dt).all()
        print(f"[Export] Found {len(activities)} system activity records")
        if activities:
            path = os.path.join(output_dir, "system_activity.csv")
            with open(path, "w", newline="") as f:
                writer = csv.writer(f)
                headers = [c.name for c in SystemActivity.__table__.columns]
                writer.writerow(headers)
                for row in activities:
                    writer.writerow([getattr(row, c) for c in headers])
            print(f"[Export] Saved {path}")

        # 3. Export Notifications
        notifications = db.query(Notification).filter(Notification.created_at >= start_dt).all()
        print(f"[Export] Found {len(notifications)} notifications")
        if notifications:
            path = os.path.join(output_dir, "notifications.csv")
            with open(path, "w", newline="") as f:
                writer = csv.writer(f)
                headers = [c.name for c in Notification.__table__.columns]
                writer.writerow(headers)
                for row in notifications:
                    writer.writerow([getattr(row, c) for c in headers])
            print(f"[Export] Saved {path}")
                    
        return output_dir
        
    except Exception as e:
        print(f"[Export] FAILED: {e}")
        return None
    finally:
        db.close()
