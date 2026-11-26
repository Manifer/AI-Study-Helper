import { API_BASE_URL } from '../lib/api';
import { useState, useEffect, useRef } from 'react';
import { NavLink } from 'react-router-dom';
import LogoutButton from './logoutButton';
import CreateSemesterButton from './createSemesterButton';
import { Calendar, BookOpen, LayoutDashboard, GraduationCap, ChevronDown } from 'lucide-react';
import { supabase } from '../lib/supabase';
import '../styles/components/navigationBar.css';

function NavigationBar() {
    const [semesters, setSemesters] = useState([]);
    const [selectedSemesterId, setSelectedSemesterId] = useState('');
    const [loading, setLoading] = useState(true);
    const [semestersFetched, setSemestersFetched] = useState(false);
    const [isDropdownOpen, setIsDropdownOpen] = useState(false);
    const dropdownRef = useRef(null);

    useEffect(() => {
        async function fetchSemesters() {
            try {
                const { data: sessionData } = await supabase.auth.getSession();
                const token = sessionData?.session?.access_token || localStorage.getItem('access_token');

                const headers = {
                    'Content-Type': 'application/json'
                };
                if (token) {
                    headers['Authorization'] = `Bearer ${token}`;
                }

                const response = await fetch(`${API_BASE_URL}/api/semesters`, {
                    method: 'GET',
                    headers: headers
                });

                if (!response.ok) {
                    throw new Error(`Failed to fetch semesters: ${response.statusText}`);
                }

                const result = await response.json();
                const semesterList = result.semester || result.semesters || [];
                setSemestersFetched(true);

                if (semesterList && semesterList.length > 0) {
                    setSemesters(semesterList);
                    const savedId = localStorage.getItem('activeSemesterId');
                    const active = semesterList.find((s) => s.id === savedId) || semesterList.find((s) => s.is_active) || semesterList[0];
                    setSelectedSemesterId(active.id);
                    localStorage.setItem('activeSemesterId', active.id);
                    if (savedId !== active.id) {
                        window.dispatchEvent(new Event('activeSemesterChanged'));
                    }
                } else {
                    const hadSavedSemester = Boolean(localStorage.getItem('activeSemesterId'));
                    setSemesters([]);
                    setSelectedSemesterId('');
                    localStorage.removeItem('activeSemesterId');
                    if (hadSavedSemester) {
                        window.dispatchEvent(new Event('activeSemesterChanged'));
                    }
                }
            } catch (err) {
                console.error('Failed to load semesters from FastAPI backend:', err);
            } finally {
                setLoading(false);
            }
        }

        fetchSemesters();
    }, []);

    useEffect(() => {
        function handleClickOutside(event) {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
                setIsDropdownOpen(false);
            }
        }

        document.addEventListener('mousedown', handleClickOutside);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, []);

    const handleSelectSemester = (id) => {
        setSelectedSemesterId(id);
        localStorage.setItem('activeSemesterId', id);
        setIsDropdownOpen(false);
        window.location.reload();
    };

    const currentSemester = semesters.find((s) => s.id === selectedSemesterId);
    const requiresOnboarding = !loading && semestersFetched && semesters.length === 0;

    return (
        <div className='navContainer'>
            <div className='topNavSection'>
                <div className='semesterSection'>
                    <div className='semesterHeader'>
                        <GraduationCap size={16} className='semesterIcon' />
                        <span className='semesterLabel'>Semester</span>
                    </div>

                    <div className='semesterDropdownWrapper' ref={dropdownRef}>
                        <button
                            type='button'
                            className='semesterDropdownTrigger'
                            onClick={() => setIsDropdownOpen((prev) => !prev)}
                            disabled={loading}
                        >
                            <span className='semesterSelectedText'>
                                {loading
                                    ? 'Loading...'
                                    : currentSemester?.label || 'Select semester'}
                            </span>
                            <ChevronDown
                                size={16}
                                className={`semesterChevron ${isDropdownOpen ? 'semesterChevronOpen' : ''}`}
                            />
                        </button>

                        {isDropdownOpen && (
                            <div className='semesterDropdownMenu'>
                                <div className='semesterOptionsList'>
                                    {semesters.length === 0 ? (
                                        <div className='semesterNoOptions'>No semesters found</div>
                                    ) : (
                                        semesters.map((s) => (
                                            <button
                                                key={s.id}
                                                type='button'
                                                className={s.id === selectedSemesterId ? 'semesterOptionActive' : 'semesterOption'}
                                                onClick={() => handleSelectSemester(s.id)}
                                            >
                                                {s.label}
                                            </button>
                                        ))
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                <nav className='navLinkGroup'>
                    <NavLink
                        to="/timetable"
                        className={({isActive}) => isActive ? 'navLinkActive':'navLink'}>
                        <Calendar size={18} />
                        <span>Timetable</span>
                    </NavLink>
                    <NavLink
                        to="/subjects"
                        className={({isActive}) => isActive ? 'navLinkActive': 'navLink'}>
                        <BookOpen size={18} />
                        <span>Subjects</span>
                    </NavLink>
                    <NavLink
                        to='/dashboard'
                        className={({isActive}) => isActive ? 'navLinkActive': 'navLink'}>
                        <LayoutDashboard size={18} />
                        <span>Dashboard</span>
                    </NavLink>
                </nav>
            </div>

            <LogoutButton />

            {requiresOnboarding && (
                <CreateSemesterButton isOnboarding forceOpen />
            )}
        </div>
    );
}

export default NavigationBar;
