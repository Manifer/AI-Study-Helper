# AI Study Companion — Implementation Plan

This is a rough plan for building the AI Study Companion from start to finish. Each phase builds on the previous ones. Use the checkboxes to track your progress.

> **Scope rule:** Everything in this plan comes directly from the proposal document. If it's not in here, it's not in scope.

---

## Phase 0: New Project & Git Setup

> **Important:** The current `AI-Study-Helper` folder stays as your **learning reference** (crash course guides, practice components, mock backend). The real project starts in a **brand new folder** with git from day one.

### 0a. Create the new project folder & git repo

- [ ] Create a new folder for the real project (e.g., `ai-study-companion`)
- [ ] Open a terminal in that folder and run:
  ```bash
  git init
  ```
- [ ] Create a GitHub repo (via github.com → New Repository)
- [ ] Link your local repo to GitHub:
  ```bash
  git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPO_NAME.git
  ```
- [ ] Create a `.gitignore` file with at least:
  ```text
  node_modules/
  venv/
  __pycache__/
  .env
  dist/
  ```
- [ ] Make your first commit:
  ```bash
  git add .
  git commit -m "Initial project setup"
  git push -u origin main
  ```

> **Tip:** Commit at the end of every phase (or sub-step). Small, frequent commits make it easy to track progress and roll back if needed.

### 0b. Git Branch Strategy (Aligned with Phases)

Instead of dumping all work into `main`, create dedicated feature branches off `main` as you reach each phase:

| Branch Name | What Gets Built On This Branch | Phase |
|---|---|---|
| `Authentication` *(Current)* | Login, Register, Forgot Password, Supabase Auth integration, protected routes | Phase 2 |
| `feature/navigation-shell` | Persistent Sidebar layout, semester dropdown, AppLayout (`<Outlet />`), React Router | Phase 3 |
| `feature/semester-onboarding` | Semester creation form (class times, rest days, daily hours), read-only past semester view | Phase 4 |
| `feature/subject-management` | Subjects page, subject CRUD, top tabs (Summary vs Quizzes), subject card views | Phase 5 |
| `feature/notes-upload-ai` | Upload page (`.pdf`, `.docx`, `.pptx`, `.txt`), Storage upload, LLM note summarization & glossary | Phase 6 |
| `feature/quiz-system` | Quiz generation from summaries, MCQ taking UI, scoring, attempt logging, results view | Phase 7 |
| `feature/mastery-system` | Subject mastery calculation (70% performance / 30% effort), decay job, progress badges | Phase 8 |
| `feature/timetable-schedule` | 24h Mon–Sun grid, color session blocks (class/study/quiz/task), deadline banner, Edit Schedule | Phase 9 |
| `feature/task-management` | Add Task modal (deadlines + sub-task checklists), task completion toggle, auto-slotting | Phase 10 |
| `feature/ai-scheduler` | Scheduling engine (rest day protection, study hours allocation, missed day redistribution) | Phase 11 |
| `feature/dashboard-gamification` | Dashboard, streak counter, streak milestone break days, weekly summary recap | Phase 12 |

**Branching Workflow:**
1. Finish the feature on your branch and commit steadily.
2. Switch to `main`, pull latest, and merge:
   ```bash
   git checkout main
   git merge <branch-name>
   git push origin main
   ```
3. Create the next feature branch off updated `main`:
   ```bash
   git checkout -b <next-feature-branch>
   ```

### 0c. Set up the project structure

- [ ] Scaffold the React frontend: `npm create vite@latest frontend -- --template react`
- [ ] Set up the Python backend: create `backend/` folder, `python -m venv backend/venv`, activate it
- [ ] Install frontend dependencies: `react-router-dom`, `@supabase/supabase-js`
- [ ] Install backend dependencies: `fastapi`, `uvicorn`, `supabase`, `python-docx`, `PyPDF2`, `python-pptx`, `openai` (or `anthropic`)
- [ ] Create `.env` files for Supabase URL, Supabase anon key, and LLM API key

**Target Folder Structure:**

