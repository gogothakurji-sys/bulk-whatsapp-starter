import React, { useState, useEffect } from 'react';
import { getBalance, getWalletLogs, sendMessage, getMessageHistory, scheduleMessage, getScheduledMessages, bulkSendMessages, enable2FA, verify2FA, changePassword } from '../utils/api';
import WhatsAppConnect from './WhatsAppConnect.jsx';
import '../theme.css';

const UserDashboard = ({ user, onLogout }) => {
  const [balance, setBalance] = useState(0);
  const [walletLogs, setWalletLogs] = useState([]);
  const [messageHistory, setMessageHistory] = useState([]);
  const [scheduledMessages, setScheduledMessages] = useState([]);
  
  const [number, setNumber] = useState('');
  const [message, setMessage] = useState('');
  const [scheduledTime, setScheduledTime] = useState('');
  const [bulkFile, setBulkFile] = useState(null);
  
  const [show2FASetup, setShow2FASetup] = useState(false);
  const [qrCode, setQrCode] = useState('');
  const [otp, setOtp] = useState('');
  
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  
  const [loading, setLoading] = useState(false);
  const [alert, setAlert] = useState(null);
  const [activeTab, setActiveTab] = useState('send');

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [balanceRes, logsRes, historyRes, scheduledRes] = await Promise.all([
        getBalance(),
        getWalletLogs(),
        getMessageHistory(),
        getScheduledMessages()
      ]);
      setBalance(balanceRes.data.balance);
      setWalletLogs(logsRes.data);
      setMessageHistory(historyRes.data);
      setScheduledMessages(scheduledRes.data);
    } catch (err) {
      showAlert('Failed to fetch data', 'error');
    }
  };

  const showAlert = (msg, type = 'success') => {
    setAlert({ message: msg, type });
    setTimeout(() => setAlert(null), 3000);
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const response = await sendMessage(number, message);
      showAlert('Message sent successfully! ✅');
      setNumber('');
      setMessage('');
      
      // Update balance immediately from response
      if (response.data.balance !== undefined) {
        setBalance(response.data.balance);
      }
      
      fetchData(); // Refresh all data
    } catch (err) {
      showAlert(err.response?.data?.detail || 'Failed to send message', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleScheduleMessage = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await scheduleMessage(number, message, scheduledTime);
      showAlert('Message scheduled successfully! ⏰');
      setNumber('');
      setMessage('');
      setScheduledTime('');
      fetchData();
    } catch (err) {
      showAlert(err.response?.data?.detail || 'Failed to schedule message', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleBulkUpload = async (e) => {
    e.preventDefault();
    if (!bulkFile) return;
    
    setLoading(true);
    try {
      const result = await bulkSendMessages(bulkFile);
      showAlert(`Bulk send: ${result.data.success} sent, ${result.data.failed} failed`);
      setBulkFile(null);
      fetchData();
    } catch (err) {
      showAlert('Failed to send bulk messages', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleEnable2FA = async () => {
    try {
      const response = await enable2FA();
      setQrCode(response.data.qr_code);
      setShow2FASetup(true);
      showAlert('Scan QR code with authenticator app');
    } catch (err) {
      showAlert('Failed to enable 2FA', 'error');
    }
  };

  const handleVerify2FA = async () => {
    try {
      await verify2FA(otp);
      showAlert('2FA enabled successfully! 🔒');
      setShow2FASetup(false);
      setQrCode('');
      setOtp('');
    } catch (err) {
      showAlert('Invalid OTP', 'error');
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    
    if (newPassword !== confirmPassword) {
      showAlert('New passwords do not match!', 'error');
      return;
    }
    
    if (newPassword.length < 6) {
      showAlert('Password must be at least 6 characters', 'error');
      return;
    }
    
    try {
      await changePassword(oldPassword, newPassword);
      showAlert('Password changed successfully! 🔒');
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      showAlert(err.response?.data?.detail || 'Failed to change password', 'error');
    }
  };

  return (
    <div>
      {/* Header */}
      <div className="header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 'bold' }}>User Dashboard</h1>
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
        {/* WhatsApp Connection Status */}
        <WhatsAppConnect />

        {/* Balance Card */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '1.5rem', marginBottom: '2rem' }}>
          <div className="stats-card">
            <h3 style={{ fontSize: '0.875rem', opacity: 0.9, marginBottom: '0.5rem' }}>Account Balance</h3>
            <p style={{ fontSize: '2.5rem', fontWeight: 'bold' }}>₹{balance.toFixed(2)}</p>
            <p style={{ fontSize: '0.75rem', opacity: 0.8, marginTop: '0.5rem' }}>₹1 per message</p>
          </div>
          <div className="stats-card-golden">
            <h3 style={{ fontSize: '0.875rem', opacity: 0.9, marginBottom: '0.5rem' }}>Total Messages Sent</h3>
            <p style={{ fontSize: '2.5rem', fontWeight: 'bold' }}>{messageHistory.filter(m => m.status === 'sent').length}</p>
          </div>
          <div className="stats-card">
            <h3 style={{ fontSize: '0.875rem', opacity: 0.9, marginBottom: '0.5rem' }}>Scheduled Messages</h3>
            <p style={{ fontSize: '2.5rem', fontWeight: 'bold' }}>{scheduledMessages.length}</p>
          </div>
        </div>

        {/* Tabs */}
        <div style={{ marginBottom: '1rem', borderBottom: '2px solid #e5e7eb', display: 'flex', gap: '1rem' }}>
          {['send', 'schedule', 'bulk', 'history', 'security'].map(tab => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              style={{
                padding: '0.75rem 1.5rem',
                border: 'none',
                background: 'none',
                fontWeight: '600',
                color: activeTab === tab ? '#0056d2' : '#6b7280',
                borderBottom: activeTab === tab ? '3px solid #0056d2' : 'none',
                cursor: 'pointer',
                textTransform: 'capitalize'
              }}
            >
              {tab === 'send' ? '📤 Send' : tab === 'schedule' ? '⏰ Schedule' : tab === 'bulk' ? '📁 Bulk' : tab === 'history' ? '📜 History' : '🔒 Security'}
            </button>
          ))}
        </div>

        {/* Send Message Tab */}
        {activeTab === 'send' && (
          <div className="card">
            <h3 style={{ fontSize: '1.25rem', fontWeight: 'bold', marginBottom: '1rem', color: '#0056d2' }}>Send Message</h3>
            
            <div className="alert alert-info" style={{ marginBottom: '1.5rem' }}>
              <strong>⚠️ Important:</strong> WhatsApp must be connected first! Check the "WhatsApp Connect" card above. If not connected, messages will fail.
            </div>
            
            <form onSubmit={handleSendMessage}>
              <div style={{ marginBottom: '1rem' }}>
                <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: '600' }}>Phone Number</label>
                <input
                  className="input"
                  placeholder="919876543210"
                  value={number}
                  onChange={(e) => setNumber(e.target.value)}
                  required
                  disabled={loading}
                />
                <p style={{ fontSize: '0.75rem', color: '#6b7280', marginTop: '0.25rem' }}>
                  Format: Country code + number (e.g., 919876543210)
                </p>
              </div>
              <div style={{ marginBottom: '1rem' }}>
                <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: '600' }}>Message</label>
                <textarea
                  className="input"
                  rows="4"
                  placeholder="Your message here..."
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  required
                  disabled={loading}
                  style={{ resize: 'vertical' }}
                ></textarea>
              </div>
              <button className="btn-primary" type="submit" disabled={loading || balance < 1}>
                {loading ? 'Sending...' : `Send Message (₹1)`}
              </button>
              {balance < 1 && (
                <p style={{ color: '#ef4444', marginTop: '0.5rem', fontSize: '0.875rem' }}>
                  ⚠️ Insufficient balance! Contact admin to add balance.
                </p>
              )}
            </form>
          </div>
        )}

        {/* Schedule Message Tab */}
        {activeTab === 'schedule' && (
          <div className="card">
            <h3 style={{ fontSize: '1.25rem', fontWeight: 'bold', marginBottom: '1rem', color: '#0056d2' }}>Schedule Message</h3>
            <form onSubmit={handleScheduleMessage}>
              <div style={{ marginBottom: '1rem' }}>
                <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: '600' }}>Phone Number</label>
                <input
                  className="input"
                  placeholder="919876543210"
                  value={number}
                  onChange={(e) => setNumber(e.target.value)}
                  required
                  disabled={loading}
                />
              </div>
              <div style={{ marginBottom: '1rem' }}>
                <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: '600' }}>Message</label>
                <textarea
                  className="input"
                  rows="4"
                  placeholder="Your message here..."
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  required
                  disabled={loading}
                  style={{ resize: 'vertical' }}
                ></textarea>
              </div>
              <div style={{ marginBottom: '1rem' }}>
                <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: '600' }}>Schedule Time</label>
                <input
                  className="input"
                  type="datetime-local"
                  value={scheduledTime}
                  onChange={(e) => setScheduledTime(e.target.value)}
                  required
                  disabled={loading}
                />
              </div>
              <button className="btn-primary" type="submit" disabled={loading}>
                {loading ? 'Scheduling...' : 'Schedule Message'}
              </button>
            </form>

            {/* Scheduled Messages List */}
            <div style={{ marginTop: '2rem' }}>
              <h4 style={{ fontSize: '1rem', fontWeight: 'bold', marginBottom: '1rem' }}>Pending Scheduled Messages</h4>
              {scheduledMessages.length === 0 ? (
                <p style={{ color: '#6b7280' }}>No scheduled messages</p>
              ) : (
                scheduledMessages.map((msg, idx) => (
                  <div key={idx} className="card" style={{ marginBottom: '0.5rem', padding: '1rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div>
                        <p style={{ fontWeight: '600' }}>{msg.number}</p>
                        <p style={{ fontSize: '0.875rem', color: '#6b7280' }}>{msg.message.substring(0, 50)}...</p>
                        <p style={{ fontSize: '0.75rem', color: '#6b7280', marginTop: '0.25rem' }}>
                          ⏰ {new Date(msg.scheduled_time).toLocaleString()}
                        </p>
                      </div>
                      <span className="badge badge-pending">Pending</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* Bulk Upload Tab */}
        {activeTab === 'bulk' && (
          <div className="card">
            <h3 style={{ fontSize: '1.25rem', fontWeight: 'bold', marginBottom: '1rem', color: '#0056d2' }}>Bulk Message Upload</h3>
            <form onSubmit={handleBulkUpload}>
              <div style={{ marginBottom: '1rem' }}>
                <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: '600' }}>Upload CSV File</label>
                <input
                  type="file"
                  accept=".csv"
                  onChange={(e) => setBulkFile(e.target.files[0])}
                  style={{ marginBottom: '0.5rem' }}
                />
                <p style={{ fontSize: '0.75rem', color: '#6b7280' }}>
                  CSV format: number,message<br/>
                  Example: 919876543210,Hello World
                </p>
              </div>
              <button className="btn-primary" type="submit" disabled={loading || !bulkFile}>
                {loading ? 'Uploading...' : 'Upload & Send'}
              </button>
            </form>
          </div>
        )}

        {/* History Tab */}
        {activeTab === 'history' && (
          <div className="card">
            <h3 style={{ fontSize: '1.25rem', fontWeight: 'bold', marginBottom: '1rem', color: '#0056d2' }}>Message History</h3>
            {messageHistory.length === 0 ? (
              <p style={{ color: '#6b7280' }}>No messages sent yet</p>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ borderBottom: '2px solid #e5e7eb' }}>
                      <th style={{ padding: '0.75rem', textAlign: 'left' }}>Number</th>
                      <th style={{ padding: '0.75rem', textAlign: 'left' }}>Message</th>
                      <th style={{ padding: '0.75rem', textAlign: 'center' }}>Status</th>
                      <th style={{ padding: '0.75rem', textAlign: 'right' }}>Time</th>
                    </tr>
                  </thead>
                  <tbody>
                    {messageHistory.map((msg, idx) => (
                      <tr key={idx} style={{ borderBottom: '1px solid #e5e7eb' }}>
                        <td style={{ padding: '0.75rem' }}>{msg.number}</td>
                        <td style={{ padding: '0.75rem', maxWidth: '300px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {msg.message}
                        </td>
                        <td style={{ padding: '0.75rem', textAlign: 'center' }}>
                          <span className={`badge badge-${msg.status}`}>{msg.status}</span>
                        </td>
                        <td style={{ padding: '0.75rem', textAlign: 'right', fontSize: '0.875rem', color: '#6b7280' }}>
                          {new Date(msg.timestamp).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Security Tab */}
        {activeTab === 'security' && (
          <div className="card">
            <h3 style={{ fontSize: '1.25rem', fontWeight: 'bold', marginBottom: '1rem', color: '#0056d2' }}>Security Settings</h3>
            
            {/* Change Password Section */}
            <div style={{ marginBottom: '2rem', padding: '1.5rem', background: '#f9fafb', borderRadius: '0.75rem' }}>
              <h4 style={{ fontSize: '1.125rem', fontWeight: 'bold', marginBottom: '1rem', color: '#0056d2' }}>Change Password</h4>
              <form onSubmit={handleChangePassword}>
                <div style={{ marginBottom: '1rem' }}>
                  <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: '600' }}>Current Password</label>
                  <input
                    className="input"
                    type="password"
                    placeholder="Enter current password"
                    value={oldPassword}
                    onChange={(e) => setOldPassword(e.target.value)}
                    required
                  />
                </div>
                <div style={{ marginBottom: '1rem' }}>
                  <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: '600' }}>New Password</label>
                  <input
                    className="input"
                    type="password"
                    placeholder="Enter new password (min 6 characters)"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    required
                    minLength="6"
                  />
                </div>
                <div style={{ marginBottom: '1rem' }}>
                  <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: '600' }}>Confirm New Password</label>
                  <input
                    className="input"
                    type="password"
                    placeholder="Re-enter new password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                  />
                </div>
                <button className="btn-primary" type="submit">
                  Change Password
                </button>
              </form>
            </div>
            
            {/* 2FA Section */}
            <div style={{ marginBottom: '2rem' }}>
              <h4 style={{ fontSize: '1.125rem', fontWeight: 'bold', marginBottom: '1rem', color: '#0056d2' }}>Two-Factor Authentication (2FA)</h4>
              {!user.two_fa_enabled ? (
                <div>
                  <p style={{ marginBottom: '1rem', color: '#6b7280' }}>
                    Two-Factor Authentication (2FA) adds an extra layer of security to your account.
                  </p>
                  {!show2FASetup ? (
                    <button className="btn-primary" onClick={handleEnable2FA}>
                      Enable 2FA
                    </button>
                  ) : (
                    <div>
                      <div style={{ marginBottom: '1rem' }}>
                        <p style={{ fontWeight: '600', marginBottom: '0.5rem' }}>Scan QR Code with Authenticator App:</p>
                        {qrCode && <img src={qrCode} alt="2FA QR Code" style={{ maxWidth: '300px' }} />}
                      </div>
                      <div style={{ marginBottom: '1rem' }}>
                        <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: '600' }}>Enter OTP to Verify</label>
                        <input
                          className="input"
                          type="text"
                          placeholder="6-digit code"
                          maxLength="6"
                          value={otp}
                          onChange={(e) => setOtp(e.target.value)}
                        />
                      </div>
                      <button className="btn-primary" onClick={handleVerify2FA}>
                        Verify & Enable 2FA
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="alert alert-success">
                  <p>✅ Two-Factor Authentication is enabled on your account</p>
                </div>
              )}
            </div>

            {/* Wallet Logs */}
            <div style={{ marginTop: '2rem' }}>
              <h4 style={{ fontSize: '1rem', fontWeight: 'bold', marginBottom: '1rem' }}>Wallet Transaction History</h4>
              {walletLogs.length === 0 ? (
                <p style={{ color: '#6b7280' }}>No transactions yet</p>
              ) : (
                <div style={{ maxHeight: '300px', overflowY: 'auto' }}>
                  {walletLogs.map((log, idx) => (
                    <div key={idx} className="card" style={{ marginBottom: '0.5rem', padding: '0.75rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div>
                          <p style={{ fontSize: '0.875rem', color: '#6b7280' }}>{log.description}</p>
                          <p style={{ fontSize: '0.75rem', color: '#6b7280' }}>
                            {new Date(log.timestamp).toLocaleString()}
                          </p>
                        </div>
                        <p style={{ fontWeight: 'bold', color: log.type === 'add' ? '#10b981' : '#ef4444' }}>
                          {log.type === 'add' ? '+' : '-'}₹{log.amount.toFixed(2)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default UserDashboard;
