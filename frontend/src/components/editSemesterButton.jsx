import { API_BASE_URL } from '../lib/api';
import { useState } from 'react';
import { X, Plus, Check } from 'lucide-react';
import { supabase } from '../lib/supabase';
import '../styles/components/editSemesterButton.css';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function EditSemesterButton({ disabled = false }) {
    const [isOpen, setIsOpen] = useState(false);

    const [classTimes, setClassTimes] = useState({
        Mon: [],
        Tue: [],
        Wed: [],
        Thu: [],
        Fri: [],
        Sat: [],
        Sun: []
    });
    const [activeAddingDay, setActiveAddingDay] = useState(null);
    const [startTimeInput, setStartTimeInput] = useState('09:00');
    const [endTimeInput, setEndTimeInput] = useState('11:00');

    const [restDays, setRestDays] = useState([]);
    const [studyHours, setStudyHours] = useState({
        Mon: 0,
        Tue: 0,
        Wed: 0,
        Thu: 0,
        Fri: 0,
        Sat: 0,
        Sun: 0
    });
    const [isActiveSemester, setIsActiveSemester] = useState(false);

    const handleOpen = async () => {
        setIsOpen(true);
        const activeSemesterId = localStorage.getItem('activeSemesterId');
        if (!activeSemesterId) return;

        try {
            const { data: sessionData } = await supabase.auth.getSession();
            const token = sessionData?.session?.access_token || localStorage.getItem('access_token');
            const headers = { 'Content-Type': 'application/json' };
            if (token) headers['Authorization'] = `Bearer ${token}`;

            const [daysRes, classesRes, semestersRes] = await Promise.all([
                fetch(`${API_BASE_URL}/api/days?semester_id=${activeSemesterId}`, { headers }),
                fetch(`${API_BASE_URL}/api/class_sessions?semester_id=${activeSemesterId}`, { headers }),
                fetch(`${API_BASE_URL}/api/semesters`, { headers })
            ]);

            if (semestersRes.ok) {
                const sData = await semestersRes.json();
                const semList = sData.semesters || sData.semester || [];
                const current = semList.find((s) => s.id === activeSemesterId);
                if (current) {
                    setIsActiveSemester(Boolean(current.is_active));
                }
            }

            if (daysRes.ok) {
                const daysData = await daysRes.json();
                const fetchedDays = daysData.days || [];
                if (fetchedDays.length > 0) {
                    const loadedRestDays = [];
                    const loadedStudyHours = { Mon: 0, Tue: 0, Wed: 0, Thu: 0, Fri: 0, Sat: 0, Sun: 0 };
                    fetchedDays.forEach((d) => {
                        const dayName = DAYS[d.weekday - 1];
                        if (dayName) {
                            if (d.is_rest_day) loadedRestDays.push(dayName);
                            loadedStudyHours[dayName] = Number(d.target_study_hours || 0);
                        }
                    });
                    setRestDays(loadedRestDays);
                    setStudyHours(loadedStudyHours);
                }
            }

            if (classesRes.ok) {
                const classesData = await classesRes.json();
                const fetchedClasses = classesData.class_sessions || [];
                if (fetchedClasses.length > 0) {
                    const loadedClasses = { Mon: [], Tue: [], Wed: [], Thu: [], Fri: [], Sat: [], Sun: [] };
                    const formatSingle = (t) => {
                        if (!t) return '';
                        const parts = t.split(':');
                        const h = parseInt(parts[0], 10);
                        const m = parseInt(parts[1] || '0', 10);
                        const period = h >= 12 ? 'pm' : 'am';
                        const h12 = h % 12 === 0 ? 12 : h % 12;
                        return m === 0 ? `${h12}:00 ${period}` : `${h12}:${m.toString().padStart(2, '0')} ${period}`;
                    };
                    fetchedClasses.forEach((c) => {
                        const dayName = DAYS[c.weekday - 1];
                        if (dayName) {
                            const label = `${formatSingle(c.start_time)}-${formatSingle(c.end_time)}`;
                            loadedClasses[dayName].push(label);
                        }
                    });
                    setClassTimes(loadedClasses);
                }
            }
        } catch (err) {
            console.error('Failed to load schedule details for edit semester:', err);
        }
    };

    const handleToggleRestDay = (day) => {
        if (restDays.includes(day)) {
            setRestDays(restDays.filter((d) => d !== day));
        } else {
            setRestDays([...restDays, day]);
        }
    };

    const handleStudyHoursChange = (day, value) => {
        setStudyHours((prev) => ({
            ...prev,
            [day]: Number(value)
        }));
    };

    const handleAddClassTime = (day) => {
        if (!startTimeInput || !endTimeInput) return;

        const [startH, startM] = startTimeInput.split(':').map(Number);
        const [endH, endM] = endTimeInput.split(':').map(Number);
        const startMinutes = startH * 60 + startM;
        const endMinutes = endH * 60 + endM;

        if (endMinutes <= startMinutes) {
            alert('Class end time must be after the start time.');
            return;
        }



        const formatTime = (timeStr) => {
            const [h, m] = timeStr.split(':').map(Number);
            const period = h >= 12 ? 'pm' : 'am';
            const hour12 = h % 12 === 0 ? 12 : h % 12;
            return `${hour12}:${m.toString().padStart(2, '0')} ${period}`;
        };
        const label = `${formatTime(startTimeInput)}-${formatTime(endTimeInput)}`;

        const parseMinutes = (slotStr) => {
            const parts = slotStr.split('-');
            if (parts.length !== 2) return null;
            const parseSingle = (s) => {
                const match = s.trim().match(/^(\d{1,2}):(\d{2})\s*(am|pm)$/i);
                if (!match) return null;
                let h = parseInt(match[1], 10);
                const m = parseInt(match[2], 10);
                const p = match[3].toLowerCase();
                if (p === 'pm' && h !== 12) h += 12;
                if (p === 'am' && h === 12) h = 0;
                return h * 60 + m;
            };
            const sMin = parseSingle(parts[0]);
            const eMin = parseSingle(parts[1]);
            return (sMin !== null && eMin !== null) ? [sMin, eMin] : null;
        };

        const hasOverlap = (classTimes[day] || []).some((existing) => {
            const span = parseMinutes(existing);
            if (!span) return false;
            const [exStart, exEnd] = span;
            return Math.max(startMinutes, exStart) < Math.min(endMinutes, exEnd);
        });

        if (hasOverlap) {
            alert('This class time overlaps with an existing class on ' + day + '.');
            return;
        }

        setClassTimes((prev) => ({
            ...prev,
            [day]: [...prev[day], label]
        }));
        setActiveAddingDay(null);
        setStartTimeInput('09:00');
        setEndTimeInput('11:00');
    };

    const handleRemoveClassTime = (day, index) => {
        setClassTimes((prev) => ({
            ...prev,
            [day]: prev[day].filter((_, i) => i !== index)
        }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setIsOpen(false);

        const { data: sessionData } = await supabase.auth.getSession();
        const token = sessionData?.session?.access_token || localStorage.getItem('access_token');
        const activeSemesterId = localStorage.getItem('activeSemesterId');

        const payload = {
            class_times: classTimes,
            rest_days: restDays,
            study_hours: studyHours,
            is_active: isActiveSemester
        };

        try {
            const response = await fetch(`${API_BASE_URL}/api/edit_semester/${activeSemesterId}`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify(payload)
            });
            if (response.ok) {
                setIsOpen(false);
                window.location.reload();
            } else {
                const errorData = await response.json();
                alert(`Error: ${errorData.detail || 'Failed to update semester'}`);
            }
        } catch (err) {
            console.error('Network error creating semester:', err);
            alert('Could not connect to the server.');
        }
    };

    return (
        <>
            <button
                className="editSemesterTriggerButton"
                type="button"
                disabled={disabled}
                onClick={handleOpen}
            >
                Edit Semester
            </button>

            {isOpen && (
                <div className="editSemesterModalBackdrop" onClick={() => setIsOpen(false)}>
                    <div
                        className="editSemesterCard"
                        onClick={(e) => e.stopPropagation()}
                        role="dialog"
                        aria-modal="true"
                    >
                        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                            <div className="editSemesterHeader">
                                <h2 className="editSemesterTitle">Edit schedule</h2>
                                <div className="editSemesterHeaderActions">
                                    <button
                                        type="button"
                                        className="editSemesterCancelButton"
                                        onClick={() => setIsOpen(false)}
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="submit"
                                        className="editSemesterSaveButton"
                                    >
                                        Save changes
                                    </button>
                                    <button
                                        type="button"
                                        className="editSemesterCloseButton"
                                        onClick={() => setIsOpen(false)}
                                        aria-label="Close"
                                    >
                                        <X size={20} />
                                    </button>
                                </div>
                            </div>

                            <div className="editSemesterSectionCard">
                                <div className="editSemesterSectionHeader">
                                    <h3 className="editSemesterSectionTitle">Class times</h3>
                                    <p className="editSemesterSectionSubtext">
                                        These times are blocked and will never be scheduled over.
                                    </p>
                                </div>
                                <div>
                                    {DAYS.map((day) => (
                                        <div key={day} className="editSemesterDayRow">
                                            <p className="editSemesterDayLabel">{day}</p>
                                            <div className="editSemesterClassChipsList">
                                                {classTimes[day].length === 0 ? (
                                                    <span className="editSemesterEmptyText">No classes</span>
                                                ) : (
                                                    classTimes[day].map((timeLabel, idx) => (
                                                        <span key={idx} className="editSemesterClassChip">
                                                            {timeLabel}
                                                            <button
                                                                type="button"
                                                                className="editSemesterRemoveChipButton"
                                                                onClick={() => handleRemoveClassTime(day, idx)}
                                                            >
                                                                <X size={13} />
                                                            </button>
                                                        </span>
                                                    ))
                                                )}
                                                {activeAddingDay === day && (
                                                    <div className="editSemesterTimeAdderRow">
                                                        <input
                                                            className="editSemesterTimeInput"
                                                            type="time"
                                                            value={startTimeInput}
                                                            onChange={(e) => setStartTimeInput(e.target.value)}
                                                        />
                                                        <span>-</span>
                                                        <input
                                                            className="editSemesterTimeInput"
                                                            type="time"
                                                            value={endTimeInput}
                                                            onChange={(e) => setEndTimeInput(e.target.value)}
                                                        />
                                                        <button
                                                            className="editSemesterConfirmTimeButton"
                                                            type="button"
                                                            onClick={() => handleAddClassTime(day)}
                                                        >
                                                            <Check size={14} />
                                                        </button>
                                                        <button
                                                            className="editSemesterCloseButton"
                                                            type="button"
                                                            onClick={() => setActiveAddingDay(null)}
                                                        >
                                                            <X size={14} />
                                                        </button>
                                                    </div>
                                                )}
                                            </div>
                                            {activeAddingDay !== day && (
                                                <button
                                                    className="editSemesterSmallAddButton"
                                                    type="button"
                                                    onClick={() => {
                                                        setStartTimeInput('09:00');
                                                        setEndTimeInput('11:00');
                                                        setActiveAddingDay(day);
                                                    }}
                                                >
                                                    <Plus size={16} />
                                                </button>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            </div>

                            <div className="editSemesterSectionCard">
                                <div className="editSemesterSectionHeader">
                                    <h3 className="editSemesterSectionTitle">Rest days</h3>
                                    <p className="editSemesterSectionSubtext">
                                        Selected days never receive study tasks.
                                    </p>
                                </div>
                                <div className="editSemesterRestDaysRow">
                                    {DAYS.map((day) => {
                                        const isRest = restDays.includes(day);
                                        return (
                                            <button
                                                key={day}
                                                type="button"
                                                className={isRest ? 'editSemesterDayToggleActive' : 'editSemesterDayToggle'}
                                                onClick={() => handleToggleRestDay(day)}
                                            >
                                                {day}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            <div className="editSemesterSectionCard">
                                <div className="editSemesterSectionHeader">
                                    <h3 className="editSemesterSectionTitle">Study hours per day</h3>
                                    <p className="editSemesterSectionSubtext">
                                        How many hours is realistic for you to study on each day.
                                    </p>
                                </div>
                                <div>
                                    {DAYS.map((day) => {
                                        const isRest = restDays.includes(day);
                                        const val = studyHours[day];
                                        return (
                                            <div key={day} className="editSemesterSliderRow">
                                                <p className="editSemesterDayLabel">{day}</p>
                                                <input
                                                    className="editSemesterSlider"
                                                    type="range"
                                                    min="0"
                                                    max="12"
                                                    step="1"
                                                    value={val}
                                                    disabled={isRest}
                                                    onChange={(e) => handleStudyHoursChange(day, e.target.value)}
                                                />
                                                {isRest ? (
                                                    <p className="editSemesterSliderHoursDisabled">Rest day</p>
                                                ) : val === 0 ? (
                                                    <p className="editSemesterSliderHoursDisabled">Not set</p>
                                                ) : (
                                                    <p className="editSemesterSliderHours">{val} hrs</p>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>

                            <div className="editSemesterSectionCard">
                                <div className="editSemesterActiveRow">
                                    <div className="editSemesterSectionHeader">
                                        <h3 className="editSemesterSectionTitle">Active semester</h3>
                                        <p className="editSemesterSectionSubtext">
                                            Set this semester as your active study period.
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        className={`editSemesterActiveToggle ${isActiveSemester ? 'active' : ''}`}
                                        onClick={() => setIsActiveSemester((prev) => !prev)}
                                        aria-pressed={isActiveSemester}
                                    >
                                        <span className="editSemesterToggleTrack">
                                            <span className="editSemesterToggleThumb" />
                                        </span>
                                        <span className="editSemesterActiveStatusText">
                                            {isActiveSemester ? 'Active' : 'Set active'}
                                        </span>
                                    </button>
                                </div>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </>
    );
}

export default EditSemesterButton;
