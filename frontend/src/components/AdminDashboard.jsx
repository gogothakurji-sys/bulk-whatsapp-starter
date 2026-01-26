import React, { useState, useEffect } from 'react';
import { getUsers, toggleBlock, updateBalance, getDashboardStats, createUser, createMaster, resetPassword } from '../utils/api';
import { sendMessage, bulkSendMessages } from '../utils/api';
import WhatsAppConnect from './WhatsAppConnect.jsx';
import axios from 'axios';
import '../theme.css';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;

const AdminDashboard = ({ user, onLogout }) => {
  const [users, setUsers] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  
  const [message, setMessage] = useState('');
  const [messageNumber, setMessageNumber] = useState('');
  
  const [selectedUser, setSelectedUser] = useState(null);
  const [balanceAmount, setBalanceAmount] = useState('');
  const [newUser, setNewUser] = useState({ username: '', password: '', phone: '' });
  const [newMaster, setNewMaster] = useState({ username: '', password: '', phone: '' });
  const [showCreateUser, setShowCreateUser] = useState(false);
  const [showCreateMaster, setShowCreateMaster] = useState(false);
  const [bulkFile, setBulkFile] = useState(null);
  const [alert, setAlert] = useState(null);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [usersRes, statsRes] = await Promise.all([
        getUsers(),
        getDashboardStats()
      ]);
      setUsers(usersRes.data);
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

  const handleToggleBlock = async (userId) => {
    try {
      await toggleBlock(userId);
      showAlert('User status updated');
      fetchData();
    } catch (err) {
      showAlert('Failed to update status', 'error');
    }
  };

  const handleUpdateBalance = async (action) => {
    if (!selectedUser || !balanceAmount) return;
    
    try {
      await updateBalance(selectedUser, parseFloat(balanceAmount), action);
      showAlert(`Balance ${action}ed successfully`);
      setBalanceAmount('');
      setSelectedUser(null);
      fetchData();
    } catch (err) {
      showAlert(err.response?.data?.detail || 'Failed to update balance', 'error');
    }
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    try {
      await createUser(newUser.username, newUser.password, newUser.phone);
      showAlert('User created successfully');
      setNewUser({ username: '', password: '', phone: '' });
      setShowCreateUser(false);
      fetchData();
    } catch (err) {
      showAlert(err.response?.data?.detail || 'Failed to create user', 'error');
    }
  };

  const handleCreateMaster = async (e) => {
    e.preventDefault();
    try {
      await createMaster(newMaster.username, newMaster.password, newMaster.phone);
      showAlert('Master created successfully! ✅');
      setNewMaster({ username: '', password: '', phone: '' });
      setShowCreateMaster(false);
      fetchData();
    } catch (err) {
      showAlert(err.response?.data?.detail || 'Failed to create master', 'error');
    }
  };

  const handleBulkUpload = async (e) => {
    e.preventDefault();
    if (!bulkFile) return;
    
    try {
      const result = await bulkSendMessages(bulkFile);
      showAlert(`Bulk send: ${result.data.success} sent, ${result.data.failed} failed`);
      setBulkFile(null);
      fetchData();
    } catch (err) {
      showAlert('Failed to send bulk messages', 'error');
    }
  };

  const handleSendAdminMessage = async (e) => {
    e.preventDefault();
    if (!messageNumber || !message) return;
    
    try {
      await sendMessage(messageNumber, message);
      showAlert('Message sent successfully! ✅');
      setMessageNumber('');
      setMessage('');
    } catch (err) {
      showAlert(err.response?.data?.detail || 'Failed to send message', 'error');
    }
  };

  const handleToggleWhatsAppAccess = async (userId, currentStatus) => {
    try {
      const token = localStorage.getItem('token');
      await axios.post(
        `${BACKEND_URL}/api/admin/toggle-whatsapp`,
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
          <h1 style={{ fontSize: '1.5rem', fontWeight: 'bold' }}>Admin Dashboard</h1>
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

      {/* Stats */}
      <div style={{ padding: '2rem' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '1.5rem', marginBottom: '2rem' }}>
          <div className="stats-card">
            <h3 style={{ fontSize: '0.875rem', opacity: 0.9, marginBottom: '0.5rem' }}>Total Users</h3>
            <p style={{ fontSize: '2rem', fontWeight: 'bold' }}>{stats?.total_users || 0}</p>
          </div>
          <div className="stats-card">
            <h3 style={{ fontSize: '0.875rem', opacity: 0.9, marginBottom: '0.5rem' }}>Active Users</h3>
            <p style={{ fontSize: '2rem', fontWeight: 'bold' }}>{stats?.active_users || 0}</p>
          </div>
          <div className="stats-card-golden">
            <h3 style={{ fontSize: '0.875rem', opacity: 0.9, marginBottom: '0.5rem' }}>Messages Today</h3>
            <p style={{ fontSize: '2rem', fontWeight: 'bold' }}>{stats?.total_messages_today || 0}</p>
          </div>
          <div className="stats-card-golden">
            <h3 style={{ fontSize: '0.875rem', opacity: 0.9, marginBottom: '0.5rem' }}>Total Balance</h3>
            <p style={{ fontSize: '2rem', fontWeight: 'bold' }}>₹{stats?.total_balance?.toFixed(2) || 0}</p>
          </div>
        </div>

        {/* WhatsApp Connection */}
        <WhatsAppConnect />

        {/* Actions */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1.5rem', marginBottom: '2rem' }}>
          {/* Create Master */}
          <div className="card" style={{ borderLeft: '5px solid #ffd700' }}>
            <h3 style={{ fontSize: '1.25rem', fontWeight: 'bold', marginBottom: '1rem', color: '#ffd700' }}>👔 Create Master</h3>
            {!showCreateMaster ? (
              <button className="btn-primary" onClick={() => setShowCreateMaster(true)}>+ Create Master</button>
            ) : (
              <form onSubmit={handleCreateMaster}>
                <input
                  className="input"
                  style={{ marginBottom: '0.5rem' }}
                  placeholder="Username"
                  value={newMaster.username}
                  onChange={(e) => setNewMaster({ ...newMaster, username: e.target.value })}
                  required
                />
                <input
                  className="input"
                  style={{ marginBottom: '0.5rem' }}
                  type="password"
                  placeholder="Password"
                  value={newMaster.password}
                  onChange={(e) => setNewMaster({ ...newMaster, password: e.target.value })}
                  required
                />
                <input
                  className="input"
                  style={{ marginBottom: '0.5rem' }}
                  placeholder="Phone (optional)"
                  value={newMaster.phone}
                  onChange={(e) => setNewMaster({ ...newMaster, phone: e.target.value })}
                />
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button type="submit" className="btn-primary" style={{ flex: 1 }}>Create Master</button>
                  <button type="button" className="btn-secondary" onClick={() => setShowCreateMaster(false)}>Cancel</button>
                </div>
                <p style={{ fontSize: '0.75rem', color: '#6b7280', marginTop: '0.5rem' }}>
                  Master: ₹0 balance, Can create users
                </p>
              </form>
            )}
          </div>

          {/* Send Message */}
          <div className="card card-golden">
            <h3 style={{ fontSize: '1.25rem', fontWeight: 'bold', marginBottom: '1rem', color: '#0056d2' }}>Send Message (Admin)</h3>
            <form onSubmit={handleSendAdminMessage}>
              <input
                className="input"
                style={{ marginBottom: '0.5rem' }}
                placeholder="Phone Number (919876543210)"
                value={messageNumber}
                onChange={(e) => setMessageNumber(e.target.value)}
                required
              />
              <textarea
                className="input"
                style={{ marginBottom: '0.5rem', resize: 'vertical' }}
                rows="3"
                placeholder="Message"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                required
              ></textarea>
              <button className="btn-primary" style={{ width: '100%' }}>Send Message</button>
            </form>
            <p style={{ fontSize: '0.75rem', color: '#6b7280', marginTop: '0.5rem' }}>
              Admin can send messages directly (no balance deduction)
            </p>
          </div>

          {/* Create User */}
          <div className="card card-golden">
            <h3 style={{ fontSize: '1.25rem', fontWeight: 'bold', marginBottom: '1rem', color: '#0056d2' }}>Create New User</h3>
            {!showCreateUser ? (
              <button className="btn-secondary" onClick={() => setShowCreateUser(true)}>+ Create User</button>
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
                  <button type="submit" className="btn-primary" style={{ flex: 1 }}>Create</button>
                  <button type="button" className="btn-secondary" onClick={() => setShowCreateUser(false)}>Cancel</button>
                </div>
              </form>
            )}
          </div>

          {/* Bulk Upload */}
          <div className="card card-golden">
            <h3 style={{ fontSize: '1.25rem', fontWeight: 'bold', marginBottom: '1rem', color: '#0056d2' }}>Bulk Message Upload</h3>
            <form onSubmit={handleBulkUpload}>
              <input
                type="file"
                accept=".csv"
                onChange={(e) => setBulkFile(e.target.files[0])}
                style={{ marginBottom: '0.5rem' }}
              />
              <button className="btn-primary" style={{ width: '100%' }} disabled={!bulkFile}>Upload & Send</button>
            </form>
            <p style={{ fontSize: '0.75rem', color: '#6b7280', marginTop: '0.5rem' }}>CSV format: number,message</p>
          </div>
        </div>

        {/* Users List */}
        <div className="card">
          <h3 style={{ fontSize: '1.25rem', fontWeight: 'bold', marginBottom: '1rem', color: '#0056d2' }}>Users Management</h3>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid #e5e7eb' }}>
                  <th style={{ padding: '0.75rem', textAlign: 'left' }}>Username</th>
                  <th style={{ padding: '0.75rem', textAlign: 'left' }}>Role</th>
                  <th style={{ padding: '0.75rem', textAlign: 'left' }}>Phone</th>
                  <th style={{ padding: '0.75rem', textAlign: 'right' }}>Balance</th>
                  <th style={{ padding: '0.75rem', textAlign: 'center' }}>Status</th>
                  <th style={{ padding: '0.75rem', textAlign: 'center' }}>WhatsApp</th>
                  <th style={{ padding: '0.75rem', textAlign: 'center' }}>2FA</th>
                  <th style={{ padding: '0.75rem', textAlign: 'center' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id} style={{ borderBottom: '1px solid #e5e7eb' }}>
                    <td style={{ padding: '0.75rem' }}>{u.username}</td>
                    <td style={{ padding: '0.75rem' }}>
                      <span style={{ 
                        padding: '0.25rem 0.5rem', 
                        borderRadius: '0.25rem',
                        fontSize: '0.75rem',
                        fontWeight: 'bold',
                        background: u.role === 'admin' ? '#ffd700' : u.role === 'master' ? '#0056d2' : '#10b981',
                        color: u.role === 'admin' ? '#000' : '#fff'
                      }}>
                        {u.role?.toUpperCase() || 'USER'}
                      </span>
                    </td>
                    <td style={{ padding: '0.75rem' }}>{u.phone || '-'}</td>
                    <td style={{ padding: '0.75rem', textAlign: 'right', fontWeight: 'bold', color: '#0056d2' }}>₹{u.balance?.toFixed(2) || '0.00'}</td>
                    <td style={{ padding: '0.75rem', textAlign: 'center' }}>
                      <span className={`badge badge-${u.status === 'active' ? 'active' : 'blocked'}`}>
                        {u.status}
                      </span>
                    </td>
                    <td style={{ padding: '0.75rem', textAlign: 'center' }}>
                      {u.whatsapp_connected ? '🟢' : '⚪'}
                    </td>
                    <td style={{ padding: '0.75rem', textAlign: 'center' }}>
                      {u.two_fa_enabled ? '✅' : '❌'}
                    </td>
                    <td style={{ padding: '0.75rem', textAlign: 'center' }}>
                      <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'center', flexWrap: 'wrap' }}>
                        <button
                          className="btn-secondary"
                          style={{ fontSize: '0.75rem', padding: '0.5rem 1rem' }}
                          onClick={() => handleToggleBlock(u.id)}
                        >
                          {u.status === 'active' ? 'Block' : 'Unblock'}
                        </button>
                        <button
                          className="btn-primary"
                          style={{ fontSize: '0.75rem', padding: '0.5rem 1rem' }}
                          onClick={() => setSelectedUser(u.id)}
                        >
                          Balance
                        </button>
                        {u.role === 'user' && (
                          <button
                            className={u.whatsapp_allowed ? "btn-secondary" : "btn-primary"}
                            style={{ fontSize: '0.75rem', padding: '0.5rem 1rem' }}
                            onClick={() => handleToggleWhatsAppAccess(u.id, u.whatsapp_allowed)}
                          >
                            {u.whatsapp_allowed ? 'Disable WA' : 'Enable WA'}
                          </button>
                        )}
                      </div>
                      {selectedUser === u.id && (
                        <div style={{ marginTop: '0.5rem', display: 'flex', gap: '0.5rem' }}>
                          <input
                            className="input"
                            type="number"
                            placeholder="Amount"
                            value={balanceAmount}
                            onChange={(e) => setBalanceAmount(e.target.value)}
                            style={{ fontSize: '0.875rem' }}
                          />
                          <button className="btn-primary" style={{ fontSize: '0.75rem', padding: '0.5rem 0.75rem' }} onClick={() => handleUpdateBalance('add')}>+</button>
                          <button className="btn-secondary" style={{ fontSize: '0.75rem', padding: '0.5rem 0.75rem' }} onClick={() => handleUpdateBalance('deduct')}>-</button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AdminDashboard;
