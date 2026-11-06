import { useState } from 'react';
import '../styles/components/quizPopup.css'
import { ArrowLeft, ArrowRight, ArrowUp, Circle, CircleDot, } from 'lucide-react';

function QuizPopup({title, subject, quiz, onClose}) {

    const [quesNo, setQuesNo] = useState(1)
    const [isSelected, setIsSelected] = useState(0)
    const [selectedAnswers, setSelectedAnswers] = useState({});
    const [ansTracker, setAnsTracker] = useState(0);

    const selectAnswer = (number) => {
        setIsSelected(number)

        const updatedAnswers = {
            ...selectedAnswers,
            [quesNo]: number
        };

        handleSelectOption(number)
        setAnsTracker(Object.keys(updatedAnswers).length/quiz.length*100)
    }

    const next = () => {
        setQuesNo(quesNo + 1)

        if (selectedAnswers[quesNo + 1]) {
            setIsSelected(selectedAnswers[quesNo + 1])
        }
        else {
            setIsSelected(0)
        }
    }

    const prev = () => {
        setQuesNo(quesNo - 1)

        if (selectedAnswers[quesNo - 1]) {
            setIsSelected(selectedAnswers[quesNo - 1])
        }
        else {
            setIsSelected(0)
        }
    }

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
                            style={{ width: `${ansTracker}%` }}
                        />
                    </div>
                    </div>
                </div>
                {/* body */}
                <div className='quizBody'>
                    <p className='questionText'>{quiz[quesNo-1].prompt}</p>
                    <div className='quizOptions'>
                        {
                        quiz[quesNo-1].options.map((q, index) => {
                            return(
                                <button 
                                key={index} 
                                className= {(isSelected === (index + 1))? 'quizOptionSelected' : 'quizOption'}
                                onClick={() => selectAnswer(index + 1)}>
                                    <div className='quizOptionRadio'>
                                        {(isSelected === (index + 1)) ? (
                                            <CircleDot size={20} className='circleDot'/>
                                        ): (
                                            <Circle size={20}/>
                                        ) 
                                        }
                                    </div>
                                    <p className= {(isSelected === (index + 1))? 'optionTextSelected' : 'optionText'}>{q}</p>
                                </button>
                            )
                        })}
                    </div>
                </div>
                {/* footer */}
                <div className='quizFooter'>
                    {(quesNo === 1)?(
                        <div className='quizButtonRow'>
                            <button 
                                onClick={prev} 
                                className='prevButton' 
                                disabled={quesNo === 1}
                            >
                                <ArrowLeft size={16}/>
                                <p>Prev</p>
                            </button>
                            <button onClick={next} className='nextSubmitButton'>
                                <ArrowRight size={16}/>
                                <p>Next</p>
                            </button>
                        </div>
                    ):(
                    <div>
                        {(quesNo != quiz.length)?(
                            <div className='quizButtonRow'>
                                <button onClick={prev} className='prevButton'>
                                    <ArrowLeft size={16}/>
                                    <p>Prev</p>
                                </button>
                                <button onClick={next} className='nextSubmitButton'>
                                    <ArrowRight size={16}/>
                                    <p>Next</p>
                                </button>
                            </div>
                        ):(
                            <div className='quizButtonRow'>
                                <button onClick={prev} className='prevButton'>
                                    <ArrowLeft size={16}/>
                                    <p>Prev</p>
                                </button>
                                <button className='nextSubmitButton'>
                                    <ArrowUp size={16}/>
                                    <p>Submit</p>
                                </button>
                            </div>
                        )}
                    </div>
                    )}
                </div>
            </div>
        </div>
    )
}
export default QuizPopup;
