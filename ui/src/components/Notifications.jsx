import { createContext, useCallback, useContext, useState } from 'react';
import Alert from '@mui/material/Alert';
import Snackbar from '@mui/material/Snackbar';

export const Severity = Object.freeze({ Success: 'success', Warning: 'warning', Error: 'error' });

const NOTIFICATION_DURATION_MILLISECONDS = 4000;

const NotificationsContext = createContext(() => {});

/** notify(message, severity) shows a short word in the corner, for a change made outside a dialog. */
export function useNotify() {
  return useContext(NotificationsContext);
}

function useNotificationState() {
  const [notification, setNotification] = useState(null);

  const notify = useCallback((message, severity = Severity.Success) => setNotification({ message, severity }), []);
  const close = useCallback(() => setNotification(null), []);

  return { notification, notify, close };
}

export default function NotificationsProvider({ children }) {
  const { notification, notify, close } = useNotificationState();

  return (
    <NotificationsContext.Provider value={notify}>
      {children}
      <Snackbar
        open={notification !== null}
        autoHideDuration={NOTIFICATION_DURATION_MILLISECONDS}
        onClose={close}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
      >
        {notification ? (
          <Alert onClose={close} severity={notification.severity} variant="filled" sx={{ width: '100%' }}>
            {notification.message}
          </Alert>
        ) : undefined}
      </Snackbar>
    </NotificationsContext.Provider>
  );
}