```text
frontend/src/
├── components/
│   ├── layout/
│   │   ├── Sidebar.jsx + Sidebar.css
│   │   └── AppLayout.jsx + AppLayout.css
│   └── ui/
│       ├── SubjectCard.jsx
│       ├── QuizCard.jsx
│       └── ...
├── pages/
│   ├── LoginPage.jsx
│   ├── RegisterPage.jsx
│   ├── ForgotPasswordPage.jsx
│   ├── CreateSemesterPage.jsx
│   ├── Dashboard.jsx
│   ├── Timetable.jsx
│   ├── Subjects.jsx
│   ├── Upload.jsx
│   └── QuizPage.jsx
├── hooks/
│   └── useAuth.js
├── lib/
│   └── supabase.js        (Supabase client init)
├── App.jsx
├── App.css
└── main.jsx

backend/app/
├── routers/
│   ├── auth_router.py
│   ├── semester_router.py
│   ├── subject_router.py
│   ├── schedule_router.py
│   ├── task_router.py
│   ├── upload_router.py
│   ├── quiz_router.py
│   ├── mastery_router.py
│   └── dashboard_router.py
├── services/
│   ├── supabase_client.py
│   ├── llm_client.py
│   ├── mastery_service.py
│   ├── scheduler_service.py
│   └── streak_service.py
├── models/
│   └── schemas.py          (Pydantic models)
└── main.py
```

- **Effort:** Small
- **Dependencies:** None

---

## Phase 1: Supabase Setup

Set up the cloud infrastructure — database, auth, and file storage.

- [ ] Create a new Supabase project
- [ ] Enable Auth with email/password provider
- [ ] Create the core database tables (key tables listed below)
- [ ] Set up a Storage bucket called `notes` for uploaded files
- [ ] Set up Row Level Security (RLS) policies scoped to `auth.uid()`
- [ ] Create `backend/app/services/supabase_client.py` (initialise Supabase Python SDK)
- [ ] Create `frontend/src/lib/supabase.js` (initialise Supabase JS client)

**Key tables to create (from ERD — 17 tables total):**

| Table | Key Columns |
|-------|-------------|
| `users` | id, email |
| `semesters` | id, user_id, label, is_active |
| `days` | id, semester_id, weekday, is_rest_day, target_study_hours |
| `class_sessions` | id, semester_id, label, weekday, start_time, end_time |
| `subjects` | id, semester_id, name |
| `subject_mastery` | id, subject_id, mastery_score, last_updated |
| `schedule_blocks` | id, subject_id, session_type, status, start_time, end_time |
| `deadlines` | id, subject_id, semester_id, date, type, label |
| `tasks` | id, subject_id, deadline_id, title |
| `task_items` | id, task_id, description, estimated_duration, is_completed, order_index |
| `summaries` | id, subject_id, title, content, file_url, original_filename, file_type |
| `quizzes` | id, summary_id, title |
| `quiz_questions` | id, quiz_id, prompt, options (jsonb), correct_answer |
| `quiz_attempts` | id, quiz_id, score, completed_at |
| `streaks` | id, semester_id, current_count, longest_count, last_studied_date |
| `break_day_rewards` | id, semester_id, unlocked_at, is_redeemed |
| `weekly_summaries` | id, semester_id, week_start, recap_text |

- **Effort:** Medium
- **Dependencies:** Phase 0

---

## Phase 2: Authentication (Login, Register, Forgot Password)

Build the full-page auth screens (no sidebar on these pages).

- [ ] Create `LoginPage.jsx` — email + password + "Forgot password?" link
- [ ] Create `RegisterPage.jsx` — email + password + confirm password
- [ ] Create `ForgotPasswordPage.jsx` — email input, sends reset link
- [ ] Connect all three to Supabase Auth (signUp, signInWithPassword, resetPasswordForEmail)
- [ ] Create an auth context/hook (`useAuth`) to track logged-in user state
- [ ] Set up protected routes — redirect to `/login` if not authenticated
- [ ] Configure backend auth middleware — validate Supabase JWT on protected endpoints

**Key Files:** `LoginPage.jsx`, `RegisterPage.jsx`, `ForgotPasswordPage.jsx`, `useAuth.js`
**Backend:** Auth middleware in `main.py` or `auth_router.py`
- **Effort:** Medium
- **Dependencies:** Phase 1

---

## Phase 3: App Shell & Navigation

