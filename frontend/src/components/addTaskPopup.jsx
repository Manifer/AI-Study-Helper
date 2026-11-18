import { API_BASE_URL } from '../lib/api';
import { useState, useEffect } from 'react';
import { X, Loader2 } from 'lucide-react';
import '../styles/components/addTaskPopup.css';

function AddTaskPopup({ onClose, existingTasks = [], subjects = [], onAddTask }) {
    const [title, setTitle] = useState('');
    const [subject, setSubject] = useState(subjects[0]?.id || '');
    const [type, setType] = useState('Assignment');
    const [dueDate, setDueDate] = useState('');
    const [subtasks, setSubtasks] = useState([]);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        if (!subject && subjects.length > 0) {
            setSubject(subjects[0].id);
        }
    }, [subjects, subject]);

    const handleAddSubtask = () => {
        setSubtasks((prev) => [...prev, { id: Date.now(), text: '' }]);
    };

    const handleSubtaskChange = (id, newText) => {
        setSubtasks((prev) =>
            prev.map((st) => (st.id === id ? { ...st, text: newText } : st))
        );
    };

    const handleRemoveSubtask = (id) => {
        setSubtasks((prev) => prev.filter((st) => st.id !== id));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        if (loading) {
            return;
        }

        if (!title.trim()) {
            alert('Please enter a task name.');
            return;
        }

        if (!dueDate) {
            alert('Please select a due date.');
            return;
        }

        if (!subjects || subjects.length === 0 || !subject) {
            alert('Please add a subject to your semester before creating a task.');
            return;
        }

        const isDuplicate = existingTasks.some(
            (t) => t.title && t.title.trim().toLowerCase() === title.trim().toLowerCase()
        );
        if (isDuplicate) {
            alert(`A task named "${title.trim()}" already exists in this semester.`);
            return;
        }

        const token = localStorage.getItem('access_token');
        const activeSemesterId = localStorage.getItem('activeSemesterId');
        if (!activeSemesterId) {
            alert('No active semester found.');
            return;
        }

        const payload = {
            semester_id: activeSemesterId,
            subject_id: subject,
            title: title.trim(),
            type: type,
            due_date: dueDate,
            is_completed: false,
            subtasks: subtasks
        };

        setLoading(true);

        try {
            const response = await fetch(`${API_BASE_URL}/api/add_task`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify(payload)
            });

            if (response.ok) {
                const data = await response.json();
                if (onAddTask && data.task && data.task[0]) {
                    await onAddTask(data.task[0], data.subtasks || []);
                }
                if (onClose) {
                    onClose();
                }
            } else {
                const errorData = await response.json();
                alert(`Error: ${errorData.detail || 'Failed to add task'}`);
                setLoading(false);
            }
        } catch (err) {
            console.error('Network error creating task:', err);
            alert('Could not connect to the server.');
            setLoading(false);
        }
    };

    return (
        <div className="addTaskModalBackdrop" onClick={loading ? undefined : onClose}>
            <div
                className="addTaskCard"
                onClick={(e) => e.stopPropagation()}
                role="dialog"
                aria-modal="true"
            >
                <div className="addTaskHeader">
                    <h2 className="addTaskTitle">Add task</h2>
                    <button
                        className="addTaskCloseButton"
                        type="button"
                        onClick={loading ? undefined : onClose}
                        disabled={loading}
                        aria-label="Close modal"
                    >
                        <X size={20} />
                    </button>
                </div>

                <form onSubmit={handleSubmit}>
                    <div className="addTaskFormGroup">
                        <label className="addTaskFormLabel" htmlFor="add-task-title">
                            Title
                        </label>
                        <input
                            id="add-task-title"
                            className="addTaskFormInput"
                            type="text"
                            placeholder="Task name"
                            value={title}
                            disabled={loading}
                            onChange={(e) => setTitle(e.target.value)}
                        />
                    </div>

                    <div className="addTaskFormRow">
                        <div className="addTaskFormCol">
                            <label className="addTaskFormLabel" htmlFor="add-task-subject">
                                Subject
                            </label>
                            <select
                                id="add-task-subject"
                                className="addTaskFormSelect"
                                value={subject}
                                disabled={loading}
                                onChange={(e) => setSubject(e.target.value)}
                            >
                                {subjects.map((sub) => (
                                    <option key={sub.id} value={sub.id}>
                                        {sub.name}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="addTaskFormCol">
                            <label className="addTaskFormLabel" htmlFor="add-task-type">
                                Type
                            </label>
                            <select
                                id="add-task-type"
                                className="addTaskFormSelect"
                                value={type}
                                disabled={loading}
                                onChange={(e) => setType(e.target.value)}
                            >
                                <option value="Assignment">Assignment</option>
                                <option value="Test">Test</option>
                                <option value="Exam">Exam</option>
                            </select>
                        </div>
                    </div>

                    <div className="addTaskFormGroup">
                        <label className="addTaskFormLabel" htmlFor="add-task-due-date">
                            Due date
                        </label>
                        <input
                            id="add-task-due-date"
                            className="addTaskFormInput"
                            type="date"
                            value={dueDate}
                            disabled={loading}
                            onChange={(e) => setDueDate(e.target.value)}
                        />
                    </div>

                    <div className="addSubtasksSection">
                        <label className="addTaskFormLabel">Sub-tasks</label>
                        <div className="addSubtasksList">
                            {subtasks.map((st) => (
                                <div key={st.id} className="addSubtaskItem">
                                    <input
                                        className="addSubtaskInput"
                                        type="text"
                                        placeholder="e.g. Read chapters 4 to 6"
                                        value={st.text}
                                        disabled={loading}
                                        onChange={(e) =>
                                            handleSubtaskChange(st.id, e.target.value)
                                        }
                                    />
                                    <button
                                        className="addRemoveSubtaskButton"
                                        type="button"
                                        onClick={() => handleRemoveSubtask(st.id)}
                                        disabled={loading}
                                        aria-label="Remove sub-task"
                                    >
                                        <X size={16} />
                                    </button>
                                </div>
                            ))}
                        </div>

                        <button
                            className="addSubtaskButton"
                            type="button"
                            onClick={handleAddSubtask}
                            disabled={loading}
                        >
                            + Add sub-task
                        </button>
                    </div>

                    <div className="addTaskModalFooter">
                        <button className="addTaskSubmitButton" type="submit" disabled={loading}>
                            {loading ? (
                                <span className="addTaskLoadingWrapper">
                                    <Loader2 size={16} className="addTaskSpinner" />
                                    <span>Adding task...</span>
                                </span>
                            ) : (
                                'Add task'
                            )}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

export default AddTaskPopup;
