import os
from pathlib import Path
from fastapi import FastAPI, Depends, Header, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, EmailStr
from supabase import create_client, Client
from dotenv import load_dotenv

# ==============================================================================
# 1. SETUP & CONFIGURATION
# ==============================================================================

# Ensure .env is always loaded regardless of current working directory
env_path = Path(__file__).resolve().parent.parent / ".env"
load_dotenv(dotenv_path=env_path)
load_dotenv()

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_ANON_KEY")
supabase: Client = create_client(SUPABASE_URL, SUPABASE_KEY)

app = FastAPI(
    title="AI Study Companion API",
    version="1.0.0",
    description="Backend API for managing study schedules, AI quizzes, and mastery tracking."
)

# Allow requests from your React development server on port 5173
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ==============================================================================
# 2. SHARED AUTH HELPER (Used across all protected endpoints)
# ==============================================================================

def get_current_user(authorization: str = Header(None)):
    """Validates the Supabase Bearer token and returns the authenticated user."""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Authentication required")
    
    token = authorization.split(" ")[1]
    try:
        user_response = supabase.auth.get_user(token)
        return user_response.user 
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid session")


# ==============================================================================
# 3. AUTHENTICATION
#    Used in: 
#      - frontend/src/pages/auth/login.jsx
#      - frontend/src/pages/auth/register.jsx
#      - frontend/src/pages/auth/forgotPassword.jsx
#      - frontend/src/pages/auth/resetPassword.jsx
# ==============================================================================

class LoginRegister(BaseModel):
    email: str
    password: str

class ForgotPassword(BaseModel):
    email: str

class ResetPassword(BaseModel):
    password: str
    access_token: str

@app.post("/api/auth/login", tags=["Auth"])
def login(payload: LoginRegister):
    """Logs in a user via Supabase Auth (used by login.jsx)."""
    try:
        response = supabase.auth.sign_in_with_password({
            "email": payload.email,
            "password": payload.password
        })
        return {
            "message": "Login successful",
            "user": response.user,
            "session": response.session
        }
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=str(e)
        )

@app.post("/api/auth/register", status_code=status.HTTP_201_CREATED, tags=["Auth"])
def register(payload: LoginRegister):
    """Registers a new user via Supabase Auth (used by register.jsx)."""
    try:
        response = supabase.auth.sign_up({
            "email": payload.email,
            "password": payload.password
        })
        return {
            "message": "Registration successful",
            "user": response.user,
            "session": response.session
        }
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e)
        )

@app.post("/api/auth/forgot-password", tags=["Auth"])
def forgotPassword(payload: ForgotPassword):
    """Sends a password reset email (used by forgotPassword.jsx)."""
    try:
        supabase.auth.reset_password_for_email(
            payload.email,
            {"redirect_to": "http://localhost:5173/resetPassword"}
        )
        return {
            "message": "Password reset link sent successfully. Please check your email."
        }
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e)
        )

@app.post("/api/auth/reset-password", tags=["Auth"])
def resetPassword(payload: ResetPassword):
    """Updates the user password from the reset link (used by resetPassword.jsx)."""
    try:
        supabase.auth.set_session(payload.access_token, "")
        supabase.auth.update_user({
            "password": payload.password
        })
        return {
            "message": "Password reset successfully. Please log in with your new password."
        }
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e)
        )


# ==============================================================================
# 4. NAVIGATION BAR & SEMESTERS
#    Used in: frontend/src/components/navigationBar.jsx
# ==============================================================================

@app.get("/api/semesters", tags=["Semesters"])
def get_semesters(current_user = Depends(get_current_user)):
    """Fetches all semesters belonging to the logged-in user (used by navigationBar.jsx)."""
    print("Request made by user:", current_user.id)

    response = (
        supabase.table("semesters")
        .select("*")
        .eq("user_id", current_user.id)
        .execute()
    )
    return {"semesters": response.data}

@app.get("/api/days", tags=["Schedule"])
def get_days(semester_id: str, current_user = Depends(get_current_user)):
    """Fetches rest days and daily study hours for a specific semester."""
    print("Request made by user:", current_user.id)
    response = (
        supabase.table("days")
        .select("*")
        .eq("semester_id", semester_id)
        .order("weekday")
        .execute()
    )
    return {"days": response.data}

@app.get("/api/class_sessions", tags=["Schedule"])
def get_class_sessions(semester_id: str, current_user = Depends(get_current_user)):
    """Fetches recurring class sessions for a specific semester."""
    print("Request made by user:", current_user.id)
    response = (
        supabase.table("class_sessions")
        .select("*")
        .eq("semester_id", semester_id)
        .order("weekday")
        .execute()
    )
    return {"class_sessions": response.data}


# ==============================================================================
# 5. SUBJECTS PAGE
#    Used in: frontend/src/pages/main/subjects.jsx
# ==============================================================================

@app.get("/api/subjects", tags=["Subjects"])
def get_subjects(semester_id: str, current_user = Depends(get_current_user)):
    """Fetches subjects for a specific semester (used by subjects.jsx)."""
    print("Request made by user:", current_user.id)
    
    response = (
        supabase.table("subjects")
        .select("*")
        .eq("semester_id", semester_id)
        .execute()
    )
    return {"subjects": response.data}

