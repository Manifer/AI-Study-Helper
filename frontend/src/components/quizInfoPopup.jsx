import '../styles/components/quizInfoPopup.css'
import { PencilLine, CircleX, File, Trash } from 'lucide-react';
import { formatDate } from '../utils/formatDate';

function QuizInfoPopup({title, subject, attempts = [], questionsCount, date, summary, onClose, startQuiz}) {

    return(
        <div>
            <div className='quizInfoModalBackdrop'>
                {/* card */}
                <div className='quizInfoPopupCard'>
                    {/* header */}
                    <div className='quizInfoHeader'>
                        <div className='headerRow'>
                            <div className='titleIcon'>
                                <p className='quizInfoTitle' title={title}>{title}</p>
                                <button className='headerButtonPen'>
                                    <PencilLine size={20}/>
                                </button>
                            </div>
                            <button className='headerButtonClose' onClick={() => onClose()}>
                                <CircleX size={30}/>
                            </button>
                        </div>
                        <p className='quizInfoSubject'>{subject} quiz</p>
                    </div>
                    {/* middle section */}
                    <div className='quizInfoBody'>
                        {/* question date */}
                        <div className='noQuestionsCreatedContainer'>
                            <div className='noQuestionsCreated'>
                                <p className='tileTitle'>Questions</p>
                                <p className='tileValue'>{questionsCount > 0 ? questionsCount : (attempts[0]?.total_questions ?? '-')}</p>
                            </div>
                            <div className='noQuestionsCreated'>
                                <p className='tileTitle'>Created</p>
                                <p className='tileValue'>{date}</p>
                            </div>
                        </div>
                        {/* generated from */}
                        <div className='generatedFromContainer'>
                            <p className='generateFrom'>Generated from</p>
                            <div className='source' title={summary || 'Untitled Summary'}>
                                <File size={18}/>
                                <p>{summary || 'Untitled Summary'}</p>
                            </div>
                        </div>
                        {/* attempt history */}
                        <div>
                            <div className='attemptRow'>
                                <p className='attemptTitle'>Attempt History</p>
                                <p className='attemptCount'>{attempts.length} attempts</p>
                            </div>
                            <div className='attemptHistoryList'>
                                {attempts.map((a, index) => (
                                    <div key={a.id}>
                                        <div className='attemptCard'>
                                            <div>
                                                <p className='attemptCardTitle'>Attempt {index+1}</p>
                                                <p className='attemptCardDate'>{formatDate(a.completed_at)}</p>
                                            </div>
                                            <p className='attemptCardScore'>{a.total_questions > 0 ? `${Math.round((a.correct_answers / a.total_questions) * 100)}%` : '0%'}</p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                    {/* footer */}
                    <div className='quizInfoFooter'>
                        <button className='deleteQuiz'>
                            <Trash size={16}/>
                            <span>Delete Quiz</span>
                        </button>
                        <button className='startQuiz' onClick={startQuiz}>Start Quiz</button>
                    </div>
                </div>
            </div>
        </div>
    )
}
export default QuizInfoPopup;
