# React Navigation & Routing Cheatsheet (`react-router-dom`)

This guide explains how navigation works in React, covering clickable links, programmatic redirects after forms/auth, and the persistent sidebar shell layout.

---

## 1. Core Rule: Never Use Regular `<a>` Tags

In traditional websites, you used:
```html
<!-- ❌ DO NOT USE IN REACT: Forces a full browser reload -->
<a href="/register">Register</a>
```
In a React Single Page Application (SPA), a browser reload wipes out all in-memory React state (`useState`, active timers, pending data). 

Instead, React Router swaps components on screen **instantly** without refreshing the page.

---

## 2. Navigating with Clickable Links: `<Link>` & `<NavLink>`

Use these when the user clicks text, an icon, or a button-styled link to visit another page.

### A. `<Link>` (General Purpose)
Used for simple hyperlinks like moving between Login, Register, and Forgot Password:

```jsx
import { Link } from 'react-router-dom';

function LoginPage() {
  return (
    <div>
      <p>
        Don't have an account? <Link to="/register">Register</Link>
      </p>
      <p>
        <Link to="/forgot-password">Forgot password?</Link>
      </p>
    </div>
  );
}
```

### B. `<NavLink>` (For Navigation Bars & Sidebars)
`<NavLink>` is identical to `<Link>`, but it **knows if its target path matches the current browser URL**. 

You can use this to add an `active` CSS class to highlight the current tab:

```jsx
import { NavLink } from 'react-router-dom';

function Sidebar() {
  return (
    <nav className="sidebar">
      {/* isActive is true if the current URL is /timetable */}
      <NavLink 
        to="/timetable" 
        className={({ isActive }) => isActive ? "nav-item active" : "nav-item"}
      >
        Timetable
      </NavLink>

      <NavLink 
        to="/dashboard" 
        className={({ isActive }) => isActive ? "nav-item active" : "nav-item"}
      >
        Dashboard
      </NavLink>
    </nav>
  );
}
```

---

## 3. Navigating with Code: `useNavigate()`

Use `useNavigate` when you want to change pages **programmatically inside a function** (e.g. after a form submits, after user logs in, or on logout).

### Step 1: Call the hook at the top of your component
```javascript
import { useNavigate } from 'react-router-dom';

function LoginPage() {
  const navigate = useNavigate(); // Must be called inside the component body!
```

### Step 2: Call `navigate('/path')` after your logic finishes
```javascript
  const handleLogin = async (e) => {
    e.preventDefault();

    // 1. Validate fields...
    if (!checkErrors()) return;

    // 2. Call Supabase...
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      setServerError(error.message);
      return;
    }

    // 3. Success! Redirect user to the timetable
    navigate('/timetable');
  };
```

### Useful `navigate` Variations:
```javascript
navigate('/dashboard');           // Go to /dashboard
navigate('/login', { replace: true }); // Go to /login and replace current history (user can't click "back")
navigate(-1);                     // Go back 1 page (like clicking browser back button)
```

---

## 4. The App Shell Layout: Keeping the Sidebar Fixed

To keep your sidebar fixed on the left while changing pages on the right, use **Nested Routes** and the **`<Outlet />`** component.

### Mental Model: `<Outlet />` is a Window Frame
- **`<Sidebar />`** sits permanently on the left.
- **`<Outlet />`** is an empty frame on the right. 
- React Router automatically injects whatever child page matches the current URL into `<Outlet />`.

```
┌───────────────┬──────────────────────────────────────────┐
│               │                                          │
│   <Sidebar>   │                <Outlet />                │
│               │  (Swaps: Timetable / Dashboard / Upload) │
│               │                                          │
└───────────────┴──────────────────────────────────────────┘
```

### Step 1: Create `AppLayout.jsx`
```jsx
// src/components/layout/AppLayout.jsx
import { Outlet } from 'react-router-dom';
import Sidebar from './Sidebar';

function AppLayout() {
  return (
    <div style={{ display: 'flex', minHeight: '100vh' }}>
      {/* 1. Permanent Sidebar */}
      <Sidebar />

      {/* 2. Main Content Area */}
      <main style={{ flex: 1, padding: '24px' }}>
        {/* React Router renders current page component HERE */}
        <Outlet />
      </main>
    </div>
  );
}

export default AppLayout;
```

### Step 2: Configure Routes in `App.jsx`
Notice how `login` and `register` are **outside** `AppLayout` (so they get no sidebar), while app pages are **nested inside** `AppLayout`:

```jsx
// src/App.jsx
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import AppLayout from './components/layout/AppLayout';

import Login from './pages/Login';
import Register from './pages/Register';
import ForgotPassword from './pages/ForgotPassword';

import Timetable from './pages/Timetable';
import Dashboard from './pages/Dashboard';
import Subjects from './pages/Subjects';
import Upload from './pages/Upload';

function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* --- FULL PAGE ROUTES (NO SIDEBAR) --- */}
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />

        {/* --- APP SHELL ROUTES (HAS SIDEBAR VIA APPLAYOUT) --- */}
        <Route path="/" element={<AppLayout />}>
          {/* Default redirect: Visiting "/" redirects to "/timetable" */}
          <Route index element={<Navigate to="/timetable" replace />} />

          {/* Child pages rendered inside <Outlet /> */}
          <Route path="timetable" element={<Timetable />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="subjects" element={<Subjects />} />
          <Route path="upload" element={<Upload />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

export default App;
```

---

## 5. Quick Comparison Summary

| Tool | When To Use It | Example |
|---|---|---|
| `<Link to="...">` | Regular clickable link on a page | Moving between Login & Register |
| `<NavLink to="...">` | Sidebar or tab menu links that need an active highlight | Sidebar tabs (`Timetable`, `Subjects`) |
| `useNavigate()` | Changing pages inside a function / code | Redirecting after login, logout, or form save |
| `<Outlet />` | Creating parent layouts that wrap child pages | Placing next to `<Sidebar>` in `AppLayout` |
| `<Navigate to="..." />` | Automatic instant redirects in route definitions | Sending `/` directly to `/timetable` |
