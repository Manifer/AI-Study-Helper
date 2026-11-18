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

const HOUR_HEIGHT = 92;

function Timetable() {
    const [addTaskPopupStatus, setAddTaskPopupStatus] = useState(false);
    const [tasks, setTasks] = useState([]);
    const [subtasks, setSubtasks] = useState([]);
    const [subjects, setSubjects] = useState([]);
    const [classSessions, setClassSessions] = useState([]);
    const [scheduleBlocks, setScheduleBlocks] = useState([]);
    const [weekOffset, setWeekOffset] = useState(0);
    const [taskToDelete, setTaskToDelete] = useState(null);
    const [deleteLoading, setDeleteLoading] = useState(false);
    const [loading, setLoading] = useState(true);
    const debounceTimersRef = useRef({});
    const gridScrollRef = useRef(null);

    const loadTimetableData = async (semesterId) => {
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
                setClassSessions(data.class_sessions || []);
                setScheduleBlocks(data.schedule_blocks || []);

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
    };

    useEffect(() => {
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

    useEffect(() => {
        if (!loading && gridScrollRef.current) {
            const targetHour = currentHour >= 7 && currentHour <= 22 ? currentHour - 1 : 7;
            gridScrollRef.current.scrollTop = targetHour * HOUR_HEIGHT;
        }
    }, [loading]);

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

        setScheduleBlocks((prevBlocks) =>
            prevBlocks.map((b) => (b.task_id === taskId ? { ...b, is_completed: nextCompleted } : b))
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

        setScheduleBlocks((prevBlocks) =>
            prevBlocks.map((b) => (b.subtask_id === subtaskId ? { ...b, is_completed: nextCompleted } : b))
        );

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

    const handleToggleScheduleBlock = (blockId) => {
        let targetBlock = null;
        for (let i = 0; i < scheduleBlocks.length; i = i + 1) {
            if (scheduleBlocks[i].id === blockId) {
                targetBlock = scheduleBlocks[i];
                break;
            }
        }
        if (!targetBlock) return;

        const nextCompleted = !targetBlock.is_completed;

        setScheduleBlocks((prevBlocks) =>
            prevBlocks.map((b) => (b.id === blockId ? { ...b, is_completed: nextCompleted } : b))
        );

        if (targetBlock.subtask_id) {
            const targetSubtaskId = targetBlock.subtask_id;
            let parentTaskId = null;

            setSubtasks((prevSubtasks) => {
                const updatedSubtasks = prevSubtasks.map((st) => {
                    if (st.id === targetSubtaskId) {
                        parentTaskId = st.task_id;
                        return { ...st, is_completed: nextCompleted };
                    }
                    return st;
                });

                if (parentTaskId) {
                    const sisterSubtasks = updatedSubtasks.filter((st) => st.task_id === parentTaskId);
                    const allDone = sisterSubtasks.length > 0 && sisterSubtasks.every((st) => st.is_completed);
                    setTasks((prevTasks) =>
                        prevTasks.map((t) => (t.id === parentTaskId ? { ...t, is_completed: allDone } : t))
                    );
                }

                return updatedSubtasks;
            });
        } else if (targetBlock.task_id) {
            const targetTaskId = targetBlock.task_id;
            setTasks((prevTasks) =>
                prevTasks.map((t) => (t.id === targetTaskId ? { ...t, is_completed: nextCompleted } : t))
            );
        }

        if (debounceTimersRef.current[blockId]) {
            clearTimeout(debounceTimersRef.current[blockId]);
        }

        debounceTimersRef.current[blockId] = setTimeout(async () => {
            const token = localStorage.getItem('access_token');
            try {
                await fetch(`${API_BASE_URL}/api/schedule_blocks/${blockId}`, {
                    method: 'PATCH',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`
                    },
                    body: JSON.stringify({ is_completed: nextCompleted })
                });
            } catch (err) {
                console.error('Error updating schedule block status:', err);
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
                setScheduleBlocks((prev) => prev.filter((b) => b.task_id !== taskToDelete));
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

        const currentSemesterId = localStorage.getItem('activeSemesterId');
        if (currentSemesterId) {
            loadTimetableData(currentSemesterId);
        }
    };

    const getWeekDates = (offset) => {
        const now = new Date();
        const currentDayOfWeek = now.getDay();
        const distanceToMonday = currentDayOfWeek === 0 ? -6 : 1 - currentDayOfWeek;
        const monday = new Date(now);
        monday.setDate(now.getDate() + distanceToMonday + offset * 7);
        monday.setHours(0, 0, 0, 0);

        const days = [];
        const dayNames = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
        for (let i = 0; i < 7; i = i + 1) {
            const dayDate = new Date(monday);
            dayDate.setDate(monday.getDate() + i);
            days.push({
                weekday: i + 1,
                name: dayNames[i],
                dayNum: dayDate.getDate(),
                month: dayDate.toLocaleString('default', { month: 'short' }),
                year: dayDate.getFullYear(),
                isToday: dayDate.toDateString() === now.toDateString(),
                dateString: dayDate.toDateString()
            });
        }
        return days;
    };

    const weekDays = getWeekDates(weekOffset);
    const startDay = weekDays[0];
    const endDay = weekDays[6];
    let weekLabel = `${startDay.dayNum} – ${endDay.dayNum} ${startDay.month} ${startDay.year}`;
    if (startDay.month !== endDay.month) {
        if (startDay.year !== endDay.year) {
            weekLabel = `${startDay.dayNum} ${startDay.month} ${startDay.year} – ${endDay.dayNum} ${endDay.month} ${endDay.year}`;
        } else {
            weekLabel = `${startDay.dayNum} ${startDay.month} – ${endDay.dayNum} ${endDay.month} ${endDay.year}`;
        }
    }

    const now = new Date();
    const currentHour = now.getHours();
    const currentMinute = now.getMinutes();
    const isCurrentTimeVisible = weekOffset === 0;
    const currentTimeTopPx = (currentHour + currentMinute / 60) * HOUR_HEIGHT;

    const HOURS = [
        0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11,
        12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23
    ];

    const CLASS_SESSION_STYLE = {
        bg: '#ECE8E1',
        border: '#D5CEBE',
        text: '#2C2723',
        sub: '#6D665D'
    };

    const displayEvents = (classSessions || []).map((cs) => {
        const startParts = (cs.start_time || '09:00').split(':');
        const endParts = (cs.end_time || '10:00').split(':');
        const startHour = parseInt(startParts[0], 10);
        const startMin = parseInt(startParts[1] || '0', 10);
        const endHour = parseInt(endParts[0], 10);
        const endMin = parseInt(endParts[1] || '0', 10);

        const top = Math.max(0, (startHour + startMin / 60) * HOUR_HEIGHT);
        const duration = Math.max(0.5, (endHour + endMin / 60) - (startHour + startMin / 60));
        const height = Math.max(28, duration * HOUR_HEIGHT - 4);

        return {
            weekday: cs.weekday,
            title: 'Class',
            top: top,
            height: height
        };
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

            {loading ? (
                <div className="loadingContainer">
                    <div className="loadingSpinner" />
                    <p className="loadingText">Loading timetable...</p>
                </div>
            ) : (
                <div className="timetableLayout">
                <div className="timetableLeftSection">
                    <div className="weekSwitcher">
                        <button
                            className="weekSwitchButton"
                            type="button"
                            aria-label="Previous week"
                            onClick={() => setWeekOffset((prev) => prev - 1)}
                        >
                            <ChevronLeft size={18} />
                        </button>
                        <span className="weekSwitcherText">{weekLabel}</span>
                        <button
                            className="weekSwitchButton"
                            type="button"
                            aria-label="Next week"
                            onClick={() => setWeekOffset((prev) => prev + 1)}
                        >
                            <ChevronRight size={18} />
                        </button>
                    </div>

                    <div className="timetableBox">
                        <div className="timetableDaysHeader">
                            <div className="timetableTimeSpacer" />
                            {weekDays.map((d) => (
                                <div key={d.weekday} className="timetableDayHeaderCell">
                                    <span className="timetableDayName">{d.name}</span>
                                    <span className={d.isToday ? 'timetableDayNumToday' : 'timetableDayNum'}>
                                        {d.dayNum}
                                    </span>
                                </div>
                            ))}
                        </div>

                        <div className="timetableGridScroll" ref={gridScrollRef}>
                            <div className="timetableGridBody">
                                <div className="timetableTimeColumn">
                                    {HOURS.map((h) => (
                                        <div key={h} className="timetableTimeLabel">
                                            {String(h).padStart(2, '0')}:00
                                        </div>
                                    ))}
                                </div>

                                <div className="timetableDaysColumns">
                                    {weekDays.map((d) => {
                                        const dayEvents = displayEvents.filter((ev) => ev.weekday === d.weekday);
                                        const isTodayColumn = d.isToday && isCurrentTimeVisible;

                                        const dayScheduleBlocks = [];
                                        for (let bIdx = 0; bIdx < scheduleBlocks.length; bIdx = bIdx + 1) {
                                            const sb = scheduleBlocks[bIdx];
                                            if (sb.start_time) {
                                                const sbDate = new Date(sb.start_time);
                                                if (sbDate.toDateString() === d.dateString) {
                                                    dayScheduleBlocks.push(sb);
                                                }
                                            }
                                        }

                                        return (
                                            <div key={d.weekday} className="timetableDayCol">
                                                {HOURS.map((h) => (
                                                    <div key={h} className="timetableHourCell" />
                                                ))}

                                                {isTodayColumn && (
                                                    <div
                                                        className="timetableCurrentTimeLine"
                                                        style={{ top: `${currentTimeTopPx}px` }}
                                                    >
                                                        <div className="timetableCurrentTimeDot" />
                                                    </div>
                                                )}

                                                {dayEvents.map((ev, evIdx) => {
                                                    return (
                                                        <div
                                                            key={evIdx}
                                                            className="timetableEventCard"
                                                            style={{
                                                                top: `${ev.top}px`,
                                                                height: `${ev.height}px`,
                                                                backgroundColor: CLASS_SESSION_STYLE.bg,
                                                                borderColor: CLASS_SESSION_STYLE.border,
                                                                color: CLASS_SESSION_STYLE.text
                                                            }}
                                                        >
                                                            <span className="timetableEventTitle">{ev.title}</span>
                                                        </div>
                                                    );
                                                })}

                                                {dayScheduleBlocks.map((block) => {
                                                    const blockStart = new Date(block.start_time);
                                                    const blockEnd = new Date(block.end_time);
                                                    const startHour = blockStart.getHours();
                                                    const startMin = blockStart.getMinutes();
                                                    const endHour = blockEnd.getHours();
                                                    const endMin = blockEnd.getMinutes();

                                                    const top = Math.max(0, (startHour + startMin / 60) * HOUR_HEIGHT);
                                                    const duration = Math.max(0.5, (endHour + endMin / 60) - (startHour + startMin / 60));
                                                    const height = Math.max(50, duration * HOUR_HEIGHT - 6);

                                                    let blockColor = '#3B82F6';
                                                    for (let sIdx = 0; sIdx < subjects.length; sIdx = sIdx + 1) {
                                                        if (subjects[sIdx].id === block.subject_id) {
                                                            if (subjects[sIdx].color) {
                                                                blockColor = subjects[sIdx].color;
                                                            }
                                                            break;
                                                        }
                                                    }

                                                    let sessionLabel = 'Study';
                                                    let mainTitle = block.title || '';
                                                    let subtaskParentTitle = '';

                                                    if (block.subtask_id) {
                                                        sessionLabel = 'Subtask';
                                                        const matchedSubtask = subtasks.find((st) => st.id === block.subtask_id);
                                                        if (matchedSubtask) {
                                                            mainTitle = matchedSubtask.description;
                                                            const parentTask = tasks.find((t) => t.id === matchedSubtask.task_id);
                                                            if (parentTask) {
                                                                subtaskParentTitle = parentTask.title;
                                                            }
                                                        } else if (block.task_id) {
                                                            const parentTask = tasks.find((t) => t.id === block.task_id);
                                                            if (parentTask) {
                                                                subtaskParentTitle = parentTask.title;
                                                            }
                                                        }
                                                    } else if (block.task_id) {
                                                        sessionLabel = 'Task';
                                                        const matchedTask = tasks.find((t) => t.id === block.task_id);
                                                        if (matchedTask) {
                                                            mainTitle = matchedTask.title;
                                                        }
                                                    } else if (block.session_type === 'quiz' || block.quiz_id) {
                                                        sessionLabel = 'Quiz';
                                                        mainTitle = mainTitle.replace(/^Quiz:\s*/i, '');
                                                    } else if (block.summary_id || block.session_type === 'summary') {
                                                        sessionLabel = 'Summary';
                                                        mainTitle = mainTitle.replace(/^Summary:\s*/i, '');
                                                    }

                                                    return (
                                                        <div
                                                            key={block.id}
                                                            className={block.is_completed ? 'timetableBlockCardCompleted' : 'timetableBlockCard'}
                                                            style={{
                                                                top: `${top}px`,
                                                                height: `${height}px`,
                                                                backgroundColor: `${blockColor}1F`,
                                                                borderColor: `${blockColor}59`,
                                                                borderLeftColor: blockColor
                                                            }}
                                                        >
                                                            <div className="timetableBlockHeader">
                                                                <span
                                                                    className="timetableBlockTypeBadge"
                                                                    style={{
                                                                        backgroundColor: `${blockColor}2E`,
                                                                        color: blockColor
                                                                    }}
                                                                >
                                                                    {sessionLabel}
                                                                </span>
                                                                <button
                                                                    type="button"
                                                                    className={block.is_completed ? 'timetableBlockCheckActive' : 'timetableBlockCheck'}
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        handleToggleScheduleBlock(block.id);
                                                                    }}
                                                                    aria-label={block.is_completed ? 'Mark incomplete' : 'Mark complete'}
                                                                >
                                                                    {block.is_completed && <Check size={10} color="#FFFFFF" strokeWidth={3} />}
                                                                </button>
                                                            </div>
                                                            <h4 className={block.is_completed ? 'timetableBlockTitleCompleted' : 'timetableBlockTitle'}>
                                                                {mainTitle}
                                                            </h4>
                                                            {subtaskParentTitle !== '' && (
                                                                <p className="timetableBlockSubtaskParent">{subtaskParentTitle}</p>
                                                            )}
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>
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
                                    const matchedSubject = subjects.find((s) => s.id === task.subject_id);
                                    const subjectColor = matchedSubject ? matchedSubject.color : null;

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
                                                {subjectName && (
                                                    <span
                                                        className="taskSubjectTag"
                                                        style={subjectColor ? {
                                                            backgroundColor: `${subjectColor}1F`,
                                                            color: subjectColor,
                                                            borderColor: `${subjectColor}4D`
                                                        } : {}}
                                                    >
                                                        {subjectName}
                                                    </span>
                                                )}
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
