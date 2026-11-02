import { useState } from 'react';
import { supabase } from '../lib/supabase';
import '../styles/components/deleteSemesterButton.css';

function DeleteSemesterButton() {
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

            const response = await fetch(`http://127.0.0.1:8000/api/semesters/${activeSemesterId}`, {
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
                onClick={() => setConfirmStatus(true)}
            >
                Delete Semester
            </button>

            {confirmStatus && (
                <div className="deleteSemesterModalBackdrop" onClick={() => setConfirmStatus(false)}>
                    <div
                        className="deleteSemesterConfirmationContainer"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <p className="deleteSemesterText">Delete Semester</p>
                        <div className="deleteSemesterYesNoContainer">
                            <button
                                className="deleteSemesterButtonNo"
                                type="button"
                                disabled={loading}
                                onClick={() => setConfirmStatus(false)}
                            >
                                No
                            </button>
                            <button
                                className="deleteSemesterButtonYes"
                                type="button"
                                disabled={loading}
                                onClick={handleDelete}
                            >
                                {loading ? '...' : 'Yes'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

export default DeleteSemesterButton;
