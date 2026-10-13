import { Outlet } from 'react-router-dom';
import NavigationBar from '../../components/navigationBar';

function MainPage() {
  return (
    <div style={{ display: 'flex', minHeight: '100vh' }}>
      <NavigationBar />
      <main style={{ flex: 1, padding: '24px' }}>
        <Outlet />
      </main>
    </div>
  );
}
export default MainPage