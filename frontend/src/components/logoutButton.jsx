import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import ConfirmationPopup from './confirmationPopup';
import '../styles/components/logoutButton.css';

function LogoutButton() {
    const [logoutStatus, setLogoutStatus] = useState(false);
    const navigate = useNavigate();

    const handleLogout = () => {
        localStorage.removeItem('access_token');
        localStorage.removeItem('activeSemesterId');
        localStorage.removeItem('isGeneratingSchedule');
        navigate('/login');
    };

    return (
        <div>
            <div className="buttonContainer">
                <button
                    onClick={() => setLogoutStatus(true)}
                    className="logoutButton"
                    type="button"
                >
                    <LogOut size={18} />
                    <span>Logout</span>
                </button>
            </div>
            {logoutStatus && (
                <ConfirmationPopup
                    title="Logout"
                    onConfirm={handleLogout}
                    onCancel={() => setLogoutStatus(false)}
                />
            )}
        </div>
    );
}

export default LogoutButton;
