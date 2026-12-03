import os
import io
import math
import random
from urllib.parse import urlparse
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
import httpx
from fastapi import FastAPI, Depends, Header, HTTPException, status, UploadFile, File, Form, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, EmailStr, Field
from supabase import create_client, Client
from supabase.lib.client_options import SyncClientOptions
from typing import List, Dict, Optional
from dotenv import load_dotenv
from PyPDF2 import PdfReader
from google import genai
from google.genai import types

# ==============================================================================
# 1. SETUP & CONFIGURATION
# ==============================================================================

# Ensure .env is always loaded regardless of current working directory
env_path = Path(__file__).resolve().parent.parent / ".env"
load_dotenv(dotenv_path=env_path)
load_dotenv()

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_ANON_KEY")
db_http_client = httpx.Client(http2=False, timeout=20.0)
supabase: Client = create_client(
    SUPABASE_URL,
    SUPABASE_KEY,
    options=SyncClientOptions(
        auto_refresh_token=False,
        persist_session=False,
        httpx_client=db_http_client,
    ),
)
APP_TIMEZONE = timezone(timedelta(hours=8))

@contextmanager
def get_auth_client():
    auth_http_client = httpx.Client(http2=False, timeout=20.0)
    auth_client = create_client(
        SUPABASE_URL,
        SUPABASE_KEY,
        options=SyncClientOptions(
            auto_refresh_token=False,
            persist_session=False,
            httpx_client=auth_http_client,
        ),
    )
    try:
        yield auth_client
    finally:
        auth_http_client.close()

SUMMARY_QUIZ_MODELS = [
    "gemini-3.5-flash-lite",
    "gemini-flash-lite-latest",
    "gemini-3.6-flash",
    "gemini-3.5-flash",
    "gemini-3.1-flash-lite",
    "gemini-3.7-flash",
    "gemini-3.8-flash",
    "gemini-flash-latest",
]

TIMETABLE_MODELS = [
    "gemini-3.5-flash-lite",
    "gemini-flash-lite-latest",
    "gemini-3.6-flash",
    "gemini-3.5-flash",
    "gemini-3.1-flash-lite",
    "gemini-3.7-flash",
    "gemini-3.8-flash",
]

def get_genai_client(api_key: str):
    return genai.Client(
        api_key=api_key,
        http_options=types.HttpOptions(
            timeout=25000,
            retry_options=types.HttpRetryOptions(attempts=1),
        ),
    )

def generate_structured_with_fallback(client, contents: str, response_schema, model_candidates: list):
    preferred_error = None
    last_error = None
    for model_name in model_candidates:
        try:
            response = client.models.generate_content(
                model=model_name,
                contents=contents,
                config={
                    "response_mime_type": "application/json",
                    "response_schema": response_schema,
                },
            )
            return response_schema.model_validate_json(response.text)
        except Exception as err:
            last_error = err
            if "404" not in str(err) and "NOT_FOUND" not in str(err):
                if preferred_error is None:
                    preferred_error = err
            continue
    raise (preferred_error if preferred_error is not None else last_error)

def raise_ai_http_error(err: Exception):
    err_str = str(err)
    if "401" in err_str or "UNAUTHENTICATED" in err_str or "API key not valid" in err_str:
        raise HTTPException(
            status_code=500,
            detail="Gemini API key is invalid or expired. Please check backend GEMINI_API_KEY configuration."
        )
    if "429" in err_str or "RESOURCE_EXHAUSTED" in err_str or "quota" in err_str.lower():
        raise HTTPException(
            status_code=429,
            detail="AI service is temporarily busy or daily quota is reached across all fallback models. Please try again in a little while."
        )
    if "503" in err_str or "504" in err_str or "UNAVAILABLE" in err_str or "DEADLINE_EXCEEDED" in err_str:
        raise HTTPException(
            status_code=503,
            detail="AI service is experiencing high demand or timed out across fallback models. Please try again in a moment."
        )
    raise HTTPException(status_code=500, detail=f"AI generation failed: {err_str}")

app = FastAPI(
    title="AI Study Companion API",
    version="1.0.0",
    description="Backend API for managing study schedules, AI quizzes, and mastery tracking."
)

# Allow requests from your React development server on port 5173
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_origin_regex=r"https://.*\.vercel\.app",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def health_check():
    return {"status": "healthy"}


# ==============================================================================
# 2. SHARED AUTH HELPER (Used across all protected endpoints)
# ==============================================================================

def get_current_user(authorization: str = Header(None)):
    """Validates the Supabase Bearer token and returns the authenticated user."""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Authentication required")
    
    token = authorization.split(" ")[1]
    try:
        with get_auth_client() as auth_client:
            user_response = auth_client.auth.get_user(token)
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
    redirect_to: Optional[str] = None

class ResetPassword(BaseModel):
    password: str
    access_token: str
    refresh_token: Optional[str] = ""

