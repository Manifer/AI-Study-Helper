import { Outlet } from 'react-router-dom';
import NavigationBar from '../../components/navigationBar';
import '../../styles/pages/main/mainPage.css';

function MainPage() {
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