Build the persistent sidebar layout and routing. **This must be done BEFORE individual pages.**

- [ ] Install `react-router-dom`
- [ ] Create `Sidebar.jsx` — semester dropdown (top), nav links (Dashboard, Timetable, Subjects, Upload), logout button (bottom)
- [ ] Create `AppLayout.jsx` — Sidebar on left + `<Outlet />` on right
- [ ] Set up React Router in `App.jsx` with nested routes
- [ ] Create placeholder page components for each route
- [ ] **Default landing page after login = Timetable** (use `<Navigate to="/timetable" />` on the index route)

**Route structure:**
```text
/login          → LoginPage         (full page, no sidebar)
/register       → RegisterPage      (full page, no sidebar)
/forgot-password → ForgotPasswordPage (full page, no sidebar)
/               → AppLayout (sidebar + Outlet)
  /dashboard      → Dashboard
  /timetable      → Timetable        ← default landing page
  /subjects       → Subjects
  /upload         → Upload
```

> **Refer to `navigation_and_routing_guide.md` for the step-by-step tutorial on how to build this!**

**Key Files:** `Sidebar.jsx`, `AppLayout.jsx`, `App.jsx`
**Backend Endpoints:** `GET /api/semesters` (for sidebar dropdown)
- **Effort:** Small
- **Dependencies:** Phase 2

---

## Phase 4: Semester Creation & Onboarding

First login (or clicking "New Semester" in the sidebar) triggers an onboarding flow.

- [ ] Create `CreateSemesterPage.jsx` — multi-step form collecting:
  - Semester label
  - Subjects for this semester
  - Class timetable (class days/times — these become blocked unavailable periods)
  - Preferred recurring rest days
  - Per-day study hours (how many hours to study each day of the week)
- [ ] Backend: create semester + days + class_sessions + subjects in one flow
- [ ] After onboarding, set this semester as active and redirect to `/timetable`
- [ ] Sidebar semester switcher: switching to a past semester = **read-only mode**

**Key Files:** `CreateSemesterPage.jsx`, `semester_router.py`
**Backend Endpoints:** `POST /api/semesters`, `PUT /api/semesters/switch`, `GET /api/semesters/active`, `GET /api/semesters/{id}/settings`
- **Effort:** Large
- **Dependencies:** Phase 3

---

## Phase 5: Subject Management

The Subjects page has two tab bars: top bar for subject selection, second bar for Summary/Quizzes views.

- [ ] Build Subjects page layout with subject selector tab bar
- [ ] Add Subject form/modal
- [ ] Edit/Delete subject functionality
- [ ] Connect to Supabase via FastAPI endpoints
- [ ] Build the "Summary" tab (library view) — card per uploaded document
- [ ] Build the "Quizzes" tab — flat list of all quizzes under selected subject

**Key Files:** `Subjects.jsx`, `SubjectForm.jsx`, `subject_router.py`
**Backend Endpoints:** `GET /api/subjects`, `POST /api/subjects`, `PUT /api/subjects/{id}`, `DELETE /api/subjects/{id}`
- **Effort:** Medium
- **Dependencies:** Phase 4

---

## Phase 6: Upload & AI Summarization

Core AI feature — upload notes and generate structured summaries.

- [ ] Create Upload page with file picker (accepts `.txt`, `.pdf`, `.docx`, `.pptx`)
- [ ] Validate file format and size on upload (show error if invalid)
- [ ] Upload file to Supabase Storage bucket
- [ ] Backend: extract text from uploaded file (`PyPDF2`, `python-docx`, `python-pptx`, or plain text)
- [ ] Backend: send extracted text to LLM API for summarization (key concepts + glossary)
- [ ] Store summary in database (linked to subject)
- [ ] Build Summary Detail View — shows AI-restructured notes with highlighted key concepts and glossary
- [ ] Keep original file accessible alongside summary for verification
- [ ] "Generate Quiz" button on summary detail view (connects to Phase 7)

**Key Files:** `Upload.jsx`, `SummaryView.jsx`, `upload_router.py`, `llm_client.py`
**Backend Endpoints:** `POST /api/upload`, `GET /api/subjects/{id}/summaries`, `GET /api/summaries/{id}`
- **Effort:** Large
- **Dependencies:** Phase 5

