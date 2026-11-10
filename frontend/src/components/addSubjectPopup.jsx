import { API_BASE_URL } from '../lib/api';
import { useState } from 'react';
import { X } from 'lucide-react';
import '../styles/components/addSubjectPopup.css';

function AddSubjectPopup({ onClose, existingSubjects = [], onAddSubject }) {
    const [name, setName] = useState('');
    const [loading, setLoading] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();

        const trimmedName = name.trim();
        if (!trimmedName) {
            alert('Please enter a subject name.');
            return;
        }

        const isDuplicate = existingSubjects.some(
            (s) => s.name && s.name.trim().toLowerCase() === trimmedName.toLowerCase()
        );
        if (isDuplicate) {
            alert(`A subject named "${trimmedName}" already exists in this semester.`);
            return;
        }

        const token = localStorage.getItem('access_token');
        const activeSemesterId = localStorage.getItem('activeSemesterId');
        if (!activeSemesterId) {
            alert('No active semester found.');
            return;
        }

        setLoading(true);

        const payload = {
            semester_id: activeSemesterId,
            name: trimmedName,
            is_active_in_schedule: true
        };

        try {
            const response = await fetch(`${API_BASE_URL}/api/add_subject`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify(payload)
            });

            if (response.ok) {
                const data = await response.json();
                let createdSubject = data;
                if (data.subject) {
                    if (Array.isArray(data.subject) && data.subject.length > 0) {
                        createdSubject = data.subject[0];
                    } else {
                        createdSubject = data.subject;
                    }
                } else if (Array.isArray(data) && data.length > 0) {
                    createdSubject = data[0];
                }

                if (onAddSubject) {
                    onAddSubject(createdSubject);
                }
                if (onClose) {
                    onClose();
                }
            } else {
                const errorData = await response.json();
                alert(`Error: ${errorData.detail || 'Failed to add subject'}`);
            }
        } catch (err) {
            console.error('Network error creating subject:', err);
            alert('Could not connect to the server.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="addSubjectModalBackdrop" onClick={onClose}>
            <div
                className="addSubjectCard"
                onClick={(e) => e.stopPropagation()}
                role="dialog"
                aria-modal="true"
            >
                <div className="addSubjectHeader">
                    <h2 className="addSubjectTitle">Add Subject</h2>
                    <button
                        className="addSubjectCloseButton"
                        type="button"
                        onClick={onClose}
                        aria-label="Close modal"
                    >
                        <X size={20} />
                    </button>
                </div>

                <form onSubmit={handleSubmit}>
                    <div className="addSubjectFormGroup">
                        <label className="addSubjectFormLabel" htmlFor="add-subject-name">
                            Subject Name
                        </label>
                        <input
                            id="add-subject-name"
                            className="addSubjectFormInput"
                            type="text"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            autoFocus
                        />
                    </div>

                    <div className="addSubjectModalFooter">
                        <button
                            className="addSubjectSubmitButton"
                            type="submit"
                            disabled={loading}
                        >
                            {loading ? 'Adding...' : 'Add Subject'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

export default AddSubjectPopup;