@app.get("/api/summaries", tags=["Summaries"])
def get_summaries(subject_id: str, current_user = Depends(get_current_user)):
    """Fetches all summaries for a specific subject (used by subjects.jsx)."""
    print("Request made by user:", current_user.id)
    
    response = (
        supabase.table("summaries")
        .select("*")
        .eq("subject_id", subject_id)
        .order("created_at", desc=True)
        .execute()
    )
    return {"summaries": response.data}

@app.get("/api/quizzes", tags=["Quizzes"])
def get_quizzes(subject_id: str = None, semester_id: str = None, current_user = Depends(get_current_user)):
    """
    Fetches quizzes filtered by either subject_id or semester_id (used by subjects.jsx).
    Maps subject_id -> summaries -> quizzes.
    """
    print("Request made by user:", current_user.id)
    
    # 1. Filter by specific subject
    if subject_id:
        summaries_resp = supabase.table("summaries").select("id").eq("subject_id", subject_id).execute()
        summary_ids = [s["id"] for s in (summaries_resp.data or [])]
        
        if not summary_ids:
            return {"quizzes": []}
            
        response = (
            supabase.table("quizzes")
            .select("*")
            .in_("summary_id", summary_ids)
            .order("created_at", desc=True)
            .execute()
        )
        return {"quizzes": response.data}

    # 2. Filter by whole semester
    if semester_id:
        subjects_resp = supabase.table("subjects").select("id").eq("semester_id", semester_id).execute()
        subject_ids = [s["id"] for s in (subjects_resp.data or [])]
        
        if not subject_ids:
            return {"quizzes": []}
            
        summaries_resp = supabase.table("summaries").select("id").in_("subject_id", subject_ids).execute()
        summary_ids = [s["id"] for s in (summaries_resp.data or [])]
        
        if not summary_ids:
            return {"quizzes": []}
            
        response = (
            supabase.table("quizzes")
            .select("*")
            .in_("summary_id", summary_ids)
            .order("created_at", desc=True)
            .execute()
        )
        return {"quizzes": response.data}

    # 3. Fallback: all quizzes
    response = (
        supabase.table("quizzes")
        .select("*")
        .order("created_at", desc=True)
        .execute()
    )
    return {"quizzes": response.data}

@app.get("/api/quiz_attempts", tags=["Quizzes"])
def get_quiz_attempts(current_user = Depends(get_current_user)):
    """Fetches quiz attempts to calculate high scores (used by subjects.jsx)."""
    print("Request made by user:", current_user.id)
    
    response = (
        supabase.table("quiz_attempts")
        .select("*")
        .execute()
    )
    return {"quiz_attempts": response.data}


# ==============================================================================
# 6. SUMMARY POPUP / MODAL
#    Used in: Summary popup / details modal
# ==============================================================================

# (Add your summary popup endpoints here)


# ==============================================================================
# 7. QUIZ DETAIL & QUESTIONS
#    Used in: Quiz taking flow / modals (upcoming quiz features)
# ==============================================================================

@app.get("/api/quiz", tags=["Quizzes"])
def get_quiz_by_summary(summary_id: str, current_user = Depends(get_current_user)):
    """Fetches a quiz associated with a specific summary."""
    print("Request made by user:", current_user.id)
    
    response = (
        supabase.table("quizzes")
        .select("*")
        .eq("summary_id", summary_id)
        .order("created_at", desc=True)
        .execute()
    )
    return {"quizzes": response.data}

@app.get("/api/quiz_questions", tags=["Quizzes"])
def get_quiz_questions(quiz_id: str = None, current_user = Depends(get_current_user)):
    """Fetches ordered questions and options for taking a quiz, or all quiz questions if quiz_id is omitted."""
    print("Request made by user:", current_user.id)
    
    query = supabase.table("quiz_questions").select("*").order("question_number")
    if quiz_id:
        query = query.eq("quiz_id", quiz_id)
        
    response = query.execute()
    return {"quiz_questions": response.data}


# ==============================================================================
# 8. EXAMPLE MUTATIONS (Reference for creating resources)
# ==============================================================================

# class CreateQuizPayload(BaseModel):
#     summary_id: str
#     title: str

# @app.post("/api/quizzes", status_code=status.HTTP_201_CREATED, tags=["Quizzes"])
# def create_quiz(payload: CreateQuizPayload):
#     try:
#         quiz_data = {
#             "summary_id": payload.summary_id,
#             "title": payload.title
#         }
#         response = supabase.table("quizzes").insert(quiz_data).execute()
#         if not response.data:
#             raise HTTPException(
#                 status_code=status.HTTP_400_BAD_REQUEST,
#                 detail="Could not insert quiz record."
#             )
#         return {
#             "message": "Quiz created successfully",
#             "quiz": response.data[0]
#         }
#     except Exception as e:
#         raise HTTPException(
#             status_code=status.HTTP_400_BAD_REQUEST,
#             detail=str(e)
#         )
