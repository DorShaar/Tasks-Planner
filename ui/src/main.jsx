import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import NotificationsProvider from './components/Notifications';
import ColorModeProvider from './theme/ColorMode';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ColorModeProvider>
      <NotificationsProvider>
        <App />
      </NotificationsProvider>
    </ColorModeProvider>
  </React.StrictMode>
);
