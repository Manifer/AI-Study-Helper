import { API_BASE_URL } from '../../lib/api';
import { useState, useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight, Pencil, Trash2, Check, Calendar } from 'lucide-react';
import AddTaskPopup from '../../components/addTaskPopup';
import CreateSemesterButton from '../../components/createSemesterButton';
import EditSemesterButton from '../../components/editSemesterButton';
import DeleteSemesterButton from '../../components/deleteSemesterButton';
import EditTaskButton from '../../components/editTaskButton';
import ConfirmationPopup from '../../components/confirmationPopup';
import '../../styles/pages/main/timetable.css';

function Timetable() {
    const [addTaskPopupStatus, setAddTaskPopupStatus] = useState(false);
    const [tasks, setTasks] = useState([]);
    const [subtasks, setSubtasks] = useState([]);
    const [subjects, setSubjects] = useState([]);
    const [taskToDelete, setTaskToDelete] = useState(null);
    const [deleteLoading, setDeleteLoading] = useState(false);
    const [loading, setLoading] = useState(true);
    const debounceTimersRef = useRef({});

    useEffect(() => {
        async function loadTimetableData(semesterId) {
            if (!semesterId) {
                return;
            }
            setLoading(true);
            try {
                const token = localStorage.getItem('access_token');
                const headers = { 
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${token}`
                };

                const response = await fetch(`${API_BASE_URL}/api/load_timetable?semester_id=${semesterId}`, {
                    method: "GET",
                    headers: headers
                });

                if (response.ok) {
                    const data = await response.json();
                    let fetchedTasks = [];
                    let fetchedSubjects = [];

                    if (Array.isArray(data)) {
                        fetchedTasks = data[0] || [];
                        fetchedSubjects = data[1] || [];
                    } else {
                        fetchedTasks = data.tasks || [];
                        fetchedSubjects = data.subjects || [];
                    }

                    setTasks(fetchedTasks);

                    let extractedSubtasks = data.subtasks || [];
                    if (extractedSubtasks.length === 0) {
                        extractedSubtasks = [];
                        for (let i = 0; i < fetchedTasks.length; i = i + 1) {
                            const taskItem = fetchedTasks[i];
                            if (taskItem.subtasks && Array.isArray(taskItem.subtasks)) {
                                for (let j = 0; j < taskItem.subtasks.length; j = j + 1) {
                                    extractedSubtasks.push(taskItem.subtasks[j]);
                                }
                            }
                        }
                    }
                    setSubtasks(extractedSubtasks);
                    setSubjects(fetchedSubjects);
                }
            } catch (err) {
                console.error(err);
            } finally {
                setLoading(false);
            }
        }

        const activeSemesterId = localStorage.getItem('activeSemesterId');
        if (activeSemesterId) {
            loadTimetableData(activeSemesterId);
        } else {
            setLoading(true);
        }

        const handleSemesterChange = () => {
            const currentSemesterId = localStorage.getItem('activeSemesterId');
            if (currentSemesterId) {
                loadTimetableData(currentSemesterId);
            }
        };

        window.addEventListener('activeSemesterChanged', handleSemesterChange);
        return () => {
            window.removeEventListener('activeSemesterChanged', handleSemesterChange);
        };
    }, []);

    const handleToggleTask = (taskId) => {
        const targetTask = tasks.find((t) => t.id === taskId);
        if (!targetTask) return;

        const nextCompleted = !targetTask.is_completed;

        setTasks((prevTasks) =>
            prevTasks.map((t) => (t.id === taskId ? { ...t, is_completed: nextCompleted } : t))
        );

        setSubtasks((prevSubtasks) =>
            prevSubtasks.map((st) => (st.task_id === taskId ? { ...st, is_completed: nextCompleted } : st))
        );

        if (debounceTimersRef.current[taskId]) {
            clearTimeout(debounceTimersRef.current[taskId]);
        }

        debounceTimersRef.current[taskId] = setTimeout(async () => {
            const token = localStorage.getItem('access_token');
            try {
                await fetch(`${API_BASE_URL}/api/tasks/${taskId}`, {
                    method: 'PATCH',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`
                    },
                    body: JSON.stringify({ is_completed: nextCompleted })
                });
            } catch (err) {
                console.error('Error updating task status:', err);
            }
        }, 400);
    };

    const handleToggleSubtask = (subtaskId, parentTaskId) => {
        const targetSubtask = subtasks.find((st) => st.id === subtaskId);
        if (!targetSubtask) return;

        const nextCompleted = !targetSubtask.is_completed;

        setSubtasks((prevSubtasks) => {
            const updatedSubtasks = prevSubtasks.map((st) =>
                st.id === subtaskId ? { ...st, is_completed: nextCompleted } : st
            );

            const parentSubtasks = updatedSubtasks.filter((st) => st.task_id === parentTaskId);
            const allCompleted = parentSubtasks.length > 0 && parentSubtasks.every((st) => st.is_completed);

            setTasks((prevTasks) =>
                prevTasks.map((t) => (t.id === parentTaskId ? { ...t, is_completed: allCompleted } : t))
            );

            return updatedSubtasks;
        });

        if (debounceTimersRef.current[subtaskId]) {
            clearTimeout(debounceTimersRef.current[subtaskId]);
        }

        debounceTimersRef.current[subtaskId] = setTimeout(async () => {
            const token = localStorage.getItem('access_token');
            try {
                await fetch(`${API_BASE_URL}/api/subtasks/${subtaskId}`, {
                    method: 'PATCH',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`
                    },
                    body: JSON.stringify({ is_completed: nextCompleted })
                });
            } catch (err) {
                console.error('Error updating subtask:', err);
            }
        }, 400);
    };

    const activeSubjects = subjects.filter((subject) => subject.is_active_in_schedule !== false);

    const visibleTasks = tasks.filter((task) => {
        return activeSubjects.some((subject) => subject.id === task.subject_id);
    });

    const sortedTasks = [...visibleTasks].sort((a, b) => {
        if (a.is_completed !== b.is_completed) {
            return a.is_completed ? 1 : -1;
        }

        if (a.is_completed && b.is_completed) {
            const dateA = a.due_date ? new Date(a.due_date) : new Date(0);
            const dateB = b.due_date ? new Date(b.due_date) : new Date(0);
            return dateB - dateA;
        }

        const dateA = a.due_date ? new Date(a.due_date) : new Date(8640000000000000);
        const dateB = b.due_date ? new Date(b.due_date) : new Date(8640000000000000);
        return dateA - dateB;
    });

    const handleConfirmDelete = async () => {
        if (!taskToDelete) return;
        setDeleteLoading(true);
        const token = localStorage.getItem('access_token');
        try {
            const response = await fetch(`${API_BASE_URL}/api/delete_task/${taskToDelete}`, {
                method: 'DELETE',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                }
            });

            if (response.ok) {
                setTasks((prev) => prev.filter((t) => t.id !== taskToDelete));
                setSubtasks((prev) => prev.filter((st) => st.task_id !== taskToDelete));
                setTaskToDelete(null);
            } else {
                const errorData = await response.json();
                alert(`Error: ${errorData.detail || 'Failed to delete task'}`);
            }
        } catch (err) {
            console.error('Error deleting task:', err);
            alert('Could not connect to the server.');
        } finally {
            setDeleteLoading(false);
        }
    };

    const handleUpdateTask = (updatedTask, updatedSubtasks) => {
        const matchedSubject = subjects.find((s) => s.id === updatedTask.subject_id);
        const subjectName = matchedSubject ? matchedSubject.name : '';

        setTasks((prev) =>
            prev.map((t) => (t.id === updatedTask.id ? { ...t, ...updatedTask, subject_name: subjectName } : t))
        );

        setSubtasks((prev) => [
            ...prev.filter((st) => st.task_id !== updatedTask.id),
            ...updatedSubtasks
        ]);
    };

    const handleAddTask = (newTask, newSubtasks) => {
        const matchedSubject = subjects.find((s) => s.id === newTask.subject_id);
        const subjectName = matchedSubject ? matchedSubject.name : '';

        setTasks((prev) => [
            ...prev,
            { ...newTask, subject_name: subjectName }
        ]);

        if (newSubtasks && newSubtasks.length > 0) {
            setSubtasks((prev) => [...prev, ...newSubtasks]);
        }
    };

    return (
        <div className="timetablePage">
            <div className="timetableHeader">
                <h1 className="timetableTitle">Timetable</h1>
                <div className="timetableHeaderActions">
                    <CreateSemesterButton />
                    <EditSemesterButton />
                    <DeleteSemesterButton />
                </div>
            </div>

            {loading ? (
                <div className="loadingContainer">
                    <div className="loadingSpinner" />
                    <p className="loadingText">Loading timetable...</p>
                </div>
            ) : (
                <div className="timetableLayout">
                <div className="timetableLeftSection">
                    <div className="weekSwitcher">
                        <button className="weekSwitchButton" type="button" aria-label="Previous week">
                            <ChevronLeft size={18} />
                        </button>
                        <span className="weekSwitcherText">Date</span>
                        <button className="weekSwitchButton" type="button" aria-label="Next week">
                            <ChevronRight size={18} />
                        </button>
                    </div>

                    <div className="timetableBox">
                        <span className="timetableBoxPlaceholder">Timetable grid</span>
                    </div>
                </div>

                <div className="timetableRightSection">
                    <div className="tasksHeader">
                        <h2 className="tasksTitle">Tasks</h2>
                        <button
                            className="addTaskButton"
                            type="button"
                            onClick={() => {
                                if (!activeSubjects || activeSubjects.length === 0) {
                                    alert('Please activate or add a subject to your semester before creating a task.');
                                    return;
                                }
                                setAddTaskPopupStatus(true);
                            }}
                        >
                            + Add Task
                        </button>
                    </div>

                    <div className="tasksBox">
                        {(!sortedTasks || sortedTasks.length === 0) ? (
                            <div className="tasksEmptyPlaceholder">No tasks yet</div>
                        ) : (
                            <div className="tasksList">
                                {sortedTasks.map((task) => {
                                    const taskSubtasks = (subtasks || []).filter((st) => st.task_id === task.id);
                                    const subjectName = task.subject_name || task.subject || '';

                                    return (
                                        <div key={task.id} className="taskCard">
                                            <div className="taskCardHeader">
                                                <h3 className={task.is_completed ? 'taskCardTitleCompleted' : 'taskCardTitle'}>
                                                    {task.title}
                                                </h3>
                                                <div className="taskCardActions">
                                                    <button
                                                        type="button"
                                                        className={task.is_completed ? 'taskCardCompleteButtonActive' : 'taskCardCompleteButton'}
                                                        onClick={() => handleToggleTask(task.id)}
                                                        aria-label={task.is_completed ? 'Mark incomplete' : 'Mark complete'}
                                                    >
                                                        {task.is_completed && <Check size={12} color="#FFFFFF" strokeWidth={3} />}
                                                    </button>
                                                    <EditTaskButton
                                                        task={{
                                                            ...task,
                                                            subtasks: taskSubtasks
                                                        }}
                                                        subjects={activeSubjects}
                                                        onUpdateTask={handleUpdateTask}
                                                    />
                                                    <button
                                                        type="button"
                                                        className="taskCardDeleteButton"
                                                        aria-label="Delete task"
                                                        onClick={() => setTaskToDelete(task.id)}
                                                    >
                                                        <Trash2 size={15} />
                                                    </button>
                                                </div>
                                            </div>

                                            <div className="taskCardTagsRow">
                                                {subjectName && <span className="taskSubjectTag">{subjectName}</span>}
                                                {task.type && <span className="taskTypeTag">{task.type}</span>}
                                                {task.due_date && (
                                                    <span className="taskDueDateTag">
                                                        <Calendar size={12} />
                                                        {task.due_date}
                                                    </span>
                                                )}
                                            </div>

                                            {taskSubtasks.length > 0 && (
                                                <div className="taskSubtasksList">
                                                    {taskSubtasks.map((st) => (
                                                        <div
                                                            key={st.id}
                                                            className="subtaskItem"
                                                            onClick={() => handleToggleSubtask(st.id, task.id)}
                                                        >
                                                            <div className={st.is_completed ? 'subtaskCheckboxActive' : 'subtaskCheckbox'}>
                                                                 {st.is_completed && <Check size={11} color="#FFFFFF" strokeWidth={3} />}
                                                            </div>
                                                            <span className={st.is_completed ? 'subtaskTextCompleted' : 'subtaskText'}>
                                                                {st.description}
                                                            </span>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>
            </div>
            )}

            {addTaskPopupStatus && (
                <AddTaskPopup
                    onClose={() => setAddTaskPopupStatus(false)}
                    existingTasks={tasks}
                    subjects={activeSubjects}
                    onAddTask={handleAddTask}
                />
            )}

            {taskToDelete && (
                <ConfirmationPopup
                    title="Delete Task"
                    loading={deleteLoading}
                    onConfirm={handleConfirmDelete}
                    onCancel={() => setTaskToDelete(null)}
                />
            )}
        </div>
    );
}

export default Timetable;
