from datetime import datetime
from backend.exporter import export_session_data

try:
    print("Testing export...")
    # Use a dummy ISO time
    start = datetime.utcnow().isoformat() + "Z"
    path = export_session_data(start)
    if path:
        print(f"SUCCESS: Exported to {path}")
    else:
        print("FAILURE: Export returned None")
except Exception as e:
    print(f"CRITICAL EXCEPTION: {e}")
