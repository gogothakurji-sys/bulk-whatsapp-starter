import React, { useState, useEffect } from 'react';
import axios from 'axios';
import '../theme.css';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const WhatsAppConnect = () => {
  const [qrCode, setQrCode] = useState(null);
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(true);

  const checkStatus = async () => {
    try {
      const response = await axios.get(`${API}/whatsapp/qr`);
      
      if (response.data.connected) {
        setConnected(true);
        setQrCode(null);
      } else if (response.data.qr) {
        setQrCode(response.data.qr);
        setConnected(false);
      }
      setLoading(false);
    } catch (err) {
      console.error('Error checking WhatsApp status:', err);
      setLoading(false);
    }
  };

  useEffect(() => {
    checkStatus();
    const interval = setInterval(checkStatus, 5000);
    return () => clearInterval(interval);
  }, []);

  if (loading) {
    return (
      <div className="card" style={{ textAlign: 'center', padding: '3rem' }}>
        <div className="spinner" style={{ margin: '0 auto' }}></div>
        <p style={{ marginTop: '1rem', color: '#6b7280' }}>Checking WhatsApp connection...</p>
      </div>
    );
  }

  if (connected) {
    return (
      <div className="card" style={{ background: 'linear-gradient(135deg, #10b981 0%, #34d399 100%)', color: 'white', textAlign: 'center', padding: '2rem' }}>
        <div style={{ fontSize: '4rem' }}>✅</div>
        <h2 style={{ fontSize: '2rem', marginTop: '1rem' }}>WhatsApp Connected!</h2>
        <p style={{ fontSize: '1.25rem', opacity: 0.9 }}>Ready to send messages</p>
      </div>
    );
  }

  return (
    <div className="card" style={{ textAlign: 'center', padding: '2rem' }}>
      <h2 style={{ color: '#0056d2', marginBottom: '1.5rem' }}>📱 Connect WhatsApp</h2>
      
      {qrCode ? (
        <div>
          <img 
            src={qrCode} 
            alt="WhatsApp QR Code" 
            style={{ 
              maxWidth: '400px', 
              border: '5px solid #ffd700', 
              borderRadius: '1rem',
              padding: '1rem',
              background: 'white'
            }} 
          />
          
          <div style={{ 
            marginTop: '1.5rem', 
            textAlign: 'left', 
            background: '#f0f0f0', 
            padding: '1.5rem', 
            borderRadius: '0.75rem' 
          }}>
            <h3 style={{ color: '#0056d2', marginBottom: '1rem' }}>Steps to connect:</h3>
            <ol style={{ paddingLeft: '1.5rem' }}>
              <li style={{ marginBottom: '0.5rem' }}>Open <strong>WhatsApp</strong> on your phone</li>
              <li style={{ marginBottom: '0.5rem' }}>Go to <strong>Settings → Linked Devices</strong></li>
              <li style={{ marginBottom: '0.5rem' }}>Tap <strong>"Link a Device"</strong></li>
              <li style={{ marginBottom: '0.5rem' }}>Scan this QR code</li>
            </ol>
          </div>
          
          <p style={{ marginTop: '1rem', color: '#6b7280', fontSize: '0.875rem' }}>
            🔄 QR code refreshes every 5 seconds
          </p>
        </div>
      ) : (
        <div>
          <div className="spinner" style={{ margin: '0 auto 1rem' }}></div>
          <p style={{ color: '#6b7280' }}>Generating QR code...</p>
        </div>
      )}
    </div>
  );
};

export default WhatsAppConnect;
