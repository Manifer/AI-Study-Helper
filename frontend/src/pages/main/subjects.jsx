import { API_BASE_URL } from '../../lib/api';
import { useState, useEffect, useRef } from 'react';
import { BookOpen, Upload, File, CircleHelp, ChevronDown } from 'lucide-react';
import SummaryPopup from '../../components/summaryPopup.jsx'
import QuizInfoPopup from '../../components/quizInfoPopup.jsx'
import QuizPopup from '../../components/quizPopup.jsx'
import ManageSubjectsPopup from '../../components/manageSubjectsPopup.jsx';
import AddSubjectPopup from '../../components/addSubjectPopup.jsx';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { formatDate } from '../../utils/formatDate';
import '../../styles/pages/main/subjects.css'

function calculateAverageQuizScore(scores) {
    if (!scores || scores.length === 0) return 0;
    const total = scores.reduce((sum, item) => {
        const val = typeof item === 'number' 
            ? item 
            : (item.score ?? (item.correct_answers / item.total_questions) * 100);
        return sum + val;
    }, 0);
    const avg = total / scores.length;
    return Math.min(100, Math.max(0, Math.round(avg)));
}

function formatLastStudied(timestamp) {
    if (!timestamp) {
        return 'Not studied yet';
    }
    const studiedDate = new Date(timestamp);
    if (Number.isNaN(studiedDate.getTime())) {
        return 'Not studied yet';
    }
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const studiedDay = new Date(studiedDate);
    studiedDay.setHours(0, 0, 0, 0);
    const diffDays = Math.round((today.getTime() - studiedDay.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays <= 0) {
        return 'Last studied today';
    }
    if (diffDays === 1) {
        return 'Last studied yesterday';
    }
    return `Last studied ${diffDays} days ago`;
}

function Subjects() {

    const navigate = useNavigate();

    const getAuthToken = async () => {
        try {
            const { data } = await supabase.auth.getSession();
            if (data?.session?.access_token) {
                localStorage.setItem('access_token', data.session.access_token);
                return data.session.access_token;
            }
        } catch (error) {
            console.error('Failed to get session:', error);
        }
        return localStorage.getItem('access_token');
    };

    const [subject, setSubject] = useState(null);
    const [subjects, setSubjects] = useState([]);
    const [cache, setCache] = useState({});
    const [loading, setLoading] = useState(false);

    const [summaryPopupStatus, setSummaryPopupStatus] = useState(false);
    const [selectedSummary, setSelectedSummary] = useState(null);

    const [quizInfoPopupStatus, setQuizInfoPopupStatus] = useState(false);
    const [selectedQuiz, setSelectedQuiz] = useState(null);
    const [selectedQuizAttempt, setSelectedQuizAttempt] = useState(null);
    const [selectedQuizSummary, setSelectedQuizSummary] = useState(null);

    const [activeTab, setActiveTab] = useState("summaries");

    const [filterValue, setFilterValue] = useState("Newest");
    const currentMasteryScore = cache[subject?.id]?.masteryScore ?? 0;
    const currentLastStudied = cache[subject?.id]?.lastStudiedAt ?? null;

    const rawSummaries = cache[subject?.id]?.summaries || [];
    const rawQuizzes = cache[subject?.id]?.quizzes || [];
    const quizAttempts = cache[subject?.id]?.quizAttempts || [];
    const quizQuestions = cache[subject?.id]?.quizQuestions || [];

    const summaries = filterValue === "Oldest" ? [...rawSummaries].reverse() : rawSummaries;
    const quizzes = filterValue === "Oldest" ? [...rawQuizzes].reverse() : rawQuizzes;

    const [quizActive, setQuizActive] = useState(false);
    const [reviewAttempt, setReviewAttempt] = useState(null);
    const [manageSubjectsPopupStatus, setManageSubjectsPopupStatus] = useState(false);
    const [addSubjectPopupStatus, setAddSubjectPopupStatus] = useState(false);
    const getMaxVisiblePills = () => {
        if (window.innerWidth < 1050) return 2;
        if (window.innerWidth < 1360) return 3;
        return 4;
    };

    const [isUploading, setIsUploading] = useState(false);
    const fileInputReference = useRef(null);
    const [maxVisiblePills, setMaxVisiblePills] = useState(getMaxVisiblePills);
    const [moreDropdownOpen, setMoreDropdownOpen] = useState(false);
    const moreDropdownRef = useRef(null);

    const [isGeneratingQuiz, setIsGeneratingQuiz] = useState(false);

    const sortedSubjects = [...subjects].filter(Boolean).sort((firstSubject, secondSubject) => {
        const isFirstActive = firstSubject?.is_active_in_schedule !== false;
        const isSecondActive = secondSubject?.is_active_in_schedule !== false;
        if (isFirstActive === isSecondActive) {
            return 0;
        }
        if (isFirstActive) {
            return -1;
        }
        return 1;
    });

    let visibleSubjects = sortedSubjects;
    let overflowSubjects = [];

    if (sortedSubjects.length > maxVisiblePills) {
        const selectedIdx = subject
            ? sortedSubjects.findIndex((item) => item.id === subject.id)
            : -1;
        if (selectedIdx >= maxVisiblePills) {
            const selectedItem = sortedSubjects[selectedIdx];
            visibleSubjects = [...sortedSubjects.slice(0, maxVisiblePills - 1), selectedItem];
            const visibleIds = new Set(visibleSubjects.map((item) => item.id));
            overflowSubjects = sortedSubjects.filter((item) => !visibleIds.has(item.id));
        } else {
            visibleSubjects = sortedSubjects.slice(0, maxVisiblePills);
            overflowSubjects = sortedSubjects.slice(maxVisiblePills);
        }
    }

    useEffect(() => {
        const handleResize = () => {
            setMaxVisiblePills(getMaxVisiblePills());
        };
        const handleClickOutside = (event) => {
            if (moreDropdownRef.current && !moreDropdownRef.current.contains(event.target)) {
                setMoreDropdownOpen(false);
            }
        };
        window.addEventListener('resize', handleResize);
        document.addEventListener('mousedown', handleClickOutside);
        return () => {
            window.removeEventListener('resize', handleResize);
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, []);
    const handleAddNewSubject = (newSubject) => {
        setSubjects((previousSubjects) => [...previousSubjects, newSubject]);
        setCache((previousCache) => ({
            ...previousCache,
            [newSubject.id]: {
                summaries: [],
                quizzes: [],
                quizAttempts: [],
                quizQuestions: [],
                masteryScore: 0,
                lastStudiedAt: null
            }
        }));
        if (!subject) {
            setSubject(newSubject);
        }
    };

    const handleFileUpload = async (event) => {
        const file = event.target.files[0];
        if (!file || !subject?.id) {
            return;
        }

        setIsUploading(true);

        try {
            const formData = new FormData();
            formData.append('file', file);
            formData.append('subject_id', subject.id);

            const token = await getAuthToken();
            if (!token) {
                navigate('/login');
                return;
            }

            const response = await fetch(`${API_BASE_URL}/api/documents/summarize`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`
                },
                body: formData
            });

            let data = null;
            try {
                data = await response.json();
            } catch (parseErr) {
                data = null;
            }

            if (!response.ok) {
                if (response.status === 401) {
                    navigate('/login');
                    return;
                }
                const errorDetail = data && data.detail ? data.detail : `Server responded with status ${response.status}`;
                throw new Error(errorDetail);
            }

            if (!data || !data.summary || !data.quiz) {
                throw new Error('Unexpected response from server while summarizing document.');
            }

            setCache((previousCache) => {
                const currentSubjectData = previousCache[subject.id] || {
                    summaries: [],
                    quizzes: [],
                    quizAttempts: [],
                    quizQuestions: [],
                    masteryScore: 0,
                    lastStudiedAt: null
                };

                return {
                    ...previousCache,
                    [subject.id]: {
                        ...currentSubjectData,
                        summaries: [data.summary, ...currentSubjectData.summaries],
                        quizzes: [data.quiz, ...currentSubjectData.quizzes],
                        quizQuestions: [...currentSubjectData.quizQuestions, ...(data.quiz_questions || [])]
                    }
                };
            });

        } catch (error) {
            console.error('Failed to summarize document:', error);
            alert(error.message || 'Failed to summarize document. Please try again.');
        } finally {
            setIsUploading(false);
            if (event.target) {
                event.target.value = '';
            }
        }
    };

    const handleSaveSubjectStatuses = (updatedList) => {
        const updatedSubjects = subjects.map((currentSubject) => {
            const matchingSubject = updatedList.find((item) => item.id === currentSubject.id);
            if (matchingSubject) {
                return {
                    ...currentSubject,
                    is_active_in_schedule: matchingSubject.is_active_in_schedule
                };
            }
            return currentSubject;
        });

        setSubjects(updatedSubjects);

        if (subject) {
            const matchingCurrentSubject = updatedList.find((item) => item.id === subject.id);
            if (matchingCurrentSubject) {
                setSubject({
                    ...subject,
                    is_active_in_schedule: matchingCurrentSubject.is_active_in_schedule
                });
            }
        }
    };

    const startQuiz = () => {
        setReviewAttempt(null);
        setQuizInfoPopupStatus(false);
        setQuizActive(true);
    };

    const handleReviewAttempt = (attempt) => {
        setReviewAttempt(attempt);
        setQuizInfoPopupStatus(false);
        setQuizActive(true);
    };

    const filterDate = () => {
        setFilterValue(prev => (prev === "Newest" ? "Oldest" : "Newest"));
    };

    useEffect(() => {
        async function loadData(semesterId) {
            if (!semesterId) {
                setLoading(false);
                return;
            }
            setLoading(true);
            try {
                const token = await getAuthToken();
                if (!token) {
                    navigate('/login');
                    return;
                }

                const response = await fetch(`${API_BASE_URL}/api/load_subjects?semester_id=${semesterId}`, {
                    method: "GET",
                    headers: { 
                        "Content-Type": "application/json",
                        "Authorization": `Bearer ${token}`
                    }
                });

                if (!response.ok) {
                    if (response.status === 401) {
                        navigate('/login');
                    }
                    return;
                }

                const data = await response.json();
                const subjectsList = data.subjects || [];
                const allSummaries = data.summaries || [];
                const allQuizzes = data.quizzes || [];
                const allAttempts = data.quiz_attempts || [];
                const allQuestions = data.quiz_questions || [];
                const allMasteries = data.subject_mastery || [];

                setSubjects(subjectsList);

                if (subjectsList.length === 0) {
                    setSubject(null);
                    setCache({});
                    return;
                }
                setSubject(subjectsList[0]);

                const initialCache = {};
                for (let i = 0; i < subjectsList.length; i = i + 1) {
                    const currentSubject = subjectsList[i];
                    const currentSubjectSummaries = [];
                    for (let j = 0; j < allSummaries.length; j = j + 1) {
                        if (allSummaries[j].subject_id === currentSubject.id) {
                            currentSubjectSummaries.push(allSummaries[j]);
                        }
                    }

                    const currentSubjectQuizzes = [];
                    const currentSubjectQuizIds = new Set();
                    for (let j = 0; j < allQuizzes.length; j = j + 1) {
                        if (allQuizzes[j].subject_id === currentSubject.id) {
                            currentSubjectQuizzes.push(allQuizzes[j]);
                            currentSubjectQuizIds.add(allQuizzes[j].id);
                        }
                    }

                    const currentSubjectAttempts = [];
                    for (let j = 0; j < allAttempts.length; j = j + 1) {
                        if (currentSubjectQuizIds.has(allAttempts[j].quiz_id)) {
                            currentSubjectAttempts.push(allAttempts[j]);
                        }
                    }

                    const currentSubjectQuestions = [];
                    for (let j = 0; j < allQuestions.length; j = j + 1) {
                        if (currentSubjectQuizIds.has(allQuestions[j].quiz_id)) {
                            currentSubjectQuestions.push(allQuestions[j]);
                        }
                    }

                    let initialMasteryScore = 0;
                    let masteryLastUpdated = null;
                    for (let j = 0; j < allMasteries.length; j = j + 1) {
                        if (allMasteries[j].subject_id === currentSubject.id) {
                            initialMasteryScore = Math.round(allMasteries[j].mastery_score);
                            masteryLastUpdated = allMasteries[j].last_updated || null;
                            break;
                        }
                    }

                    initialCache[currentSubject.id] = {
                        summaries: currentSubjectSummaries,
                        quizzes: currentSubjectQuizzes,
                        quizAttempts: currentSubjectAttempts,
                        quizQuestions: currentSubjectQuestions,
                        masteryScore: initialMasteryScore,
                        lastStudiedAt: currentSubject.last_studied_at || masteryLastUpdated
                    };
                }

                setCache(initialCache);
            } catch (error) {
                console.error("Failed to load subject data:", error);
            } finally {
                setLoading(false);
            }
        }

        const activeSemesterId = localStorage.getItem('activeSemesterId');
        if (activeSemesterId) {
            loadData(activeSemesterId);
        } else {
            setLoading(false);
        }

        const handleSemesterChange = () => {
            const currentSemesterId = localStorage.getItem('activeSemesterId');
            if (currentSemesterId) {
                loadData(currentSemesterId);
            } else {
                setSubjects([]);
                setSubject(null);
                setCache({});
                setLoading(false);
            }
        };

        window.addEventListener('activeSemesterChanged', handleSemesterChange);
        return () => {
            window.removeEventListener('activeSemesterChanged', handleSemesterChange);
        };
    }, []);

    const [isSubmittingQuiz, setIsSubmittingQuiz] = useState(false);

    const handleQuizSubmit = async (attemptPayload) => {
        setIsSubmittingQuiz(true);
        try {
            const token = await getAuthToken();
            if (!token) {
                navigate('/login');
                return;
            }

            const response = await fetch(`${API_BASE_URL}/api/quiz_attempts`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify(attemptPayload)
            });

            const data = await response.json();

            if (!response.ok) {
                if (response.status === 401) {
                    navigate('/login');
                    return;
                }
                throw new Error(data.detail || 'Failed to submit quiz attempt');
            }

            const newAttempt = data.attempt;
            const newMastery = data.mastery;
            const updatedScore = newMastery ? newMastery.mastery_score : 0;

            setCache((previousCache) => {
                const currentSubjectData = previousCache[subject.id];
                return {
                    ...previousCache,
                    [subject.id]: {
                        ...currentSubjectData,
                        quizAttempts: [newAttempt, ...currentSubjectData.quizAttempts],
                        masteryScore: updatedScore,
                        lastStudiedAt: newAttempt && newAttempt.completed_at ? newAttempt.completed_at : new Date().toISOString()
                    }
                };
            });

            setSelectedQuizAttempt((previousAttempts) => [newAttempt, ...(previousAttempts || [])]);
            setQuizActive(false);
            setQuizInfoPopupStatus(true);

        } catch (error) {
            console.error('Failed to submit quiz attempt:', error);
        } finally {
            setIsSubmittingQuiz(false);
        }
    };

    const handleGenerateQuiz = async () => {
        if (!selectedSummary) {
            return;
        }

        setIsGeneratingQuiz(true);
        try {
            const relatedQuizIds = new Set();
            for (let index = 0; index < quizzes.length; index += 1) {
                const quizItem = quizzes[index];
                if (quizItem.summary_id === selectedSummary.id) {
                    relatedQuizIds.add(quizItem.id);
                }
            }

            const previousQuestions = [];
            for (let index = 0; index < quizQuestions.length; index += 1) {
                const questionItem = quizQuestions[index];
                if (relatedQuizIds.has(questionItem.quiz_id)) {
                    previousQuestions.push(questionItem);
                }
            }

            const token = await getAuthToken();
            if (!token) {
                navigate('/login');
                return;
            }

            const payload = {
                summary_id: selectedSummary.id,
                extracted_text: selectedSummary.extracted_text,
                previous_questions: previousQuestions
            };

            const response = await fetch(`${API_BASE_URL}/api/generate_quiz`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify(payload)
            });

            const data = await response.json();

            if (!response.ok) {
                if (response.status === 401) {
                    navigate('/login');
                    return;
                }
                throw new Error(data.detail || 'Failed to generate quiz');
            }

            if (!data.quiz) {
                throw new Error('No quiz returned from server');
            }

            setCache((previousCache) => {
                const currentSubjectData = previousCache[subject.id];
                return {
                    ...previousCache,
                    [subject.id]: {
                        ...currentSubjectData,
                        quizzes: [data.quiz, ...currentSubjectData.quizzes],
                        quizQuestions: [...currentSubjectData.quizQuestions, ...data.quiz_questions]
                    }
                };
            });

            setSummaryPopupStatus(false);
            setSelectedQuiz(data.quiz);
            setSelectedQuizAttempt([]);
            setSelectedQuizSummary(selectedSummary);
            setActiveTab("quizzes");
            setQuizInfoPopupStatus(true);

        } catch (error) {
            console.error('Failed to generate quiz:', error);
        } finally {
            setIsGeneratingQuiz(false);
        }
    };

    return(
        <div className='pageDisplay'>
            {summaryPopupStatus && selectedSummary && (
                <div>
                    <SummaryPopup
                        id={selectedSummary.id}
                        title={selectedSummary.title}
                        subject={subject?.name}
                        date={formatDate(selectedSummary.created_at)} 
                        overview={selectedSummary.overview}
                        glossary={selectedSummary.glossary}
                        keyConcepts={selectedSummary.key_concepts}
                        extractedText={selectedSummary.extracted_text}
                        onClose={() => setSummaryPopupStatus(false)}
                        isGeneratingQuiz={isGeneratingQuiz}
                        handleGenerateQuiz={handleGenerateQuiz}
                    />
                </div>
            )}
            {quizInfoPopupStatus && selectedQuiz && (
                <div>
                    <QuizInfoPopup
                        title={selectedQuiz.title}
                        subject={subject?.name}
                        attempts={selectedQuizAttempt}
                        questionsCount={quizQuestions.filter(q => q && q.quiz_id === selectedQuiz.id).length}
                        date={formatDate(selectedQuiz.created_at)}
                        summary={selectedQuizSummary?.title}
                        onClose={() => {
                            setQuizInfoPopupStatus(false);
                            setReviewAttempt(null);
                        }}
                        startQuiz={startQuiz}
                        onReviewAttempt={handleReviewAttempt}
                    />
                </div>
            )}
            {quizActive && selectedQuiz && (
                <div>
                    <QuizPopup
                        key={reviewAttempt ? `review-${reviewAttempt.id}` : `quiz-${selectedQuiz.id}`}
                        title={selectedQuiz.title}
                        subject={subject?.name}
                        subjectId={subject?.id}
                        quiz={quizQuestions.filter(q => q && q.quiz_id === selectedQuiz.id)}
                        onClose={() => {
                            setQuizActive(false);
                            setReviewAttempt(null);
                            setQuizInfoPopupStatus(true);
                        }}
                        onSubmit={handleQuizSubmit}
                        isSubmitting={isSubmittingQuiz}
                        reviewAnswers={reviewAttempt ? reviewAttempt.answers : null}
                    />
                </div>
            )}
            <p className='subjectPageTitle'>Subjects</p>
            {loading ? (
                <div className="loadingContainer">
                    <div className="loadingSpinner" />
                    <p className="loadingText">Loading subjects...</p>
                </div>
            ) : (
                <>
            <div className='subjectPillsRow'>
                <div className='subjectPillsContainer'>
                    {visibleSubjects.length > 0 && (
                        <div className='subjectPillsScrollBox'>
                            {visibleSubjects.map((subjectItem) => {
                                const isSelected = subject?.id === subjectItem.id;
                                const isInactive = subjectItem.is_active_in_schedule === false;

                                let pillClass = 'subjectPill';
                                if (isSelected) {
                                    pillClass = 'subPillActive';
                                } else if (isInactive) {
                                    pillClass = 'subjectPillInactive';
                                }

                                return (
                                    <button
                                        className={pillClass}
                                        key={subjectItem.id} 
                                        onClick={() => setSubject(subjectItem)}
                                        title={isInactive ? `${subjectItem.name} (Not in active timetable schedule)` : subjectItem.name}
                                    >
                                        <span className='subjectPillName'>{subjectItem.name}</span>
                                        {isInactive && (
                                            <span className='pillOffBadge'>(Off)</span>
                                        )}
                                    </button>
                                );
                            })}
                        </div>
                    )}
                    {overflowSubjects.length > 0 && (
                        <div className='moreSubjectsWrapper' ref={moreDropdownRef}>
                            <button
                                type='button'
                                className='moreSubjectsButton'
                                onClick={() => setMoreDropdownOpen((prev) => !prev)}
                            >
                                <span>+{overflowSubjects.length} more</span>
                                <ChevronDown
                                    size={16}
                                    className={moreDropdownOpen ? 'moreSubjectsChevronOpen' : 'moreSubjectsChevron'}
                                />
                            </button>
                            {moreDropdownOpen && (
                                <div className='moreSubjectsMenu'>
                                    {overflowSubjects.map((subjectItem) => {
                                        const isInactive = subjectItem.is_active_in_schedule === false;
                                        return (
                                            <button
                                                type='button'
                                                key={subjectItem.id}
                                                className='moreSubjectsOption'
                                                onClick={() => {
                                                    setSubject(subjectItem);
                                                    setMoreDropdownOpen(false);
                                                }}
                                            >
                                                <span className='moreSubjectsOptionName'>{subjectItem.name}</span>
                                                {isInactive && (
                                                    <span className='pillOffBadge'>(Off)</span>
                                                )}
                                            </button>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    )}
                    <button
                        type='button'
                        className='addSubject'
                        onClick={() => setAddSubjectPopupStatus(true)}
                    >
                        + Add Subject
                    </button>
                </div>
                <button
                    type="button"
                    className="manageSubjectsButton"
                    disabled={subjects.length === 0}
                    onClick={() => setManageSubjectsPopupStatus(true)}
                >
                    Manage Subjects
                </button>
            </div>
            <div className='subjectBanner'>
                <div className='bannerLeft'>
                    <div className='bannerIconTile'>
                        <BookOpen size={26} color="#FFFFFF" strokeWidth={2} />
                    </div>
                    <div className='iconSummaryQuizInfo'>
                        <h2 className='bannerSubjectName'>{subject ? subject.name : 'No Subjects Yet'}</h2>
                        <p className='bannerSubtitle'>
                            {subject 
                                ? `${summaries.length} summaries · ${quizzes.length} quizzes · ${formatLastStudied(currentLastStudied)}`
                                : 'Add a subject to get started'}
                        </p>
                    </div>
                </div>
                <div className='bannerRight'>
                    <div className='averageQuizScoreSeparator'>
                        <p className='averageQuizScore'>Subject Mastery</p>
                        <p className='averageQuizScore'>{currentMasteryScore}%</p>
                    </div>
                    <div className='progressBarTrack'>
                        <div 
                            className='progressBarFill' 
                            style={{ width: `${currentMasteryScore}%` }}
                        />
                    </div>
                </div>
            </div>
            <div className='filterSeachContainer'>
                <div className='tabContainer'>
                    <button className={activeTab === "summaries" ? 'tabActive': 'tabInactive'} onClick={() => setActiveTab("summaries")}>
                        Summaries
                    </button>
                    <button className={activeTab === "quizzes" ? 'tabActive': 'tabInactive'} onClick={() => setActiveTab("quizzes")}>
                        Quizzes
                    </button>
                </div>
                <div className='searchFilterBox'>
                    <button className='filterButton' onClick={() => filterDate()}>
                        Filter: {filterValue}
                    </button>
                </div>
            </div>
            <div>
                {subjects.length === 0 ? (
                    <div className='emptySubjectsState'>
                        <BookOpen size={32} color="#1F5FA8" />
                        <p className='emptySubjectsTitle'>No subjects added yet</p>
                        <p className='emptySubjectsSubtitle'>
                            Add a subject above to start uploading lecture notes and generating quizzes.
                        </p>
                    </div>
                ) : activeTab === "summaries" ? (
                    <div className='cardGrid'>
                        {summaries.filter(Boolean).map((sum) => (
                        <button
                            className="summaryQuizCard"
                            key={sum.id} 
                            onClick={() => {
                                    setSummaryPopupStatus(true);
                                    setSelectedSummary(sum);
                                }
                            }
                        >
                            <File size={24} color='#1F5FA8'/>
                            <span className='summaryQuizTitle'>{sum.title}</span>
                            <span className='summaryQuizDate'>{formatDate(sum.created_at)}</span>
                        </button>
                        ))}
                        <button 
                            className='uploadDocument'
                            onClick={() => {
                                if (fileInputReference.current) {
                                    fileInputReference.current.click();
                                }
                            }}
                            disabled={isUploading}
                        >
                            <Upload size={24} />
                            <span>{isUploading ? 'Summarizing...' : 'Upload Document'}</span>
                        </button>
                    </div>
                   ):(
                    <div className='cardGrid'>
                        {quizzes.filter(Boolean).map((quiz) => {
                            const relatedSummary = summaries.filter(Boolean).find((s) => s.id === quiz.summary_id);
                            const attempts = quizAttempts.filter((q) => q && q.quiz_id === quiz.id);

                            const highScore = attempts.length > 0 
                                ? Math.max(...attempts.map(a => 
                                    a && a.total_questions > 0 
                                        ? Math.round((a.correct_answers / a.total_questions) * 100) 
                                        : (a ? (a.score ?? 0) : 0)
                                ))
                                : null;

                            return(
                                <button
                                    className="summaryQuizCard"
                                    key={quiz.id} 
                                    onClick={() => {
                                            setQuizInfoPopupStatus(true);
                                            setSelectedQuiz(quiz);
                                            setSelectedQuizAttempt(attempts);
                                            setSelectedQuizSummary(relatedSummary);
                                        }
                                    }
                                >
                                    <div className='quizFormatHelper'>
                                        <CircleHelp size={24} color='#1F5FA8'/>
                                        {highScore !== null && (
                                            <span className='quizScore'>
                                                High Score: {highScore}%
                                            </span>
                                        )}
                                    </div>
                                    <span className='summaryQuizTitle'>{quiz.title}</span>
                                    <div className='quizFormatHelper'>
                                        <span className='summaryQuizDate'>{formatDate(quiz.created_at)}</span>
                                        {relatedSummary && (
                                            <span className='quizSummaryTag'>
                                                {relatedSummary.title}
                                            </span>
                                        )}
                                    </div>
                                </button>
                            )
                        })}
                        {quizzes.filter(Boolean).length === 0 && (
                            summaries.filter(Boolean).length === 0 ? (
                                <button
                                    className='uploadDocument'
                                    onClick={() => {
                                        if (fileInputReference.current) {
                                            fileInputReference.current.click();
                                        }
                                    }}
                                    disabled={isUploading}
                                >
                                    <Upload size={24} />
                                    <span>{isUploading ? 'Summarizing...' : 'Upload Document'}</span>
                                </button>
                            ) : (
                                <button
                                    className='uploadDocument'
                                    onClick={() => setActiveTab("summaries")}
                                >
                                    <CircleHelp size={24} />
                                    <span>Generate Quiz</span>
                                </button>
                            )
                        )}
                    </div>
                   ) 
                }
                <input
                    type='file'
                    ref={fileInputReference}
                    onChange={handleFileUpload}
                    accept='.pdf,application/pdf'
                    style={{ display: 'none' }}
                />
            </div>
                </>
            )}

            {manageSubjectsPopupStatus && (
                <ManageSubjectsPopup
                    onClose={() => setManageSubjectsPopupStatus(false)}
                    subjects={subjects}
                    onSave={handleSaveSubjectStatuses}
                />
            )}

            {addSubjectPopupStatus && (
                <AddSubjectPopup
                    onClose={() => setAddSubjectPopupStatus(false)}
                    existingSubjects={subjects}
                    onAddSubject={handleAddNewSubject}
                />
            )}
        </div>
    )
}
export default Subjects;