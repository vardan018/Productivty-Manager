from models import SessionLocal, SystemActivity, InteractionSample

def check_db():
    db = SessionLocal()
    try:
        sys_count = db.query(SystemActivity).count()
        int_count = db.query(InteractionSample).count()
        print(f"DEBUG_DB_CHECK: SystemActivity Rows: {sys_count}")
        print(f"DEBUG_DB_CHECK: InteractionSample Rows: {int_count}")
        
        if sys_count > 0:
            last = db.query(SystemActivity).order_by(SystemActivity.id.desc()).first()
            print(f"DEBUG_DB_CHECK: Last Activity: {last.app_name} | {last.timestamp} (Type: {type(last.timestamp)})")
            
        if int_count > 0:
            last = db.query(InteractionSample).order_by(InteractionSample.id.desc()).first()
            print(f"DEBUG_DB_CHECK: Last Interaction: Mouse={last.mouse_speed} | {last.timestamp}")
            
    except Exception as e:
        print(f"DEBUG_DB_CHECK: ERROR: {e}")
    finally:
        db.close()

if __name__ == "__main__":
    check_db()
