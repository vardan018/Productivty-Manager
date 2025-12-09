import time
import threading
import Quartz
from sqlalchemy.orm import Session
from datetime import datetime
from models import SystemActivity, SessionLocal

# Productivity categorization
PRODUCTIVE_APPS = ["Code", "PyCharm", "Terminal", "iTerm2", "Slack", "Discord", "Zoom", "Microsoft Word", "Notion", "Figma"]
DISTRACTION_APPS = ["Google Chrome", "Safari", "Spotify", "Messages"]

# For browsers, we might want to check window titles if possible, but for now stick to App Name
# Note: Chrome window titles require AppleScript which is slower/more intrusive. Quartz gives App Name easily.

class SystemMonitor:
    def __init__(self):
        self.running = False
        self.thread = None
        self.last_app = None
        self.last_title = None
        self.last_windows = []

    def start(self):
        if self.running:
            return
        self.running = True
        self.thread = threading.Thread(target=self._monitor_loop, daemon=True)
        self.thread.start()
        print("System Monitor started (macOS Quartz)")

    def stop(self):
        self.running = False
        if self.thread:
            self.thread.join()
            
    def _get_browser_tab(self, app_name):
        """Use AppleScript to get the active tab title for supported browsers."""
        try:
            script = ""
            if "Google Chrome" in app_name or "Chromium" in app_name or "Brave" in app_name:
                # Chrome requires "Allow JavaScript from Apple Events" to be On for some queries, 
                # but "title of active tab" usually works if Automation permission is granted.
                script = 'tell application "' + app_name + '" to get title of active tab of front window'
            elif "Safari" in app_name:
                script = 'tell application "Safari" to get name of current tab of front window'
            elif "Arc" in app_name:
                # Arc specific AppleScript
                script = 'tell application "Arc" to get title of active tab of front window'
            
            if script:
                # Run AppleScript via osascript
                import subprocess
                result = subprocess.run(
                    ['osascript', '-e', script], 
                    capture_output=True, text=True, timeout=2
                )
                if result.returncode == 0:
                    title = result.stdout.strip()
                    # print(f"[Monitor] {app_name} tab: {title}") # Debug
                    return title
                else:
                    print(f"[Monitor] AppleScript failed for {app_name}: {result.stderr.strip()}")
        except Exception as e:
            print(f"[Monitor] AppleScript exception for {app_name}: {e}")
            pass 
            
        return ""

    def _get_all_windows(self):
        try:
            # Quartz.CGWindowListCopyWindowInfo returns a list of windows
            window_list = Quartz.CGWindowListCopyWindowInfo(
                Quartz.kCGWindowListOptionOnScreenOnly | Quartz.kCGWindowListExcludeDesktopElements, 
                Quartz.kCGNullWindowID
            )
            
            open_windows = []
            for window in window_list:
                # Layer 0 is normal application windows
                if window.get('kCGWindowLayer', 0) == 0:
                     owner_name = window.get('kCGWindowOwnerName', 'Unknown')
                     window_name = window.get('kCGWindowName', '')
                     
                     if owner_name not in ["Window Server", "Control Center", "Notification Center", "Dock", "SystemUIServer"]:
                         
                         # ENHANCEMENT: If it's a browser, try to get the real tab title
                         # This requires Accessibility Permissions. If denied, it falls back to window_name.
                         if any(b in owner_name for b in ["Google Chrome", "Safari", "Arc"]):
                             real_title = self._get_browser_tab(owner_name)
                             if real_title:
                                 window_name = real_title
                                 
                         open_windows.append({
                             "app_name": owner_name,
                             "window_title": window_name or ""
                         })
            return open_windows
            
        except Exception as e:
            print(f"Error getting windows: {e}")
            return []

    def _get_active_app_info(self):
        """Get active app and window title using NSWorkspace + AppleScript/Quartz."""
        try:
            from AppKit import NSWorkspace
            active_app = NSWorkspace.sharedWorkspace().frontmostApplication()
            if not active_app:
                return None
            
            app_name = active_app.localizedName()
            
            # Get Window Title
            # AppleScript is best for browsers, Quartz for others
            window_title = ""
            
            if app_name in ["Google Chrome", "Safari", "Arc", "Firefox", "Brave Browser"]:
                window_title = self._get_browser_tab(app_name)
            
            if not window_title:
                # Fallback to Quartz for non-browsers or if AppleScript failed
                # Find the window belonging to this app
                pid = active_app.processIdentifier()
                options = Quartz.kCGWindowListOptionOnScreenOnly | Quartz.kCGWindowListExcludeDesktopElements
                window_list = Quartz.CGWindowListCopyWindowInfo(options, Quartz.kCGNullWindowID)
                
                for w in window_list:
                    if w.get('kCGWindowOwnerPID') == pid:
                        # Ensure it's not a weird overlay
                        if w.get('kCGWindowLayer', 0) == 0:
                            window_title = w.get('kCGWindowName', '')
                            if window_title: 
                                break
                                
            return {
                "app_name": app_name,
                "window_title": window_title or ""
            }
            
        except ImportError:
            # Fallback for non-macOS or missing AppKit
            print("AppKit not found, falling back to Quartz only")
            windows = self._get_all_windows()
            return windows[0] if windows else None
        except Exception as e:
            print(f"Error getting active app: {e}")
            return None

    def _monitor_loop(self):
        db: Session = SessionLocal()
        try:
            while self.running:
                # Get ALL windows for the UI list
                all_w = self._get_all_windows()
                self.last_windows = all_w
                
                # Get ACTIVE app for tracking
                active_data = self._get_active_app_info()
                
                if active_data:
                    category = "Neutral"
                    app_name = active_data['app_name']
                    title = active_data['window_title']
                    
                    # Ignore Agent/IDE internal windows if desired, or keep them.
                    # For cleaner logs during agent testing:
                    if app_name in ["Antigravity", "Electron"]:
                         time.sleep(2)
                         continue

                    # Enhanced Categorization
                    if any(p in app_name for p in PRODUCTIVE_APPS):
                        category = "Productive"
                    elif any(d in app_name for d in DISTRACTION_APPS):
                        category = "Distraction"
                        
                    # Title-based overrides
                    if "YouTube" in title or "Netflix" in title:
                        category = "Distraction"
                    elif "Google Docs" in title or "Notion" in title or "GitHub" in title or "Stack Overflow" in title or ".py" in title or ".js" in title:
                        category = "Productive"
                    
                    print(f"[Monitor] Active: {app_name} | Title: {title} | Cat: {category}")

                    new_entry = SystemActivity(
                        app_name=app_name,
                        window_title=title,
                        category=category,
                        timestamp=datetime.utcnow()
                    )
                    db.add(new_entry)
                    db.commit()
                
                time.sleep(2) # Poll every 2 seconds
                
        except Exception as e:
            print(f"Monitor loop error: {e}")
        finally:
            db.close()

# Global instance
monitor = SystemMonitor()
