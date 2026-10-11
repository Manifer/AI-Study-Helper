import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import reactLogo from '../assets/react.svg';
import '../styles/pages/forgotPassword.css';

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
        const { data, error } = await supabase.auth.resetPasswordForEmail(email, {
            redirectTo: 'http://localhost:5173/resetPassword',
        });
        if (error) {
            console.error('Error sending reset link:', error.message);
        } else {
            alert('Password reset link sent to your email!');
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