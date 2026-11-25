import { API_BASE_URL } from '../../lib/api';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import reactLogo from '../../assets/react.svg';
import '../../styles/pages/auth/register.css';

function Register() {

    const navigate = useNavigate(); 

    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");

    const [errorEmail, setErrorEmail] = useState("");
    const [errorPassword, setErrorPassword] = useState("");
    const [errorConfirmPassword, setErrorConfirmPassword] = useState("");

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

        if (!confirmPassword) {
            setErrorConfirmPassword("Please confirm your password.");
            valid = false;
        } else if (confirmPassword !== password) {
            setErrorConfirmPassword("Passwords do not match.");
            valid = false;
        } else {
            setErrorConfirmPassword("");
        }

        return valid;
    };

  const handleRegister = async (e) => {
    e.preventDefault();
    setServerError('');
    if (checkErrors() === false) {
      return;
    }
    setLoading(true);
    try {
        const response = await fetch(`${API_BASE_URL}/api/auth/register`, {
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
            : data.detail?.[0]?.msg || 'Failed to Register';
            setServerError(errorMsg);
            return;
        }
        console.log('Registration success:', data);

        if (data && data.session && data.session.access_token) {
            const accessToken = data.session.access_token;
            const refreshToken = data.session.refresh_token;

            localStorage.setItem('access_token', accessToken);
            localStorage.removeItem('activeSemesterId');
            localStorage.removeItem('isGeneratingSchedule');

            await supabase.auth.setSession({
                access_token: accessToken,
                refresh_token: refreshToken
            });

            navigate('/timetable');
        } else {
            alert('Registration successful! Please check your email to confirm your account.');
            navigate('/login');
        }

    } catch (err) {
      setServerError('An unexpected error occurred. Please try again.');
    } finally {
      setLoading(false);
    }
  };

    return (
        <div className='modal'>
            <div className='registerModal'>
                <div className="iconTitle">
                    <img src={reactLogo} className="framework" alt="React logo" />
                    <p>Register</p>
                </div>
                <div className="emailPasswordConfirmFields">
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
                    <div className="confirmPasswordField">
                        <p>Confirm Password</p>
                        <input 
                            type="password"
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            placeholder="••••••••"
                        />
                        {errorConfirmPassword && (
                            <p>{errorConfirmPassword}</p>
                        )}
                    </div>
                </div>
                <div className='registerLogin'>
                    <button type="button" className="loginButton" onClick={handleRegister} disabled={loading}>
                        {loading ? 'Creating account...' : 'Create Account'}
                    </button>
                    <p>
                        Already have an account? <Link to="/login">Login</Link>
                    </p>
                    {serverError && <p className="server-error">{serverError}</p>}
                </div>
            </div>
        </div>
    )
}
export default Register;