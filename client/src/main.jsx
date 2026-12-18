import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { GoogleOAuthProvider } from '@react-oauth/google';
import App from './App.jsx';
import { envConfig } from './config/env.js';
import './index.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <GoogleOAuthProvider clientId={envConfig.googleClientId || 'pixlume-mock-client-id'}>
      <App />
    </GoogleOAuthProvider>
  </StrictMode>
);
