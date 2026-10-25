import { useState, useEffect } from 'react';
import { Pencil, X } from 'lucide-react';
import '../styles/components/editTaskButton.css';

// need to pass in the task information that i pull in on the timetable page
function EditTaskButton({ task }) {
    const [isEditing, setIsEditing] = useState(false);
    const [title, setTitle] = useState('');
    const [subject, setSubject] = useState('');
    const [type, setType] = useState('Assignment');
    const [dueDate, setDueDate] = useState('');
    const [subtasks, setSubtasks] = useState([]);

    useEffect(() => {
        if (isEditing && task) {
            setTitle(task.title || '');
            setSubject(task.subject || '');
            setType(task.type || 'Assignment');
            setDueDate(task.dueDate || task.due_date || '');
            setSubtasks(
                task.subtasks && task.subtasks.length > 0
                    ? task.subtasks.map((st, idx) =>
                          typeof st === 'string' ? { id: idx + 1, text: st } : st
                      )
                    : []
            );
        }
    }, [isEditing, task]);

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

    const handleSubmit = (e) => {
        e.preventDefault();
        setIsEditing(false);
    };

    return (
        <>
            <button
                className="editTaskIconButton"
                type="button"
                onClick={() => setIsEditing(true)}
                aria-label="Edit task"
            >
                <Pencil size={16} />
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
                                        <option value="">Select subject</option>
                                        <option value="Data structures">Data structures</option>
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
                                <button
                                    className="editTaskCancelButton"
                                    type="button"
                                    onClick={() => setIsEditing(false)}
                                >
                                    Cancel
                                </button>
                                <button className="editTaskSubmitButton" type="submit">
                                    Save changes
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
