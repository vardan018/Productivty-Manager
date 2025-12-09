import sys
import os
sys.path.append(os.getcwd())
from models import init_db

if __name__ == "__main__":
    print(f"Initializing DB in {os.getcwd()}...")
    try:
        init_db()
        print("Success.")
    except Exception as e:
        print(f"Error: {e}")
