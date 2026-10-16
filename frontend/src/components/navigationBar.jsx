import { useState, useEffect } from 'react';
import { NavLink } from 'react-router-dom';
import LogoutButton from './logoutButton';
import { Calendar, BookOpen, LayoutDashboard, GraduationCap } from 'lucide-react';
import { supabase } from '../lib/supabase';
import '../styles/components/navigationBar.css';

function NavigationBar() {
    const [semesters, setSemesters] = useState([]);
    const [selectedSemesterId, setSelectedSemesterId] = useState('');
    const [loading, setLoading] = useState(true);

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

                const response = await fetch('http://127.0.0.1:8000/api/semesters', {
                    method: 'GET',
                    headers: headers
                });

                if (!response.ok) {
                    throw new Error(`Failed to fetch semesters: ${response.statusText}`);
                }

                const result = await response.json();
                const semesterList = result.semester || result.semesters || [];

                if (semesterList && semesterList.length > 0) {
                    setSemesters(semesterList);
                    const savedId = localStorage.getItem('activeSemesterId');
                    const active = semesterList.find((s) => s.id === savedId) || semesterList.find((s) => s.is_active) || semesterList[0];
                    setSelectedSemesterId(active.id);
                    localStorage.setItem('activeSemesterId', active.id);
                }
            } catch (err) {
                console.error('Failed to load semesters from FastAPI backend:', err);
            } finally {
                setLoading(false);
            }
        }

        fetchSemesters();
    }, []);

    const handleSemesterChange = (e) => {
        const newId = e.target.value;
        setSelectedSemesterId(newId);
        localStorage.setItem('activeSemesterId', newId);

        window.dispatchEvent(new CustomEvent('semesterChange', { detail: { semesterId: newId } }));
    };

    return (
        <div className='navContainer'>
            <div className='topNavSection'>
                {/* Semester Switcher Dropdown */}
                <div className='semesterSection'>
                    <div className='semesterHeader'>
                        <GraduationCap size={16} className='semesterIcon' />
                        <span className='semesterLabel'>Semester</span>
                    </div>
                    <select
                        className='semesterSelect'
                        value={selectedSemesterId}
                        onChange={handleSemesterChange}
                        disabled={loading || semesters.length === 0}
                    >
                        {loading ? (
                            <option>Loading semesters...</option>
                        ) : semesters.length === 0 ? (
                            <option value=''>No semesters found</option>
                        ) : (
                            semesters.map((s) => (
                                <option key={s.id} value={s.id}>
                                    {s.label}
                                </option>
                            ))
                        )}
                    </select>
                </div>

                {/* Nav Links */}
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
        </div>
    );
}

export default NavigationBar;