---

## Phase 7: Quiz Generation & Taking

Generate quizzes from summaries and build the quiz-taking experience.

- [ ] Backend: generate MCQ questions from summary using LLM (4 options per question)
- [ ] Store quiz + questions in database (linked to summary)
- [ ] Uploading a document auto-generates an initial quiz alongside its summary
- [ ] From summary view, allow generating additional quizzes (never replace existing ones)
- [ ] Build Quiz-Taking UI:
  - One question at a time with 4 MC option buttons
  - Progress indicator (e.g., "Question 3 of 10")
  - Previous/Next navigation (Previous disabled on Q1)
  - "Submit Quiz" button replaces Next on last question
  - Allow submitting with unanswered questions
- [ ] Grading: binary scoring (1 correct, 0 incorrect/unanswered)
- [ ] Record quiz attempt (score + timestamp) in database
- [ ] Show results screen with correct/incorrect breakdown
- [ ] Display best score per quiz on the Quizzes tab
- [ ] Quiz deletion (delete quiz without affecting summary)

**Key Files:** `QuizPage.jsx`, `QuizResults.jsx`, `quiz_router.py`, `llm_client.py`
**Backend Endpoints:** `POST /api/summaries/{id}/quiz/generate`, `GET /api/quizzes/{id}`, `POST /api/quizzes/{id}/submit`, `DELETE /api/quizzes/{id}`
- **Effort:** Large
- **Dependencies:** Phase 6

---

## Phase 8: Mastery Score System

Track per-subject mastery based on quiz performance and effort.

- [ ] Backend: implement `mastery_service.py` with the full formula:
  - **Saturating weight per quiz:** `w_i = 1 - e^(-attempts_i / k)` where `k = 5`
  - **Quiz-level performance (EWMA):** `P_i = α × score_i + (1 - α) × P_prev` where `α = 0.4`
  - **Subject performance:** `P_subject = Σ(w_i × P_i) / Σ(w_i)`
  - **Subject effort:** `E_subject = Σ(w_i) / n` (n = number of distinct quizzes attempted)
  - **Final mastery:** `Mastery = 100 × (0.3 × E_subject + 0.7 × P_subject)`
- [ ] Update mastery after each quiz submission
- [ ] Display mastery score on SubjectCard components and Dashboard
- [ ] Implement mastery decay:
  - 7-day grace period after last quiz attempt
  - Decay: `Mastery_new = Mastery_old × e^(-0.05 × excess_days)`
  - Run as a background job or on-login check

**Key Files:** `mastery_service.py`, `mastery_router.py`
**Backend Endpoints:** `GET /api/mastery/subject/{id}`, `GET /api/mastery/all`
- **Effort:** Medium
- **Dependencies:** Phase 7

---

## Phase 9: Timetable Page

The default landing page — a visual weekly calendar.

- [ ] Build 24-hour Monday–Sunday grid (12 AM to 11 PM)
- [ ] Fixed-height scrollable panel, defaulting scroll position to 6 AM
- [ ] Week switcher at top (Mon–Sun date range + prev/next arrows)
- [ ] "Edit Schedule" button and "Add Task" button in top row
- [ ] Display colour-coded blocks:
  - Class blocks (unavailable times from onboarding)
  - AI-generated study sessions
  - Quiz sessions
  - Assignment sub-task sessions
- [ ] Colour-code legend underneath the calendar
- [ ] Upcoming deadline warning banner above calendar
- [ ] Mark sub-tasks and study sessions as complete directly from timetable
- [ ] Build "Edit Schedule" popup (full-page overlay): edit class times, rest days, per-day study hours, subjects — auto-recalculates schedule

**Key Files:** `Timetable.jsx`, `EditSchedule.jsx`, `schedule_router.py`
**Backend Endpoints:** `GET /api/schedule`, `PUT /api/schedule/edit`, `PUT /api/schedule/blocks/{id}/complete`, `POST /api/schedule/regenerate`
- **Effort:** Large
- **Dependencies:** Phase 4

---

## Phase 10: Task Management

Tasks are linked to deadlines (assignments, tests, exams) and have sub-tasks.

