from typing import List, Tuple
from datetime import datetime, timedelta
from enum import Enum


class WorkloadLevel(str, Enum):
    LOW = "Low"
    MEDIUM = "Medium"
    HIGH = "High"


class NotificationDecision(str, Enum):
    ALLOW = "allow"
    BATCH = "batch"
    SUPPRESS = "suppress"


class WorkloadEstimator:
    """
    Estimates cognitive workload based on interaction signals.
    
    Thresholds are based on HCI research approximations:
    - Typing speed: Professional typists average 40-60 WPM (200-300 CPM)
    - Mouse speed: Active interaction typically 100-500 px/sec
    - Error rate: High cognitive load correlates with >10% backspace rate
    
    These thresholds can be tuned based on user studies.
    """
    
    MOUSE_SPEED_LOW = 50
    MOUSE_SPEED_HIGH = 300
    
    TYPING_SPEED_LOW = 30
    TYPING_SPEED_HIGH = 150
    
    ERROR_RATE_HIGH = 0.15
    
    IDLE_TIME_HIGH = 30.0
    
    HIGH_ACTIVITY_MODES = ["Deep Work", "Meeting"]
    MEDIUM_ACTIVITY_MODES = ["Email", "Writing"]
    LOW_ACTIVITY_MODES = ["Browsing", "Idle"]
    
    def __init__(self):
        self.current_level = WorkloadLevel.LOW
        self.reasoning = ""
    
    def estimate(
        self,
        avg_mouse_speed: float,
        avg_typing_speed: float,
        avg_error_rate: float,
        idle_time: float,
        task_mode: str,
        meeting_active: bool
    ) -> Tuple[WorkloadLevel, str]:
        """
        Estimate workload level based on aggregated interaction metrics.
        
        Returns:
            Tuple of (WorkloadLevel, reasoning_string)
        """
        reasons = []
        score = 0
        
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
        
        if score >= 4:
            self.current_level = WorkloadLevel.HIGH
        elif score >= 2:
            self.current_level = WorkloadLevel.MEDIUM
        else:
            self.current_level = WorkloadLevel.LOW
        
        self.reasoning = " + ".join(reasons) if reasons else "Low activity"
        self.reasoning += f" → {self.current_level.value} workload"
        
        return self.current_level, self.reasoning


class NotificationPolicyEngine:
    """
    Determines notification handling based on workload level.
    
    Policy Rules:
    - HIGH workload: Suppress all non-urgent, allow only Urgent
    - MEDIUM workload: Batch most notifications for later delivery
    - LOW workload: Allow all notifications immediately
    
    Notification Types by Priority:
    - Urgent: Always allowed (except in extreme cases)
    - Chat: Social, can be batched/suppressed
    - Email: Can wait, batch preferred
    - System: Low priority, suppress when busy
    """
    
    URGENT_TYPES = ["Urgent"]
    IMPORTANT_TYPES = ["Chat"]
    NORMAL_TYPES = ["Email", "System"]
    
    def __init__(self):
        self.current_policy = "Allow all"
    
    def get_policy_description(self, workload: WorkloadLevel) -> str:
        """Get human-readable policy description."""
        if workload == WorkloadLevel.HIGH:
            return "Suppress all except urgent"
        elif workload == WorkloadLevel.MEDIUM:
            return "Batch non-urgent"
        else:
            return "Allow all"
    
    def decide(
        self,
        notification_type: str,
        workload: WorkloadLevel
    ) -> Tuple[NotificationDecision, str]:
        """
        Decide how to handle a notification based on current workload.
        
        Returns:
            Tuple of (decision, reason)
        """
        self.current_policy = self.get_policy_description(workload)
        
        if workload == WorkloadLevel.HIGH:
            if notification_type in self.URGENT_TYPES:
                return NotificationDecision.ALLOW, f"Urgent notification allowed despite high workload"
            else:
                return NotificationDecision.SUPPRESS, f"Suppressed: high workload, non-urgent ({notification_type})"
        
        elif workload == WorkloadLevel.MEDIUM:
            if notification_type in self.URGENT_TYPES:
                return NotificationDecision.ALLOW, f"Urgent notification allowed"
            elif notification_type in self.IMPORTANT_TYPES:
                return NotificationDecision.BATCH, f"Batched: moderate workload, can wait ({notification_type})"
            else:
                return NotificationDecision.BATCH, f"Batched: moderate workload ({notification_type})"
        
        else:
            return NotificationDecision.ALLOW, f"Allowed: low workload ({notification_type})"


workload_estimator = WorkloadEstimator()
policy_engine = NotificationPolicyEngine()
