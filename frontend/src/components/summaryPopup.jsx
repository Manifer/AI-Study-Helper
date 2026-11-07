import { useState } from 'react';
import '../styles/components/summaryPopup.css'
import { PencilLine, CircleX } from 'lucide-react';

function SummaryPopup({id, title, subject, date, overview, glossary, keyConcepts, onClose, isGeneratingQuiz, handleGenerateQuiz}) {

    return(
        // backdrop
        <div className='modalBackdrop'>
            {/* card */}
            <div className='popupCard'>
                {/* header */}
                <div className='summaryHeader'>
                    <div className='headerRow'>
                        <div className='titleIcon'>
                            <p className='summaryTitle' title={title}>{title}</p>
                            <button className='headerButtonPen'>
                                <PencilLine size={20}/>
                            </button>
                        </div>
                        <button className='headerButtonClose' onClick={() => onClose()}>
                            <CircleX size={30}/>
                        </button>
                    </div>
                    <p className='summaryDate'>{subject}·Created {date}</p>
                </div>
                {/* middle section */}
                <div className='summaryBody'>
                    {/* overview */}
                    <div className='bodyContent'>
                        <p className='contentHeader'>Overview</p>
                        <p className='contentBody'>{overview}</p>
                    </div>
                    {/* glossary */}
                    <div className='bodyContent'>
                        <p className='contentHeader'>Glossary</p>
                        <div className='glossaryList'>
                            {glossary && glossary.map((g, idx) => (
                                <div className='glossary' key={idx}>
                                    <p className='glossaryHeader'>{g.term}</p>
                                    <p className='contentBody'>- {g.definition}</p>
                                </div>
                            ))}
                        </div>
                    </div>
                    {/* key concepts */}
                    <div className='bodyContent'>
                        <p className='contentHeader'>Key Concepts</p>
                        <ul className='keyConceptsList'>
                            {keyConcepts && keyConcepts.map((point, index) => (
                                <li className='contentBody' key={index}>{point}</li>
                            ))}
                        </ul>
                    </div>
                </div>
                {/* footer */}
                <div className='summaryFooter'>
                    <button 
                        className='generateQuiz' 
                        onClick={() => handleGenerateQuiz(id)}
                        disabled={isGeneratingQuiz}
                    >
                        {isGeneratingQuiz ? 'Generating...' : '+ Generate Quiz'}
                    </button>
                </div>
            </div>
        </div>
    )
}
export default SummaryPopup;
