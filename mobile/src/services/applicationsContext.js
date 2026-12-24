import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { api } from './api';
import { useAuth } from './authContext';

const ApplicationsContext = createContext(null);

export function ApplicationsProvider({ children }) {
  const { token, isAuthenticated, logout } = useAuth();
  const [applications, setApplications] = useState([]);
  const [referrals, setReferrals] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    if (!token || !isAuthenticated) {
      setApplications([]);
      setReferrals([]);
      setError('');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const data = await api.getApplications(token);
      setApplications(Array.isArray(data.applications) ? data.applications : []);
      setReferrals(Array.isArray(data.referrals) ? data.referrals : []);
    } catch (err) {
      if (err.status === 401) {
        await logout();
        return;
      }
      setError(err.message || 'Unable to load your applications.');
    } finally {
      setLoading(false);
    }
  }, [token, isAuthenticated, logout]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return (
    <ApplicationsContext.Provider
      value={{ applications, referrals, loading, error, refresh }}
    >
      {children}
    </ApplicationsContext.Provider>
  );
}

export function useApplications() {
  return useContext(ApplicationsContext);
}
