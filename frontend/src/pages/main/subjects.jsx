import { useState, useEffect } from 'react';
import { BookOpen } from 'lucide-react';
import '../../styles/pages/main/subjects.css'

// Helper function to calculate average quiz score percentage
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

    const [subject, setSubject] = useState(null); //for individual subject
    const [subjects, setSubjects] = useState([]); //for subject list
    const [summaries, setSummaries] = useState([]);
    
    const [quizScores, setQuizScores] = useState([67]);
    const quizScorePercentage = calculateAverageQuizScore(quizScores);

    useEffect(() => {
        async function loadData() {
            const token = localStorage.getItem('access_token');
            let response = await fetch(`http://127.0.0.1:8000/api/subjects?semester_id=${localStorage.getItem('activeSemesterId')}`, {
                method: "GET",
                headers: { 
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${token}`
                }
            });
            let result = await response.json();
            const list = result.subjects || [];
            setSubjects(list);
            if (list.length > 0) {
                setSubject((prev) => (prev?.id ? prev : list[0]));
            }
        }

        loadData();
    }, []);

    return(
        <div className='pageDisplay'>
            <p className='subjectPageTitle'>Subjects</p>
            <div className='subjectPills'>
                {subjects.map((sub) => (
                <button
                    className={subject?.id === sub.id ? 'subPillActive' : 'subjectPill'}
                    key={sub.code} 
                    onClick={() => setSubject(sub)}
                >
                    {sub.name}
                </button>
                ))}
                <button className='addSubject'>
                    + Add Subject
                </button>
            </div>
            {/* subject information */}
            <div className='subjectBanner'>
                <div className='bannerLeft'>
                    <div className='bannerIconTile'>
                        <BookOpen size={26} color="#FFFFFF" strokeWidth={2} />
                    </div>
                    <div className='iconSummaryQuizInfo'>
                        <h2 className='bannerSubjectName'>{subject?.name || 'Biology'}</h2>
                        <p className='bannerSubtitle'>7 summaries · 7 quizzes · Last studied 2 days ago</p>
                    </div>
                </div>
                <div className='bannerRight'>
                    <div className='averageQuizScoreSeparator'>
                        <p className='averageQuizScore'>Average Quiz Score</p>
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
            <div>
                <div>

                </div>
                <div>

                </div>
            </div>
            {/* need and if condition here to check if it should be displaying subjects or quizzes */}
            {/* then display the appropriate cards and then display upload document button card*/}
            <div>

            </div>
        </div>
    )
}
export default Subjects;