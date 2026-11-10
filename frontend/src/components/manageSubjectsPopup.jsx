import { API_BASE_URL } from '../lib/api';
import { useState } from 'react';
import { X } from 'lucide-react';
import '../styles/components/manageSubjectsPopup.css';

function ManageSubjectsPopup({ onClose, subjects = [], onSave }) {
    const [subjectStatuses, setSubjectStatuses] = useState(
        subjects.map((sub) => ({
            id: sub.id,
            name: sub.name,
            is_active_in_schedule: sub.is_active_in_schedule
        }))
    );
    const [loading, setLoading] = useState(false);

    const handleToggleSubject = (subjectId) => {
        const updatedList = subjectStatuses.map((subject) => {
            if (subject.id === subjectId) {
                return {
                    ...subject,
                    is_active_in_schedule: !subject.is_active_in_schedule
                };
            }
            return subject;
        });

        setSubjectStatuses(updatedList);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);

        const token = localStorage.getItem('access_token');
        const payload = {
            subjects: subjectStatuses.map((sub) => ({
                id: sub.id,
                is_active_in_schedule: sub.is_active_in_schedule
            }))
        };

        try {
            const response = await fetch(`${API_BASE_URL}/api/subject_is_active`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify(payload)
            });

            if (response.ok) {
                if (onSave) {
                    onSave(subjectStatuses);
                }
                onClose();
            } else {
                const errorData = await response.json();
                alert(`Error: ${errorData.detail || 'Failed to update subjects'}`);
            }
        } catch (err) {
            console.error('Network error updating subjects:', err);
            alert('Could not connect to the server.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="manageSubjectsBackdrop" onClick={onClose}>
            <div
                className="manageSubjectsCard"
                onClick={(e) => e.stopPropagation()}
                role="dialog"
                aria-modal="true"
            >
                <div className="manageSubjectsHeader">
                    <h2 className="manageSubjectsTitle">Manage Subjects</h2>
                    <button
                        className="manageSubjectsCloseButton"
                        type="button"
                        onClick={onClose}
                        aria-label="Close modal"
                    >
                        <X size={20} />
                    </button>
                </div>

                <p className="manageSubjectsSubtitle">
                    Choose which subjects appear in your active timetable and schedule.
                </p>

                <form onSubmit={handleSubmit}>
                    <div className="manageSubjectsList">
                        {subjectStatuses.map((sub) => (
                            <div key={sub.id} className="manageSubjectRow">
                                <span className="manageSubjectName">{sub.name}</span>
                                <button
                                    type="button"
                                    className={`manageSubjectToggle ${sub.is_active_in_schedule ? 'active' : ''}`}
                                    onClick={() => handleToggleSubject(sub.id)}
                                    aria-label={`Toggle ${sub.name}`}
                                >
                                    <span className="manageSubjectToggleTrack">
                                        <span className="manageSubjectToggleThumb" />
                                    </span>
                                </button>
                            </div>
                        ))}
                    </div>

                    <div className="manageSubjectsFooter">
                        <button
                            className="manageSubjectsSubmitButton"
                            type="submit"
                            disabled={loading}
                        >
                            {loading ? 'Saving...' : 'Save changes'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

export default ManageSubjectsPopup;
