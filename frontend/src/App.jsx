import './App.css';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';

// Auth Pages
import Login from './pages/auth/login';
import Register from './pages/auth/register';
import ForgotPassword from './pages/auth/forgotPassword';
import ResetPassword from './pages/auth/resetPassword';

// Main App Layout & Pages
import MainPage from './pages/main/mainPage';
import Timetable from './pages/main/timetable';
import Subjects from './pages/main/subjects';
import Dashboard from './pages/main/dashboard';

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/forgotPassword" element={<ForgotPassword />} />
        <Route path="/resetPassword" element={<ResetPassword />} />

        <Route path="/" element={<MainPage />}>
          <Route index element={<Navigate to="/timetable" replace />} />
          <Route path="timetable" element={<Timetable />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="subjects" element={<Subjects />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

export default App;