import { useState } from 'react';
import { X } from 'lucide-react';
import '../styles/components/addTaskPopup.css';

function AddTaskPopup({ onClose }) {
    const [title, setTitle] = useState('');
    const [subject, setSubject] = useState('');
    const [type, setType] = useState('Assignment');
    const [dueDate, setDueDate] = useState('');
    const [subtasks, setSubtasks] = useState([]);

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
        if (onClose) {
            onClose();
        }
    };

    return (
        <div className="addTaskModalBackdrop" onClick={onClose}>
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
                        onClick={onClose}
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
                                onChange={(e) => setSubject(e.target.value)}
                            >
                                <option value="">Select subject</option>
                                <option value="Data structures">Data structures</option>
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
                                        onChange={(e) =>
                                            handleSubtaskChange(st.id, e.target.value)
                                        }
                                    />
                                    <button
                                        className="addRemoveSubtaskButton"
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
                            className="addSubtaskButton"
                            type="button"
                            onClick={handleAddSubtask}
                        >
                            + Add sub-task
                        </button>
                    </div>

                    <div className="addTaskModalFooter">
                        <button
                            className="addTaskCancelButton"
                            type="button"
                            onClick={onClose}
                        >
                            Cancel
                        </button>
                        <button className="addTaskSubmitButton" type="submit">
                            Add task
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

export default AddTaskPopup;
