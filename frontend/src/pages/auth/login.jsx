import { API_BASE_URL } from '../../lib/api';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import reactLogo from '../../assets/react.svg';
import '../../styles/pages/auth/login.css';

function Login() {

    const navigate = useNavigate(); 

    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [errorEmail, setErrorEmail] = useState("");
    const [errorPassword, setErrorPassword] = useState("");
    const [serverError, setServerError] = useState('');
    const [loading, setLoading] = useState(false);

    const checkErrors = () => {
        let valid = true;

        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
        if (!email) {
            setErrorEmail("Email is required.");
            valid = false;
        } else if (!emailRegex.test(email)) {
            setErrorEmail("Please enter a valid email address (e.g. user@example.com).");
            valid = false;
        } else {
            setErrorEmail("");
        }

        const hasCapital = /[A-Z]/;
        const hasSpecialChar = /[!@#$%^&*(),.?":{}|<>_\-\\\/]/;

        if (!password) {
            setErrorPassword("Password is required.");
            valid = false;
        } else if (password.length < 8 || password.length > 20) {
            setErrorPassword("Password must be between 8 and 20 characters.");
            valid = false;
        } else if (password.includes(" ")) {
            setErrorPassword("Password must not contain any spaces.");
            valid = false;
        } else if (!hasCapital.test(password)) {
            setErrorPassword("Password must contain at least one capital letter.");
            valid = false;
        } else if (!hasSpecialChar.test(password)) {
            setErrorPassword("Password must contain at least one special character.");
            valid = false;
        } else {
            setErrorPassword("");
        }

        return valid;
    };

  const handleLogin = async (e) => {
    e.preventDefault();
    setServerError('');
    if (checkErrors() === false) {
      return;
    }
    setLoading(true);
    try {
        const response = await fetch(`${API_BASE_URL}/api/auth/login`, {
            method: "POST",
            headers: { 
                "Content-Type": "application/json" 
            },
            body: JSON.stringify({
                email: email,
                password: password
            }) 
        });

        const data = await response.json();

        if (!response.ok) {
            const errorMsg = typeof data.detail === 'string' 
            ? data.detail 
            : data.detail?.[0]?.msg || 'Failed to login';
            setServerError(errorMsg);
            return;
        }
        console.log('Login success:', data);

        if (data.session?.access_token) {
            localStorage.setItem('access_token', data.session.access_token);
        }
        localStorage.removeItem('activeSemesterId');
        localStorage.removeItem('isGeneratingSchedule');
        if (data.session) {
            await supabase.auth.setSession({
                access_token: data.session.access_token,
                refresh_token: data.session.refresh_token
            });
        }

        try {
            const semRes = await fetch(`${API_BASE_URL}/api/semesters`, {
                method: 'GET',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${data.session.access_token}`
                }
            });
            if (semRes.ok) {
                const semData = await semRes.json();
                const semesterList = semData.semesters || semData.semester || [];
                if (semesterList && semesterList.length > 0) {
                    let activeSemester = semesterList[0];
                    for (let i = 0; i < semesterList.length; i = i + 1) {
                        if (semesterList[i].is_active) {
                            activeSemester = semesterList[i];
                            break;
                        }
                    }
                    localStorage.setItem('activeSemesterId', activeSemester.id);
                } else {
                    localStorage.removeItem('activeSemesterId');
                }
            }
        } catch (fetchErr) {
            console.error('Prefetch semester error:', fetchErr);
        }

        navigate('/');
    } catch (err) {
      setServerError('An unexpected error occurred. Please try again.');
    } finally {
      setLoading(false);
    }
  };

    return (
        <div className='modal'>
            <div className='loginModal'>
                <div className="iconTitle">
                    <img src={reactLogo} className="framework" alt="React logo" />
                    <p>Log in</p>
                </div>
                <div className="emailPasswordFields">
                    <div className="emailField">
                        <p>Email</p>
                        <input 
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="email@example.com"  
                        />
                        {errorEmail && (
                            <p>{errorEmail}</p>
                        )}
                    </div>
                    <div className="passwordField">
                        <p>Password</p>
                        <input 
                            type="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="••••••••"
                        />
                        {errorPassword && (
                            <p>{errorPassword}</p>
                        )}
                    </div>
                </div>
                <div className='forgotPasswordSection'>
                    <p>
                        <Link to="/forgotPassword">Forgot password?</Link>
                    </p>
                </div>
                <div className='loginRegister'>
                    <button type="button" className="loginButton" onClick={handleLogin} disabled={loading}>
                        Log in
                    </button>
                    <p>
                        Don't have an account? <Link to="/register">Register</Link>
                    </p>
                    {serverError && <p className="server-error">{serverError}</p>}
                </div>
            </div>
        </div>
    )
}
export default Login;