@app.post("/api/auth/login", tags=["Auth"])
def login(payload: LoginRegister):
    """Logs in a user via Supabase Auth (used by login.jsx)."""
    try:
        with get_auth_client() as auth_client:
            response = auth_client.auth.sign_in_with_password({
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
        with get_auth_client() as auth_client:
            response = auth_client.auth.sign_up({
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

def resolve_reset_redirect_url(raw_redirect: Optional[str]) -> str:
    if raw_redirect:
        parsed = urlparse(raw_redirect)
        host = (parsed.hostname or "").lower()
        if parsed.scheme == "http" and host in ("localhost", "127.0.0.1"):
            return raw_redirect
        if parsed.scheme == "https" and (host == "ai-study-helper-capstone.vercel.app" or host.endswith(".vercel.app")):
            return raw_redirect
    env_frontend = os.getenv("FRONTEND_URL")
    if env_frontend:
        return f"{env_frontend.rstrip('/')}/resetPassword"
    return "https://ai-study-helper-capstone.vercel.app/resetPassword"

@app.post("/api/auth/forgot-password", tags=["Auth"])
def forgotPassword(payload: ForgotPassword):
    """Sends a password reset email (used by forgotPassword.jsx)."""
    try:
        redirect_url = resolve_reset_redirect_url(payload.redirect_to)
        with get_auth_client() as auth_client:
            auth_client.auth.reset_password_for_email(
                payload.email,
                {"redirect_to": redirect_url}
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
    if not payload.access_token or not payload.access_token.strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Your password reset link is invalid or has expired. Please request a new reset email."
        )
    try:
        with get_auth_client() as auth_client:
            auth_client.auth.set_session(payload.access_token, payload.refresh_token or "")
            auth_client.auth.update_user({
                "password": payload.password
            })
        return {
            "message": "Password reset successfully. Please log in with your new password."
        }
    except Exception as e:
        err_msg = str(e)
        if "Auth session missing" in err_msg or "refresh_token" in err_msg or "JWT" in err_msg or "expired" in err_msg.lower():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Your password reset link is invalid or has expired. Please request a new reset email."
            )
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=err_msg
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

DAYS_MAP = {"Mon": 1, "Tue": 2, "Wed": 3, "Thu": 4, "Fri": 5, "Sat": 6, "Sun": 7}

def parse_class_time_slot(slot_str: str):
    from datetime import datetime
    try:
        parts = slot_str.split("-")
        if len(parts) == 2:
            start_dt = datetime.strptime(parts[0].strip().lower(), "%I:%M %p")
            end_dt = datetime.strptime(parts[1].strip().lower(), "%I:%M %p")
            return start_dt.strftime("%H:%M:%S"), end_dt.strftime("%H:%M:%S")
    except Exception:
        pass
    return "09:00:00", "11:00:00"

class SemesterCreateRequest(BaseModel):
    label: str
    start_date: str | None = None
    end_date: str | None = None
    is_active: bool = True
    subjects: List[str] = []
    rest_days: List[str] = []
    study_hours: Dict[str, float] = {}
    class_times: Dict[str, List[str]] = {}

@app.post("/api/create_semester", tags=["Schedule"])
def create_semester(body: SemesterCreateRequest, current_user = Depends(get_current_user)):
    try:
        if body.is_active:
            supabase.table("semesters").update({"is_active": False}).eq("user_id", current_user.id).execute()

        semester_insert_payload = {
            "user_id": current_user.id,
            "label": body.label,
            "is_active": body.is_active
        }
        if body.start_date:
            semester_insert_payload["start_date"] = body.start_date
        if body.end_date:
            semester_insert_payload["end_date"] = body.end_date

        response = supabase.table("semesters").insert(semester_insert_payload).execute()

        created_semester = response.data[0]
        new_sem_id = created_semester["id"]

        if body.subjects:
            preset_colors = ["#10B981", "#3B82F6", "#F59E0B", "#8B5CF6"]
            subject_rows = []
            assigned_index = 0
            for sub_name in body.subjects:
                cleaned = sub_name.strip()
                if cleaned != "":
                    color_choice = preset_colors[assigned_index % len(preset_colors)]
                    assigned_index = assigned_index + 1
                    subject_rows.append({
                        "semester_id": new_sem_id,
                        "name": cleaned,
                        "color": color_choice
                    })
            if len(subject_rows) > 0:
                supabase.table("subjects").insert(subject_rows).execute()

        day_rows = []
        for day_name, weekday_num in DAYS_MAP.items():
            if day_name in body.rest_days:
                is_rest = True
                hours = 0.0
            else:
                is_rest = False
                if day_name in body.study_hours:
                    hours = float(body.study_hours[day_name])
                else:
                    hours = 0.0

            day_rows.append({
                "semester_id": new_sem_id,
                "weekday": weekday_num,
                "is_rest_day": is_rest,
                "target_study_hours": hours
            })

        supabase.table("days").insert(day_rows).execute()

        if body.class_times:
            class_rows = []
            for day_name, time_slots in body.class_times.items():
                weekday_num = DAYS_MAP.get(day_name, 1)
                for slot in time_slots:
                    st, et = parse_class_time_slot(slot)
                    class_rows.append({
                        "semester_id": new_sem_id,
                        "weekday": weekday_num,
                        "start_time": st,
                        "end_time": et
                    })
            if class_rows:
                supabase.table("class_sessions").insert(class_rows).execute()

        return {"message": "Semester created successfully", "semester": created_semester}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

class SemesterUpdateRequest(BaseModel):
    rest_days: List[str] = []
    study_hours: Dict[str, float] = {}
    class_times: Dict[str, List[str]] = {}
    is_active: bool

@app.put("/api/edit_semester/{semester_id}", tags=["Schedule"])    
def edit_semester(body: SemesterUpdateRequest, semester_id: str, current_user = Depends(get_current_user)):
    try:
        sem_res = (
            supabase.table("semesters")
            .select("*")
            .eq("id", semester_id)
            .eq("user_id", current_user.id)
            .execute()
        )
        if not sem_res.data:
            raise HTTPException(status_code=404, detail="Semester not found")

        if body.is_active:
            supabase.table("semesters").update({"is_active": False}).eq("user_id", current_user.id).execute()
            supabase.table("semesters").update({"is_active": True}).eq("id", semester_id).execute()
        else:
            supabase.table("semesters").update({"is_active": False}).eq("id", semester_id).execute()   

        for day_name, weekday_num in DAYS_MAP.items():
            if day_name in body.rest_days:
                is_rest = True
                hours = 0.0
            else:
                is_rest = False
                if day_name in body.study_hours:
                    hours = float(body.study_hours[day_name])
                else:
                    hours = 0.0

            supabase.table("days").update({
                "is_rest_day": is_rest,
                "target_study_hours": hours
            }).eq("semester_id", semester_id).eq("weekday", weekday_num).execute()

        supabase.table("class_sessions").delete().eq("semester_id", semester_id).execute()

        if body.class_times:
            class_rows = []
            for day_name, time_slots in body.class_times.items():
                weekday_num = DAYS_MAP.get(day_name, 1)
                for slot in time_slots:
                    st, et = parse_class_time_slot(slot)
                    class_rows.append({
                        "semester_id": semester_id,
                        "weekday": weekday_num,
                        "start_time": st,
                        "end_time": et
                    })
            if class_rows:
                supabase.table("class_sessions").insert(class_rows).execute()

        blocks_check = (
            supabase.table("schedule_blocks")
            .select("id", count="exact", head=True)
            .eq("semester_id", semester_id)
            .execute()
        )
        tasks_check = (
            supabase.table("tasks")
            .select("id", count="exact", head=True)
            .eq("semester_id", semester_id)
            .eq("is_completed", False)
            .execute()
        )
        has_blocks = blocks_check.count is not None and blocks_check.count > 0
        has_tasks = tasks_check.count is not None and tasks_check.count > 0

        if has_blocks or has_tasks:
            generating_semesters.add(semester_id)
            try:
                generate_schedule_blocks(semester_id)
            except Exception as gen_err:
                print("Schedule regeneration after edit_semester failed:", gen_err)
            finally:
                generating_semesters.discard(semester_id)

        return {"message": "Semester edited successfully"}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@app.delete("/api/delete_semester/{semester_id}", tags=["Schedule"])
def delete_semester(semester_id: str, current_user = Depends(get_current_user)):
    """Deletes a semester and all its associated data (class sessions, days, subjects)."""
    try:
        # 1. Verify this semester exists and belongs to the authenticated user
        sem_res = (
            supabase.table("semesters")
            .select("*")
            .eq("id", semester_id)
            .eq("user_id", current_user.id)
            .execute()
        )
        if not sem_res.data:
            raise HTTPException(status_code=404, detail="Semester not found")

        # 2. Delete child records directly tied to this semester
        supabase.table("class_sessions").delete().eq("semester_id", semester_id).execute()
        supabase.table("days").delete().eq("semester_id", semester_id).execute()
        
        try:
            supabase.table("tasks").delete().eq("semester_id", semester_id).execute()
        except Exception:
            pass
        try:
            supabase.table("deadlines").delete().eq("semester_id", semester_id).execute()
        except Exception:
            pass
        try:
            supabase.table("streaks").delete().eq("semester_id", semester_id).execute()
        except Exception:
            pass
        try:
            supabase.table("weekly_summaries").delete().eq("semester_id", semester_id).execute()
        except Exception:
            pass

        # 3. Delete subjects tied to this semester and child mastery/tasks
        subj_res = supabase.table("subjects").select("id").eq("semester_id", semester_id).execute()
        if subj_res.data:
            for s in subj_res.data:
                sid = s["id"]
                try:
                    supabase.table("schedule_blocks").delete().eq("subject_id", sid).execute()
                except Exception:
                    pass
                try:
                    supabase.table("tasks").delete().eq("subject_id", sid).execute()
                except Exception:
                    pass
                try:
                    supabase.table("subject_mastery").delete().eq("subject_id", sid).execute()
                except Exception:
                    pass
            supabase.table("subjects").delete().eq("semester_id", semester_id).execute()

        # 4. Delete the semester itself
        supabase.table("semesters").delete().eq("id", semester_id).eq("user_id", current_user.id).execute()

        # 5. If the deleted semester leaves remaining semesters, ensure one is active
        new_active_id = None
        remaining = (
            supabase.table("semesters")
            .select("*")
            .eq("user_id", current_user.id)
            .order("created_at", desc=True)
            .execute()
        )
        if remaining.data:
            has_active = any(s.get("is_active") for s in remaining.data)
            if not has_active:
                first_id = remaining.data[0]["id"]
                supabase.table("semesters").update({"is_active": True}).eq("id", first_id).execute()
                new_active_id = first_id
            else:
                for s in remaining.data:
                    if s.get("is_active"):
                        new_active_id = s["id"]
                        break

        return {
            "message": "Semester deleted successfully",
            "new_active_semester_id": new_active_id
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


# ==============================================================================
# 5. SUBJECTS PAGE
#    Used in: frontend/src/pages/main/subjects.jsx
# ==============================================================================

def record_latest_timestamp(target_map: dict, key: str, raw_timestamp):
    if not key or not raw_timestamp:
        return
    try:
        parsed_dt = parse_iso_datetime(str(raw_timestamp))
        if parsed_dt.tzinfo is None:
            parsed_dt = parsed_dt.replace(tzinfo=APP_TIMEZONE)
        existing_dt = target_map.get(key)
        if existing_dt is None or parsed_dt > existing_dt:
            target_map[key] = parsed_dt
    except Exception:
        pass

@app.get("/api/load_subjects", tags=["Subjects"])
def load_subjects(semester_id: str):
    try:
        subject_response = supabase.table("subjects").select("*").eq("semester_id", semester_id).execute()
        subject_rows = subject_response.data or []

        subjectData = []
        summaryData = []
        quizData = []
        quizQuestionData = []
        quizAttemptData = []
        subjectMasteryData = []
        last_studied_map = {}

        if subject_rows:
            subject_ids = [s["id"] for s in subject_rows]

            summary_rows = (
                supabase.table("summaries")
                .select("*")
                .in_("subject_id", subject_ids)
                .order("created_at", desc=True)
                .execute()
            ).data or []

            mastery_rows = (
                supabase.table("subject_mastery")
                .select("*")
                .in_("subject_id", subject_ids)
                .execute()
            ).data or []

            completed_block_rows = (
                supabase.table("schedule_blocks")
                .select("subject_id, completed_at")
                .eq("semester_id", semester_id)
                .eq("is_completed", True)
                .execute()
            ).data or []

            summary_to_subject = {}
            summary_ids = []
            for summary in summary_rows:
                summary_ids.append(summary["id"])
                summary_to_subject[summary["id"]] = summary["subject_id"]
                summaryData.append({
                    "id": summary["id"],
                    "subject_id": summary["subject_id"],
                    "title": summary["title"],
                    "overview": summary.get("overview", ""),
                    "key_concepts": summary.get("key_concepts", []),
                    "glossary": summary.get("glossary", []),
                    "extracted_text": summary.get("extracted_text", ""),
                    "created_at": summary["created_at"]
                })

            quiz_rows = []
            if summary_ids:
                quiz_rows = (
                    supabase.table("quizzes")
                    .select("*")
                    .in_("summary_id", summary_ids)
                    .order("created_at", desc=True)
                    .execute()
                ).data or []

            quiz_to_subject = {}
            quiz_ids = []
            for quiz in quiz_rows:
                parent_subject_id = summary_to_subject.get(quiz["summary_id"])
                quiz_ids.append(quiz["id"])
                quiz_to_subject[quiz["id"]] = parent_subject_id
                quizData.append({
                    "id": quiz["id"],
                    "subject_id": parent_subject_id,
                    "summary_id": quiz["summary_id"],
                    "title": quiz["title"],
                    "created_at": quiz["created_at"]
                })

            if quiz_ids:
                question_rows = (
                    supabase.table("quiz_questions")
                    .select("*")
                    .in_("quiz_id", quiz_ids)
                    .order("question_number")
                    .execute()
                ).data or []

                attempt_rows = (
                    supabase.table("quiz_attempts")
                    .select("*")
                    .in_("quiz_id", quiz_ids)
                    .order("completed_at", desc=True)
                    .execute()
                ).data or []

                for question in question_rows:
                    quizQuestionData.append({
                        "id": question["id"],
                        "quiz_id": question["quiz_id"],
                        "question_number": question.get("question_number", 1),
                        "prompt": question.get("prompt", ""),
                        "options": question.get("options", []),
                        "correct_answer": question.get("correct_answer", ""),
                        "explanation": question.get("explanation", "")
                    })

                for attempt in attempt_rows:
                    record_latest_timestamp(
                        last_studied_map,
                        quiz_to_subject.get(attempt["quiz_id"]),
                        attempt.get("completed_at")
                    )
                    quizAttemptData.append({
                        "id": attempt["id"],
                        "quiz_id": attempt["quiz_id"],
                        "score": attempt.get("score", 0),
                        "total_questions": attempt.get("total_questions", 0),
                        "correct_answers": attempt.get("correct_answers", 0),
                        "answers": attempt.get("answers"),
                        "completed_at": attempt.get("completed_at", "")
                    })

            for mastery in mastery_rows:
                record_latest_timestamp(
                    last_studied_map,
                    mastery["subject_id"],
                    mastery.get("last_updated")
                )
                subjectMasteryData.append({
                    "id": mastery["id"],
                    "subject_id": mastery["subject_id"],
                    "mastery_score": mastery["mastery_score"],
                    "last_updated": mastery.get("last_updated", "")
                })

            for block in completed_block_rows:
                record_latest_timestamp(
                    last_studied_map,
                    block.get("subject_id"),
                    block.get("completed_at")
                )

            for subject in subject_rows:
                sid = subject["id"]
                latest_dt = last_studied_map.get(sid)
                subjectData.append({
                    "id": sid,
                    "semester_id": subject["semester_id"],
                    "name": subject["name"],
                    "is_active_in_schedule": subject["is_active_in_schedule"],
                    "color": subject.get("color") or "#3B82F6",
                    "created_at": subject["created_at"],
                    "last_studied_at": latest_dt.isoformat() if latest_dt else None
                })

        return {
            "subjects": subjectData,
            "summaries": summaryData,
            "quizzes": quizData,
            "quiz_questions": quizQuestionData,
            "quiz_attempts": quizAttemptData,
            "subject_mastery": subjectMasteryData
        }

    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

class SubjectUpdateStatus(BaseModel):
    subjects: List[Dict] = []

@app.put("/api/subject_is_active", tags=["Subjects"])
def subject_status_change(body: SubjectUpdateStatus):
    try:
        for subject in body.subjects:
            supabase.table("subjects").update({"is_active_in_schedule": subject["is_active_in_schedule"]}).eq("id", subject["id"]).execute()
        return {"message": "Subject statuses updated successfully"}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

def get_next_subject_color(semester_id: str):
    preset_colors = ["#10B981", "#3B82F6", "#F59E0B", "#8B5CF6"]

    existing_response = supabase.table("subjects").select("color").eq("semester_id", semester_id).execute()
    existing_subjects = existing_response.data
    
    used_colors = []
    if existing_subjects:
        for item in existing_subjects:
            if item.get("color"):
                used_colors.append(item["color"])

    color_counts = {}
    for color in preset_colors:
        color_counts[color] = 0

    for color in used_colors:
        if color in color_counts:
            color_counts[color] = color_counts[color] + 1

    lowest_count = 999999
    for color in preset_colors:
        count = color_counts[color]
        if count < lowest_count:
            lowest_count = count

    available_colors = []
    for color in preset_colors:
        if color_counts[color] == lowest_count:
            available_colors.append(color)

    chosen_color = random.choice(available_colors)
    return chosen_color

class AddSubject(BaseModel):
    semester_id: str
    name: str
    is_active_in_schedule: bool = True

@app.post("/api/add_subject", tags=["Subjects"])
def add_subject(body: AddSubject):
    try:
        chosen_color = get_next_subject_color(body.semester_id)
        subjectRowInjection = {
            "semester_id": body.semester_id,
            "name": body.name,
            "is_active_in_schedule": body.is_active_in_schedule,
            "color": chosen_color
        }

        insertSubject = supabase.table("subjects").insert(subjectRowInjection).execute()
        return {"message": "Subject added", "subject": insertSubject.data[0] if insertSubject.data else {}}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))    


# ==============================================================================
# 6. SUMMARY 
# ==============================================================================

QUIZ_OPTION_FORMAT_RULES = """- Options Format: Provide 4 distinct, plain-text option strings in `options` without letter or number prefixes like "A.", "B)", or "1.".
- Correct Answer Rule (CRITICAL): `correct_answer` MUST be an exact, character-for-character verbatim copy of one of the 4 strings in `options`. NEVER return only a letter ("A", "B", "C", "D"), an option number, or a reworded/partial answer."""

class QuizQuestionOutput(BaseModel):
    question_number: int
    prompt: str
    options: List[str] = Field(description="Exactly 4 distinct plain-text multiple-choice option strings, without A/B/C/D prefixes.")
    correct_answer: str = Field(description="Exact, character-for-character copy of one element in options. Never output only a letter like 'A' or 'B'.")
    explanation: str

class GlossaryItem(BaseModel):
    term: str
    definition: str

class DocumentAIOutput(BaseModel):
    title: str
    overview: str
    key_concepts: List[str]
    glossary: List[GlossaryItem]
    quiz_title: str
    questions: List[QuizQuestionOutput]

@app.post("/api/documents/summarize", tags=["Summaries"])
def summarize_document(
    file: UploadFile = File(...),
    subject_id: str = Form(...),
    current_user = Depends(get_current_user)
):
    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Only PDF files are supported")

    try:
        pdf_bytes = file.file.read()
        reader = PdfReader(io.BytesIO(pdf_bytes))
        extracted_text = ""
        for page in reader.pages:
            page_text = page.extract_text()
            if page_text:
                extracted_text += page_text + "\n"

        if not extracted_text.strip():
            raise HTTPException(status_code=400, detail="Could not extract text from the PDF. The document might be empty or scanned images.")

        gemini_api_key = os.getenv("GEMINI_API_KEY")
        if not gemini_api_key:
            raise HTTPException(status_code=500, detail="GEMINI_API_KEY is not configured in backend/.env")

        prompt_content = f"""Analyze this study material and produce a comprehensive study summary with a concise title (maximum 6-8 words) and a 5-question minimum mastery quiz. If more questions are required to thoroughly cover all the material, generate more than 5 questions.

Summary Requirements:
- Title: Concise and descriptive (maximum 6-8 words).
- Overview: A thorough, clear overview summarizing core themes, concepts, and key principles.
- Key Concepts: An array of fundamental concepts and main takeaways.
- Glossary: Important technical terms paired with clear, comprehensive definitions.

Quiz Requirements:
- A minimum of 5 multiple-choice questions (or more if needed to cover the material).
- Each question must include 4 distinct options, the exact correct answer, and an educational explanation explaining why that choice is correct.
{QUIZ_OPTION_FORMAT_RULES}

Study Material:
{extracted_text}"""

        try:
            client = get_genai_client(gemini_api_key)
            ai_data = generate_structured_with_fallback(
                client,
                prompt_content,
                DocumentAIOutput,
                SUMMARY_QUIZ_MODELS,
            )
        except Exception as ai_err:
            raise_ai_http_error(ai_err)

        glossary_items = []
        for item in ai_data.glossary:
            glossary_items.append({
                "term": item.term,
                "definition": item.definition
            })

        summary_payload = {
            "subject_id": subject_id,
            "title": ai_data.title,
            "overview": ai_data.overview,
            "key_concepts": ai_data.key_concepts,
            "glossary": glossary_items,
            "extracted_text": extracted_text
        }
        summary_response = supabase.table("summaries").insert(summary_payload).execute()
        if not summary_response.data:
            raise HTTPException(status_code=500, detail="Failed to insert summary into database")
        new_summary = summary_response.data[0]

        quiz_payload = {
            "summary_id": new_summary["id"],
            "title": ai_data.quiz_title
        }
        quiz_response = supabase.table("quizzes").insert(quiz_payload).execute()
        if not quiz_response.data:
            raise HTTPException(status_code=500, detail="Failed to insert quiz into database")
        new_quiz = quiz_response.data[0]

        questions_payload = []
        for index, question_item in enumerate(ai_data.questions, start=1):
            questions_payload.append({
                "quiz_id": new_quiz["id"],
                "question_number": index,
                "prompt": question_item.prompt,
                "options": question_item.options,
                "correct_answer": question_item.correct_answer,
                "explanation": question_item.explanation
            })

        questions_response = supabase.table("quiz_questions").insert(questions_payload).execute()
        new_questions = questions_response.data or []

        return {
            "summary": new_summary,
            "quiz": new_quiz,
            "quiz_questions": new_questions
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


class QuizAIOutput(BaseModel):
    quiz_title: str
    questions: List[QuizQuestionOutput]

class QuizGenerationBody(BaseModel):
    summary_id: str
    extracted_text: Optional[str] = None
    previous_questions: Optional[List[Dict]] = []

@app.post("/api/generate_quiz", tags=["Generate"])
def generate_quiz(body: QuizGenerationBody, current_user = Depends(get_current_user)):
    gemini_api_key = os.getenv("GEMINI_API_KEY")
    if not gemini_api_key:
        raise HTTPException(status_code=500, detail="GEMINI_API_KEY is not configured in backend/.env")

    text_content = body.extracted_text
    if not text_content or not text_content.strip():
        summary_query = supabase.table("summaries").select("extracted_text, overview").eq("id", body.summary_id).execute()
        if not summary_query.data:
            raise HTTPException(status_code=404, detail="Summary not found")

        summary_record = summary_query.data[0]
        text_content = summary_record.get("extracted_text")
        if not text_content:
            text_content = summary_record.get("overview", "")

    if not text_content.strip():
        raise HTTPException(status_code=400, detail="No source text or overview available to generate a quiz")

    previous_questions_section = ""
    if body.previous_questions:
        prompts = []
        for question_item in body.previous_questions:
            if isinstance(question_item, dict):
                prompt_text = question_item.get("prompt")
                if prompt_text:
                    prompts.append(prompt_text)
            elif isinstance(question_item, str):
                prompts.append(question_item)
        if prompts:
            bullet_points = "\n".join([f"- {p}" for p in prompts])
            previous_questions_section = f"\n\nExisting Questions to Avoid Duplicating:\n{bullet_points}\nDo not duplicate these questions. Create fresh, high-quality questions covering other concepts, different angles, edge cases, or deeper applications."

    prompt_content = f"""Analyze this study material and produce a comprehensive mastery quiz with a concise title (maximum 6-8 words).
Generate a minimum of 5 questions. If more questions are required to thoroughly cover all the material, generate more than 5 questions.

Quiz Requirements:
- Title: Concise and descriptive (maximum 6-8 words).
- Questions: A minimum of 5 multiple-choice questions testing conceptual understanding and application.
- Format: Each question must include 4 distinct options, the exact correct answer, and a clear explanatory rationale.
{QUIZ_OPTION_FORMAT_RULES}{previous_questions_section}

Study Material:
{text_content}"""

    try:
        client = get_genai_client(gemini_api_key)
        ai_data = generate_structured_with_fallback(
            client,
            prompt_content,
            QuizAIOutput,
            SUMMARY_QUIZ_MODELS,
        )
    except Exception as e:
        raise_ai_http_error(e)

    quiz_payload = {
        "summary_id": body.summary_id,
        "title": ai_data.quiz_title
    }
    quiz_response = supabase.table("quizzes").insert(quiz_payload).execute()
    if not quiz_response.data:
        raise HTTPException(status_code=500, detail="Failed to insert quiz into database")
    new_quiz = quiz_response.data[0]

    questions_payload = []
    for index, question_item in enumerate(ai_data.questions, start=1):
        questions_payload.append({
            "quiz_id": new_quiz["id"],
            "question_number": index,
            "prompt": question_item.prompt,
            "options": question_item.options,
            "correct_answer": question_item.correct_answer,
            "explanation": question_item.explanation
        })

    questions_response = supabase.table("quiz_questions").insert(questions_payload).execute()
    new_questions = questions_response.data or []

    return {
        "quiz": new_quiz,
        "quiz_questions": new_questions
    }

def parse_iso_datetime(date_string: str) -> datetime:
    cleaned_string = date_string.replace("Z", "+00:00")
    if "+" in cleaned_string:
        date_part_full, timezone_part = cleaned_string.split("+", 1)
        timezone_suffix = "+" + timezone_part
    elif "-" in cleaned_string[10:]:
        split_index = cleaned_string.rfind("-")
        date_part_full = cleaned_string[:split_index]
        timezone_suffix = cleaned_string[split_index:]
    else:
        date_part_full = cleaned_string
        timezone_suffix = "+00:00"

    if "." in date_part_full:
        date_base, microsecond_part = date_part_full.split(".", 1)
        normalized_microseconds = (microsecond_part + "000000")[:6]
        date_part_full = date_base + "." + normalized_microseconds

    return datetime.fromisoformat(date_part_full + timezone_suffix)

def calculate_subject_mastery(quizzes: list, attempts: list) -> dict:
    if not quizzes:
        return {
            "mastery_score": 0,
            "effort_score": 0.0,
            "performance_score": 0.0,
            "decay_multiplier": 1.0
        }

    attempts_by_quiz = {}
    for quiz in quizzes:
        attempts_by_quiz[quiz["id"]] = []

    latest_attempt_time = None
    for attempt in attempts:
        quiz_id = attempt.get("quiz_id")
        if quiz_id in attempts_by_quiz:
            attempts_by_quiz[quiz_id].append(attempt)

        completed_at_str = attempt.get("completed_at") or attempt.get("created_at")
        if completed_at_str:
            attempt_time = parse_iso_datetime(completed_at_str)
            if latest_attempt_time is None or attempt_time > latest_attempt_time:
                latest_attempt_time = attempt_time

    effort_weights = []
    ewma_performances = []

    k_scale = 5.0
    alpha = 0.4

    for quiz in quizzes:
        quiz_id = quiz["id"]
        quiz_attempts_list = attempts_by_quiz[quiz_id]

        quiz_attempts_list.sort(key=lambda a: a.get("completed_at") or a.get("created_at") or "")

        attempt_count = len(quiz_attempts_list)

        w_j = 1.0 - math.exp(-attempt_count / k_scale)
        effort_weights.append(w_j)

        if attempt_count == 0:
            p_j = 0.0
        else:
            p_current = None
            for item in quiz_attempts_list:
                total_q = item.get("total_questions", 0)
                correct_a = item.get("correct_answers", 0)
                if total_q > 0:
                    normalized_score = correct_a / total_q
                else:
                    normalized_score = (item.get("score", 0.0)) / 100.0

                if p_current is None:
                    p_current = normalized_score
                else:
                    p_current = (alpha * normalized_score) + ((1.0 - alpha) * p_current)

            p_j = p_current

        ewma_performances.append(p_j)

    total_quizzes = len(quizzes)
    total_effort_weight = 0.0
    for weight in effort_weights:
        total_effort_weight += weight
    effort_subject = total_effort_weight / total_quizzes

    if total_effort_weight > 0.0:
        weighted_perf_sum = 0.0
        for index in range(total_quizzes):
            weighted_perf_sum += effort_weights[index] * ewma_performances[index]
        performance_subject = weighted_perf_sum / total_effort_weight
    else:
        performance_subject = 0.0

    raw_mastery = 100.0 * ((0.3 * effort_subject) + (0.7 * performance_subject))

    decay_multiplier = 1.0
    if latest_attempt_time is not None:
        current_time = datetime.now(APP_TIMEZONE)
        elapsed_seconds = (current_time - latest_attempt_time).total_seconds()
        elapsed_days = max(0.0, elapsed_seconds / 86400.0)

        grace_period_days = 7.0
        decay_rate = 0.05

        if elapsed_days > grace_period_days:
            decay_days = elapsed_days - grace_period_days
            decay_multiplier = math.exp(-decay_rate * decay_days)

    final_mastery = raw_mastery * decay_multiplier
    clamped_score = max(0, min(100, round(final_mastery)))

    return {
        "mastery_score": clamped_score,
        "effort_score": round(effort_subject * 100, 1),
        "performance_score": round(performance_subject * 100, 1),
        "decay_multiplier": round(decay_multiplier, 3)
    }

def record_daily_activity(semester_id: str):
    if not semester_id:
        return
    try:
        today_date = datetime.now(APP_TIMEZONE).date()
        today_str = today_date.strftime("%Y-%m-%d")

        streak_query = supabase.table("streaks").select("*").eq("semester_id", semester_id).execute()
        streak_rows = streak_query.data or []

        if len(streak_rows) == 0:
            supabase.table("streaks").insert({
                "semester_id": semester_id,
                "current_count": 1,
                "longest_count": 1,
                "last_studied_date": today_str,
                "updated_at": datetime.now(APP_TIMEZONE).isoformat()
            }).execute()
            return

        streak_record = streak_rows[0]
        streak_id = streak_record["id"]
        current_count = streak_record.get("current_count", 0)
        longest_count = streak_record.get("longest_count", 0)
        last_studied_date = streak_record.get("last_studied_date")

        if last_studied_date == today_str:
            return

        if last_studied_date:
            last_date = datetime.strptime(last_studied_date, "%Y-%m-%d").date()
            diff_days = (today_date - last_date).days

            if diff_days == 1:
                new_current = current_count + 1
            else:
                days_query = supabase.table("days").select("weekday, is_rest_day").eq("semester_id", semester_id).execute()
                rest_weekdays = []
                for d in (days_query.data or []):
                    if d.get("is_rest_day") is True:
                        rest_weekdays.append(d.get("weekday"))

                all_missed_were_rest = True
                for i in range(1, diff_days):
                    inter_date = last_date + timedelta(days=i)
                    inter_weekday = inter_date.isoweekday()
                    if inter_weekday not in rest_weekdays:
                        all_missed_were_rest = False
                        break

                if all_missed_were_rest:
                    new_current = current_count + 1
                else:
                    new_current = 1
        else:
            new_current = 1

        new_longest = longest_count
        if new_current > new_longest:
            new_longest = new_current

        supabase.table("streaks").update({
            "current_count": new_current,
            "longest_count": new_longest,
            "last_studied_date": today_str,
            "updated_at": datetime.now(APP_TIMEZONE).isoformat()
        }).eq("id", streak_id).execute()
    except Exception as e:
        print("Error recording daily activity:", e)

def check_and_reset_streak(semester_id: str):
    if not semester_id:
        return
    try:
        today_date = datetime.now(APP_TIMEZONE).date()
        now_iso = datetime.now(APP_TIMEZONE).isoformat()

        streak_query = supabase.table("streaks").select("*").eq("semester_id", semester_id).execute()
        streak_rows = streak_query.data or []
        if len(streak_rows) == 0:
            supabase.table("streaks").insert({
                "semester_id": semester_id,
                "current_count": 0,
                "longest_count": 0,
                "last_studied_date": None,
                "updated_at": now_iso
            }).execute()
            return

        streak_record = streak_rows[0]
        streak_id = streak_record["id"]
        last_studied_date = streak_record.get("last_studied_date")
        if not last_studied_date:
            supabase.table("streaks").update({
                "updated_at": now_iso
            }).eq("id", streak_id).execute()
            return

        last_date = datetime.strptime(last_studied_date, "%Y-%m-%d").date()
        diff_days = (today_date - last_date).days

        if diff_days > 1:
            days_query = supabase.table("days").select("weekday, is_rest_day").eq("semester_id", semester_id).execute()
            rest_weekdays = []
            for d in (days_query.data or []):
                if d.get("is_rest_day") is True:
                    rest_weekdays.append(d.get("weekday"))

            had_missed_study_day = False
            for i in range(1, diff_days):
                check_date = last_date + timedelta(days=i)
                check_weekday = check_date.isoweekday()
                if check_weekday not in rest_weekdays:
                    had_missed_study_day = True
                    break

            if had_missed_study_day:
                supabase.table("streaks").update({
                    "current_count": 0,
                    "updated_at": now_iso
                }).eq("id", streak_id).execute()
            else:
                supabase.table("streaks").update({
                    "updated_at": now_iso
                }).eq("id", streak_id).execute()
        else:
            supabase.table("streaks").update({
                "updated_at": now_iso
            }).eq("id", streak_id).execute()
    except Exception as e:
        print("Error checking streak reset:", e)

class QuizAttemptSubmission(BaseModel):
    quiz_id: str
    subject_id: Optional[str] = None
    total_questions: int
    correct_answers: int
    score: float
    answers: Optional[Dict[str, Optional[str]]] = None

@app.post("/api/quiz_attempts", tags=["Quizzes"])
def submit_quiz_attempt(body: QuizAttemptSubmission, current_user = Depends(get_current_user)):
    attempt_payload = {
        "quiz_id": body.quiz_id,
        "score": body.score,
        "total_questions": body.total_questions,
        "correct_answers": body.correct_answers,
        "answers": body.answers
    }
    try:
        attempt_response = supabase.table("quiz_attempts").insert(attempt_payload).execute()
    except Exception as insert_err:
        if "answers" in str(insert_err):
            attempt_payload.pop("answers", None)
            attempt_response = supabase.table("quiz_attempts").insert(attempt_payload).execute()
        else:
            raise
    if not attempt_response.data:
        raise HTTPException(status_code=500, detail="Failed to save quiz attempt")
    new_attempt = attempt_response.data[0]

    subject_id = body.subject_id
    if not subject_id:
        quiz_query = supabase.table("quizzes").select("id, summary_id").eq("id", body.quiz_id).execute()
        if not quiz_query.data:
            raise HTTPException(status_code=404, detail="Quiz not found")
        summary_id = quiz_query.data[0]["summary_id"]

        summary_query = supabase.table("summaries").select("subject_id").eq("id", summary_id).execute()
        if not summary_query.data:
            raise HTTPException(status_code=404, detail="Summary not found")
        subject_id = summary_query.data[0]["subject_id"]

    all_summaries_query = supabase.table("summaries").select("id").eq("subject_id", subject_id).execute()
    summary_ids = []
    if all_summaries_query.data:
        for item in all_summaries_query.data:
            summary_ids.append(item["id"])

    all_quizzes_query = supabase.table("quizzes").select("*").in_("summary_id", summary_ids).execute()
    all_quizzes = all_quizzes_query.data or []

    quiz_ids = []
    for quiz_record in all_quizzes:
        quiz_ids.append(quiz_record["id"])

    all_attempts = []
    if quiz_ids:
        all_attempts_query = supabase.table("quiz_attempts").select("*").in_("quiz_id", quiz_ids).execute()
        all_attempts = all_attempts_query.data or []

    mastery_result = calculate_subject_mastery(all_quizzes, all_attempts)

    existing_mastery_query = supabase.table("subject_mastery").select("id").eq("subject_id", subject_id).execute()
    if existing_mastery_query.data:
        existing_id = existing_mastery_query.data[0]["id"]
        supabase.table("subject_mastery").update({
            "mastery_score": mastery_result["mastery_score"],
            "last_updated": datetime.now(APP_TIMEZONE).isoformat()
        }).eq("id", existing_id).execute()
    else:
        supabase.table("subject_mastery").insert({
            "subject_id": subject_id,
            "mastery_score": mastery_result["mastery_score"],
            "last_updated": datetime.now(APP_TIMEZONE).isoformat()
        }).execute()

    sub_res = supabase.table("subjects").select("semester_id").eq("id", subject_id).execute()
    if sub_res.data and len(sub_res.data) > 0:
        record_daily_activity(sub_res.data[0]["semester_id"])

    return {
        "attempt": new_attempt,
        "mastery": mastery_result
    }


# ==============================================================================
# 7. Timetable & Tasks
# ==============================================================================

@app.get("/api/load_timetable", tags=["Timetable"])
def load_timetable(semester_id: str):
    try:
        today_dt = datetime.now(APP_TIMEZONE)
        today_date = today_dt.date()
        today_str = today_date.strftime("%Y-%m-%d")
        today_start_iso = f"{today_str}T00:00:00Z"

        streak_query = supabase.table("streaks").select("*").eq("semester_id", semester_id).execute()
        streak_rows = streak_query.data or []

        needs_daily_check = False
        if len(streak_rows) == 0:
            needs_daily_check = True
        else:
            streak_rec = streak_rows[0]
            last_studied_date = streak_rec.get("last_studied_date")
            updated_at = streak_rec.get("updated_at")

            last_updated_date = ""
            if updated_at:
                try:
                    last_updated_date = datetime.fromisoformat(str(updated_at)).astimezone(APP_TIMEZONE).strftime("%Y-%m-%d")
                except Exception:
                    last_updated_date = str(updated_at)[:10]

            if last_studied_date != today_str and last_updated_date != today_str:
                needs_daily_check = True

        past_uncompleted = (
            supabase.table("schedule_blocks")
            .select("id", count="exact", head=True)
            .eq("semester_id", semester_id)
            .eq("is_completed", False)
            .lt("start_time", today_start_iso)
            .execute()
        )
        has_past_uncompleted = (past_uncompleted.count or 0) > 0

        if needs_daily_check:
            try:
                check_and_reset_streak(semester_id)
                generate_schedule_blocks(semester_id)
            except Exception as e:
                print("Daily check error:", e)
        else:
            try:
                future_blocks = (
                    supabase.table("schedule_blocks")
                    .select("id", count="exact", head=True)
                    .eq("semester_id", semester_id)
                    .gte("start_time", today_start_iso)
                    .execute()
                )
                blocks_count = future_blocks.count if future_blocks.count is not None else 0
                if blocks_count == 0 or has_past_uncompleted:
                    generate_schedule_blocks(semester_id)
            except Exception as e:
                print("Check future blocks error:", e)

        task_response = supabase.table("tasks").select("*").eq("semester_id", semester_id).execute()

        taskData = []
        subjectData = []
        
        if task_response.data:
            for task in task_response.data:
                subTaskData = []
                getSubject = supabase.table("subjects").select("*").eq("id", task["subject_id"]).execute()

                getSubTask = supabase.table("task_items").select("*").eq("task_id", task["id"]).execute()
                for subTask in getSubTask.data:
                    subTaskData.append({
                        "id": subTask["id"],
                        "task_id": task["id"], 
                        "description": subTask["description"],
                        "is_completed": subTask["is_completed"],
                    })        

                taskData.append({
                    "id": task["id"],
                    "subject_id": task["subject_id"],
                    "title": task["title"],
                    "type": task["type"],
                    "due_date": task["due_date"],
                    "is_completed": task["is_completed"],
                    "subject_name": getSubject.data[0]["name"] if (getSubject.data and len(getSubject.data) > 0) else "",
                    "subtasks": subTaskData
                })

        subject_response = supabase.table("subjects").select("*").eq("semester_id", semester_id).execute()

        for subject in subject_response.data:
            subjectData.append({
                "id": subject["id"],
                "semester_id": subject["semester_id"],
                "name": subject["name"],
                "is_active_in_schedule": subject["is_active_in_schedule"],
                "color": subject.get("color") or "#3B82F6",
                "created_at": subject["created_at"]
            })

        class_response = supabase.table("class_sessions").select("*").eq("semester_id", semester_id).execute()
        classData = []
        if class_response.data:
            for cs in class_response.data:
                classData.append({
                    "id": cs["id"],
                    "semester_id": cs["semester_id"],
                    "weekday": cs["weekday"],
                    "start_time": cs["start_time"],
                    "end_time": cs["end_time"]
                })

        blocks_response = supabase.table("schedule_blocks").select("*").eq("semester_id", semester_id).execute()
        scheduleBlockData = []
        if blocks_response.data:
            for block in blocks_response.data:
                scheduleBlockData.append({
                    "id": block["id"],
                    "semester_id": block["semester_id"],
                    "subject_id": block["subject_id"],
                    "task_id": block.get("task_id"),
                    "subtask_id": block.get("subtask_id"),
                    "summary_id": block.get("summary_id"),
                    "quiz_id": block.get("quiz_id"),
                    "session_type": block.get("session_type", "study"),
                    "title": block.get("title", ""),
                    "start_time": block.get("start_time"),
                    "end_time": block.get("end_time"),
                    "status": block.get("status", "pending"),
                    "is_completed": block.get("is_completed", False),
                    "completed_at": block.get("completed_at")
                })

        sem_query = supabase.table("semesters").select("start_date, end_date").eq("id", semester_id).execute()
        sem_record = sem_query.data[0] if (sem_query.data and len(sem_query.data) > 0) else {}

        return {
            "tasks": taskData,
            "subjects": subjectData,
            "class_sessions": classData,
            "schedule_blocks": scheduleBlockData,
            "semester": {
                "start_date": sem_record.get("start_date"),
                "end_date": sem_record.get("end_date")
            }
        }

    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

class ScheduledBlockPlanItem(BaseModel):
    subject_id: str
    task_id: Optional[str] = None
    subtask_id: Optional[str] = None
    summary_id: Optional[str] = None
    quiz_id: Optional[str] = None
    session_type: str
    title: str
    date: str
    start_time: str
    end_time: str

class TimetablePlanResponse(BaseModel):
    schedule_blocks: List[ScheduledBlockPlanItem]

def build_validated_schedule_rows(
    raw_blocks: List[ScheduledBlockPlanItem],
    semester_id: str,
    tasks_for_prompt: List[Dict],
    summaries_data: List[Dict],
    quizzes_for_prompt: List[Dict],
    today_date,
) -> List[Dict]:
    valid_tasks = {}
    valid_subtasks = {}
    for t in tasks_for_prompt:
        t_id = t.get("task_id")
        if t_id:
            valid_tasks[t_id] = t
            for st in (t.get("subtasks") or []):
                st_id = st.get("id")
                if st_id:
                    valid_subtasks[st_id] = (t, st)

    valid_summaries = {}
    for s in summaries_data:
        s_id = s.get("id")
        if s_id:
            valid_summaries[s_id] = s

    valid_quizzes = {}
    for q in quizzes_for_prompt:
        q_id = q.get("quiz_id")
        if q_id:
            valid_quizzes[q_id] = q

    seen_subtask_ids = set()
    seen_task_ids = set()
    insert_rows = []

    for block in raw_blocks:
        if not block.date or not block.start_time or not block.end_time:
            continue
        date_clean = block.date.strip()[:10]
        try:
            block_dt = datetime.strptime(date_clean, "%Y-%m-%d").date()
        except Exception:
            continue

        st_clean = block.start_time.strip()
        et_clean = block.end_time.strip()

        if len(st_clean) == 4 and st_clean[1] == ":":
            st_clean = "0" + st_clean
        if len(et_clean) == 4 and et_clean[1] == ":":
            et_clean = "0" + et_clean

        try:
            sh = int(st_clean[:2])
            eh = int(et_clean[:2])
            if 1 <= sh <= 6:
                sh = sh + 12
                st_clean = f"{sh:02d}{st_clean[2:]}"
            if 1 <= eh <= 6:
                eh = eh + 12
                et_clean = f"{eh:02d}{et_clean[2:]}"
        except Exception:
            pass

        if st_clean < "10:00" or st_clean > "21:30" or et_clean > "21:30" or st_clean >= et_clean:
            continue

        raw_subtask_id = block.subtask_id if block.subtask_id else None
        raw_task_id = block.task_id if block.task_id else None
        raw_summary_id = block.summary_id if block.summary_id else None
        raw_quiz_id = block.quiz_id if block.quiz_id else None

        linked_task_id = None
        linked_subtask_id = None
        linked_summary_id = None
        linked_quiz_id = None
        resolved_subject_id = block.subject_id
        resolved_title = (block.title or "").strip()
        valid_type = block.session_type if block.session_type in ["study", "quiz", "revision"] else "study"

        if raw_subtask_id and raw_subtask_id in valid_subtasks:
            parent_task, matched_st = valid_subtasks[raw_subtask_id]
            if raw_subtask_id in seen_subtask_ids:
                continue
            due_raw = parent_task.get("due_date")
            if due_raw:
                try:
                    due_dt = datetime.strptime(str(due_raw)[:10], "%Y-%m-%d").date()
                    if due_dt >= today_date and block_dt > due_dt:
                        continue
                except Exception:
                    pass
            seen_subtask_ids.add(raw_subtask_id)
            linked_task_id = parent_task["task_id"]
            linked_subtask_id = raw_subtask_id
            resolved_subject_id = parent_task["subject_id"]
            if not resolved_title:
                resolved_title = matched_st.get("description") or parent_task.get("title") or ""
        elif raw_task_id and raw_task_id in valid_tasks:
            matched_task = valid_tasks[raw_task_id]
            if len(matched_task.get("subtasks") or []) > 0:
                continue
            if raw_task_id in seen_task_ids:
                continue
            due_raw = matched_task.get("due_date")
            if due_raw:
                try:
                    due_dt = datetime.strptime(str(due_raw)[:10], "%Y-%m-%d").date()
                    if due_dt >= today_date and block_dt > due_dt:
                        continue
                except Exception:
                    pass
            seen_task_ids.add(raw_task_id)
            linked_task_id = raw_task_id
            resolved_subject_id = matched_task["subject_id"]
            if not resolved_title:
                resolved_title = matched_task.get("title") or ""
        elif raw_quiz_id and raw_quiz_id in valid_quizzes:
            matched_quiz = valid_quizzes[raw_quiz_id]
            linked_quiz_id = raw_quiz_id
            resolved_subject_id = matched_quiz["subject_id"]
            valid_type = "quiz"
            if not resolved_title:
                resolved_title = matched_quiz.get("title") or ""
        elif raw_summary_id and raw_summary_id in valid_summaries:
            matched_summary = valid_summaries[raw_summary_id]
            linked_summary_id = raw_summary_id
            resolved_subject_id = matched_summary["subject_id"]
            if not resolved_title:
                resolved_title = matched_summary.get("title") or ""
        else:
            continue

        if len(st_clean) == 5:
            st_clean = st_clean + ":00"
        if len(et_clean) == 5:
            et_clean = et_clean + ":00"

        insert_rows.append({
            "semester_id": semester_id,
            "subject_id": resolved_subject_id,
            "task_id": linked_task_id,
            "subtask_id": linked_subtask_id,
            "summary_id": linked_summary_id,
            "quiz_id": linked_quiz_id,
            "session_type": valid_type,
            "title": resolved_title,
            "start_time": f"{date_clean}T{st_clean}Z",
            "end_time": f"{date_clean}T{et_clean}Z",
            "status": "pending",
            "is_completed": False
        })

    return insert_rows

def generate_schedule_blocks(semester_id: str):
    gemini_api_key = os.getenv("GEMINI_API_KEY")
    if not gemini_api_key:
        return []

    try:
        today_dt = datetime.now(APP_TIMEZONE)
        today_date = today_dt.date()
        start_date_str = today_date.strftime("%Y-%m-%d")
        end_date = today_date + timedelta(days=14)
        end_date_str = end_date.strftime("%Y-%m-%d")

        subjects_query = supabase.table("subjects").select("*").eq("semester_id", semester_id).eq("is_active_in_schedule", True).execute()
        active_subjects = subjects_query.data or []
        if len(active_subjects) == 0:
            return []

        active_subject_ids = []
        for s in active_subjects:
            active_subject_ids.append(s["id"])

        days_query = supabase.table("days").select("*").eq("semester_id", semester_id).order("weekday").execute()
        days_data = days_query.data or []

        class_query = supabase.table("class_sessions").select("*").eq("semester_id", semester_id).execute()
        class_data = class_query.data or []

        mastery_query = supabase.table("subject_mastery").select("*").in_("subject_id", active_subject_ids).execute()
        mastery_map = {}
        for m in (mastery_query.data or []):
            mastery_map[m["subject_id"]] = m.get("mastery_score", 0)

        tasks_query = supabase.table("tasks").select("*").eq("semester_id", semester_id).eq("is_completed", False).execute()
        tasks_data = tasks_query.data or []

        tasks_for_prompt = []
        for t in tasks_data:
            if t["subject_id"] not in active_subject_ids:
                continue
            t_id = t["id"]
            subtasks_query = supabase.table("task_items").select("*").eq("task_id", t_id).eq("is_completed", False).execute()
            subtask_list = subtasks_query.data or []
            subtask_items = []
            for st in subtask_list:
                subtask_items.append({
                    "id": st["id"],
                    "description": st["description"]
                })
            is_urgent = False
            due_raw = t.get("due_date")
            if due_raw:
                try:
                    due_dt = datetime.strptime(str(due_raw)[:10], "%Y-%m-%d").date()
                    if (due_dt - today_date).days <= 3:
                        is_urgent = True
                except Exception:
                    pass
            tasks_for_prompt.append({
                "task_id": t["id"],
                "subject_id": t["subject_id"],
                "title": t["title"],
                "type": t.get("type") or "Assignment",
                "due_date": due_raw,
                "is_urgent": is_urgent,
                "subtasks": subtask_items
            })

        summaries_query = supabase.table("summaries").select("id, subject_id, title").in_("subject_id", active_subject_ids).execute()
        summaries_data = summaries_query.data or []
        summary_ids = []
        for s in summaries_data:
            summary_ids.append(s["id"])

        quizzes_for_prompt = []
        if len(summary_ids) > 0:
            quizzes_query = supabase.table("quizzes").select("id, summary_id, title").in_("summary_id", summary_ids).execute()
            for q in (quizzes_query.data or []):
                q_id = q["id"]
                q_count_res = supabase.table("quiz_questions").select("id", count="exact", head=True).eq("quiz_id", q_id).execute()
                q_count = q_count_res.count if q_count_res.count is not None and q_count_res.count > 0 else 5

                attempts_res = supabase.table("quiz_attempts").select("score").eq("quiz_id", q_id).execute()
                attempts = attempts_res.data or []
                attempt_count = len(attempts)

                total_score = 0.0
                for att in attempts:
                    total_score = total_score + float(att.get("score", 0))
                avg_score = 0.0
                if attempt_count > 0:
                    avg_score = round(total_score / attempt_count, 1)

                if attempt_count >= 3 and avg_score >= 80.0:
                    continue

                q_subject_id = None
                for s in summaries_data:
                    if s["id"] == q["summary_id"]:
                        q_subject_id = s["subject_id"]
                        break

                if q_subject_id:
                    quizzes_for_prompt.append({
                        "quiz_id": q["id"],
                        "summary_id": q["summary_id"],
                        "subject_id": q_subject_id,
                        "title": q["title"],
                        "question_count": q_count,
                        "attempt_count": attempt_count,
                        "average_score": avg_score,
                        "recommended_duration_minutes": q_count * 3
                    })

        if len(tasks_for_prompt) == 0 and len(summaries_data) == 0 and len(quizzes_for_prompt) == 0:
            supabase.table("schedule_blocks").delete().eq("semester_id", semester_id).eq("is_completed", False).execute()
            return []

        calendar_days = []
        for i in range(15):
            day_date = today_date + timedelta(days=i)
            date_str = day_date.strftime("%Y-%m-%d")
            weekday_num = day_date.isoweekday()

            is_rest = False
            target_hours = 2.0
            for d in days_data:
                if d.get("weekday") == weekday_num:
                    is_rest = d.get("is_rest_day", False)
                    target_hours = float(d.get("target_study_hours", 2.0))
                    break

            blocked_classes = []
            for cs in class_data:
                if cs.get("weekday") == weekday_num:
                    st = cs.get("start_time", "")[:5]
                    et = cs.get("end_time", "")[:5]
                    blocked_classes.append({"start_time": st, "end_time": et})

            calendar_days.append({
                "date": date_str,
                "weekday": weekday_num,
                "is_rest_day": is_rest,
                "target_study_hours": target_hours,
                "blocked_class_times": blocked_classes
            })

        subjects_payload = []
        for s in active_subjects:
            subjects_payload.append({
                "id": s["id"],
                "name": s["name"],
                "mastery_score": mastery_map.get(s["id"], 0)
            })

        import json
        prompt_context = {
            "planning_window_start": start_date_str,
            "planning_window_end": end_date_str,
            "calendar_days": calendar_days,
            "active_subjects": subjects_payload,
            "uncompleted_tasks": tasks_for_prompt,
            "available_summaries": summaries_data,
            "prioritized_quizzes": quizzes_for_prompt
        }

        prompt_str = f"""You are an expert AI academic schedule planner designed specifically for at-risk students.
Generate a realistic, stress-free 14-day study timetable based strictly on the provided student workload and calendar constraints.

Context Data (JSON):
{json.dumps(prompt_context)}

CRITICAL RULES TO STRICTLY ENFORCE:
1. 14-Day Advance Window & Universal Task Scheduling:
- Schedule events only within {start_date_str} to {end_date_str}.
- MANDATORY FOR ALL UNCOMPLETED TASKS (`Assignment`, `Test`, `Exam`):
  * Prioritize tasks with the closest due_dates or overdue due_dates first.
  * Check each task's `type` (`Assignment`, `Test`, or `Exam`) and `subtasks`:
    - If a task has subtasks (whether `Assignment`, `Test`, or `Exam`): schedule ONLY 1 study block (45 to 60 mins) per uncompleted subtask in order, and do NOT create a separate parent task block. Set task_id and subtask_id.
    - If a task has no subtasks (`subtasks: []`, whether `Assignment`, `Test`, or `Exam`): schedule exactly 1 study/prep block (45 to 60 mins) for the task itself. Set task_id and leave subtask_id null.
  * Deadline timing:
    - For `Test` and `Exam` tasks (not already overdue): schedule all prep/subtask blocks strictly before `due_date` (at least 1 day before the test/exam whenever open study days exist, and never after `due_date`).
    - For `Assignment` tasks (not already overdue): schedule all task/subtask blocks on or before `due_date` (never after `due_date`).
    - If an uncompleted task's `due_date` has already passed (before {start_date_str}), still schedule its uncompleted blocks on the earliest available open days starting from {start_date_str}.
  * Never omit or leave any uncompleted task unscheduled.

2. Chronological Week Ordering & Real-Item-Only Scheduling:
- For all normal tasks (`is_urgent == false`), summaries, and quizzes, ONLY schedule on days with `is_rest_day == false` and `target_study_hours > 0`, starting chronologically from the first available non-rest study day.
- NEVER skip or leave blank the first available non-rest study day of a week when there are real unscheduled tasks, subtasks, quizzes, or summaries remaining.
- Front-load preparation: schedule earlier subtasks, tasks without subtasks, or weekly revision sessions onto the first available non-rest study days rather than delaying until the days immediately before deadlines.
- ONLY schedule real items from `uncompleted_tasks`, `available_summaries`, and `prioritized_quizzes`. Once all real items and allowed weekly summary/quiz sessions have been scheduled, LEAVE remaining days and remaining `target_study_hours` EMPTY — NEVER invent filler study or revision topics just to fill open days or hours.

3. Rest Days & Urgent Deadline Override:
- Normally, if a date has `is_rest_day == true`, schedule ZERO study sessions on that day.
- URGENT DEADLINE OVERRIDE (ONLY `is_urgent == true` tasks/subtasks): Check the `is_urgent` boolean on every task in `uncompleted_tasks`. ONLY tasks with `is_urgent == true` (overdue or due within 3 days) are allowed on rest days (`is_rest_day == true`), and ONLY when non-rest study days cannot fit them before their deadline (up to 3 hours max per rest day).
- Rest days used under this Urgent Deadline Override MUST STILL strictly obey Rule 4: check that day's blocked_class_times and never overlap any class session or its 30-minute before/after buffers.
- STRICT REST-DAY BAN: NEVER schedule ANY task with `is_urgent == false` (such as tasks due 4+ days from {start_date_str}), and NEVER schedule ANY standalone summary reading or quiz practice session onto a day with `is_rest_day == true`. Non-urgent tasks MUST wait for a `is_rest_day == false` day.

4. Blocked Class Times & Mandatory 30-Minute Class Buffers:
- ABSOLUTE RULE FOR ALL DAYS (including regular study days AND rest days under Urgent Deadline Override): strictly prohibit scheduling any study session during, 30 minutes before, or 30 minutes after ANY class in blocked_class_times.
- Every block before a class MUST end at least 30 minutes before class start_time (end_time <= class_start - 30 mins), and every block after a class MUST start at least 30 minutes after class end_time (start_time >= class_end + 30 mins).
- For example, if a class runs from 13:00 to 14:00, no study session may overlap 12:30–14:30. Even for brief classes (e.g. 12:00 to 12:01), the class is blocked until at least 12:31 (so do NOT schedule at 12:15; schedule at 12:45 or 13:00 onward, or before 11:30).

5. Buffer Breaks Between Study Sessions:
- Leave at least 15 minutes of free break time between consecutive study sessions.
- Never schedule more than 60 minutes continuously for a single block.
- Total scheduled study hours on any non-rest day must not exceed that day's target_study_hours (the only exception is the Urgent Deadline Override on rest days in Rule 3, capped at 3 hours/day).

6. STRICT STUDY HOURS (10:00 to 21:00 ONLY):
- PRIMARY STUDY WINDOW: Afternoon between 12:00 and 18:00 (12:00 PM to 6:00 PM). Schedule study sessions here first.
- OVERFLOW WINDOWS: Only if afternoon slots are occupied by classes or target hours require it, schedule between 10:00 and 12:00 (late morning) or 18:00 and 21:00 (early evening).
- ABSOLUTE PROHIBITION:
  * NEVER schedule any session before 10:00 (no morning or night sessions before 10:00 AM).
  * NEVER schedule any session starting or ending after 21:30.
  * NEVER schedule at 00:00, 01:00, 02:00, 03:00, 04:00, 05:00, 06:00, 07:00, 08:00, 09:00, 22:00, 23:00.
  * All times MUST be valid 24-hour HH:MM (e.g. 13:00 for 1 PM, 14:00 for 2 PM, 15:00 for 3 PM, 16:00 for 4 PM, 17:00 for 5 PM, 18:00 for 6 PM). Do NOT write 01:00, 02:00, 03:00 for afternoon times!

7. Weekly Spaced Revision (Quizzes & Summaries):
- For each active subject that actually has available entries in `prioritized_quizzes` or `available_summaries`, schedule weekly retention practice into open slots on available study days:
  * Priority 1: Required tasks and subtasks are scheduled first before their due_dates.
  * Priority 2 (Weekly Quizzes): Schedule 1 quiz session per active subject each week from `prioritized_quizzes` (session_type = "quiz", duration = question_count * 3 mins, approximately 3 minutes per question). When time is tight, prioritize including quizzes over standalone summary sessions.
  * Priority 3 (Weekly Summaries): If daily target study hours allow, schedule 1 summary review session per active subject each week from `available_summaries` (session_type = "study", duration = 30 mins).
- If an active subject has NO entries in `available_summaries` and NO entries in `prioritized_quizzes`, schedule ZERO summary, quiz, or generic revision blocks for it (only schedule its real `uncompleted_tasks`, if any).
- When a subject has an upcoming `Test` or `Exam` in `uncompleted_tasks`, prioritize scheduling its available summary/quiz practice BEFORE that `Test`/`Exam`'s `due_date` rather than after it.
- If a week has heavy task deadlines, omit the 30-minute summary sessions and keep only the quick quizzes.
- If a week has ample free study hours, include both 1 quiz and 1 summary per active subject that actually has them across available study days.

8. Single-Subject Focus & Summary-Before-Quiz Order:
- On any single calendar day, all summary reading sessions and quiz practice sessions MUST belong to the exact same subject.
- MANDATORY ORDERING: Whenever both a summary reading session and a quiz session are scheduled on the same day for a subject, the summary session MUST ALWAYS be scheduled earlier in the day than the quiz session (read the summary first, then take the quiz; never schedule a quiz before the summary on the same day).
- Tasks and subtasks are exempt from these restrictions and can be scheduled on any study day.

9. Quiz Score Filtering:
- Prioritize quizzes with 0 attempts or low average scores (< 60%).
- Never schedule any quiz with 3+ attempts and an average score >= 80%.

10. Session Type & Strict Item Linking (CRITICAL):
- session_type must be one of: "study", "quiz", "revision".
- EVERY block in `schedule_blocks` MUST reference an exact real ID from the provided JSON context (`task_id` + optional `subtask_id` from `uncompleted_tasks`, `summary_id` from `available_summaries`, or `quiz_id` from `prioritized_quizzes`).
- NEVER output a block where `task_id`, `subtask_id`, `summary_id`, and `quiz_id` are all null, and NEVER invent custom topic titles such as "Fundamentals Review", "Core Principles", or "Final Prep".

11. Title and Output Format:
- For a subtask: title must be the exact subtask description without adding "Subtask:" prefix. Set task_id and subtask_id.
- For a task without subtasks: title must be the exact task title. Set task_id.
- For a summary: title must be the exact summary title without adding "Summary:" prefix. Set summary_id.
- For a quiz: title must be the exact quiz title without adding "Quiz:" prefix. Set quiz_id.
- Return a JSON object matching the required schema with a list of schedule_blocks.
- Use 24-hour time "HH:MM" for start_time and end_time (e.g. "12:00", "12:30", "14:00", "15:00")."""

        client = get_genai_client(gemini_api_key)
        ai_data = generate_structured_with_fallback(
            client,
            prompt_str,
            TimetablePlanResponse,
            TIMETABLE_MODELS,
        )

        supabase.table("schedule_blocks").delete().eq("semester_id", semester_id).eq("is_completed", False).execute()

        insert_rows = build_validated_schedule_rows(
            ai_data.schedule_blocks,
            semester_id,
            tasks_for_prompt,
            summaries_data,
            quizzes_for_prompt,
            today_date,
        )

        if len(insert_rows) > 0:
            insert_res = supabase.table("schedule_blocks").insert(insert_rows).execute()
            return insert_res.data
        return []
    except Exception as e:
        print("Error in generate_schedule_blocks:", e)
        return []

class TaskCreateBody(BaseModel):
    semester_id: str
    subject_id: str
    title: str
    type: str = "Assignment"
    due_date: str | None = None
    is_completed: bool = False
    subtasks: List[Dict] = []

generating_semesters = set()

def run_background_generation(semester_id: str):
    try:
        generating_semesters.add(semester_id)
        generate_schedule_blocks(semester_id)
    finally:
        generating_semesters.discard(semester_id)

@app.get("/api/timetable_generation_status", tags=["Timetable"])
def get_timetable_generation_status(semester_id: str):
    return {"is_generating": semester_id in generating_semesters}

@app.post("/api/add_task", tags=["Tasks"])
def addTask(body: TaskCreateBody):
    try:
        existing_task = (
            supabase.table("tasks")
            .select("id")
            .eq("semester_id", body.semester_id)
            .ilike("title", body.title.strip())
            .execute()
        )
        if existing_task.data:
            raise HTTPException(
                status_code=400,
                detail=f"A task named '{body.title.strip()}' already exists in this semester."
            )

        taskRowInjection = {
            "semester_id": body.semester_id,
            "subject_id": body.subject_id,
            "title": body.title.strip(),
            "type": body.type,
            "due_date": body.due_date if body.due_date else None,
            "is_completed": body.is_completed
        }

        insertTask = supabase.table("tasks").insert(taskRowInjection).execute()

        subtask_data = []
        if body.subtasks and insertTask.data:
            new_task_id = insertTask.data[0]["id"]
            subtask_rows = []
            for subtask in body.subtasks:
                sub_text = subtask.get("text", "") if isinstance(subtask, dict) else str(subtask)
                if sub_text.strip():
                    subtask_rows.append({
                        "task_id": new_task_id,
                        "description": sub_text.strip(),
                        "is_completed": False
                    })
            if subtask_rows:
                insertSubTask = supabase.table("task_items").insert(subtask_rows).execute()
                subtask_data = insertSubTask.data

        generating_semesters.add(body.semester_id)
        try:
            generated_blocks = generate_schedule_blocks(body.semester_id)
        finally:
            generating_semesters.discard(body.semester_id)

        return {
            "message": "Task created successfully",
            "task": insertTask.data,
            "subtasks": subtask_data,
            "schedule_blocks": generated_blocks
        }
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

class TaskEditBody(BaseModel):
    task_id: str
    subject_id: str
    title: str
    type: str = "Assignment"
    due_date: str | None = None
    subtasks: List[Dict] = []

@app.put("/api/edit_task", tags=["Tasks"])
def edit_task(body: TaskEditBody):
    try:
        if not body.subject_id or not body.subject_id.strip():
            raise HTTPException(status_code=400, detail="Please select a valid subject.")

        taskRowInjection = {
            "subject_id": body.subject_id,
            "title": body.title.strip(),
            "type": body.type,
            "due_date": body.due_date if body.due_date else None
        }

        updateTask = supabase.table("tasks").update(taskRowInjection).eq("id", body.task_id).execute()

        supabase.table("task_items").delete().eq("task_id", body.task_id).execute()

        subtask_data = []
        if body.subtasks and updateTask.data:
            new_task_id = updateTask.data[0]["id"]
            subtask_rows = []
            for subtask in body.subtasks:
                sub_text = subtask.get("text", "") if isinstance(subtask, dict) else str(subtask)
                if sub_text.strip():
                    subtask_rows.append({
                        "task_id": new_task_id,
                        "description": sub_text.strip(),
                        "is_completed": False
                    })
            if subtask_rows:
                insertSubTask = supabase.table("task_items").insert(subtask_rows).execute()
                subtask_data = insertSubTask.data

        return {
            "message": "Task updated successfully",
            "task": updateTask.data,
            "subtasks": subtask_data
        }

    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.delete("/api/delete_task/{task_id}", tags=["Tasks"])
def delete_task(task_id: str):
    try:
        supabase.table("schedule_blocks").delete().eq("task_id", task_id).execute()
        supabase.table("task_items").delete().eq("task_id", task_id).execute()
        supabase.table("tasks").delete().eq("id", task_id).execute()
        return {"message": "Task deleted successfully"}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

class SubtaskUpdateBody(BaseModel):
    is_completed: bool

@app.patch("/api/subtasks/{subtask_id}", tags=["Tasks"])
def update_subtask(subtask_id: str, body: SubtaskUpdateBody):
    try:
        response = (
            supabase.table("task_items")
            .update({"is_completed": body.is_completed})
            .eq("id", subtask_id)
            .execute()
        )

        supabase.table("schedule_blocks").update({
            "is_completed": body.is_completed,
            "status": "done" if body.is_completed else "pending"
        }).eq("subtask_id", subtask_id).execute()

        if response.data and len(response.data) > 0:
            task_id = response.data[0]["task_id"]
            all_subtasks = supabase.table("task_items").select("is_completed").eq("task_id", task_id).execute()
            if all_subtasks.data:
                all_done = True
                for item in all_subtasks.data:
                    if item.get("is_completed") is not True:
                        all_done = False
                supabase.table("tasks").update({"is_completed": all_done}).eq("id", task_id).execute()

            if body.is_completed:
                task_parent_res = supabase.table("tasks").select("semester_id").eq("id", task_id).execute()
                if task_parent_res.data and len(task_parent_res.data) > 0:
                    record_daily_activity(task_parent_res.data[0]["semester_id"])

        return {"message": "Subtask updated successfully", "subtask": response.data}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

class TaskStatusUpdateBody(BaseModel):
    is_completed: bool

@app.patch("/api/tasks/{task_id}", tags=["Tasks"])
def update_task_status(task_id: str, body: TaskStatusUpdateBody):
    try:
        response = (
            supabase.table("tasks")
            .update({"is_completed": body.is_completed})
            .eq("id", task_id)
            .execute()
        )

        supabase.table("task_items").update({"is_completed": body.is_completed}).eq("task_id", task_id).execute()

        supabase.table("schedule_blocks").update({
            "is_completed": body.is_completed,
            "status": "done" if body.is_completed else "pending"
        }).eq("task_id", task_id).execute()

        if body.is_completed:
            t_query = supabase.table("tasks").select("semester_id").eq("id", task_id).execute()
            if t_query.data and len(t_query.data) > 0:
                record_daily_activity(t_query.data[0]["semester_id"])

        return {"message": "Task status updated successfully", "task": response.data}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

class ScheduleBlockStatusUpdate(BaseModel):
    is_completed: bool

@app.patch("/api/schedule_blocks/{block_id}", tags=["Timetable"])
def update_schedule_block_status(block_id: str, body: ScheduleBlockStatusUpdate):
    try:
        block_response = supabase.table("schedule_blocks").select("*").eq("id", block_id).execute()
        if not block_response.data or len(block_response.data) == 0:
            raise HTTPException(status_code=404, detail="Schedule block not found")

        current_block = block_response.data[0]
        old_completed = current_block.get("is_completed", False)
        new_completed = body.is_completed

        now_timestamp = datetime.now(APP_TIMEZONE).isoformat()
        update_data = {
            "is_completed": new_completed,
            "status": "done" if new_completed else "pending",
            "completed_at": now_timestamp if new_completed else None
        }

        updated_block = supabase.table("schedule_blocks").update(update_data).eq("id", block_id).execute()

        if old_completed != new_completed:
            if new_completed:
                sem_id = current_block.get("semester_id")
                if sem_id:
                    record_daily_activity(sem_id)

            subject_id = current_block.get("subject_id")
            if subject_id:
                mastery_response = supabase.table("subject_mastery").select("*").eq("subject_id", subject_id).execute()
                if mastery_response.data and len(mastery_response.data) > 0:
                    current_mastery = mastery_response.data[0]["mastery_score"]
                    if new_completed:
                        new_mastery = current_mastery + 1
                        if new_mastery > 100:
                            new_mastery = 100
                    else:
                        new_mastery = current_mastery - 1
                        if new_mastery < 0:
                            new_mastery = 0

                    supabase.table("subject_mastery").update({
                        "mastery_score": new_mastery,
                        "last_updated": now_timestamp
                    }).eq("subject_id", subject_id).execute()

            subtask_id = current_block.get("subtask_id")
            task_id = current_block.get("task_id")

            if subtask_id:
                supabase.table("task_items").update({"is_completed": new_completed}).eq("id", subtask_id).execute()
                subtask_item_response = supabase.table("task_items").select("task_id").eq("id", subtask_id).execute()
                if subtask_item_response.data and len(subtask_item_response.data) > 0:
                    parent_task_id = subtask_item_response.data[0]["task_id"]
                    siblings = supabase.table("task_items").select("is_completed").eq("task_id", parent_task_id).execute()
                    if siblings.data and len(siblings.data) > 0:
                        all_done = True
                        for sibling in siblings.data:
                            if sibling.get("is_completed") is not True:
                                all_done = False
                        supabase.table("tasks").update({"is_completed": all_done}).eq("id", parent_task_id).execute()

            elif task_id:
                supabase.table("tasks").update({"is_completed": new_completed}).eq("id", task_id).execute()

        return {
            "message": "Schedule block status updated successfully",
            "block": updated_block.data
        }

    except HTTPException as http_err:
        raise http_err
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

class DailyCheckBody(BaseModel):
    semester_id: Optional[str] = None
    force_generate: Optional[bool] = False

@app.post("/api/daily_check", tags=["Timetable"])
def daily_check(semester_id: Optional[str] = None, body: Optional[DailyCheckBody] = None):
    try:
        target_sem_id = semester_id
        target_force = False
        if body:
            if body.semester_id:
                target_sem_id = body.semester_id
            if body.force_generate is not None:
                target_force = body.force_generate

        if not target_sem_id:
            raise HTTPException(status_code=400, detail="semester_id is required")

        check_and_reset_streak(target_sem_id)

        today_dt = datetime.now(APP_TIMEZONE)
        today_date = today_dt.date()
        today_start_iso = f"{today_date.strftime('%Y-%m-%d')}T00:00:00Z"

        future_blocks = (
            supabase.table("schedule_blocks")
            .select("id", count="exact", head=True)
            .eq("semester_id", target_sem_id)
            .gte("start_time", today_start_iso)
            .execute()
        )

        blocks_count = future_blocks.count if future_blocks.count is not None else 0

        past_uncompleted = (
            supabase.table("schedule_blocks")
            .select("id", count="exact", head=True)
            .eq("semester_id", target_sem_id)
            .eq("is_completed", False)
            .lt("start_time", today_start_iso)
            .execute()
        )
        has_past_uncompleted = (past_uncompleted.count or 0) > 0

        generated_blocks = []
        if blocks_count == 0 or has_past_uncompleted or target_force:
            generated_blocks = generate_schedule_blocks(target_sem_id)

        streak_query = supabase.table("streaks").select("*").eq("semester_id", target_sem_id).execute()
        current_streak = streak_query.data[0] if streak_query.data else None

        return {
            "message": "Daily check completed",
            "streak": current_streak,
            "generated_blocks_count": len(generated_blocks)
        }
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


# ==============================================================================
# 9. Dashboard
# ==============================================================================

@app.get("/api/dashboard", tags=["Dashboard"])
def get_dashboard(semester_id: str):
    try:

        now = datetime.now(APP_TIMEZONE)
        seven_days_ago = now - timedelta(days=7)

        semesterData = supabase.table("semesters").select("*").eq("id", semester_id).execute()
        streakData = supabase.table("streaks").select("*").eq("semester_id", semester_id).execute()
        subjectData = supabase.table("subjects").select("*").eq("semester_id", semester_id).execute()
        taskData = supabase.table("tasks").select("*", count="exact").eq("semester_id", semester_id).execute()

        completedTaskData = (
            supabase.table("tasks")
            .select("*", count="exact", head=True)
            .eq("semester_id", semester_id)
            .eq("is_completed", True)
            .execute()
        )
        totalQuizzesData = (
            supabase.table("quiz_attempts")
            .select("id, quizzes!inner(summaries!inner(subjects!inner(semester_id)))", count="exact", head=True)
            .eq("quizzes.summaries.subjects.semester_id", semester_id)
            .execute()
        )
        recentQuizData = (
            supabase.table("quiz_attempts")
            .select("id, score, completed_at, quizzes(title, summaries(subjects(name, semester_id)))")
            .gte("completed_at", seven_days_ago.isoformat())
            .order("completed_at", desc=True)
            .execute()
        )
        recapData = (
            supabase.table("weekly_summaries")
            .select("week_start_date, recap_text, focus_recommendation")
            .eq("semester_id", semester_id)
            .order("week_start_date", desc=True)
            .limit(1)
            .execute()
        )

        weeklyRecap = recapData.data[0] if recapData.data else None

        tempSubjectData = []
        tempTaskData = []
        tempQuizData = []
        subjectMasteryData = []
        averageMastery = 0

        for attempt in recentQuizData.data:
            quiz_obj = attempt.get("quizzes") or {}
            summary_obj = quiz_obj.get("summaries") or {}
            subject_obj = summary_obj.get("subjects") or {}

            if subject_obj.get("semester_id") == semester_id:
                tempQuizData.append({
                    "id": attempt["id"],
                    "title": quiz_obj.get("title", "Quiz Attempt"),
                    "subject_name": subject_obj.get("name", "Unknown Subject"),
                    "score": round(attempt["score"]),
                    "completed_at": attempt["completed_at"]
                })

        for subject in subjectData.data:
            id = subject["id"]
            name = subject["name"]
            active = subject["is_active_in_schedule"]
            tempSubjectData.append({
                "id": id,
                "name": name,
                "active": active
            })

        for subject in tempSubjectData:
            mastery = supabase.table("subject_mastery").select("*").eq("subject_id", subject["id"]).execute()
            masteryScore = mastery.data[0]["mastery_score"] if mastery.data else 0
            subjectMasteryData.append({
                "id": subject["id"],
                "name": subject["name"],
                "mastery_score": masteryScore,
                "is_active_in_schedule": subject["active"]
            })
            averageMastery += masteryScore

        for task in taskData.data:
            subjectName = ""
            for subject in tempSubjectData:
                if subject["id"] == task["subject_id"]:
                    subjectName = subject["name"]
            tempTaskData.append({
                "id": task["id"],
                "title": task["title"],
                "type": task["type"],
                "subject_name": subjectName,
                "due_date": task["due_date"],
                "is_completed": task["is_completed"]
            })

        kpis = {
            "current_streak": streakData.data[0]["current_count"] if streakData.data else 0,
            "tasks_completed": completedTaskData.count,
            "tasks_total": taskData.count,
            "total_quizzes": totalQuizzesData.count,
            "average_mastery": round(averageMastery / len(subjectMasteryData)) if len(subjectMasteryData) > 0 else 0,
            "start_date": semesterData.data[0]["start_date"] if semesterData.data else None,
            "end_date": semesterData.data[0]["end_date"] if semesterData.data else None,
            "is_semester_active": semesterData.data[0]["is_active"] if semesterData.data else False
        }

        return {
            "kpis": kpis,
            "subject_mastery": subjectMasteryData,
            "upcoming_deadlines": tempTaskData,
            "recent_quizzes": tempQuizData,
            "weekly_recap": weeklyRecap
        }

    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))