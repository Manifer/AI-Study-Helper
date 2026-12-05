import { API_BASE_URL } from '../../lib/api';
import { useState, useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight, Pencil, Trash2, Check, Calendar, BookOpen, Sparkles, ListTodo, Clock, X, Loader2 } from 'lucide-react';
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
    const [semesterDates, setSemesterDates] = useState({ startDate: null, endDate: null });
    const [weekOffset, setWeekOffset] = useState(0);
    const [selectedBlock, setSelectedBlock] = useState(null);
    const [taskToDelete, setTaskToDelete] = useState(null);
    const [deleteLoading, setDeleteLoading] = useState(false);
    const [activeSemesterId, setActiveSemesterId] = useState(() => {
        return localStorage.getItem('activeSemesterId') || '';
    });
    const [isGeneratingSchedule, setIsGeneratingSchedule] = useState(() => {
        return localStorage.getItem('isGeneratingSchedule') === 'true';
    });
    const [loading, setLoading] = useState(() => {
        const storedGen = localStorage.getItem('isGeneratingSchedule') === 'true';
        const hasSem = Boolean(localStorage.getItem('activeSemesterId'));
        if (storedGen) return false;
        return hasSem;
    });
    const debounceTimersRef = useRef({});
    const gridScrollRef = useRef(null);
    const generationPollIntervalRef = useRef(null);

    const loadTimetableData = async (semesterId, showPageSpinner = true) => {
        if (!semesterId) {
            setActiveSemesterId('');
            setSemesterDates({ startDate: null, endDate: null });
            setWeekOffset(0);
            if (showPageSpinner) {
                setLoading(false);
            }
            return;
        }
        setActiveSemesterId(semesterId);
        if (showPageSpinner) {
            setLoading(true);
        }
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
                if (data && data.semester) {
                    setSemesterDates({
                        startDate: data.semester.start_date || null,
                        endDate: data.semester.end_date || null
                    });
                } else {
                    setSemesterDates({ startDate: null, endDate: null });
                }
            }
        } catch (err) {
            console.error(err);
        } finally {
            if (showPageSpinner) {
                setLoading(false);
            }
        }
    };

    const startGenerationPolling = (semesterId) => {
        if (generationPollIntervalRef.current) {
            clearInterval(generationPollIntervalRef.current);
        }
        generationPollIntervalRef.current = setInterval(async () => {
            try {
                const statusRes = await fetch(`${API_BASE_URL}/api/timetable_generation_status?semester_id=${semesterId}`);
                if (statusRes.ok) {
                    const statusData = await statusRes.json();
                    if (!statusData.is_generating) {
                        clearInterval(generationPollIntervalRef.current);
                        generationPollIntervalRef.current = null;
                        localStorage.setItem('isGeneratingSchedule', 'false');
                        await loadTimetableData(semesterId, false);
                        setIsGeneratingSchedule(false);
                    }
                }
            } catch (err) {
                console.error(err);
            }
        }, 1500);
    };

    useEffect(() => {
        const activeSemesterId = localStorage.getItem('activeSemesterId');
        const isStoredGenerating = localStorage.getItem('isGeneratingSchedule') === 'true';

        if (activeSemesterId) {
            if (isStoredGenerating) {
                setIsGeneratingSchedule(true);
                loadTimetableData(activeSemesterId, false);
                startGenerationPolling(activeSemesterId);
            } else {
                loadTimetableData(activeSemesterId, true);
                fetch(`${API_BASE_URL}/api/timetable_generation_status?semester_id=${activeSemesterId}`)
                    .then((res) => (res.ok ? res.json() : null))
                    .then((data) => {
                        if (data && data.is_generating) {
                            localStorage.setItem('isGeneratingSchedule', 'true');
                            setIsGeneratingSchedule(true);
                            startGenerationPolling(activeSemesterId);
                        }
                    })
                    .catch(() => {});
            }
        } else {
            setLoading(false);
        }

        const handleSemesterChange = () => {
            const currentSemesterId = localStorage.getItem('activeSemesterId');
            setActiveSemesterId(currentSemesterId || '');
            setWeekOffset(0);
            if (currentSemesterId) {
                loadTimetableData(currentSemesterId);
            } else {
                setSemesterDates({ startDate: null, endDate: null });
                setLoading(false);
            }
        };

        window.addEventListener('activeSemesterChanged', handleSemesterChange);
        return () => {
            window.removeEventListener('activeSemesterChanged', handleSemesterChange);
            if (generationPollIntervalRef.current) {
                clearInterval(generationPollIntervalRef.current);
            }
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

    const handleAddTask = async (param1, param2, param3) => {
        if (param1 && param1.title && param1.semester_id && !param1.id) {
            setIsGeneratingSchedule(true);
            try {
                const token = localStorage.getItem('access_token');
                const response = await fetch(`${API_BASE_URL}/api/add_task`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`
                    },
                    body: JSON.stringify(param1)
                });

                if (response.ok) {
                    const data = await response.json();
                    const createdTask = data.task && data.task[0] ? data.task[0] : null;
                    const createdSubtasks = data.subtasks || [];
                    const createdBlocks = data.schedule_blocks || [];

                    if (createdTask) {
                        const matchedSubject = subjects.find((s) => s.id === createdTask.subject_id);
                        const subjectName = matchedSubject ? matchedSubject.name : '';
                        setTasks((prev) => [...prev, { ...createdTask, subject_name: subjectName }]);
                    }

                    if (createdSubtasks.length > 0) {
                        setSubtasks((prev) => [...prev, ...createdSubtasks]);
                    }

                    if (createdBlocks.length > 0) {
                        setScheduleBlocks(createdBlocks);
                    } else {
                        const semId = param1.semester_id || localStorage.getItem('activeSemesterId');
                        await loadTimetableData(semId, false);
                    }
                } else {
                    const errData = await response.json();
                    alert(`Error: ${errData.detail || 'Failed to add task'}`);
                }
            } catch (err) {
                console.error('Error adding task:', err);
                alert('Could not connect to the server.');
            } finally {
                setIsGeneratingSchedule(false);
            }
        } else {
            const newTask = param1;
            const newSubtasks = param2 || [];
            const newBlocks = param3 || [];

            const matchedSubject = subjects.find((s) => s.id === newTask.subject_id);
            const subjectName = matchedSubject ? matchedSubject.name : '';

            setTasks((prev) => [
                ...prev,
                { ...newTask, subject_name: subjectName }
            ]);

            if (newSubtasks && newSubtasks.length > 0) {
                setSubtasks((prev) => [...prev, ...newSubtasks]);
            }

            if (newBlocks && newBlocks.length > 0) {
                setScheduleBlocks(newBlocks);
                setIsGeneratingSchedule(false);
            } else {
                const currentSemesterId = localStorage.getItem('activeSemesterId');
                if (currentSemesterId) {
                    localStorage.setItem('isGeneratingSchedule', 'true');
                    setIsGeneratingSchedule(true);
                    startGenerationPolling(currentSemesterId);
                }
            }
        }
    };

    const getMondayOfDate = (dateObj) => {
        const d = new Date(dateObj);
        const day = d.getDay();
        const diff = day === 0 ? -6 : 1 - day;
        d.setDate(d.getDate() + diff);
        d.setHours(0, 0, 0, 0);
        return d;
    };

    const parseLocalIsoDate = (isoStr) => {
        if (!isoStr || typeof isoStr !== 'string') return null;
        const parts = isoStr.substring(0, 10).split('-').map(Number);
        if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) return null;
        const d = new Date(parts[0], parts[1] - 1, parts[2]);
        d.setHours(0, 0, 0, 0);
        return d;
    };

    const currentWeekMonday = getMondayOfDate(new Date());
    const msPerWeek = 7 * 24 * 60 * 60 * 1000;
    let minWeekOffset = null;
    let maxWeekOffset = null;

    if (semesterDates.startDate) {
        const startDt = parseLocalIsoDate(semesterDates.startDate);
        if (startDt) {
            const startMonday = getMondayOfDate(startDt);
            minWeekOffset = Math.round((startMonday.getTime() - currentWeekMonday.getTime()) / msPerWeek);
        }
    }

    if (semesterDates.endDate) {
        const endDt = parseLocalIsoDate(semesterDates.endDate);
        if (endDt) {
            const endMonday = getMondayOfDate(endDt);
            maxWeekOffset = Math.round((endMonday.getTime() - currentWeekMonday.getTime()) / msPerWeek);
        }
    }

    let effectiveWeekOffset = weekOffset;
    if (minWeekOffset !== null && effectiveWeekOffset < minWeekOffset) {
        effectiveWeekOffset = minWeekOffset;
    }
    if (maxWeekOffset !== null && effectiveWeekOffset > maxWeekOffset) {
        effectiveWeekOffset = maxWeekOffset;
    }

    useEffect(() => {
        if (effectiveWeekOffset !== weekOffset) {
            setWeekOffset(effectiveWeekOffset);
        }
    }, [effectiveWeekOffset, weekOffset]);

    const canGoPrevWeek = minWeekOffset === null || effectiveWeekOffset > minWeekOffset;
    const canGoNextWeek = maxWeekOffset === null || effectiveWeekOffset < maxWeekOffset;

    const getWeekDates = (offset) => {
        const now = new Date();
        const monday = new Date(currentWeekMonday);
        monday.setDate(currentWeekMonday.getDate() + offset * 7);
        monday.setHours(0, 0, 0, 0);

        const days = [];
        const dayNames = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
        for (let i = 0; i < 7; i = i + 1) {
            const dayDate = new Date(monday);
            dayDate.setDate(monday.getDate() + i);
            const y = dayDate.getFullYear();
            const m = String(dayDate.getMonth() + 1).padStart(2, '0');
            const dNum = String(dayDate.getDate()).padStart(2, '0');
            days.push({
                weekday: i + 1,
                name: dayNames[i],
                dayNum: dayDate.getDate(),
                month: dayDate.toLocaleString('default', { month: 'short' }),
                year: dayDate.getFullYear(),
                isToday: dayDate.toDateString() === now.toDateString(),
                dateString: dayDate.toDateString(),
                isoDate: `${y}-${m}-${dNum}`
            });
        }
        return days;
    };

    const weekDays = getWeekDates(effectiveWeekOffset);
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

    const getUrgencyStatus = (dueDateStr, isCompleted) => {
        if (!dueDateStr || isCompleted) {
            return null;
        }
        const dueDt = parseLocalIsoDate(dueDateStr);
        if (!dueDt) {
            return null;
        }
        const todayDt = new Date();
        todayDt.setHours(0, 0, 0, 0);
        const diffDays = Math.round((dueDt.getTime() - todayDt.getTime()) / (1000 * 60 * 60 * 24));
        if (diffDays < 0) {
            return 'overdue';
        }
        if (diffDays <= 3) {
            return 'due_soon';
        }
        return null;
    };

    const DEADLINE_TYPE_ORDER = { Exam: 0, Test: 1, Assignment: 2 };
    const deadlinesByDate = {};
    for (let tIdx = 0; tIdx < tasks.length; tIdx = tIdx + 1) {
        const taskItem = tasks[tIdx];
        if (!taskItem || !taskItem.due_date) {
            continue;
        }
        const dueIso = String(taskItem.due_date).substring(0, 10);
        if (!deadlinesByDate[dueIso]) {
            deadlinesByDate[dueIso] = [];
        }
        deadlinesByDate[dueIso].push(taskItem);
    }

    const deadlineDateKeys = Object.keys(deadlinesByDate);
    for (let kIdx = 0; kIdx < deadlineDateKeys.length; kIdx = kIdx + 1) {
        const isoKey = deadlineDateKeys[kIdx];
        deadlinesByDate[isoKey].sort((a, b) => {
            const aDone = Boolean(a.is_completed);
            const bDone = Boolean(b.is_completed);
            if (aDone !== bDone) {
                if (aDone) {
                    return 1;
                }
                return -1;
            }
            let aOrder = 3;
            if (DEADLINE_TYPE_ORDER[a.type] !== undefined) {
                aOrder = DEADLINE_TYPE_ORDER[a.type];
            }
            let bOrder = 3;
            if (DEADLINE_TYPE_ORDER[b.type] !== undefined) {
                bOrder = DEADLINE_TYPE_ORDER[b.type];
            }
            if (aOrder !== bOrder) {
                return aOrder - bOrder;
            }
            const aTitle = a.title ? a.title : '';
            const bTitle = b.title ? b.title : '';
            return aTitle.localeCompare(bTitle);
        });
    }

    let hasWeekDeadlines = false;
    for (let wIdx = 0; wIdx < weekDays.length; wIdx = wIdx + 1) {
        const weekDayDeadlines = deadlinesByDate[weekDays[wIdx].isoDate];
        if (weekDayDeadlines && weekDayDeadlines.length > 0) {
            hasWeekDeadlines = true;
            break;
        }
    }

    return (
        <div className="timetablePage">
            <div className="timetableHeader">
                <div className="timetableHeaderLeft">
                    <h1 className="timetableTitle">Timetable</h1>
                    {isGeneratingSchedule && (
                        <div className="timetableAiGeneratingBadge">
                            <Sparkles size={14} className="timetableAiSpinner" />
                            <span>AI updating schedule...</span>
                        </div>
                    )}
                </div>
                <div className="timetableHeaderActions">
                    <CreateSemesterButton />
                    <EditSemesterButton disabled={!activeSemesterId} />
                    <DeleteSemesterButton disabled={!activeSemesterId} />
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
                        <div className="weekSwitcherNav">
                            <button
                                className="weekSwitchButton"
                                type="button"
                                aria-label="Previous week"
                                disabled={!canGoPrevWeek}
                                onClick={() => setWeekOffset((prev) => {
                                    const next = prev - 1;
                                    return minWeekOffset !== null && next < minWeekOffset ? minWeekOffset : next;
                                })}
                            >
                                <ChevronLeft size={18} />
                            </button>
                            <span className="weekSwitcherText">{weekLabel}</span>
                            <button
                                className="weekSwitchButton"
                                type="button"
                                aria-label="Next week"
                                disabled={!canGoNextWeek}
                                onClick={() => setWeekOffset((prev) => {
                                    const next = prev + 1;
                                    return maxWeekOffset !== null && next > maxWeekOffset ? maxWeekOffset : next;
                                })}
                            >
                                <ChevronRight size={18} />
                            </button>
                        </div>
                    </div>

                    {activeSubjects && activeSubjects.length > 0 && (
                        <div className="timetableSubjectLegend">
                            {activeSubjects.map((s) => (
                                <div key={s.id} className="timetableLegendChip">
                                    <span className="timetableLegendDot" style={{ backgroundColor: s.color || '#3B82F6' }} />
                                    <span className="timetableLegendText">{s.name}</span>
                                </div>
                            ))}
                        </div>
                    )}

                    <div className="timetableBox">
                        {isGeneratingSchedule && (
                            <div className="timetableBoxLoadingOverlay">
                                <Loader2 size={30} className="timetableAiSpinner" />
                                <p className="timetableBoxLoadingText">AI updating schedule...</p>
                            </div>
                        )}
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

                        {hasWeekDeadlines && (
                            <div className="timetableDeadlinesRow">
                                <div className="timetableDeadlinesLabel">DUE</div>
                                {weekDays.map((d) => {
                                    const dayDeadlines = deadlinesByDate[d.isoDate] || [];
                                    return (
                                        <div key={d.weekday} className="timetableDeadlinesDayCell">
                                            {dayDeadlines.map((task) => {
                                                let subjectName = 'Subject';
                                                let baseColor = '#3B82F6';
                                                for (let sIdx = 0; sIdx < subjects.length; sIdx = sIdx + 1) {
                                                    if (subjects[sIdx].id === task.subject_id) {
                                                        if (subjects[sIdx].name) {
                                                            subjectName = subjects[sIdx].name;
                                                        }
                                                        if (subjects[sIdx].color) {
                                                            baseColor = subjects[sIdx].color;
                                                        }
                                                        break;
                                                    }
                                                }

                                                let taskType = 'Task';
                                                if (task.type) {
                                                    taskType = task.type;
                                                }

                                                const urgencyStatus = getUrgencyStatus(task.due_date, task.is_completed);
                                                const isUrgent = urgencyStatus !== null;

                                                let accentColor = baseColor;
                                                if (task.is_completed) {
                                                    accentColor = '#CBD5E1';
                                                } else if (isUrgent) {
                                                    accentColor = '#DC2626';
                                                }

                                                let stripClassName = 'timetableDeadlineStrip';
                                                if (task.is_completed) {
                                                    stripClassName = 'timetableDeadlineStrip timetableDeadlineStripCompleted';
                                                }

                                                return (
                                                    <button
                                                        key={task.id}
                                                        type="button"
                                                        className={stripClassName}
                                                        style={{ backgroundColor: accentColor }}
                                                        aria-label={`${subjectName} ${taskType} due: ${task.title}`}
                                                        title={`[${subjectName}] ${taskType} Due: ${task.title}`}
                                                        onClick={() => setSelectedBlock({
                                                            id: `deadline-${task.id}`,
                                                            task_id: task.id,
                                                            isDeadlineOnly: true,
                                                            is_completed: Boolean(task.is_completed),
                                                            subjectName: subjectName,
                                                            sessionAction: `${taskType} Deadline`,
                                                            mainTitle: task.title,
                                                            subtaskParentTitle: '',
                                                            startFmt: '',
                                                            endFmt: '',
                                                            durationMinutes: 0,
                                                            blockColor: baseColor,
                                                            urgencyStatus: urgencyStatus,
                                                            dateFormatted: `${d.name}, ${d.dayNum} ${d.month} ${d.year}`
                                                        })}
                                                    />
                                                );
                                            })}
                                        </div>
                                    );
                                })}
                            </div>
                        )}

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

                                        const dayScheduleBlocks = [];
                                        for (let bIdx = 0; bIdx < scheduleBlocks.length; bIdx = bIdx + 1) {
                                            const sb = scheduleBlocks[bIdx];
                                            if (sb.start_time) {
                                                const sbIsoDate = sb.start_time.substring(0, 10);
                                                if (sbIsoDate === d.isoDate) {
                                                    dayScheduleBlocks.push(sb);
                                                }
                                            }
                                        }

                                        dayScheduleBlocks.sort((a, b) => {
                                            return (a.start_time || '').localeCompare(b.start_time || '');
                                        });

                                        return (
                                            <div key={d.weekday} className="timetableDayCol">
                                                {HOURS.map((h) => (
                                                    <div key={h} className="timetableHourCell" />
                                                ))}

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

                                                {dayScheduleBlocks.map((block, bIdx) => {
                                                    const startHour = parseInt(block.start_time.substring(11, 13), 10);
                                                    const startMin = parseInt(block.start_time.substring(14, 16), 10);
                                                    const endHour = parseInt(block.end_time.substring(11, 13), 10);
                                                    const endMin = parseInt(block.end_time.substring(14, 16), 10);

                                                    const startVal = startHour + startMin / 60;
                                                    const endVal = endHour + endMin / 60;
                                                    const top = Math.max(0, startVal * HOUR_HEIGHT);
                                                    const durationHours = Math.max(0.05, endVal - startVal);
                                                    const durationMinutes = Math.round((endHour * 60 + endMin) - (startHour * 60 + startMin));
                                                    const durationLabel = durationMinutes > 0 ? `${durationMinutes}m` : '';

                                                    const naturalHeight = Math.max(26, durationHours * HOUR_HEIGHT - 6);

                                                    let nextTop = Infinity;
                                                    for (let obIdx = 0; obIdx < dayScheduleBlocks.length; obIdx = obIdx + 1) {
                                                        if (obIdx === bIdx) continue;
                                                        const ob = dayScheduleBlocks[obIdx];
                                                        const obStartHour = parseInt(ob.start_time.substring(11, 13), 10);
                                                        const obStartMin = parseInt(ob.start_time.substring(14, 16), 10);
                                                        const obTop = (obStartHour + obStartMin / 60) * HOUR_HEIGHT;
                                                        if (obTop > top && obTop < nextTop) {
                                                            nextTop = obTop;
                                                        }
                                                    }
                                                    for (let evIdx = 0; evIdx < dayEvents.length; evIdx = evIdx + 1) {
                                                        const ev = dayEvents[evIdx];
                                                        if (ev.top > top && ev.top < nextTop) {
                                                            nextTop = ev.top;
                                                        }
                                                    }

                                                    let maxAllowedHeight = Infinity;
                                                    if (nextTop !== Infinity) {
                                                        maxAllowedHeight = Math.max(22, nextTop - top - 4);
                                                    }
                                                    const height = Math.min(naturalHeight, maxAllowedHeight);
                                                    const isUltraCompact = height <= 34;

                                                    const sameStartBlocks = dayScheduleBlocks.filter((b) => {
                                                        return b.start_time.substring(11, 16) === block.start_time.substring(11, 16);
                                                    });
                                                    let blockLeftStyle = '4px';
                                                    let blockWidthStyle = 'calc(100% - 8px)';
                                                    if (sameStartBlocks.length > 1) {
                                                        const myPos = sameStartBlocks.findIndex((b) => b.id === block.id);
                                                        const colWidth = 100 / sameStartBlocks.length;
                                                        blockLeftStyle = `calc(${myPos * colWidth}% + 2px)`;
                                                        blockWidthStyle = `calc(${colWidth}% - 4px)`;
                                                    }

                                                    const startFmt = `${String(startHour).padStart(2, '0')}:${String(startMin).padStart(2, '0')}`;
                                                    const endFmt = `${String(endHour).padStart(2, '0')}:${String(endMin).padStart(2, '0')}`;

                                                    let blockColor = '#3B82F6';
                                                    let subjectName = 'Study';
                                                    for (let sIdx = 0; sIdx < subjects.length; sIdx = sIdx + 1) {
                                                        if (subjects[sIdx].id === block.subject_id) {
                                                            if (subjects[sIdx].color) {
                                                                blockColor = subjects[sIdx].color;
                                                            }
                                                            if (subjects[sIdx].name) {
                                                                subjectName = subjects[sIdx].name;
                                                            }
                                                            break;
                                                        }
                                                    }

                                                    let sessionLabel = 'Study';
                                                    let mainTitle = block.title || '';
                                                    let subtaskParentTitle = '';
                                                    let linkedTask = null;

                                                    if (block.subtask_id) {
                                                        sessionLabel = 'Subtask';
                                                        const matchedSubtask = subtasks.find((st) => st.id === block.subtask_id);
                                                        if (matchedSubtask) {
                                                            mainTitle = matchedSubtask.description;
                                                            linkedTask = tasks.find((t) => t.id === matchedSubtask.task_id) || null;
                                                        } else if (block.task_id) {
                                                            linkedTask = tasks.find((t) => t.id === block.task_id) || null;
                                                        }
                                                        if (linkedTask) {
                                                            subtaskParentTitle = linkedTask.title;
                                                        }
                                                    } else if (block.task_id) {
                                                        sessionLabel = 'Task';
                                                        linkedTask = tasks.find((t) => t.id === block.task_id) || null;
                                                        if (linkedTask) {
                                                            mainTitle = linkedTask.title;
                                                        }
                                                    } else if (block.session_type === 'quiz' || block.quiz_id) {
                                                        sessionLabel = 'Quiz';
                                                        mainTitle = mainTitle.replace(/^(Quiz)[\s:\-–—]+/i, '').replace(/[\s:\-–—]+Quiz$/i, '');
                                                    } else if (block.summary_id || block.session_type === 'summary') {
                                                        sessionLabel = 'Summary';
                                                        mainTitle = mainTitle.replace(/^(Summary)[\s:\-–—]+/i, '').replace(/[\s:\-–—]+Summary$/i, '');
                                                    }

                                                    let urgencyStatus = null;
                                                    if (linkedTask) {
                                                        const isDone = block.is_completed || linkedTask.is_completed;
                                                        urgencyStatus = getUrgencyStatus(linkedTask.due_date, isDone);
                                                    }

                                                    const isUrgentBlock = urgencyStatus !== null;
                                                    const displayBlockColor = isUrgentBlock ? '#DC2626' : blockColor;
                                                    const cardBgColor = isUrgentBlock ? '#FEE2E2' : `${blockColor}1F`;
                                                    const cardBorderColor = isUrgentBlock ? '#F87171' : `${blockColor}59`;

                                                    const isQuizOrSummary = sessionLabel === 'Quiz' || sessionLabel === 'Summary';
                                                    const isShortSession = isQuizOrSummary || durationMinutes <= 30;
                                                    const overlineText = sessionLabel;
                                                    const tooltipText = `[${subjectName}] ${sessionLabel}: ${mainTitle} (${startFmt} – ${endFmt})`;
                                                    let titleClassName = block.is_completed ? 'timetableBlockTitleCompleted' : 'timetableBlockTitle';
                                                    if (isShortSession) {
                                                        titleClassName = block.is_completed ? 'timetableBlockTitleSingleCompleted' : 'timetableBlockTitleSingle';
                                                    }

                                                    return (
                                                        <div
                                                            key={block.id}
                                                            className={`${block.is_completed ? 'timetableBlockCardCompleted' : 'timetableBlockCard'}${isUltraCompact || isQuizOrSummary ? ' timetableBlockCardCompact' : ''}${isUrgentBlock ? ' timetableBlockCardUrgent' : ''}`}
                                                            style={{
                                                                top: `${top}px`,
                                                                height: `${height}px`,
                                                                left: blockLeftStyle,
                                                                width: blockWidthStyle,
                                                                right: sameStartBlocks.length > 1 ? 'auto' : '4px',
                                                                backgroundColor: cardBgColor,
                                                                borderColor: cardBorderColor,
                                                                borderLeftColor: displayBlockColor
                                                            }}
                                                            title={tooltipText}
                                                            onClick={() => setSelectedBlock({
                                                                ...block,
                                                                subjectName: subjectName,
                                                                sessionAction: sessionLabel,
                                                                mainTitle: mainTitle,
                                                                subtaskParentTitle: subtaskParentTitle,
                                                                startFmt: startFmt,
                                                                endFmt: endFmt,
                                                                durationMinutes: durationMinutes,
                                                                blockColor: blockColor,
                                                                urgencyStatus: urgencyStatus,
                                                                dateFormatted: `${d.name}, ${d.dayNum} ${d.month} ${d.year}`
                                                            })}
                                                        >
                                                            {isQuizOrSummary ? (
                                                                <div className="timetableBlockSimpleRow">
                                                                    <span className={block.is_completed ? 'timetableBlockSimpleTitleCompleted' : 'timetableBlockSimpleTitle'} style={{ color: displayBlockColor }}>
                                                                        {sessionLabel}
                                                                    </span>
                                                                    <button
                                                                        type="button"
                                                                        className={block.is_completed ? (height <= 32 ? 'timetableBlockCheckCompactActive' : 'timetableBlockCheckActive') : (height <= 32 ? 'timetableBlockCheckCompact' : 'timetableBlockCheck')}
                                                                        onClick={(e) => {
                                                                            e.stopPropagation();
                                                                            handleToggleScheduleBlock(block.id);
                                                                        }}
                                                                        aria-label={block.is_completed ? 'Mark incomplete' : 'Mark complete'}
                                                                    >
                                                                        {block.is_completed && <Check size={height <= 32 ? 8 : 9} color="#FFFFFF" strokeWidth={3} />}
                                                                    </button>
                                                                </div>
                                                            ) : isUltraCompact ? (
                                                                <div className="timetableBlockCompactRow">
                                                                    <span className="timetableBlockSubjectOverline" style={{ color: displayBlockColor }}>
                                                                        {overlineText}
                                                                    </span>
                                                                    <span className={block.is_completed ? 'timetableBlockTitleCompactCompleted' : 'timetableBlockTitleCompact'}>
                                                                        {mainTitle}
                                                                    </span>
                                                                    <button
                                                                        type="button"
                                                                        className={block.is_completed ? 'timetableBlockCheckCompactActive' : 'timetableBlockCheckCompact'}
                                                                        onClick={(e) => {
                                                                            e.stopPropagation();
                                                                            handleToggleScheduleBlock(block.id);
                                                                        }}
                                                                        aria-label={block.is_completed ? 'Mark incomplete' : 'Mark complete'}
                                                                    >
                                                                        {block.is_completed && <Check size={8} color="#FFFFFF" strokeWidth={3} />}
                                                                    </button>
                                                                </div>
                                                            ) : (
                                                                <>
                                                                    <div className="timetableBlockHeader">
                                                                        <span className="timetableBlockSubjectOverline" style={{ color: displayBlockColor }}>
                                                                            {overlineText}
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
                                                                            {block.is_completed && <Check size={9} color="#FFFFFF" strokeWidth={3} />}
                                                                        </button>
                                                                    </div>
                                                                    <h4 className={titleClassName}>
                                                                        {mainTitle}
                                                                    </h4>
                                                                    {subtaskParentTitle !== '' && (
                                                                        <p className="timetableBlockSubtaskParent">{subtaskParentTitle}</p>
                                                                    )}
                                                                    {!isShortSession && durationLabel !== '' && (
                                                                        <span className="timetableBlockDuration">{durationLabel}</span>
                                                                    )}
                                                                </>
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
                            disabled={isGeneratingSchedule}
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

            {selectedBlock && (
                <div className="blockDetailModalBackdrop" onClick={() => setSelectedBlock(null)}>
                    <div className="blockDetailCard" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
                        <div className="blockDetailHeader">
                            <div className="blockDetailBadgeRow">
                                <span
                                    className="blockDetailSubjectTag"
                                    style={{
                                        backgroundColor: `${selectedBlock.blockColor}22`,
                                        color: selectedBlock.blockColor,
                                        borderColor: `${selectedBlock.blockColor}55`
                                    }}
                                >
                                    {selectedBlock.subjectName}
                                </span>
                                <span className="blockDetailActionTag">
                                    {selectedBlock.sessionAction}
                                </span>
                            </div>
                            <button
                                type="button"
                                className="blockDetailCloseButton"
                                onClick={() => setSelectedBlock(null)}
                                aria-label="Close details"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <div className="blockDetailBody">
                            <h3 className="blockDetailTitle">{selectedBlock.mainTitle}</h3>
                            {selectedBlock.subtaskParentTitle !== '' && (
                                <p className="blockDetailParentTask">
                                    <span className="blockDetailParentTaskLabel">Parent Task:</span> {selectedBlock.subtaskParentTitle}
                                </p>
                            )}
                        </div>

                        <div className="blockDetailInfoSection">
                            <div className="blockDetailInfoRow">
                                <Calendar size={14} color="#64748B" />
                                <span>{selectedBlock.dateFormatted}</span>
                            </div>
                            {!selectedBlock.isDeadlineOnly && (
                                <div className="blockDetailInfoRow">
                                    <Clock size={14} color="#64748B" />
                                    <span>{selectedBlock.startFmt} – {selectedBlock.endFmt} ({selectedBlock.durationMinutes} mins)</span>
                                </div>
                            )}
                            <div className="blockDetailInfoRow">
                                <span className="blockDetailInfoLabel">Status:</span>
                                {selectedBlock.is_completed ? (
                                    <span className="blockDetailStatusBadgeCompleted">Completed</span>
                                ) : selectedBlock.urgencyStatus === 'overdue' ? (
                                    <span className="blockDetailStatusBadgeUrgent">Overdue</span>
                                ) : selectedBlock.urgencyStatus === 'due_soon' ? (
                                    <span className="blockDetailStatusBadgeUrgent">Due Soon</span>
                                ) : (
                                    <span className="blockDetailStatusBadgePending">Pending</span>
                                )}
                            </div>
                        </div>

                        <div className="blockDetailActions">
                            <button
                                type="button"
                                className="blockDetailToggleButton"
                                onClick={() => {
                                    if (selectedBlock.isDeadlineOnly) {
                                        handleToggleTask(selectedBlock.task_id);
                                    } else {
                                        handleToggleScheduleBlock(selectedBlock.id);
                                    }
                                    setSelectedBlock((prev) => prev ? { ...prev, is_completed: !prev.is_completed } : null);
                                }}
                            >
                                {selectedBlock.is_completed && <Check size={14} color="#FFFFFF" strokeWidth={3} />}
                                {selectedBlock.is_completed ? 'Mark Incomplete' : 'Mark Complete'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

export default Timetable;
