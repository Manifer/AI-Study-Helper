import { API_BASE_URL } from '../lib/api';
import { useState, useEffect } from 'react';
import { Pencil, X } from 'lucide-react';
import '../styles/components/editTaskButton.css';

function EditTaskButton({ task, subjects = [], onUpdateTask }) {
    const [isEditing, setIsEditing] = useState(false);
    const [loading, setLoading] = useState(false);
    const [title, setTitle] = useState('');
    const [subject, setSubject] = useState('');
    const [type, setType] = useState('Assignment');
    const [dueDate, setDueDate] = useState('');
    const [subtasks, setSubtasks] = useState([]);

    useEffect(() => {
        if (isEditing && task) {
            setTitle(task.title || '');
            let initialSubjectId = task.subject_id || '';
            if (!initialSubjectId && task.subject_name) {
                const found = subjects.find((s) => s.name === task.subject_name);
                if (found) initialSubjectId = found.id;
            }
            if (!initialSubjectId && subjects.length > 0) {
                initialSubjectId = subjects[0].id;
            }
            setSubject(initialSubjectId);
            setType(task.type || 'Assignment');
            setDueDate(task.due_date || task.dueDate || '');
            setSubtasks(
                task.subtasks && task.subtasks.length > 0
                    ? task.subtasks.map((st, idx) => ({
                          id: st.id || idx + 1,
                          text: typeof st === 'string' ? st : (st.description || st.text || '')
                      }))
                    : []
            );
        }
    }, [isEditing, task, subjects]);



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

        if (!title.trim()) {
            alert('Please enter a task title.');
            return;
        }

        if (!subject) {
            alert('Please select a subject.');
            return;
        }

        setLoading(true);
        const token = localStorage.getItem('access_token');
        const payload = {
            task_id: task.id,
            subject_id: subject,
            title: title.trim(),
            type: type,
            due_date: dueDate || null,
            subtasks: subtasks
        };

        try {
            const response = await fetch(`${API_BASE_URL}/api/edit_task`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify(payload)
            });

            if (response.ok) {
                const data = await response.json();
                if (onUpdateTask && data.task && data.task[0]) {
                    onUpdateTask(data.task[0], data.subtasks || []);
                }
                setIsEditing(false);
            } else {
                const errorData = await response.json();
                alert(`Error: ${errorData.detail || 'Failed to edit task'}`);
            }
        } catch (err) {
            console.error('Network error edit task:', err);
            alert('Could not connect to the server.');
        } finally {
            setLoading(false);
        }
    };
    return (
        <>
            <button
                className="taskCardIconButton"
                type="button"
                onClick={() => setIsEditing(true)}
                aria-label="Edit task"
            >
                <Pencil size={15} />
            </button>

            {isEditing && (
                <div className="editTaskModalBackdrop" onClick={() => setIsEditing(false)}>
                    <div
                        className="editTaskCard"
                        onClick={(e) => e.stopPropagation()}
                        role="dialog"
                        aria-modal="true"
                    >
                        <div className="editTaskHeader">
                            <h2 className="editTaskTitle">Edit task</h2>
                            <button
                                className="editTaskCloseButton"
                                type="button"
                                onClick={() => setIsEditing(false)}
                                aria-label="Close modal"
                            >
                                <X size={20} />
                            </button>
                        </div>

                        <form onSubmit={handleSubmit}>
                            <div className="editTaskFormGroup">
                                <label className="editTaskFormLabel" htmlFor="edit-task-title">
                                    Title
                                </label>
                                <input
                                    id="edit-task-title"
                                    className="editTaskFormInput"
                                    type="text"
                                    placeholder="Task name"
                                    value={title}
                                    onChange={(e) => setTitle(e.target.value)}
                                />
                            </div>

                            <div className="editTaskFormRow">
                                <div className="editTaskFormCol">
                                    <label className="editTaskFormLabel" htmlFor="edit-task-subject">
                                        Subject
                                    </label>
                                    <select
                                        id="edit-task-subject"
                                        className="editTaskFormSelect"
                                        value={subject}
                                        onChange={(e) => setSubject(e.target.value)}
                                    >
                                        {subjects.map((sub) => (
                                            <option key={sub.id} value={sub.id}>
                                                {sub.name}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div className="editTaskFormCol">
                                    <label className="editTaskFormLabel" htmlFor="edit-task-type">
                                        Type
                                    </label>
                                    <select
                                        id="edit-task-type"
                                        className="editTaskFormSelect"
                                        value={type}
                                        onChange={(e) => setType(e.target.value)}
                                    >
                                        <option value="Assignment">Assignment</option>
                                        <option value="Test">Test</option>
                                        <option value="Exam">Exam</option>
                                    </select>
                                </div>
                            </div>

                            <div className="editTaskFormGroup">
                                <label className="editTaskFormLabel" htmlFor="edit-task-due-date">
                                    Due date
                                </label>
                                <input
                                    id="edit-task-due-date"
                                    className="editTaskFormInput"
                                    type="date"
                                    value={dueDate}
                                    onChange={(e) => setDueDate(e.target.value)}
                                />
                            </div>

                            <div className="editSubtasksSection">
                                <label className="editTaskFormLabel">Sub-tasks</label>
                                <div className="editSubtasksList">
                                    {subtasks.map((st) => (
                                        <div key={st.id} className="editSubtaskItem">
                                            <input
                                                className="editSubtaskInput"
                                                type="text"
                                                placeholder="e.g. Read chapters 4 to 6"
                                                value={st.text}
                                                onChange={(e) =>
                                                    handleSubtaskChange(st.id, e.target.value)
                                                }
                                            />
                                            <button
                                                className="editRemoveSubtaskButton"
                                                type="button"
                                                onClick={() => handleRemoveSubtask(st.id)}
                                                aria-label="Remove sub-task"
                                            >
                                                <X size={16} />
                                            </button>
                                        </div>
                                    ))}
                                </div>

                                <button
                                    className="editAddSubtaskButton"
                                    type="button"
                                    onClick={handleAddSubtask}
                                >
                                    + Add sub-task
                                </button>
                            </div>

                            <div className="editTaskModalFooter">
                                <button className="editTaskSubmitButton" type="submit" disabled={loading}>
                                    {loading ? 'Saving...' : 'Save changes'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </>
    );
}

export default EditTaskButton;
