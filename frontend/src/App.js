import React, { useState, useEffect } from 'react';
import Login from './components/Login.jsx';
import AdminDashboard from './components/AdminDashboard.jsx';
import UserDashboard from './components/UserDashboard.jsx';
import './theme.css';

function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Check if user is already logged in
    const token = localStorage.getItem('token');
    const savedUser = localStorage.getItem('user');
    
    if (token && savedUser) {
      try {
        setUser(JSON.parse(savedUser));
      } catch (err) {
        localStorage.clear();
      }
    }
    setLoading(false);
  }, []);

  const handleLogin = (userData) => {
    setUser(userData);
  };

  const handleLogout = () => {
    localStorage.clear();
    setUser(null);
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '100vh' }}>
        <div className="spinner"></div>
      </div>
    );
  }

  if (!user) {
    return <Login onLogin={handleLogin} />;
  }

  // Role-based dashboard routing
  const role = user.role || (user.is_admin ? 'admin' : 'user');
  
  if (role === 'admin') {
    return <AdminDashboard user={user} onLogout={handleLogout} />;
  } else if (role === 'master') {
    // TODO: Master dashboard coming soon
    return (
      <div style={{ padding: '2rem', textAlign: 'center' }}>
        <h1>Master Dashboard Coming Soon! 🚀</h1>
        <p>Role: {role}</p>
        <p>Username: {user.username}</p>
        <button className="btn-primary" onClick={handleLogout}>Logout</button>
      </div>
    );
  } else {
    return <UserDashboard user={user} onLogout={handleLogout} />;
  }
}

export default App;
