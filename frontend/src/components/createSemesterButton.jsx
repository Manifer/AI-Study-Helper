import { API_BASE_URL } from '../lib/api';
import { useState } from 'react';
import { GraduationCap, X, Plus, Check } from 'lucide-react';
import { supabase } from '../lib/supabase';
import LogoutButton from './logoutButton';
import '../styles/components/createSemesterButton.css';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function CreateSemesterButton({ isOnboarding = false, forceOpen = false }) {
    const [isOpen, setIsOpen] = useState(false);
    const [semesterName, setSemesterName] = useState('');
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');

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

        if (!semesterName.trim()) {
            alert('Please enter a semester name.');
            return;
        }
        if (!startDate) {
            alert('Please select a start date.');
            return;
        }
        if (!endDate) {
            alert('Please select a finish date.');
            return;
        }
        if (endDate <= startDate) {
            alert('Finish date must be after start date.');
            return;
        }

        const { data: sessionData } = await supabase.auth.getSession();
        const token = sessionData?.session?.access_token || localStorage.getItem('access_token');
        const payload = {
            label: semesterName,
            start_date: startDate,
            end_date: endDate,
            is_active: true,
            rest_days: restDays,
            study_hours: studyHours,
            class_times: classTimes
        };

        try {
            const response = await fetch(`${API_BASE_URL}/api/create_semester`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify(payload)
            });

            if (response.ok) {
                const data = await response.json();
                
                localStorage.setItem('activeSemesterId', data.semester.id);
                setIsOpen(false);
                window.location.reload();
            } else {
                const errorData = await response.json();
                alert(`Error: ${errorData.detail || 'Failed to create semester'}`);
            }
        } catch (err) {
            console.error('Network error creating semester:', err);
            alert('Could not connect to the server.');
        }
    };

    const modalOpen = forceOpen || isOpen;

    const shiftIsoDate = (dateStr, days) => {
        if (!dateStr) return undefined;
        const parts = dateStr.split('-');
        if (parts.length !== 3) return undefined;
        const year = Number(parts[0]);
        const month = Number(parts[1]);
        const day = Number(parts[2]);
        if (!year || !month || !day || year < 1000) return undefined;
        const utcDate = new Date(Date.UTC(year, month - 1, day + days));
        return utcDate.toISOString().split('T')[0];
    };

    const minEndDate = shiftIsoDate(startDate, 1);
    const maxStartDate = shiftIsoDate(endDate, -1);
    const isDateOrderInvalid = Boolean(startDate && endDate && endDate <= startDate);

    return (
        <>
            {!isOnboarding && (
                <button
                    className="createSemesterTriggerButton"
                    type="button"
                    onClick={() => setIsOpen(true)}
                >
                    Create Semester
                </button>
            )}

            {modalOpen && (
                <div
                    className="createSemesterModalBackdrop"
                    onClick={isOnboarding ? undefined : () => setIsOpen(false)}
                >
                    <div
                        className="createSemesterCard"
                        onClick={(e) => e.stopPropagation()}
                        role="dialog"
                        aria-modal="true"
                    >
                        <div className="createSemesterCloseRow">
                            {isOnboarding ? (
                                <LogoutButton />
                            ) : (
                                <button
                                    className="createSemesterCloseButton"
                                    type="button"
                                    onClick={() => setIsOpen(false)}
                                    aria-label="Close"
                                >
                                    <X size={20} />
                                </button>
                            )}
                        </div>

                        <div className="createSemesterHeader">
                            <div className="createSemesterIconTile">
                                <GraduationCap size={28} />
                            </div>
                            <h2 className="createSemesterTitle">Create Semester</h2>
                            {isOnboarding && (
                                <p className="createSemesterSubtitle">
                                    Welcome! Set up your first semester to get started.
                                </p>
                            )}
                        </div>

                        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                            <div className="createSemesterSectionCard">
                                <div className="createSemesterSectionHeader">
                                    <h3 className="createSemesterSectionTitle">Semester Name</h3>
                                    <p className="createSemesterSectionSubtext">
                                        Give your semester an identifiable label.
                                    </p>
                                </div>
                                <input
                                    className="createSemesterInput"
                                    type="text"
                                    placeholder="e.g. Year 3 Semester 1"
                                    value={semesterName}
                                    onChange={(e) => setSemesterName(e.target.value)}
                                    required
                                />
                            </div>

                            <div className="createSemesterSectionCard">
                                <div className="createSemesterSectionHeader">
                                    <h3 className="createSemesterSectionTitle">Semester Dates</h3>
                                    <p className="createSemesterSectionSubtext">
                                        Specify the start and finish dates for the semester.
                                    </p>
                                </div>
                                <div className="createSemesterDatesRow">
                                    <div className="createSemesterDateField">
                                        <label className="createSemesterDateLabel">Start Date</label>
                                        <input
                                            className="createSemesterDateInput"
                                            type="date"
                                            required
                                            max={maxStartDate}
                                            value={startDate}
                                            onChange={(e) => setStartDate(e.target.value)}
                                        />
                                    </div>
                                    <div className="createSemesterDateField">
                                        <label className="createSemesterDateLabel">Finish Date</label>
                                        <input
                                            className="createSemesterDateInput"
                                            type="date"
                                            required
                                            min={minEndDate}
                                            value={endDate}
                                            onChange={(e) => setEndDate(e.target.value)}
                                        />
                                    </div>
                                </div>
                                {isDateOrderInvalid && (
                                    <p className="createSemesterDateError">
                                        Finish date must be after start date.
                                    </p>
                                )}
                            </div>

                            <div className="createSemesterSectionCard">
                                <div className="createSemesterSectionHeader">
                                    <h3 className="createSemesterSectionTitle">Class times</h3>
                                    <p className="createSemesterSectionSubtext">
                                        These times are blocked and will never be scheduled over.
                                    </p>
                                </div>
                                <div>
                                    {DAYS.map((day) => (
                                        <div key={day} className="createSemesterDayRow">
                                            <p className="createSemesterDayLabel">{day}</p>
                                            <div className="createSemesterClassChipsList">
                                                {classTimes[day].length === 0 ? (
                                                    <span className="createSemesterEmptyText">No classes added</span>
                                                ) : (
                                                    classTimes[day].map((timeLabel, idx) => (
                                                        <span key={idx} className="createSemesterClassChip">
                                                            {timeLabel}
                                                            <button
                                                                type="button"
                                                                className="createSemesterRemovePillButton"
                                                                onClick={() => handleRemoveClassTime(day, idx)}
                                                            >
                                                                <X size={13} />
                                                            </button>
                                                        </span>
                                                    ))
                                                )}
                                                {activeAddingDay === day && (
                                                    <div className="createSemesterTimeAdderRow">
                                                        <input
                                                            className="createSemesterTimeInput"
                                                            type="time"
                                                            value={startTimeInput}
                                                            onChange={(e) => setStartTimeInput(e.target.value)}
                                                        />
                                                        <span>-</span>
                                                        <input
                                                            className="createSemesterTimeInput"
                                                            type="time"
                                                            value={endTimeInput}
                                                            onChange={(e) => setEndTimeInput(e.target.value)}
                                                        />
                                                        <button
                                                            className="createSemesterConfirmTimeButton"
                                                            type="button"
                                                            onClick={() => handleAddClassTime(day)}
                                                        >
                                                            <Check size={14} />
                                                        </button>
                                                        <button
                                                            className="createSemesterCloseButton"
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
                                                    className="createSemesterSmallAddButton"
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

                            <div className="createSemesterSectionCard">
                                <div className="createSemesterSectionHeader">
                                    <h3 className="createSemesterSectionTitle">Rest days</h3>
                                    <p className="createSemesterSectionSubtext">
                                        Selected days never receive study tasks.
                                    </p>
                                </div>
                                <div className="createSemesterRestDaysRow">
                                    {DAYS.map((day) => {
                                        const isRest = restDays.includes(day);
                                        return (
                                            <button
                                                key={day}
                                                type="button"
                                                className={isRest ? 'createSemesterDayToggleActive' : 'createSemesterDayToggle'}
                                                onClick={() => handleToggleRestDay(day)}
                                            >
                                                {day}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            <div className="createSemesterSectionCard">
                                <div className="createSemesterSectionHeader">
                                    <h3 className="createSemesterSectionTitle">Study hours per day</h3>
                                    <p className="createSemesterSectionSubtext">
                                        How many hours is realistic for you to study on each day.
                                    </p>
                                </div>
                                <div>
                                    {DAYS.map((day) => {
                                        const isRest = restDays.includes(day);
                                        const val = studyHours[day];
                                        return (
                                            <div key={day} className="createSemesterSliderRow">
                                                <p className="createSemesterDayLabel">{day}</p>
                                                <input
                                                    className="createSemesterSlider"
                                                    type="range"
                                                    min="0"
                                                    max="12"
                                                    step="1"
                                                    value={val}
                                                    disabled={isRest}
                                                    onChange={(e) => handleStudyHoursChange(day, e.target.value)}
                                                />
                                                {isRest ? (
                                                    <p className="createSemesterSliderHoursDisabled">Rest day</p>
                                                ) : val === 0 ? (
                                                    <p className="createSemesterSliderHoursDisabled">Not set</p>
                                                ) : (
                                                    <p className="createSemesterSliderHours">{val} hrs</p>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>

                            <button className="createSemesterSubmitButton" type="submit" disabled={isDateOrderInvalid}>
                                Create semester
                            </button>
                        </form>
                    </div>
                </div>
            )}
        </>
    );
}

export default CreateSemesterButton;
