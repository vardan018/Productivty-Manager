import subprocess
import os
import sys
import time
import signal

def run_servers():
    backend_process = None
    frontend_process = None
    
    def cleanup(signum, frame):
        print("\nShutting down servers...")
        if backend_process:
            backend_process.terminate()
        if frontend_process:
            frontend_process.terminate()
        sys.exit(0)
    
    signal.signal(signal.SIGINT, cleanup)
    signal.signal(signal.SIGTERM, cleanup)
    
    print("Starting backend server on port 8000...")
    backend_env = os.environ.copy()
    backend_process = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000", "--reload"],
        cwd="backend",
        env=backend_env
    )
    
    time.sleep(2)
    
    print("Starting frontend dev server on port 5000...")
    frontend_env = os.environ.copy()
    # Force arm64 execution to match installed node modules if python is x86_64
    frontend_cmd = ["arch", "-arm64", "npm", "run", "dev"]
    frontend_process = subprocess.Popen(
        frontend_cmd,
        cwd="frontend",
        env=frontend_env
    )
    
    try:
        while True:
            if backend_process.poll() is not None:
                print("Backend server stopped unexpectedly")
                break
            if frontend_process.poll() is not None:
                print("Frontend server stopped unexpectedly")
                break
            time.sleep(1)
    except KeyboardInterrupt:
        cleanup(None, None)

if __name__ == "__main__":
    run_servers()
