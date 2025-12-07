# Context-Aware Notification System

## Overview
A web-based prototype that reduces cognitive overload from notifications by adapting delivery based on real-time laptop interaction signals. The system monitors mouse movement, typing speed, error rates, and task context to estimate cognitive workload and intelligently decides whether to ALLOW, BATCH, or SUPPRESS notifications.

## Project Structure
```
├── backend/
│   ├── main.py          # FastAPI application with API endpoints
│   ├── models.py        # SQLAlchemy database models
│   └── engine.py        # WorkloadEstimator and NotificationPolicyEngine
├── frontend/
│   ├── src/
│   │   ├── App.jsx      # Main React application
│   │   ├── main.jsx     # React entry point
│   │   └── index.css    # Styling
│   ├── package.json     # Frontend dependencies
│   └── vite.config.js   # Vite configuration
└── run.py               # Combined server runner
```

## How to Run
1. The system runs via the configured workflow (run.py)
2. Backend API runs on port 8000
3. Frontend dev server runs on port 5000 (exposed to web) with proxy to backend

## Key Features

### Live Activity Monitor
- Mouse speed tracking (px/sec)
- Typing speed (keystrokes per minute)
- Error rate (backspace frequency)
- Idle time detection
- Task mode selector (Browsing, Email, Writing, Deep Work, Meeting)
- Meeting toggle (simulates mic/cam active)

### Workload Estimation Engine
Uses rule-based logic analyzing:
- Average mouse/typing speed over 60-second window
- Error rate patterns
- Task mode context
- Meeting status

Maps to three workload levels:
- **Low**: Low activity or high idle time → Allow all notifications
- **Medium**: Moderate activity → Batch most notifications
- **High**: High activity + demanding task → Suppress non-urgent

### Notification Policy
- HIGH workload: Only urgent notifications allowed
- MEDIUM workload: Batch non-urgent for later delivery
- LOW workload: Allow all immediately

### Evaluation Forms
- NASA-TLX inspired assessment (Mental Demand, Temporal Demand, Effort, Frustration, Performance)
- System satisfaction questionnaire (Usefulness, Non-Intrusiveness, Overall Satisfaction)

### Analytics Dashboard
- Notification distribution (allowed/batched/suppressed)
- Workload timeline visualization
- Evaluation response summaries

## API Endpoints
- `POST /api/interaction` - Log interaction samples
- `POST /api/notification` - Process incoming notification
- `GET /api/batch` - Get batched notifications
- `POST /api/batch/deliver` - Deliver all batched notifications
- `POST /api/evaluation` - Submit evaluation form
- `GET /api/summary` - Get analytics summary
- `GET /api/workload` - Get current workload estimate

## Technology Stack
- **Backend**: Python, FastAPI, SQLAlchemy, SQLite
- **Frontend**: React, Vite, Recharts
- **Styling**: Custom CSS with dark theme

## Recent Changes
- Initial implementation with all core features
- Workload estimation based on mouse, keyboard, and task context
- Real-time notification handling with allow/batch/suppress decisions
- NASA-TLX evaluation forms
- Analytics dashboard with charts
