import { API_BASE_URL } from '../../lib/api';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import reactLogo from '../../assets/react.svg';
import '../../styles/pages/auth/forgotPassword.css';

function ForgotPassword() {

    const navigate = useNavigate(); 

    const [email, setEmail] = useState("");
    const [errorEmail, setErrorEmail] = useState("");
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

        return valid;
    };

    const handleResetPassword = async (e) => {
        e.preventDefault();
        setServerError('');
        if (checkErrors() === false) {
            return;
        }
        setLoading(true);

        try {
            const resetRedirectUrl = `${window.location.origin}/resetPassword`;
            const response = await fetch(`${API_BASE_URL}/api/auth/forgot-password`, {
                method: "POST",
                headers: { 
                    "Content-Type": "application/json" 
                },
                body: JSON.stringify({
                    email: email,
                    redirect_to: resetRedirectUrl
                })
            });
            let data = null;
            try {
                data = await response.json();
            } catch (parseErr) {
                data = null;
            }
            if (!response.ok) {
                const errorMsg = data && typeof data.detail === 'string' 
                ? data.detail 
                : (data && data.detail?.[0]?.msg) || `Failed to send reset link (status ${response.status})`;
                setServerError(errorMsg);
                return;
            }
            alert((data && data.message) || 'Password reset link sent to your email!');
            navigate('/login');
        }
        catch (err) {
            setServerError('An unexpected error occurred. Please try again.');
        } 
        finally {
            setLoading(false);
        }
    };
    
    return (
        <div className='modal'>
            <div className='forgotPasswordModal'>
                <div className="iconTitle">
                    <img src={reactLogo} className="framework" alt="React logo" />
                    <p>Reset Password</p>
                </div>
                <div className="emailFields">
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
                </div>
                <div className='resetPassword'>
                    <button type="button" className="confirmationButton" onClick={handleResetPassword} disabled={loading}>
                        Send Confirmation
                    </button>
                    <p>
                        Remember your password? <Link to="/login">Login</Link>
                    </p>
                    {serverError && <p className="server-error">{serverError}</p>}
                </div>
            </div>
        </div>
    )
}
export default ForgotPassword;