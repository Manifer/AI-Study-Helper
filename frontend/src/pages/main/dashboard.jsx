import { API_BASE_URL } from '../../lib/api';
import { useState, useEffect } from 'react';
import { Flame, Check, X } from 'lucide-react';
import { formatDate } from '../../utils/formatDate';
import '../../styles/pages/main/dashboard.css';

function Dashboard() {
    const [kpiData, setKpiData] = useState({
        currentStreak: 0,
        tasksCompleted: 0,
        tasksTotal: 0,
        totalQuizzes: 0,
        averageMastery: 0
    });

    const [subjectMasteries, setSubjectMasteries] = useState([]);
    const [upcomingDeadlines, setUpcomingDeadlines] = useState([]);
    const [recentQuizzes, setRecentQuizzes] = useState([]);
    const [loading, setLoading] = useState(false);
    const [weeklyRecap, setWeeklyRecap] = useState(null);
    const [semesterInfo, setSemesterInfo] = useState('Active Semester');
    const [currentWeekNumber, setCurrentWeekNumber] = useState(0);

    function computeSemesterInfo(startDateString, endDateString, isSemesterActive) {
        if (!startDateString || !endDateString) {
            if (isSemesterActive) {
                return 'Active Semester';
            }
            return 'Semester';
        }

        const startDate = new Date(startDateString);
        const endDate = new Date(endDateString);
        const today = new Date();

        startDate.setHours(0, 0, 0, 0);
        endDate.setHours(0, 0, 0, 0);
        today.setHours(0, 0, 0, 0);

        const differenceMilliseconds = endDate.getTime() - startDate.getTime();
        const totalDays = Math.round(differenceMilliseconds / (1000 * 60 * 60 * 24));
        const totalWeeks = Math.max(1, Math.ceil(totalDays / 7));

        const elapsedMilliseconds = today.getTime() - startDate.getTime();
        const elapsedDays = Math.round(elapsedMilliseconds / (1000 * 60 * 60 * 24));
        const currentWeek = Math.floor(elapsedDays / 7) + 1;

        let weekLabel = '';
        if (currentWeek < 1) {
            weekLabel = 'Upcoming';
        } else if (currentWeek > totalWeeks) {
            weekLabel = 'Completed';
        } else {
            weekLabel = 'Week ' + currentWeek + ' of ' + totalWeeks;
        }

        if (isSemesterActive) {
            return weekLabel + ' · Active Semester';
        }
        return weekLabel;
    }

    useEffect(() => {
        async function loadDashboardData(semesterId) {
            const token = localStorage.getItem('access_token');
            if (!semesterId || !token) {
                setLoading(false);
                return;
            }
            setLoading(true);
            try {
                const response = await fetch(`${API_BASE_URL}/api/dashboard?semester_id=${semesterId}`, {
                    method: "GET",
                    headers: {
                        "Content-Type": "application/json",
                        "Authorization": `Bearer ${token}`
                    }
                });

                if (response.ok) {
                    const data = await response.json();

                    if (data.kpis) {
                        let currentStreakValue = 0;
                        if (typeof data.kpis.current_streak === 'number') {
                            currentStreakValue = data.kpis.current_streak;
                        }

                        let tasksCompletedValue = 0;
                        if (typeof data.kpis.tasks_completed === 'number') {
                            tasksCompletedValue = data.kpis.tasks_completed;
                        }

                        let tasksTotalValue = 0;
                        if (typeof data.kpis.tasks_total === 'number') {
                            tasksTotalValue = data.kpis.tasks_total;
                        }

                        let totalQuizzesValue = 0;
                        if (typeof data.kpis.total_quizzes === 'number') {
                            totalQuizzesValue = data.kpis.total_quizzes;
                        }

                        let averageMasteryValue = 0;
                        if (typeof data.kpis.average_mastery === 'number') {
                            averageMasteryValue = data.kpis.average_mastery;
                        }

                        setKpiData({
                            currentStreak: currentStreakValue,
                            tasksCompleted: tasksCompletedValue,
                            tasksTotal: tasksTotalValue,
                            totalQuizzes: totalQuizzesValue,
                            averageMastery: averageMasteryValue
                        });

                        let startDateValue = '';
                        if (data.kpis.start_date) {
                            startDateValue = data.kpis.start_date;
                        }

                        let endDateValue = '';
                        if (data.kpis.end_date) {
                            endDateValue = data.kpis.end_date;
                        }

                        let isActiveValue = true;
                        if (typeof data.kpis.is_semester_active === 'boolean') {
                            isActiveValue = data.kpis.is_semester_active;
                        }

                        let calculatedCurrentWeek = 0;
                        if (startDateValue) {
                            const startDateObj = new Date(startDateValue);
                            const todayObj = new Date();
                            startDateObj.setHours(0, 0, 0, 0);
                            todayObj.setHours(0, 0, 0, 0);
                            const elapsedDiff = todayObj.getTime() - startDateObj.getTime();
                            const elapsedDaysCount = Math.round(elapsedDiff / (1000 * 60 * 60 * 24));
                            calculatedCurrentWeek = Math.floor(elapsedDaysCount / 7) + 1;
                        }
                        setCurrentWeekNumber(calculatedCurrentWeek);

                        const calculatedSemesterInfo = computeSemesterInfo(startDateValue, endDateValue, isActiveValue);
                        setSemesterInfo(calculatedSemesterInfo);
                    }

                    if (Array.isArray(data.subject_mastery)) {
                        setSubjectMasteries(data.subject_mastery);
                    } else {
                        setSubjectMasteries([]);
                    }

                    if (Array.isArray(data.upcoming_deadlines)) {
                        setUpcomingDeadlines(data.upcoming_deadlines);
                    } else {
                        setUpcomingDeadlines([]);
                    }

                    if (Array.isArray(data.recent_quizzes)) {
                        setRecentQuizzes(data.recent_quizzes);
                    } else {
                        setRecentQuizzes([]);
                    }

                    if (Array.isArray(data.weekly_recap)) {
                        let matchedRecap = null;
                        for (let i = 0; i < data.weekly_recap.length; i = i + 1) {
                            const recapItem = data.weekly_recap[i];
                            let itemWeekNum = 0;
                            if (typeof recapItem.week_start_date === 'number') {
                                itemWeekNum = recapItem.week_start_date;
                            }
                            if (itemWeekNum === calculatedCurrentWeek) {
                                matchedRecap = recapItem;
                                break;
                            }
                        }
                        setWeeklyRecap(matchedRecap);
                    } else if (data.weekly_recap) {
                        setWeeklyRecap(data.weekly_recap);
                    } else {
                        setWeeklyRecap(null);
                    }
                }
            } catch (error) {
                console.error("Failed to load dashboard data:", error);
            } finally {
                setLoading(false);
            }
        }

        const activeSemesterId = localStorage.getItem('activeSemesterId');
        if (activeSemesterId) {
            loadDashboardData(activeSemesterId);
        } else {
            setLoading(false);
        }

        const handleSemesterChange = () => {
            const currentSemesterId = localStorage.getItem('activeSemesterId');
            if (currentSemesterId) {
                loadDashboardData(currentSemesterId);
            } else {
                setLoading(false);
            }
        };

        window.addEventListener('activeSemesterChanged', handleSemesterChange);
        return () => {
            window.removeEventListener('activeSemesterChanged', handleSemesterChange);
        };
    }, []);

    const activeSubjectMasteries = [];
    for (let i = 0; i < subjectMasteries.length; i = i + 1) {
        const subjectItem = subjectMasteries[i];
        if (subjectItem.is_active_in_schedule !== false) {
            activeSubjectMasteries.push(subjectItem);
        }
    }

    const filteredUpcomingDeadlines = [];
    for (let i = 0; i < upcomingDeadlines.length; i = i + 1) {
        const deadlineItem = upcomingDeadlines[i];
        if (deadlineItem.is_completed !== true) {
            let daysLeftNumber = -1;
            if (deadlineItem.due_date) {
                const dueDateObject = new Date(deadlineItem.due_date);
                const todayObject = new Date();
                dueDateObject.setHours(0, 0, 0, 0);
                todayObject.setHours(0, 0, 0, 0);

                const differenceTime = dueDateObject.getTime() - todayObject.getTime();
                daysLeftNumber = Math.round(differenceTime / (1000 * 60 * 60 * 24));
            }

            if (daysLeftNumber >= 0 && daysLeftNumber <= 14) {
                filteredUpcomingDeadlines.push(deadlineItem);
            }
        }
    }

    let recapBodyText = 'No weekly recap available for this week yet.';
    let recapFocusText = 'Complete quizzes and study sessions to generate insights.';
    if (weeklyRecap) {
        let summaryWeekNumber = 0;
        if (typeof weeklyRecap.week_start_date === 'number') {
            summaryWeekNumber = weeklyRecap.week_start_date;
        }
        if (summaryWeekNumber === currentWeekNumber) {
            if (weeklyRecap.recap_text) {
                recapBodyText = weeklyRecap.recap_text;
            }
            if (weeklyRecap.focus_recommendation) {
                recapFocusText = weeklyRecap.focus_recommendation;
            }
        }
    }

    if (loading) {
        return (
            <div className="dashboardPage">
                <div className="dashboardHeader">
                    <h1 className="dashboardTitle">Dashboard</h1>
                </div>
                <div className="loadingContainer">
                    <div className="loadingSpinner" />
                    <p className="loadingText">Loading dashboard...</p>
                </div>
            </div>
        );
    }

    return (
        <div className="dashboardPage">
            <div className="dashboardHeader">
                <h1 className="dashboardTitle">Dashboard</h1>
                <div className="dashboardSemesterBadge">
                    {semesterInfo}
                </div>
            </div>

            <div className="dashboardKpiRow">
                <div className="dashboardKpiCard">
                    <p className="dashboardKpiLabel">Current streak</p>
                    <div className="dashboardKpiValueRow">
                        <span className="dashboardKpiNumber">{kpiData.currentStreak}</span>
                        <span className="dashboardKpiUnit">
                            {kpiData.currentStreak === 1 ? 'day' : 'days'} <span className="dashboardKpiFlame"><Flame size={16} fill="#D97706" color="#D97706" /></span>
                        </span>
                    </div>
                </div>

                <div className="dashboardKpiCard">
                    <p className="dashboardKpiLabel">Tasks completed</p>
                    <div className="dashboardKpiValueRow">
                        <span className="dashboardKpiNumber">{kpiData.tasksCompleted}</span>
                        <span className="dashboardKpiUnit">/ {kpiData.tasksTotal} total</span>
                    </div>
                </div>

                <div className="dashboardKpiCard">
                    <p className="dashboardKpiLabel">Total quizzes taken</p>
                    <div className="dashboardKpiValueRow">
                        <span className="dashboardKpiNumber">{kpiData.totalQuizzes}</span>
                        <span className="dashboardKpiUnit">completed</span>
                    </div>
                </div>

                <div className="dashboardKpiCard">
                    <p className="dashboardKpiLabel">Avg mastery</p>
                    <div className="dashboardKpiValueRow">
                        <span className="dashboardKpiNumberGreen">{kpiData.averageMastery}%</span>
                    </div>
                </div>
            </div>

            <div className="dashboardColumns">
                <div className="dashboardColumn">
                    <div className="dashboardCard">
                        <div className="dashboardCardHeader">
                            <h2 className="dashboardCardTitle">Subject Mastery</h2>
                        </div>
                        <div className="dashboardCardScrollBox">
                            {activeSubjectMasteries.length === 0 ? (
                                <div className="dashboardEmptyPlaceholder">No active subjects</div>
                            ) : (
                                activeSubjectMasteries.map((subjectItem) => {
                                    let percentageScore = 0;
                                    if (typeof subjectItem.mastery_score === 'number') {
                                        percentageScore = Math.round(subjectItem.mastery_score);
                                    }

                                    let isPassingMastery = false;
                                    if (percentageScore >= 50) {
                                        isPassingMastery = true;
                                    }

                                    let percentageClass = 'masteryPercentageRed';
                                    let fillClass = 'masteryFillRed';
                                    if (isPassingMastery) {
                                        percentageClass = 'masteryPercentageGreen';
                                        fillClass = 'masteryFillGreen';
                                    }

                                    return (
                                        <div className="masteryItem" key={subjectItem.id}>
                                            <div className="masteryInfo">
                                                <span className="masterySubjectName">{subjectItem.name}</span>
                                                <span className={percentageClass}>{percentageScore}%</span>
                                            </div>
                                            <div className="masteryTrack">
                                                <div
                                                    className={fillClass}
                                                    style={{ width: `${percentageScore}%` }}
                                                />
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </div>

                    <div className="recapCard">
                        <div className="recapHeader">
                            <h2 className="recapTitle">This Week's Recap</h2>
                            <span className="recapBadge">AI generated</span>
                        </div>
                        <p className="recapBody">
                            {recapBodyText}
                        </p>
                        <p className="recapFocus">
                            <span className="recapFocusLabel">Next week focus: </span>
                            {recapFocusText}
                        </p>
                    </div>
                </div>

                <div className="dashboardColumn">
                    <div className="dashboardCard">
                        <div className="dashboardCardHeader">
                            <h2 className="dashboardCardTitle">Upcoming Deadlines</h2>
                            <span className="dashboardCardMeta">Next 14 days</span>
                        </div>
                        <div className="dashboardCardScrollBox">
                            {filteredUpcomingDeadlines.length === 0 ? (
                                <div className="dashboardEmptyPlaceholder">No upcoming deadlines</div>
                            ) : (
                                filteredUpcomingDeadlines.map((taskItem) => {
                                    let deadlineTypeClass = 'deadlineTypeAssignment';
                                    const rawType = taskItem.type ? taskItem.type.toLowerCase() : '';
                                    if (rawType === 'exam') {
                                        deadlineTypeClass = 'deadlineTypeExam';
                                    } else if (rawType === 'test') {
                                        deadlineTypeClass = 'deadlineTypeTest';
                                    }

                                    let daysLeft = -1;
                                    if (taskItem.due_date) {
                                        const dueObj = new Date(taskItem.due_date);
                                        const nowObj = new Date();
                                        dueObj.setHours(0, 0, 0, 0);
                                        nowObj.setHours(0, 0, 0, 0);
                                        const diffMs = dueObj.getTime() - nowObj.getTime();
                                        daysLeft = Math.round(diffMs / (1000 * 60 * 60 * 24));
                                    }

                                    let dueBadgeClass = 'dueBadgeNormal';
                                    let dueBadgeText = '';
                                    if (daysLeft === 0) {
                                        dueBadgeClass = 'dueBadgeUrgent';
                                        dueBadgeText = 'Due today';
                                    } else if (daysLeft === 1) {
                                        dueBadgeClass = 'dueBadgeUrgent';
                                        dueBadgeText = 'Due tomorrow';
                                    } else if (daysLeft >= 2 && daysLeft <= 3) {
                                        dueBadgeClass = 'dueBadgeUrgent';
                                        dueBadgeText = daysLeft + ' days left';
                                    } else if (daysLeft > 3) {
                                        dueBadgeClass = 'dueBadgeNormal';
                                        dueBadgeText = daysLeft + ' days left';
                                    }

                                    let formattedDueDate = '';
                                    if (taskItem.due_date) {
                                        const parsedDueDate = new Date(taskItem.due_date);
                                        if (!isNaN(parsedDueDate.getTime())) {
                                            const monthNames = [
                                                'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
                                                'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
                                            ];
                                            const monthString = monthNames[parsedDueDate.getMonth()];
                                            const dayNumber = parsedDueDate.getDate();
                                            formattedDueDate = ' · ' + monthString + ' ' + dayNumber;
                                        }
                                    }

                                    const subjectTitle = taskItem.subject_name || '';

                                    return (
                                        <div className="deadlineCard" key={taskItem.id}>
                                            <span className={deadlineTypeClass}>
                                                {taskItem.type || 'Task'}
                                            </span>
                                            <div className="deadlineDetails">
                                                <span className="deadlineTitle">{taskItem.title}</span>
                                                <span className="deadlineSubject">
                                                    {subjectTitle}{formattedDueDate}
                                                </span>
                                            </div>
                                            <span className={dueBadgeClass}>
                                                {dueBadgeText}
                                            </span>
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </div>

                    <div className="dashboardCard">
                        <div className="dashboardCardHeader">
                            <h2 className="dashboardCardTitle">Recent Quiz Activity</h2>
                            <span className="dashboardCardMeta">Last 7 days</span>
                        </div>
                        <div className="dashboardCardScrollBox">
                            {recentQuizzes.length === 0 ? (
                                <div className="dashboardEmptyPlaceholder">No recent quiz activity</div>
                            ) : (
                                recentQuizzes.map((quizAttempt) => {
                                    let scoreValue = 0;
                                    if (typeof quizAttempt.score === 'number') {
                                        scoreValue = Math.round(quizAttempt.score);
                                    }

                                    let isPassed = false;
                                    if (scoreValue >= 50) {
                                        isPassed = true;
                                    }

                                    let scoreClassName = 'quizScoreFail';
                                    let iconContainerClassName = 'quizIconFail';
                                    if (isPassed) {
                                        scoreClassName = 'quizScorePass';
                                        iconContainerClassName = 'quizIconPass';
                                    }

                                    let quizTitle = 'Quiz Attempt';
                                    if (quizAttempt.title) {
                                        quizTitle = quizAttempt.title;
                                    }

                                    let attemptDateString = '';
                                    if (quizAttempt.completed_at) {
                                        const attemptDate = new Date(quizAttempt.completed_at);
                                        if (!isNaN(attemptDate.getTime())) {
                                            const today = new Date();
                                            today.setHours(0, 0, 0, 0);
                                            const attemptDay = new Date(attemptDate);
                                            attemptDay.setHours(0, 0, 0, 0);

                                            const differenceMilliseconds = today.getTime() - attemptDay.getTime();
                                            const differenceDays = Math.round(differenceMilliseconds / (1000 * 60 * 60 * 24));

                                            if (differenceDays <= 0) {
                                                attemptDateString = 'Today';
                                            } else if (differenceDays === 1) {
                                                attemptDateString = 'Yesterday';
                                            } else {
                                                attemptDateString = differenceDays + ' days ago';
                                            }
                                        }
                                    }

                                    let metaText = '';
                                    if (quizAttempt.subject_name && attemptDateString) {
                                        metaText = quizAttempt.subject_name + ' · ' + attemptDateString;
                                    } else if (quizAttempt.subject_name) {
                                        metaText = quizAttempt.subject_name;
                                    } else if (attemptDateString) {
                                        metaText = attemptDateString;
                                    }

                                    return (
                                        <div className="quizActivityCard" key={quizAttempt.id}>
                                            <div className="quizActivityLeft">
                                                <div className={iconContainerClassName}>
                                                    {isPassed ? (
                                                        <Check size={14} strokeWidth={2.5} />
                                                    ) : (
                                                        <X size={14} strokeWidth={2.5} />
                                                    )}
                                                </div>
                                                <div className="quizActivityDetails">
                                                    <span className="quizActivityTitle">
                                                        {quizTitle}
                                                    </span>
                                                    <span className="quizActivityMeta">
                                                        {metaText}
                                                    </span>
                                                </div>
                                            </div>
                                            <span className={scoreClassName}>{scoreValue}%</span>
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

export default Dashboard;
