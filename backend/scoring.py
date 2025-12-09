from datetime import datetime

class ProductivityScorer:
    def __init__(self):
        self.flow_momentum = 0
        self.last_update = datetime.now()
        self.high_score_streak = 0

    def calculate(self, data: dict, system_activity: dict) -> dict:
        """
        Calculate Flow-Based Productivity Score (0-100).
        Based on:
        - Context (40%): App/Tab Category (Productive vs Distraction)
        - Focus (30%): Face Presence + Visual Attention + Emotion
        - Engagement (20%): Input Activity (Mouse/Keyboard)
        - Environment (10%): Audio Levels
        """
        
        scores = {}
        factors = []
        
        # ---------------------------------------------------------
        # 1. CONTEXT SCORE (Weight: 40%)
        # ---------------------------------------------------------
        ctx_score = 50 # Neutral start
        category = system_activity.get('category', 'Neutral')
        app_name = system_activity.get('app_name', '')
        title = system_activity.get('window_title', '')
        
        if category == 'Productive':
            ctx_score = 100
            factors.append("Context: Deep Work App")
        elif category == 'Distraction':
            ctx_score = 10
            factors.append("Context: Distracting App")
        else:
            # Boost Neutral to 85 so using the dashboard itself feels productive
            ctx_score = 85
            if "Code" in app_name or "Terminal" in app_name: # Fallback
                ctx_score = 95
        
        scores['context'] = ctx_score * 0.40

        # ---------------------------------------------------------
        # 2. FOCUS SCORE (Weight: 30%)
        # ---------------------------------------------------------
        foc_score = 0
        face_detected = data.get('face_detected', False)
        attention = data.get('attention_score', 0) # 0.0 to 1.0 (FaceAPI)
        emotion = data.get('dominant_emotion', 'neutral')
        
        if face_detected:
            # Boost Base for presence to 80
            foc_score = 80 
            
            # Bonus for attention/gaze
            if attention > 0.8:
                foc_score += 10
            
            # Bonus/Penalty for Emotion
            if emotion in ['neutral', 'happy', 'focused']: # 'focused' is custom
                foc_score += 10
                factors.append("Focus: High Attention")
            elif emotion in ['surprised', 'fear', 'angry']:
                foc_score -= 10
                factors.append(f"Focus: Stress Detected ({emotion})")
        else:
            foc_score = 0
            factors.append("Focus: User Absent")
            
        scores['focus'] = max(0, min(100, foc_score)) * 0.30

        # ---------------------------------------------------------
        # 3. ENGAGEMENT SCORE (Weight: 20%)
        # ---------------------------------------------------------
        eng_score = 75 # Boost default engagement
        mouse = data.get('mouse_speed', 0)
        typing = data.get('typing_speed', 0)
        idle = data.get('idle_time', 0)
        
        if typing > 30 or mouse > 100:
            eng_score = 100
            factors.append("Engagement: High Activity")
        elif typing > 5 or mouse > 20:
            eng_score = 90
        elif idle > 120: # 2 minutes idle
            eng_score = 20
            factors.append("Engagement: Idle")
        elif idle > 30:
            eng_score = 50
            
        scores['engagement'] = eng_score * 0.20

        # ---------------------------------------------------------
        # 4. ENVIRONMENT SCORE (Weight: 10%)
        # ---------------------------------------------------------
        env_score = 80 # Default
        audio_level = data.get('audio_level', 0)
        # Assuming normalized 0.0-1.0 from frontend
        
        if audio_level < 0.05: # Silence
            env_score = 100
            factors.append("Env: Quiet")
        elif audio_level < 0.2: # Ambient
            env_score = 80
        else: # Noise
            env_score = 30
            factors.append("Env: Noisy")
            
        scores['environment'] = env_score * 0.10

        # ---------------------------------------------------------
        # TOTAL CALCULATION & MOMENTUM
        # ---------------------------------------------------------
        raw_score = sum(scores.values())
        
        # Momentum Bonus (Flow State Persistence)
        if raw_score > 75:
            self.high_score_streak += 1
            if self.high_score_streak > 5: # Sustained for ~10s (assuming 2s poll)
                raw_score = min(100, raw_score * 1.1)
                factors.append("🔥 FLOW STATE")
        else:
            self.high_score_streak = 0
            
        final_score = round(raw_score)
        
        return {
            "score": final_score,
            "level": "High" if final_score > 80 else "Medium" if final_score > 40 else "Low",
            "factors": list(set(factors))[:4], # Unique top factors
            "breakdown": scores
        }

scorer = ProductivityScorer()
