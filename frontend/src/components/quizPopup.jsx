import { useState } from 'react';
import '../styles/components/quizPopup.css'
import { ArrowLeft, ArrowRight, ArrowUp, Circle, CircleDot, CheckCircle2, XCircle, X } from 'lucide-react';

function QuizPopup({title, subject, subjectId, quiz, onClose, onSubmit, isSubmitting, reviewAnswers = null}) {

    const [quesNo, setQuesNo] = useState(1)
    const [isSelected, setIsSelected] = useState(0)
    const [selectedAnswers, setSelectedAnswers] = useState({});
    const [ansTracker, setAnsTracker] = useState(0);

    if (!quiz || quiz.length === 0) {
        return null;
    }

    const isReviewMode = Boolean(reviewAnswers);
    const currentQuestion = quiz[quesNo - 1];
    const userChosenAnswer = isReviewMode && reviewAnswers ? (reviewAnswers[currentQuestion.id] ?? null) : null;
    const progressPercent = isReviewMode ? Math.round((quesNo / quiz.length) * 100) : ansTracker;

    const selectAnswer = (number) => {
        if (isReviewMode) {
            return;
        }
        setIsSelected(number)

        const updatedAnswers = {
            ...selectedAnswers,
            [quesNo]: number
        };

        handleSelectOption(number)
        setAnsTracker(Object.keys(updatedAnswers).length/quiz.length*100)
    }

    const next = () => {
        if (quesNo >= quiz.length) {
            return;
        }
        setQuesNo(quesNo + 1)

        if (selectedAnswers[quesNo + 1]) {
            setIsSelected(selectedAnswers[quesNo + 1])
        }
        else {
            setIsSelected(0)
        }
    }

    const prev = () => {
        if (quesNo <= 1) {
            return;
        }
        setQuesNo(quesNo - 1)

        if (selectedAnswers[quesNo - 1]) {
            setIsSelected(selectedAnswers[quesNo - 1])
        }
        else {
            setIsSelected(0)
        }
    }

    const handleSubmitQuiz = () => {
        let correctCount = 0;
        const totalCount = quiz.length;
        const answersMap = {};

        for (let index = 0; index < quiz.length; index += 1) {
            const questionItem = quiz[index];
            const chosenOptionNumber = selectedAnswers[index + 1];
            if (chosenOptionNumber) {
                const chosenOptionText = questionItem.options[chosenOptionNumber - 1];
                answersMap[questionItem.id] = chosenOptionText;
                if (chosenOptionText === questionItem.correct_answer) {
                    correctCount += 1;
                }
            } else {
                answersMap[questionItem.id] = null;
            }
        }

        const calculatedScore = totalCount > 0 
            ? Math.round((correctCount / totalCount) * 100) 
            : 0;

        const attemptPayload = {
            quiz_id: quiz[0]?.quiz_id,
            subject_id: subjectId,
            total_questions: totalCount,
            correct_answers: correctCount,
            score: calculatedScore,
            answers: answersMap
        };

        if (onSubmit) {
            onSubmit(attemptPayload);
        }
    };

    const handleSelectOption = (optionNumber) => {
        setSelectedAnswers(prev => ({
            ...prev,
            [quesNo]: optionNumber 
        }));
    };

    return(
        // backdrop
        <div className='quizModalBackdrop'>
            {/* card */}
            <div className='quizPopupCard'>
                {/* header */}
                <div className='quizHeader'>
                    <div className='quizHeaderTextContainer'>
                        <div className='quizHeaderTextBut'>
                            <button onClick={onClose} className='backButton'>
                                <ArrowLeft size={25}/>
                            </button>
                            <p className='quizTitle' title={title}>{title}</p>
                        </div>
                        <p className='quizCounter'>Question {quesNo} of {quiz.length}</p>
                    </div>
                    <div>
                    <div className='questionsBarTrack'>
                        <div 
                            className='questionsBarFill' 
                            style={{ width: `${progressPercent}%` }}
                        />
                    </div>
                    </div>
                </div>
                {/* body */}
                <div className='quizBody'>
                    <p className='questionText'>{currentQuestion.prompt}</p>
                    <div className='quizOptions'>
                        {
                        currentQuestion.options.map((q, index) => {
                            let optionClass = 'quizOption';
                            let textClass = 'optionText';
                            let radioIcon = <Circle size={20}/>;

                            if (isReviewMode) {
                                const isCorrectOption = q === currentQuestion.correct_answer;
                                const isChosenOption = userChosenAnswer !== null && q === userChosenAnswer;

                                if (isCorrectOption) {
                                    optionClass = 'quizOptionCorrect';
                                    textClass = 'optionTextCorrect';
                                    radioIcon = <CheckCircle2 size={20} className='quizIconCorrect'/>;
                                } else if (isChosenOption) {
                                    optionClass = 'quizOptionWrong';
                                    textClass = 'optionTextWrong';
                                    radioIcon = <XCircle size={20} className='quizIconWrong'/>;
                                } else {
                                    optionClass = 'quizOption quizOptionReviewNeutral';
                                }
                            } else if (isSelected === (index + 1)) {
                                optionClass = 'quizOptionSelected';
                                textClass = 'optionTextSelected';
                                radioIcon = <CircleDot size={20} className='circleDot'/>;
                            }

                            return(
                                <button 
                                key={index} 
                                type='button'
                                disabled={isReviewMode}
                                className={optionClass}
                                onClick={() => selectAnswer(index + 1)}>
                                    <div className='quizOptionRadio'>
                                        {radioIcon}
                                    </div>
                                    <p className={textClass}>{q}</p>
                                </button>
                            )
                        })}
                    </div>
                    {isReviewMode && currentQuestion.explanation && (
                        <div className='quizExplanationBox'>
                            <p className='quizExplanationLabel'>Explanation</p>
                            <p className='quizExplanationText'>{currentQuestion.explanation}</p>
                        </div>
                    )}
                </div>
                {/* footer */}
                <div className='quizFooter'>
                    <div className='quizButtonRow'>
                        <button 
                            onClick={prev} 
                            className='prevButton' 
                            disabled={quesNo === 1}
                        >
                            <ArrowLeft size={16}/>
                            <p>Prev</p>
                        </button>
                        {quesNo !== quiz.length ? (
                            <button onClick={next} className='nextSubmitButton'>
                                <ArrowRight size={16}/>
                                <p>Next</p>
                            </button>
                        ) : isReviewMode ? (
                            <button onClick={onClose} className='nextSubmitButton'>
                                <X size={16}/>
                                <p>Close</p>
                            </button>
                        ) : (
                            <button 
                                className='nextSubmitButton' 
                                onClick={handleSubmitQuiz}
                                disabled={isSubmitting}
                            >
                                <ArrowUp size={16}/>
                                <p>{isSubmitting ? 'Submitting...' : 'Submit'}</p>
                            </button>
                        )}
                    </div>
                </div>
            </div>
        </div>
    )
}
export default QuizPopup;
