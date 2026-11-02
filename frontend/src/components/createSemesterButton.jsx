import { useState } from 'react';
import { GraduationCap, X, Plus, Check } from 'lucide-react';
import { supabase } from '../lib/supabase';
import '../styles/components/createSemesterButton.css';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function CreateSemesterButton() {
    const [isOpen, setIsOpen] = useState(false);
    const [semesterName, setSemesterName] = useState('');
    const [subjects, setSubjects] = useState([]);
    const [subjectInput, setSubjectInput] = useState('');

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

    const handleAddSubject = (e) => {
        e.preventDefault();
        const trimmed = subjectInput.trim();
        if (trimmed && !subjects.includes(trimmed)) {
            setSubjects([...subjects, trimmed]);
            setSubjectInput('');
        }
    };

    const handleRemoveSubject = (subToRemove) => {
        setSubjects(subjects.filter((s) => s !== subToRemove));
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
        const formatTime = (timeStr) => {
            const [h, m] = timeStr.split(':').map(Number);
            const period = h >= 12 ? 'pm' : 'am';
            const hour12 = h % 12 === 0 ? 12 : h % 12;
            return `${hour12}:${m.toString().padStart(2, '0')} ${period}`;
        };
        const label = `${formatTime(startTimeInput)}-${formatTime(endTimeInput)}`;
        setClassTimes((prev) => ({
            ...prev,
            [day]: [...prev[day], label]
        }));
        setActiveAddingDay(null);
    };

    const handleRemoveClassTime = (day, index) => {
        setClassTimes((prev) => ({
            ...prev,
            [day]: prev[day].filter((_, i) => i !== index)
        }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        const { data: sessionData } = await supabase.auth.getSession();
        const token = sessionData?.session?.access_token || localStorage.getItem('access_token');
        const payload = {
            label: semesterName,
            is_active: true,
            subjects: subjects,
            rest_days: restDays,
            study_hours: studyHours,
            class_times: classTimes
        };

        try {
            const response = await fetch('http://127.0.0.1:8000/api/create_semester', {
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

    return (
        <>
            <button
                className="createSemesterTriggerButton"
                type="button"
                onClick={() => setIsOpen(true)}
            >
                Create Semester
            </button>

            {isOpen && (
                <div className="createSemesterModalBackdrop" onClick={() => setIsOpen(false)}>
                    <div
                        className="createSemesterCard"
                        onClick={(e) => e.stopPropagation()}
                        role="dialog"
                        aria-modal="true"
                    >
                        <div className="createSemesterCloseRow">
                            <button
                                className="createSemesterCloseButton"
                                type="button"
                                onClick={() => setIsOpen(false)}
                                aria-label="Close"
                            >
                                <X size={20} />
                            </button>
                        </div>

                        <div className="createSemesterHeader">
                            <div className="createSemesterIconTile">
                                <GraduationCap size={28} />
                            </div>
                            <h2 className="createSemesterTitle">Create Semester</h2>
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
                                />
                            </div>

                            <div className="createSemesterSectionCard">
                                <div className="createSemesterSectionHeader">
                                    <h3 className="createSemesterSectionTitle">Subjects</h3>
                                    <p className="createSemesterSectionSubtext">
                                        Add the subjects you're studying this semester.
                                    </p>
                                </div>
                                <div className="createSemesterPillsList">
                                    {subjects.length === 0 ? (
                                        <p className="createSemesterEmptyText">No subjects added yet.</p>
                                    ) : (
                                        subjects.map((sub) => (
                                            <span key={sub} className="createSemesterSubjectPill">
                                                {sub}
                                                <button
                                                    type="button"
                                                    className="createSemesterRemovePillButton"
                                                    onClick={() => handleRemoveSubject(sub)}
                                                >
                                                    <X size={14} />
                                                </button>
                                            </span>
                                        ))
                                    )}
                                </div>
                                <div className="createSemesterInputRow">
                                    <input
                                        className="createSemesterInput"
                                        type="text"
                                        placeholder="Add a subject"
                                        value={subjectInput}
                                        onChange={(e) => setSubjectInput(e.target.value)}
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter') {
                                                handleAddSubject(e);
                                            }
                                        }}
                                    />
                                    <button
                                        className="createSemesterAddButton"
                                        type="button"
                                        onClick={handleAddSubject}
                                    >
                                        Add
                                    </button>
                                </div>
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
                                                    onClick={() => setActiveAddingDay(day)}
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

                            <button className="createSemesterSubmitButton" type="submit">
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
