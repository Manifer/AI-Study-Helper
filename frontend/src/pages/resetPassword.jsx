import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import reactLogo from '../assets/react.svg';
import '../styles/pages/resetPassword.css';

function ResetPassword() {

    const navigate = useNavigate(); 

    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");

    const [errorPassword, setErrorPassword] = useState("");
    const [errorConfirmPassword, setErrorConfirmPassword] = useState("");

    const [serverError, setServerError] = useState('');
    const [loading, setLoading] = useState(false);

    const checkErrors = () => {
        let valid = true;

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

    const handleResetPassword = async (e) => {
        e.preventDefault();
        setServerError('');
        if (checkErrors() === false) {
        return;
        }
        setLoading(true);
        try {
        const { data, error } = await supabase.auth.updateUser({
            password: password,
        });
        if (error) {
            setServerError(error.message);
            setLoading(false);
            return;
        }
        console.log('Password updated successfully for:', data.user);
        alert('Your password has been reset successfully! Please log in with your new password.');
        navigate('/login');
        } catch (err) {
        setServerError('An unexpected error occurred. Please try again.');
        } finally {
        setLoading(false);
        }
    };

    return (
        <div className='modal'>
            <div className='resetPasswordModal'>
                <div className="iconTitle">
                    <img src={reactLogo} className="framework" alt="React logo" />
                    <p>Reset Password</p>
                </div>
                <div className="passwordConfirmFields">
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
                <div className='resetPassword'>
                    <button type="button" className="resetPasswordButton" onClick={handleResetPassword} disabled={loading}>
                        Reset Password
                    </button>
                    <p>
                        Back to <Link to="/login">Login</Link>
                    </p>
                    {serverError && <p className="server-error">{serverError}</p>}
                </div>
            </div>
        </div>
    )
}
export default ResetPassword;