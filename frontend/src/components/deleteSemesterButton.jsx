import { API_BASE_URL } from '../lib/api';
import { useState } from 'react';
import { supabase } from '../lib/supabase';
import ConfirmationPopup from './confirmationPopup';
import '../styles/components/deleteSemesterButton.css';

function DeleteSemesterButton({ disabled = false }) {
    const [confirmStatus, setConfirmStatus] = useState(false);
    const [loading, setLoading] = useState(false);

    const handleDelete = async () => {
        const activeSemesterId = localStorage.getItem('activeSemesterId');
        if (!activeSemesterId) {
            alert('No active semester found to delete.');
            setConfirmStatus(false);
            return;
        }

        setLoading(true);
        try {
            const { data: sessionData } = await supabase.auth.getSession();
            const token = sessionData?.session?.access_token || localStorage.getItem('access_token');

            const response = await fetch(`${API_BASE_URL}/api/delete_semester/${activeSemesterId}`, {
                method: 'DELETE',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                }
            });

            if (response.ok) {
                const data = await response.json();
                if (data.new_active_semester_id) {
                    localStorage.setItem('activeSemesterId', data.new_active_semester_id);
                } else {
                    localStorage.removeItem('activeSemesterId');
                }
                setConfirmStatus(false);
                window.location.reload();
            } else {
                const errorData = await response.json();
                alert(`Error: ${errorData.detail || 'Failed to delete semester'}`);
            }
        } catch (err) {
            console.error('Error deleting semester:', err);
            alert('Could not connect to the server.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div>
            <button
                className="deleteSemesterTriggerButton"
                type="button"
                disabled={disabled}
                onClick={() => setConfirmStatus(true)}
            >
                Delete Semester
            </button>

            {confirmStatus && (
                <ConfirmationPopup
                    title="Delete Semester"
                    loading={loading}
                    onConfirm={handleDelete}
                    onCancel={() => setConfirmStatus(false)}
                />
            )}
        </div>
    );
}

export default DeleteSemesterButton;
