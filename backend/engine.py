from typing import List, Tuple
from datetime import datetime, timedelta
from enum import Enum


class WorkloadLevel(str, Enum):
    LOW = "Low"
    MEDIUM = "Medium"
    HIGH = "High"


class DistractionLevel(str, Enum):
    LOW = "Low"
    MEDIUM = "Medium"
    HIGH = "High"


class NotificationDecision(str, Enum):
    ALLOW = "allow"
    BATCH = "batch"
    SUPPRESS = "suppress"


class WorkloadEstimator:
    """
    Estimates cognitive workload based on multi-modal interaction signals.
    
    Signals include:
    - Mouse and keyboard activity
    - Facial expressions and attention (via camera)
    - Audio levels and speaking detection (via microphone)
    - Tab visibility and productivity tracking
    
    Thresholds are based on HCI research approximations.
    """
    
    MOUSE_SPEED_LOW = 50
    MOUSE_SPEED_HIGH = 300
    
    TYPING_SPEED_LOW = 30
    TYPING_SPEED_HIGH = 150
    
    ERROR_RATE_HIGH = 0.15
    
    IDLE_TIME_HIGH = 30.0
    
    ATTENTION_LOW = 0.5
    ATTENTION_HIGH = 0.8
    
    STRESSED_EMOTIONS = ["angry", "sad", "fearful", "disgusted"]
    FOCUSED_EMOTIONS = ["neutral", "happy"]
    DISTRACTED_EMOTIONS = ["surprised"]
    
    AUDIO_LEVEL_HIGH = 0.5
    
    HIGH_ACTIVITY_MODES = ["Deep Work", "Meeting", "Coding"]
    MEDIUM_ACTIVITY_MODES = ["Email", "Writing", "Studying"]
    LOW_ACTIVITY_MODES = ["Browsing", "Idle"]
    
    UNPRODUCTIVE_CATEGORIES = ["entertainment", "social_media", "gaming", "streaming"]
    
    def __init__(self):
        self.current_level = WorkloadLevel.LOW
        self.reasoning = ""
        self.distraction_level = DistractionLevel.LOW
        self.productivity_score = 1.0
    
    def estimate(
        self,
        avg_mouse_speed: float,
        avg_typing_speed: float,
        avg_error_rate: float,
        idle_time: float,
        task_mode: str,
        meeting_active: bool,
        face_detected: bool = True,
        dominant_emotion: str = "neutral",
        attention_score: float = 1.0,
        audio_level: float = 0.0,
        speaking_detected: bool = False,
        tab_visible: bool = True,
        tab_productive: bool = True,
        current_site_category: str = "productive",
        focus_time: float = 0.0,
        distraction_count: int = 0
    ) -> Tuple[WorkloadLevel, str]:
        """
        Estimate workload level based on multi-modal interaction metrics.
        
        Returns:
            Tuple of (WorkloadLevel, reasoning_string)
        """
        reasons = []
        score = 0
        distraction_score = 0
        
        if not tab_visible:
            reasons.append("Tab not visible")
            distraction_score += 2
        
        if not tab_productive or current_site_category in self.UNPRODUCTIVE_CATEGORIES:
            reasons.append(f"Unproductive site ({current_site_category})")
            distraction_score += 3
            self.distraction_level = DistractionLevel.HIGH
        
        if distraction_count > 5:
            reasons.append(f"High distractions ({distraction_count})")
            distraction_score += 2
        
        if not face_detected and tab_visible:
            reasons.append("User not at screen")
            distraction_score += 2
        
        if face_detected and attention_score < self.ATTENTION_LOW:
            reasons.append(f"Low attention ({attention_score:.0%})")
            distraction_score += 2
        elif face_detected and attention_score > self.ATTENTION_HIGH:
            reasons.append(f"High focus ({attention_score:.0%})")
            score += 1
        
        if face_detected and dominant_emotion in self.STRESSED_EMOTIONS:
            reasons.append(f"Stressed ({dominant_emotion})")
            score += 2
        
        if speaking_detected and not meeting_active:
            reasons.append("Speaking (possible distraction)")
            distraction_score += 1
        
        if distraction_score >= 4:
            self.distraction_level = DistractionLevel.HIGH
            self.productivity_score = 0.3
        elif distraction_score >= 2:
            self.distraction_level = DistractionLevel.MEDIUM
            self.productivity_score = 0.6
        else:
            self.distraction_level = DistractionLevel.LOW
            self.productivity_score = 1.0
        
        if idle_time > self.IDLE_TIME_HIGH:
            reasons.append(f"High idle time ({idle_time:.0f}s)")
            self.current_level = WorkloadLevel.LOW
            self.reasoning = " + ".join(reasons) + " → Low workload"
            return self.current_level, self.reasoning
        
        if meeting_active:
            reasons.append("Meeting active")
            score += 3
        
        if task_mode in self.HIGH_ACTIVITY_MODES:
            reasons.append(f"'{task_mode}' mode")
            score += 2
        elif task_mode in self.MEDIUM_ACTIVITY_MODES:
            reasons.append(f"'{task_mode}' mode")
            score += 1
        
        if avg_typing_speed > self.TYPING_SPEED_HIGH:
            reasons.append(f"High typing ({avg_typing_speed:.0f} KPM)")
            score += 2
        elif avg_typing_speed > self.TYPING_SPEED_LOW:
            reasons.append(f"Moderate typing ({avg_typing_speed:.0f} KPM)")
            score += 1
        
        if avg_error_rate > self.ERROR_RATE_HIGH:
            reasons.append(f"High error rate ({avg_error_rate*100:.0f}%)")
            score += 2
        
        if avg_mouse_speed > self.MOUSE_SPEED_HIGH:
            reasons.append(f"High mouse activity ({avg_mouse_speed:.0f} px/s)")
            score += 1
        elif avg_mouse_speed > self.MOUSE_SPEED_LOW:
            reasons.append(f"Moderate mouse activity ({avg_mouse_speed:.0f} px/s)")
            score += 0.5
        
        if focus_time > 1800:
            reasons.append(f"Deep focus ({focus_time/60:.0f} min)")
            score += 1
        
        if score >= 4:
            self.current_level = WorkloadLevel.HIGH
        elif score >= 2:
            self.current_level = WorkloadLevel.MEDIUM
        else:
            self.current_level = WorkloadLevel.LOW
        
        self.reasoning = " + ".join(reasons) if reasons else "Low activity"
        self.reasoning += f" → {self.current_level.value} workload"
        
        return self.current_level, self.reasoning
    
    def get_distraction_info(self) -> Tuple[DistractionLevel, float]:
        """Get current distraction level and productivity score."""
        return self.distraction_level, self.productivity_score


