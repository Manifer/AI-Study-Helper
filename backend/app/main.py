import os
from fastapi import FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, EmailStr
from supabase import create_client, Client
from dotenv import load_dotenv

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
