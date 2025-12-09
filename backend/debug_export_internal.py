import sys
import os
sys.path.append(os.getcwd())
from datetime import datetime
from exporter import export_session_data

if __name__ == "__main__":
    try:
        print("Testing export internal...")
        start = "2023-10-27T10:00:00.000Z" # Simulating the curl input
        path = export_session_data(start)
        if path:
            print(f"SUCCESS: Exported to {path}")
        else:
            print("FAILURE: Export returned None")
    except Exception as e:
        print(f"CRITICAL EXCEPTION: {e}")
