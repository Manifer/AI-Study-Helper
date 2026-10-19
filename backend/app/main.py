import os
from pathlib import Path
from fastapi import FastAPI, Depends, Header, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, EmailStr
from supabase import create_client, Client
from dotenv import load_dotenv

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


def get_current_user(authorization: str = Header(None)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Authentication required")
    
    token = authorization.split(" ")[1]
    try:
        user_response = supabase.auth.get_user(token)
        return user_response.user 
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid session")

@app.get("/api/semesters")
def get_semesters(current_user = Depends(get_current_user)):
    print("Request made by user:", current_user.id)

    response = (
        supabase.table("semesters")
        .select("*")
        .eq("user_id", current_user.id)
        .execute()
    )

    return {"semesters": response.data}


@app.get("/api/subjects")
def get_subjects(semester_id: str, current_user = Depends(get_current_user)):
    print("Request made by user:", current_user.id)
    
    response = (
        supabase.table("subjects")
        .select("*")
        .eq("semester_id", semester_id)
        .execute()
    )
    return {"subjects": response.data}

@app.get("/api/summaries")
def get_summaries(subject_id: str, current_user = Depends(get_current_user)):
    print("Request made by user:", current_user.id)
    
    response = (
        supabase.table("summaries")
        .select("*")
        .eq("subject_id", subject_id)
        .order("created_at", desc=True)
        .execute()
    )
    return {"summaries": response.data}

@app.get("/api/quiz")
def get_quizzes(summary_id: str, current_user = Depends(get_current_user)):
    print("Request made by user:", current_user.id)
    
    response = (
        supabase.table("quizzes")
        .select("*")
        .eq("summary_id", summary_id)
        .order("created_at", desc=True)
        .execute()
    )
    return {"quizzes": response.data}

@app.get("/api/quizzes")
def get_quizzes(subject_id: str = None, semester_id: str = None, current_user = Depends(get_current_user)):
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

    response = (
        supabase.table("quizzes")
        .select("*")
        .order("created_at", desc=True)
        .execute()
    )
    return {"quizzes": response.data}

@app.get("/api/quiz_questions")
def get_quiz_questions(quiz_id: str, current_user = Depends(get_current_user)):
    print("Request made by user:", current_user.id)
    
    response = (
        supabase.table("quiz_questions")
        .select("*")
        .eq("quiz_id", quiz_id)
        .order("question_number")
        .execute()
    )
    return {"quiz_questions": response.data}

@app.get("/api/quiz_attempts")
def get_quiz_attempts(current_user = Depends(get_current_user)):
    print("Request made by user:", current_user.id)
    
    response = (
        supabase.table("quiz_attempts")
        .select("*")
        .execute()
    )
    return {"quiz_attempts": response.data}


# Write to table example
# class CreateQuizPayload(BaseModel):
#     summary_id: str
#     title: str

# # 2. Define the POST route
# @app.post("/api/quizzes", status_code=status.HTTP_201_CREATED, tags=["Quizzes"])
# def create_quiz(payload: CreateQuizPayload):
#     try:
#         # Prepare the dictionary to insert into the database
#         quiz_data = {
#             "summary_id": payload.summary_id,
#             "title": payload.title
#         }
        
#         # 3. Insert into Supabase table
#         response = supabase.table("quizzes").insert(quiz_data).execute()
        
#         # 4. Check if the row was created
#         if not response.data:
#             raise HTTPException(
#                 status_code=status.HTTP_400_BAD_REQUEST,
#                 detail="Could not insert quiz record."
#             )
            
#         # Return the newly created record back to the frontend
#         return {
#             "message": "Quiz created successfully",
#             "quiz": response.data[0]
#         }
        
#     except Exception as e:
#         raise HTTPException(
#             status_code=status.HTTP_400_BAD_REQUEST,
#             detail=str(e)
#         )