- [ ] Build "Add Task" modal (triggered from timetable):
  - Title, Subject (dropdown), Type (Assignment / Test / Exam), Due Date
  - Dynamic checklist of sub-tasks (simple items, no individual due dates)
- [ ] Display tasks on timetable and/or subjects page
- [ ] Mark sub-tasks as complete (checkbox toggle)
- [ ] Edit and delete tasks
- [ ] Backend: AI scheduler slots sub-task sessions into free timetable blocks
- [ ] Subject removal from scheduling: removing a subject via Edit Schedule stops it appearing on timetable but **keeps** all its data (summaries, quizzes, mastery) on the Subjects page

**Key Files:** `AddTaskModal.jsx`, `TaskList.jsx`, `task_router.py`
**Backend Endpoints:** `POST /api/tasks`, `GET /api/tasks`, `PUT /api/tasks/{id}`, `DELETE /api/tasks/{id}`, `PUT /api/tasks/{id}/subtasks/{sub_id}/toggle`
- **Effort:** Medium
- **Dependencies:** Phase 9

---

## Phase 11: AI Scheduling Algorithm

The AI scheduler generates a personalised study plan based on all available data.

- [ ] Backend: `scheduler_service.py` — core scheduling logic:
  - Respect rest days (never assign study tasks to rest days)
  - Respect per-day study hours limit
  - Respect class session blocks (never schedule over them)
  - Weight toward heavier subjects and closer deadlines
  - Heavy-class days get lighter study loads
- [ ] Auto-slot study, quiz, and revision sessions into free time
- [ ] Missed day redistribution: spread unfinished work across remaining days in small increments
- [ ] Pre-exam revision mode: shift priority to revision of existing material near exam dates
- [ ] Timetable starts with only class blocks after onboarding; AI sessions populate as material/tasks are added

**Key Files:** `scheduler_service.py`, `schedule_router.py`
- **Effort:** Large
- **Dependencies:** Phases 9, 10

---

## Phase 12: Dashboard & Gamification

The Progress & Habit Dashboard — last because it aggregates everything.

- [ ] Build dashboard layout
- [ ] Display all subjects with mastery scores
- [ ] Show study session history and task completions
- [ ] Show quiz score trends
- [ ] Streak tracking:
  - Consecutive days where all scheduled tasks were marked complete
  - Missing a day resets the streak; rest days are exempt
- [ ] Streak milestone rewards (unlock break days)
- [ ] Weekly summary recap card at the bottom of dashboard
- [ ] Backend: `streak_service.py` — streak increment, reset, break day reward unlocks

**Key Files:** `Dashboard.jsx`, `dashboard_router.py`, `streak_service.py`
**Backend Endpoints:** `GET /api/dashboard/stats`, `GET /api/dashboard/streak`, `GET /api/dashboard/mastery`, `GET /api/dashboard/weekly-summary`
- **Effort:** Medium
- **Dependencies:** Phases 5, 7, 8, 10

---

## Phase 13: Polish & Testing

Final pass before submission.

- [ ] Loading states (spinners/skeletons while data fetches)
- [ ] Error handling (try/catch around all API calls, user-friendly error messages)
- [ ] Toast notifications for actions (task created, quiz submitted, etc.)
- [ ] Responsive design tweaks
- [ ] Real-time schedule sync via Supabase Realtime (Could Have — stretch goal)
- [ ] Full integration testing of all user flows
- [ ] Bug fixes from testing

- **Effort:** Medium
- **Dependencies:** All previous phases

---

## Quick Reference: Priority Labels from Proposal

| Priority | Features |
|----------|----------|
| **Must Have** | Auth, Semester Creation, Schedule/Timetable, Rest Days, Per-Day Study Hours, Missed Day Redistribution, Edit Schedule, Task Management, Task Marking, Document Upload, AI Summarization, Quiz Generation, Quiz Taking, Quiz Attempt Logging, Mastery Calculation |
| **Should Have** | Password Reset, Semester Switching, Subject Removal from Timetable, Pre-Exam Revision, Quiz Deletion, Mastery Decay, Streak Tracking, Streak Rewards, Dashboard |
| **Could Have** | Weekly Summary Report, Real-Time Sync |
