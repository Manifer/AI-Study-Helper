import { useState, useEffect } from 'react';
import { ChevronLeft, ChevronRight, Pencil, Trash2, Check, Calendar } from 'lucide-react';
import AddTaskPopup from '../../components/addTaskPopup';
import CreateSemesterButton from '../../components/createSemesterButton';
import EditSemesterButton from '../../components/editSemesterButton';
import DeleteSemesterButton from '../../components/deleteSemesterButton';
import EditTaskButton from '../../components/editTaskButton';
import '../../styles/pages/main/timetable.css';

function Timetable() {
    const [addTaskPopupStatus, setAddTaskPopupStatus] = useState(false);
    const [tasks, setTasks] = useState([]);
    const [subtasks, setSubtasks] = useState([]);
    const [subjects, setSubjects] = useState([]);

    useEffect(() => {
        const activeSemesterId = localStorage.getItem('activeSemesterId');
        if (!activeSemesterId) return;

        async function loadTimetableData() {
            const token = localStorage.getItem('access_token');
            const headers = { 
                "Content-Type": "application/json",
                "Authorization": `Bearer ${token}`
            };

            const [taskRes, subRes] = await Promise.all([
                fetch(`http://127.0.0.1:8000/api/get_task_info?semester_id=${activeSemesterId}`, {
                    method: "GET",
                    headers
                }),
                fetch(`http://127.0.0.1:8000/api/subjects?semester_id=${activeSemesterId}`, {
                    method: "GET",
                    headers
                })
            ]);

            if (taskRes.ok) {
                const data = await taskRes.json();
                setTasks(data[0] || []);
                setSubtasks(data[1] || []);
            }

            if (subRes.ok) {
                const subData = await subRes.json();
                setSubjects(subData.subjects || []);
            }
        }

        loadTimetableData();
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
    };

    const handleToggleSubtask = (subtaskId, parentTaskId) => {
        setSubtasks((prevSubtasks) => {
            const updatedSubtasks = prevSubtasks.map((st) =>
                st.id === subtaskId ? { ...st, is_completed: !st.is_completed } : st
            );

            const parentSubtasks = updatedSubtasks.filter((st) => st.task_id === parentTaskId);
            const allCompleted = parentSubtasks.length > 0 && parentSubtasks.every((st) => st.is_completed);

            setTasks((prevTasks) =>
                prevTasks.map((t) => (t.id === parentTaskId ? { ...t, is_completed: allCompleted } : t))
            );

            return updatedSubtasks;
        });
    };

    const sortedTasks = [...tasks].sort((a, b) => {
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
                                if (!subjects || subjects.length === 0) {
                                    alert('Please add a subject to your semester before creating a task.');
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
                                                        subjects={subjects}
                                                    />
                                                    <button
                                                        type="button"
                                                        className="taskCardDeleteButton"
                                                        aria-label="Delete task"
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

            {addTaskPopupStatus && (
                <AddTaskPopup
                    onClose={() => setAddTaskPopupStatus(false)}
                    existingTasks={tasks}
                    subjects={subjects}
                />
            )}
        </div>
    );
}

export default Timetable;
