import { NavLink } from 'react-router-dom';
import LogoutButton from './logoutButton';
import { Calendar, BookOpen, LayoutDashboard } from 'lucide-react';
import '../styles/components/navigationBar.css'

function NavigationBar() {
    return(
        <div className='navContainer'>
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
            <LogoutButton></LogoutButton>
        </div>
    )
}
export default NavigationBar;