class NotificationPolicyEngine:
    """
    Determines notification handling based on workload and distraction levels.
    
    Enhanced policy considers:
    - Cognitive workload from activity
    - Distraction patterns from camera/tab tracking
    - Productivity context
    """
    
    URGENT_TYPES = ["Urgent"]
    IMPORTANT_TYPES = ["Chat"]
    NORMAL_TYPES = ["Email", "System"]
    
    def __init__(self):
        self.current_policy = "Allow all"
    
    def get_policy_description(self, workload: WorkloadLevel, distraction: DistractionLevel = DistractionLevel.LOW) -> str:
        """Get human-readable policy description."""
        if distraction == DistractionLevel.HIGH:
            return "Focus mode - minimal interruptions"
        elif workload == WorkloadLevel.HIGH:
            return "Suppress all except urgent"
        elif workload == WorkloadLevel.MEDIUM:
            return "Batch non-urgent"
        else:
            return "Allow all"
    
    def decide(
        self,
        notification_type: str,
        workload: WorkloadLevel,
        distraction: DistractionLevel = DistractionLevel.LOW
    ) -> Tuple[NotificationDecision, str]:
        """
        Decide how to handle a notification based on workload and distraction.
        """
        self.current_policy = self.get_policy_description(workload, distraction)
        
        if distraction == DistractionLevel.HIGH:
            if notification_type in self.URGENT_TYPES:
                return NotificationDecision.ALLOW, "Urgent allowed during distraction"
            return NotificationDecision.SUPPRESS, "Suppressed: user is distracted"
        
        if workload == WorkloadLevel.HIGH:
            if notification_type in self.URGENT_TYPES:
                return NotificationDecision.ALLOW, "Urgent notification allowed despite high workload"
            else:
                return NotificationDecision.SUPPRESS, f"Suppressed: high workload, non-urgent ({notification_type})"
        
        elif workload == WorkloadLevel.MEDIUM:
            if notification_type in self.URGENT_TYPES:
                return NotificationDecision.ALLOW, "Urgent notification allowed"
            elif notification_type in self.IMPORTANT_TYPES:
                return NotificationDecision.BATCH, f"Batched: moderate workload, can wait ({notification_type})"
            else:
                return NotificationDecision.BATCH, f"Batched: moderate workload ({notification_type})"
        
        else:
            return NotificationDecision.ALLOW, f"Allowed: low workload ({notification_type})"


workload_estimator = WorkloadEstimator()
policy_engine = NotificationPolicyEngine()
