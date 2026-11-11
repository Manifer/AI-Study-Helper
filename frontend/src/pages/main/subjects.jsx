import { API_BASE_URL } from '../../lib/api';
import { useState, useEffect, useRef } from 'react';
import { BookOpen, Upload, File, CircleHelp } from 'lucide-react';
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

    const [subject, setSubject] = useState(null); // for individual subject
    const [subjects, setSubjects] = useState([]); // for subject list
    const [cache, setCache] = useState({});
    const [loading, setLoading] = useState(true);       // cache: { [subjectId]: { summaries: [], quizzes: [], quizAttempts: [], quizQuestions: [] } }

    const [summaryPopupStatus, setSummaryPopupStatus] = useState(false);
    const [selectedSummary, setSelectedSummary] = useState(null);

    const [quizInfoPopupStatus, setQuizInfoPopupStatus] = useState(false);
    const [selectedQuiz, setSelectedQuiz] = useState(null);
    const [selectedQuizAttempt, setSelectedQuizAttempt] = useState(null);
    const [selectedQuizSummary, setSelectedQuizSummary] = useState(null);

    const [activeTab, setActiveTab] = useState("summaries");

    const [filterValue, setFilterValue] = useState("Newest");
    const currentMasteryScore = cache[subject?.id]?.masteryScore ?? 0;

    const rawSummaries = cache[subject?.id]?.summaries || [];
    const rawQuizzes = cache[subject?.id]?.quizzes || [];
    const quizAttempts = cache[subject?.id]?.quizAttempts || [];
    const quizQuestions = cache[subject?.id]?.quizQuestions || [];

    const summaries = filterValue === "Oldest" ? [...rawSummaries].reverse() : rawSummaries;
    const quizzes = filterValue === "Oldest" ? [...rawQuizzes].reverse() : rawQuizzes;

    const [quizActive, setQuizActive] = useState(false);
    const [manageSubjectsPopupStatus, setManageSubjectsPopupStatus] = useState(false);
    const [addSubjectPopupStatus, setAddSubjectPopupStatus] = useState(false);
    const [isUploading, setIsUploading] = useState(false);
    const fileInputReference = useRef(null);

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
    const handleAddNewSubject = (newSubject) => {
        setSubjects((previousSubjects) => [...previousSubjects, newSubject]);
        setCache((previousCache) => ({
            ...previousCache,
            [newSubject.id]: {
                summaries: [],
                quizzes: [],
                quizAttempts: [],
                quizQuestions: [],
                masteryScore: 0
            }
        }));
        if (!subject) {
            setSubject(newSubject);
        }
    };

    const handleFileUpload = async (event) => {
        const file = event.target.files[0];
        if (!file) {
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

            const data = await response.json();

            if (!response.ok) {
                if (response.status === 401) {
                    navigate('/login');
                    return;
                }
                throw new Error(data.detail || 'Failed to summarize document');
            }

            setCache((previousCache) => {
                const currentSubjectData = previousCache[subject.id];

                return {
                    ...previousCache,
                    [subject.id]: {
                        ...currentSubjectData,
                        summaries: [data.summary, ...currentSubjectData.summaries],
                        quizzes: [data.quiz, ...currentSubjectData.quizzes],
                        quizQuestions: [...currentSubjectData.quizQuestions, ...data.quiz_questions]
                    }
                };
            });

        } catch (error) {
            console.error('Failed to summarize document:', error);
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
        setQuizInfoPopupStatus(false);
        setQuizActive(true);
    };

    const filterDate = () => {
        setFilterValue(prev => (prev === "Newest" ? "Oldest" : "Newest"));
    };

    useEffect(() => {
        async function loadData() {
            setLoading(true);
            try {
                const token = await getAuthToken();
                if (!token) {
                    navigate('/login');
                    return;
                }

                const subRes = await fetch(`${API_BASE_URL}/api/subjects?semester_id=${localStorage.getItem('activeSemesterId')}`, {
                    method: "GET",
                    headers: { 
                        "Content-Type": "application/json",
                        "Authorization": `Bearer ${token}`
                    }
                });
                if (!subRes.ok) {
                    if (subRes.status === 401) {
                        navigate('/login');
                    }
                    return;
                }

                const subData = await subRes.json();
                const list = subData.subjects || [];
                setSubjects(list);

                if (list.length === 0) return;
                setSubject(list[0]);

                const [attemptsRes, questionsRes, masteryRes] = await Promise.all([
                    fetch(`${API_BASE_URL}/api/quiz_attempts`, {
                        headers: { 
                            "Content-Type": "application/json",
                            "Authorization": `Bearer ${token}`
                        }
                    }),
                    fetch(`${API_BASE_URL}/api/quiz_questions`, {
                        headers: { 
                            "Content-Type": "application/json",
                            "Authorization": `Bearer ${token}`
                        }
                    }),
                    fetch(`${API_BASE_URL}/api/subject_mastery`, {
                        headers: { 
                            "Content-Type": "application/json",
                            "Authorization": `Bearer ${token}`
                        }
                    })
                ]);

                if (!attemptsRes.ok || !questionsRes.ok || !masteryRes.ok) {
                    if (attemptsRes.status === 401 || questionsRes.status === 401 || masteryRes.status === 401) {
                        navigate('/login');
                        return;
                    }
                }

                const attemptsData = attemptsRes.ok ? await attemptsRes.json() : {};
                const questionsData = questionsRes.ok ? await questionsRes.json() : {};
                const masteryData = masteryRes.ok ? await masteryRes.json() : {};
                const allAttempts = attemptsData.quiz_attempts || [];
                const allQuestions = questionsData.quiz_questions || [];
                const allMasteries = masteryData.subject_mastery || [];
                
                const cacheEntries = await Promise.all(list.map(async (sub) => {
                    const [sumRes, quizRes] = await Promise.all([
                        fetch(`${API_BASE_URL}/api/summaries?subject_id=${sub.id}`, {
                            headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` }
                        }),
                        fetch(`${API_BASE_URL}/api/quizzes?subject_id=${sub.id}`, {
                            headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` }
                        })
                    ]);
                    const sumData = sumRes.ok ? await sumRes.json() : {};
                    const quizData = quizRes.ok ? await quizRes.json() : {};
                    const quizzes = quizData.quizzes || [];
                    const quizIds = new Set(quizzes.filter(Boolean).map(q => q.id));

                    const subjectMasteryRecord = allMasteries.find((item) => item.subject_id === sub.id);
                    const initialMasteryScore = subjectMasteryRecord ? Math.round(subjectMasteryRecord.mastery_score) : 0;

                    return {
                        id: sub.id,
                        data: {
                            summaries: sumData.summaries || [],
                            quizzes: quizzes.filter(Boolean),
                            quizAttempts: allAttempts.filter(a => a && quizIds.has(a.quiz_id)),
                            quizQuestions: allQuestions.filter(q => q && quizIds.has(q.quiz_id)),
                            masteryScore: initialMasteryScore
                        }
                    };
                }));

                const initialCache = {};
                cacheEntries.forEach(entry => {
                    initialCache[entry.id] = entry.data;
                });
                setCache(initialCache);
            } catch (error) {
                console.error("Failed to load subject data:", error);
            } finally {
                setLoading(false);
            }
        }

        loadData();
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
                        masteryScore: updatedScore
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
                        onClose={() => setQuizInfoPopupStatus(false)}
                        startQuiz={startQuiz}
                    />
                </div>
            )}
            {quizActive && selectedQuiz && (
                <div>
                    <QuizPopup
                        title={selectedQuiz.title}
                        subject={subject?.name}
                        subjectId={subject?.id}
                        quiz={quizQuestions.filter(q => q && q.quiz_id === selectedQuiz.id)}
                        onClose={() => {setQuizActive(false), setQuizInfoPopupStatus(true)}}
                        onSubmit={handleQuizSubmit}
                        isSubmitting={isSubmittingQuiz}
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
                    <div className='subjectPillsScrollBox'>
                        {sortedSubjects.map((subjectItem) => {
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
                        <h2 className='bannerSubjectName'>{subject?.name || 'Biology'}</h2>
                        <p className='bannerSubtitle'>{summaries.length} summaries · {quizzes.length} quizzes · Last studied 2 days ago</p>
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
            {/* summary quiz swapper and filters */}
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
                {
                   activeTab === "summaries" ? (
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
                        <input
                            type='file'
                            ref={fileInputReference}
                            onChange={handleFileUpload}
                            accept='application/pdf'
                            style={{ display: 'none' }}
                        />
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
                    </div>
                   ) 
                }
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