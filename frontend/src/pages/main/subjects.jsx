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
    const [cache, setCache] = useState({});       // cache: { [subjectId]: { summaries: [], quizzes: [], quizAttempts: [], quizQuestions: [] } }

    const [summaryPopupStatus, setSummaryPopupStatus] = useState(false);
    const [selectedSummary, setSelectedSummary] = useState(null);

    const [quizInfoPopupStatus, setQuizInfoPopupStatus] = useState(false);
    const [selectedQuiz, setSelectedQuiz] = useState(null);
    const [selectedQuizAttempt, setSelectedQuizAttempt] = useState(null);
    const [selectedQuizSummary, setSelectedQuizSummary] = useState(null);

    const [activeTab, setActiveTab] = useState("summaries");

    const [filterValue, setFilterValue] = useState("Newest");
    const [quizScores, setQuizScores] = useState([67]);

    const quizScorePercentage = calculateAverageQuizScore(quizScores);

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

    const sortedSubjects = [...subjects].sort((firstSubject, secondSubject) => {
        const isFirstActive = firstSubject.is_active_in_schedule !== false;
        const isSecondActive = secondSubject.is_active_in_schedule !== false;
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
                quizQuestions: []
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

            const response = await fetch('http://127.0.0.1:8000/api/documents/summarize', {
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
            const token = await getAuthToken();
            if (!token) {
                navigate('/login');
                return;
            }

            const subRes = await fetch(`http://127.0.0.1:8000/api/subjects?semester_id=${localStorage.getItem('activeSemesterId')}`, {
                method: "GET",
                headers: { 
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${token}`
                }
            });
            if (subRes.status === 401) {
                navigate('/login');
                return;
            }

            const subData = await subRes.json();
            const list = subData.subjects || [];
            setSubjects(list);

            if (list.length === 0) return;
            setSubject(list[0]);

            const [attemptsRes, questionsRes] = await Promise.all([
                fetch(`http://127.0.0.1:8000/api/quiz_attempts`, {
                    headers: { 
                        "Content-Type": "application/json",
                        "Authorization": `Bearer ${token}`
                    }
                }),
                fetch(`http://127.0.0.1:8000/api/quiz_questions`, {
                    headers: { 
                        "Content-Type": "application/json",
                        "Authorization": `Bearer ${token}`
                    }
                })
            ]);
            const attemptsData = await attemptsRes.json();
            const questionsData = await questionsRes.json();
            const allAttempts = attemptsData.quiz_attempts || [];
            const allQuestions = questionsData.quiz_questions || [];
            
            const cacheEntries = await Promise.all(list.map(async (sub) => {
                const [sumRes, quizRes] = await Promise.all([
                    fetch(`http://127.0.0.1:8000/api/summaries?subject_id=${sub.id}`, {
                        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` }
                    }),
                    fetch(`http://127.0.0.1:8000/api/quizzes?subject_id=${sub.id}`, {
                        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` }
                    })
                ]);
                const sumData = await sumRes.json();
                const quizData = await quizRes.json();
                const quizzes = quizData.quizzes || [];
                const quizIds = new Set(quizzes.map(q => q.id));

                return {
                    id: sub.id,
                    data: {
                        summaries: sumData.summaries || [],
                        quizzes: quizzes,
                        quizAttempts: allAttempts.filter(a => quizIds.has(a.quiz_id)),
                        quizQuestions: allQuestions.filter(q => quizIds.has(q.quiz_id))
                    }
                };
            }));

            const initialCache = {};
            cacheEntries.forEach(entry => {
                initialCache[entry.id] = entry.data;
            });
            setCache(initialCache);
        }

        loadData();
    }, []);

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

            const response = await fetch('http://127.0.0.1:8000/api/generate_quiz', {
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
            {summaryPopupStatus && (
                <div>
                    <SummaryPopup
                        id={selectedSummary.id}
                        title={selectedSummary.title}
                        subject={subject.name}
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
                        subject={subject.name}
                        attempts={selectedQuizAttempt}
                        questionsCount={quizQuestions.filter(q => q.quiz_id === selectedQuiz.id).length}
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
                        quiz={quizQuestions.filter(q => q.quiz_id === selectedQuiz.id)}
                        onClose={() => {setQuizActive(false), setQuizInfoPopupStatus(true)}}
                    />
                </div>
            )}
            <p className='subjectPageTitle'>Subjects</p>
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
                        <p className='averageQuizScore'>{quizScorePercentage}%</p>
                    </div>
                    <div className='progressBarTrack'>
                        <div 
                            className='progressBarFill' 
                            style={{ width: `${quizScorePercentage}%` }}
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
                            const relatedSummary = summaries.find((s) => s.id === quiz.summary_id);
                            const attempts = quizAttempts.filter((q) => q.quiz_id === quiz.id);

                            const highScore = attempts.length > 0 
                                ? Math.max(...attempts.map(a => 
                                    a.total_questions > 0 
                                        ? Math.round((a.correct_answers / a.total_questions) * 100) 
                                        : (a.score ?? 0)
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