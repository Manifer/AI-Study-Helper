import { API_BASE_URL } from '../../lib/api';
import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import reactLogo from '../../assets/react.svg';
import '../../styles/pages/auth/resetPassword.css';

function ResetPassword() {

    const navigate = useNavigate(); 

    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");

    const [errorPassword, setErrorPassword] = useState("");
    const [errorConfirmPassword, setErrorConfirmPassword] = useState("");

    const [serverError, setServerError] = useState('');
    const [loading, setLoading] = useState(false);
    const [recoverySession, setRecoverySession] = useState({ accessToken: '', refreshToken: '' });

    useEffect(() => {
        let isMounted = true;

        const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
            if (!isMounted) return;
            if ((event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') && session?.access_token) {
                setRecoverySession({
                    accessToken: session.access_token,
                    refreshToken: session.refresh_token || ''
                });
                setServerError('');
            }
        });

        const initRecoverySession = async () => {
            const hashStr = window.location.hash ? window.location.hash.replace(/^#/, '') : '';
            const hashParams = new URLSearchParams(hashStr);
            const searchParams = new URLSearchParams(window.location.search || '');

            const urlError = hashParams.get('error_description') || searchParams.get('error_description') || hashParams.get('error') || searchParams.get('error');
            if (urlError) {
                if (isMounted) {
                    setServerError(urlError.replace(/\+/g, ' '));
                }
                return;
            }

            const hashAccess = hashParams.get('access_token');
            const hashRefresh = hashParams.get('refresh_token') || '';
            if (hashAccess) {
                if (isMounted) {
                    setRecoverySession({ accessToken: hashAccess, refreshToken: hashRefresh });
                }
                if (hashRefresh) {
                    try {
                        await supabase.auth.setSession({
                            access_token: hashAccess,
                            refresh_token: hashRefresh
                        });
                    } catch (err) {
                        console.error('Failed to hydrate recovery session:', err);
                    }
                }
                return;
            }

            const authCode = searchParams.get('code');
            if (authCode) {
                try {
                    const { data: exchangeData, error: exchangeErr } = await supabase.auth.exchangeCodeForSession(authCode);
                    if (!exchangeErr && exchangeData?.session?.access_token && isMounted) {
                        setRecoverySession({
                            accessToken: exchangeData.session.access_token,
                            refreshToken: exchangeData.session.refresh_token || ''
                        });
                        return;
                    }
                } catch (err) {
                    console.error('Recovery code exchange error:', err);
                }
            }

            const { data: sessionData } = await supabase.auth.getSession();
            if (isMounted) {
                if (sessionData?.session?.access_token) {
                    setRecoverySession({
                        accessToken: sessionData.session.access_token,
                        refreshToken: sessionData.session.refresh_token || ''
                    });
                } else {
                    setServerError('Invalid or expired password reset link. Please request a new reset email.');
                }
            }
        };

        initRecoverySession();

        return () => {
            isMounted = false;
            if (authListener && authListener.subscription) {
                authListener.subscription.unsubscribe();
            }
        };
    }, []);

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

        const { data: sessionData } = await supabase.auth.getSession();
        const token = sessionData?.session?.access_token || recoverySession.accessToken || '';
        const refreshToken = sessionData?.session?.refresh_token || recoverySession.refreshToken || '';

        if (!token) {
            setServerError('Your password reset link is missing or expired. Please request a new reset email.');
            return;
        }

        setLoading(true);

        try {
            const response = await fetch(`${API_BASE_URL}/api/auth/reset-password`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    password: password,
                    access_token: token,
                    refresh_token: refreshToken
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
                : (data && data.detail?.[0]?.msg) || `Failed to reset password (status ${response.status})`;
                setServerError(errorMsg);
                return;
            }

            try {
                await supabase.auth.signOut();
            } catch (signOutErr) {
                console.error('Sign out after reset error:', signOutErr);
            }
            localStorage.removeItem('access_token');

            alert((data && data.message) || 'Your password has been reset successfully! Please log in with your new password.');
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