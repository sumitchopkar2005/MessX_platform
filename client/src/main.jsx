import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import { AuthProvider } from './context/AuthContext';
import { NotificationProvider } from './context/NotificationContext';
import './index.css';

registerSW({ immediate: true });

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <NotificationProvider>
          <App />
          <Toaster
            position="top-center"
            toastOptions={{
              duration: 3800,
              style: {
                background: '#0e1726',
                color: '#fff',
                borderRadius: '12px',
                fontSize: '13px',
                fontWeight: 500,
                padding: '10px 14px',
              },
              error: { iconTheme: { primary: '#fb7185', secondary: '#0e1726' } },
              success: { iconTheme: { primary: '#34d399', secondary: '#0e1726' } },
            }}
          />
        </NotificationProvider>
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);
