import { useState } from 'react'
import '../styles/components/logoutButton.css';
import { useNavigate } from 'react-router-dom';
import { LogOut } from 'lucide-react';

function LogoutButton() {
    
    const [logoutStatus, setLogoutStatus] = useState(false)
    const navigate = useNavigate();
    
    const HandleLogout = () => {
        navigate('/login');
    } 

    return(
        <div>
            <div className='buttonContainer'>
                <button onClick={() => setLogoutStatus(true)} className='logoutButton'>
                    <LogOut size={18} />
                    <span>Logout</span>
                </button>
            </div>
            {logoutStatus && (
                <div className='modalBackdrop'>
                    <div className='logoutConfirmationContainer'>
                        <p className='logoutText'>Logout</p>
                        <div className='yesNoButtonContainer'>
                            <button className='logoutButtonNo' onClick={() => setLogoutStatus(false)}>No</button>
                            <button className='logoutButtonYes' onClick={() => HandleLogout()}>Yes</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}
export default LogoutButton;