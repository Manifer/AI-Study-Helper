import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import AddTaskPopup from '../../components/addTaskPopup';
import CreateSemesterButton from '../../components/createSemesterButton';
import EditSemesterButton from '../../components/editSemesterButton';
import DeleteSemesterButton from '../../components/deleteSemesterButton';
import '../../styles/pages/main/timetable.css';

function Timetable() {
    const [addTaskPopupStatus, setAddTaskPopupStatus] = useState(false);

    return (
        <div className="timetablePage">
            <div className="timetableHeader">
                <h1 className="timetableTitle">Timetable</h1>
                <div className="timetableHeaderActions">
                    <CreateSemesterButton />
                    <EditSemesterButton />
                    <DeleteSemesterButton />
                </div>
            </div>

            <div className="timetableLayout">
                <div className="timetableLeftSection">
                    <div className="weekSwitcher">
                        <button className="weekSwitchButton" type="button" aria-label="Previous week">
                            <ChevronLeft size={18} />
                        </button>
                        <span className="weekSwitcherText">Date</span>
                        <button className="weekSwitchButton" type="button" aria-label="Next week">
                            <ChevronRight size={18} />
                        </button>
                    </div>

                    <div className="timetableBox"></div>
                </div>

                <div className="timetableRightSection">
                    <div className="tasksHeader">
                        <h2 className="tasksTitle">Tasks</h2>
                        <button
                            className="addTaskButton"
                            type="button"
                            onClick={() => setAddTaskPopupStatus(true)}
                        >
                            + Add Task
                        </button>
                    </div>

                    <div className="tasksBox"></div>
                </div>
            </div>

            {addTaskPopupStatus && (
                <AddTaskPopup
                    onClose={() => setAddTaskPopupStatus(false)}
                />
            )}
        </div>
    );
}

export default Timetable;
