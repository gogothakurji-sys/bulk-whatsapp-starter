import React, { useState, useEffect } from 'react';
import axios from 'axios';
import '../theme.css';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const MasterDashboard = ({ user, onLogout }) => {
  const [myUsers, setMyUsers] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [alert, setAlert] = useState(null);
  
  const [newUser, setNewUser] = useState({ username: '', password: '', phone: '' });
  const [showCreateUser, setShowCreateUser] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);
  const [transferAmount, setTransferAmount] = useState('');

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const token = localStorage.getItem('token');
      const [usersRes, statsRes] = await Promise.all([
        axios.get(`${API}/master/my-users`, { headers: { Authorization: `Bearer ${token}` } }),
        axios.get(`${API}/master/dashboard-stats`, { headers: { Authorization: `Bearer ${token}` } })
      ]);
      setMyUsers(usersRes.data);
      setStats(statsRes.data);
    } catch (err) {
      showAlert('Failed to fetch data', 'error');
    } finally {
      setLoading(false);
    }
  };

  const showAlert = (msg, type = 'success') => {
    setAlert({ message: msg, type });
    setTimeout(() => setAlert(null), 3000);
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    try {
      const token = localStorage.getItem('token');
      await axios.post(`${API}/master/create-user`, newUser, {
        headers: { Authorization: `Bearer ${token}` }
      });
      showAlert('User created successfully! ✅');
      setNewUser({ username: '', password: '', phone: '' });
      setShowCreateUser(false);
      fetchData();
    } catch (err) {
      showAlert(err.response?.data?.detail || 'Failed to create user', 'error');
    }
  };

  const handleTransferBalance = async () => {
    if (!selectedUser || !transferAmount || transferAmount <= 0) return;
    
    try {
      const token = localStorage.getItem('token');
      const response = await axios.post(
        `${API}/master/transfer-balance`,
        null,
        {
          params: { user_id: selectedUser, amount: parseFloat(transferAmount) },
          headers: { Authorization: `Bearer ${token}` }
        }
      );
      showAlert(`Balance transferred! Your balance: ₹${response.data.your_balance}`);
      setTransferAmount('');
      setSelectedUser(null);
      fetchData();
    } catch (err) {
      showAlert(err.response?.data?.detail || 'Failed to transfer', 'error');
    }
  };

  const handleToggleWhatsApp = async (userId, currentStatus) => {
    try {
      const token = localStorage.getItem('token');
      await axios.post(
        `${API}/master/toggle-whatsapp`,
        null,
        {
          params: { user_id: userId, allowed: !currentStatus },
          headers: { Authorization: `Bearer ${token}` }
        }
      );
      showAlert(`WhatsApp ${!currentStatus ? 'enabled' : 'disabled'} for user`);
      fetchData();
    } catch (err) {
      showAlert('Failed to toggle WhatsApp', 'error');
    }
  };

  const handleForceDisconnect = async (userId) => {
    if (!window.confirm('Force disconnect this user\'s WhatsApp?')) return;
    
    try {
      const token = localStorage.getItem('token');
      await axios.post(
        `${API}/master/force-disconnect-whatsapp`,
        null,
        {
          params: { user_id: userId },
          headers: { Authorization: `Bearer ${token}` }
        }
      );
      showAlert('WhatsApp disconnected for user');
      fetchData();
    } catch (err) {
      showAlert('Failed to disconnect', 'error');
    }
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '100vh' }}>
        <div className="spinner"></div>
      </div>
    );
  }

  return (
    <div>
      {/* Header */}
      <div className="header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 'bold' }}>👔 Master Dashboard</h1>
          <p style={{ fontSize: '0.875rem', opacity: 0.9 }}>Welcome, {user.username}</p>
        </div>
        <button className="btn-primary" onClick={onLogout}>Logout</button>
      </div>

      {/* Alert */}
      {alert && (
        <div className={`alert alert-${alert.type}`}>
          {alert.message}
        </div>
      )}

      <div style={{ padding: '2rem' }}>
        {/* Stats */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1.5rem', marginBottom: '2rem' }}>
          <div className="stats-card-golden">
            <h3 style={{ fontSize: '0.875rem', opacity: 0.9, marginBottom: '0.5rem' }}>My Balance</h3>
            <p style={{ fontSize: '2rem', fontWeight: 'bold' }}>₹{stats?.my_balance?.toFixed(2) || 0}</p>
          </div>
          <div className="stats-card">
            <h3 style={{ fontSize: '0.875rem', opacity: 0.9, marginBottom: '0.5rem' }}>Total Users</h3>
            <p style={{ fontSize: '2rem', fontWeight: 'bold' }}>{stats?.total_users || 0}</p>
          </div>
          <div className="stats-card">
            <h3 style={{ fontSize: '0.875rem', opacity: 0.9, marginBottom: '0.5rem' }}>Active Users</h3>
            <p style={{ fontSize: '2rem', fontWeight: 'bold' }}>{stats?.active_users || 0}</p>
          </div>
          <div className="stats-card-golden">
            <h3 style={{ fontSize: '0.875rem', opacity: 0.9, marginBottom: '0.5rem' }}>WhatsApp Connected</h3>
            <p style={{ fontSize: '2rem', fontWeight: 'bold' }}>{stats?.whatsapp_connected_users || 0}</p>
          </div>
        </div>

        {/* Create User */}
        <div className="card card-golden" style={{ marginBottom: '2rem' }}>
          <h3 style={{ fontSize: '1.25rem', fontWeight: 'bold', marginBottom: '1rem', color: '#0056d2' }}>Create User</h3>
          {!showCreateUser ? (
            <button className="btn-primary" onClick={() => setShowCreateUser(true)}>+ Create New User</button>
          ) : (
            <form onSubmit={handleCreateUser}>
              <input
                className="input"
                style={{ marginBottom: '0.5rem' }}
                placeholder="Username"
                value={newUser.username}
                onChange={(e) => setNewUser({ ...newUser, username: e.target.value })}
                required
              />
              <input
                className="input"
                style={{ marginBottom: '0.5rem' }}
                type="password"
                placeholder="Password"
                value={newUser.password}
                onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                required
              />
              <input
                className="input"
                style={{ marginBottom: '0.5rem' }}
                placeholder="Phone (optional)"
                value={newUser.phone}
                onChange={(e) => setNewUser({ ...newUser, phone: e.target.value })}
              />
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button type="submit" className="btn-primary" style={{ flex: 1 }}>Create User</button>
                <button type="button" className="btn-secondary" onClick={() => setShowCreateUser(false)}>Cancel</button>
              </div>
            </form>
          )}
        </div>

        {/* My Users Table */}
        <div className="card">
          <h3 style={{ fontSize: '1.25rem', fontWeight: 'bold', marginBottom: '1rem', color: '#0056d2' }}>My Users</h3>
          {myUsers.length === 0 ? (
            <p style={{ color: '#6b7280', textAlign: 'center', padding: '2rem' }}>No users yet. Create your first user!</p>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ borderBottom: '2px solid #e5e7eb' }}>
                    <th style={{ padding: '0.75rem', textAlign: 'left' }}>Username</th>
                    <th style={{ padding: '0.75rem', textAlign: 'left' }}>Phone</th>
                    <th style={{ padding: '0.75rem', textAlign: 'right' }}>Balance</th>
                    <th style={{ padding: '0.75rem', textAlign: 'center' }}>Status</th>
                    <th style={{ padding: '0.75rem', textAlign: 'center' }}>WhatsApp</th>
                    <th style={{ padding: '0.75rem', textAlign: 'center' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {myUsers.map((u) => (
                    <tr key={u.id} style={{ borderBottom: '1px solid #e5e7eb' }}>
                      <td style={{ padding: '0.75rem' }}>{u.username}</td>
                      <td style={{ padding: '0.75rem' }}>{u.phone || '-'}</td>
                      <td style={{ padding: '0.75rem', textAlign: 'right', fontWeight: 'bold', color: '#0056d2' }}>
                        ₹{u.balance?.toFixed(2) || '0.00'}
                      </td>
                      <td style={{ padding: '0.75rem', textAlign: 'center' }}>
                        <span className={`badge badge-${u.status === 'active' ? 'active' : 'blocked'}`}>
                          {u.status}
                        </span>
                      </td>
                      <td style={{ padding: '0.75rem', textAlign: 'center' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', alignItems: 'center' }}>
                          <span>{u.whatsapp_connected ? '🟢' : '⚪'}</span>
                          <span style={{ fontSize: '0.7rem', color: u.whatsapp_allowed ? '#10b981' : '#ef4444' }}>
                            {u.whatsapp_allowed ? 'Allowed' : 'Blocked'}
                          </span>
                        </div>
                      </td>
                      <td style={{ padding: '0.75rem', textAlign: 'center' }}>
                        <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'center', flexWrap: 'wrap' }}>
                          <button
                            className="btn-primary"
                            style={{ fontSize: '0.75rem', padding: '0.5rem 0.75rem' }}
                            onClick={() => setSelectedUser(u.id)}
                          >
                            Transfer ₹
                          </button>
                          <button
                            className="btn-secondary"
                            style={{ fontSize: '0.75rem', padding: '0.5rem 0.75rem' }}
                            onClick={() => handleToggleWhatsApp(u.id, u.whatsapp_allowed)}
                          >
                            {u.whatsapp_allowed ? 'Block WA' : 'Allow WA'}
                          </button>
                          {u.whatsapp_connected && (
                            <button
                              style={{ 
                                fontSize: '0.75rem', 
                                padding: '0.5rem 0.75rem',
                                background: '#ef4444',
                                color: 'white',
                                border: 'none',
                                borderRadius: '0.5rem',
                                cursor: 'pointer'
                              }}
                              onClick={() => handleForceDisconnect(u.id)}
                            >
                              Disconnect
                            </button>
                          )}
                        </div>
                        {selectedUser === u.id && (
                          <div style={{ marginTop: '0.5rem', display: 'flex', gap: '0.5rem' }}>
                            <input
                              className="input"
                              type="number"
                              placeholder="Amount"
                              value={transferAmount}
                              onChange={(e) => setTransferAmount(e.target.value)}
                              style={{ fontSize: '0.875rem' }}
                            />
                            <button 
                              className="btn-primary" 
                              style={{ fontSize: '0.75rem', padding: '0.5rem 0.75rem' }} 
                              onClick={handleTransferBalance}
                            >
                              Send
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default MasterDashboard;
