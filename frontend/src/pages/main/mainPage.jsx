import { Outlet, Navigate } from 'react-router-dom';
import NavigationBar from '../../components/navigationBar';
import '../../styles/pages/main/mainPage.css';

function MainPage() {
  const token = localStorage.getItem('access_token');

  if (!token) {
    return <Navigate to="/login" replace />;
  }

  return (
    <div className="mainLayout">
      <NavigationBar />
      <main className="mainContent">
        <Outlet />
      </main>
    </div>
  );
}

export default MainPage;
