import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import * as SecureStore from 'expo-secure-store';
import { MOCK_APPLICATIONS, MOCK_REFERRALS } from '../data/staticData';

const APPS_KEY = 'ls_mobile_apps_v1';
const REFS_KEY = 'ls_mobile_refs_v1';

const ApplicationsContext = createContext(null);

function formatNowParts() {
  const now = new Date();
  const date = new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(now);
  const time = new Intl.DateTimeFormat('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(now);
  return { date, time };
}

function getIconForLoanType(loanType = '') {
  const t = loanType.toLowerCase();
  if (t.includes('home') || t.includes('property')) return 'home';
  if (t.includes('auto') || t.includes('car') || t.includes('vehicle')) return 'car-sport';
  if (t.includes('education')) return 'school';
  return 'briefcase';
}

export function ApplicationsProvider({ children }) {
  const [applications, setApplications] = useState(MOCK_APPLICATIONS);
  const [referrals, setReferrals] = useState(MOCK_REFERRALS);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [rawApps, rawRefs] = await Promise.all([
          SecureStore.getItemAsync(APPS_KEY),
          SecureStore.getItemAsync(REFS_KEY),
        ]);
        if (active && rawApps) {
          const parsed = JSON.parse(rawApps);
          if (Array.isArray(parsed) && parsed.length > 0) setApplications(parsed);
        }
        if (active && rawRefs) {
          const parsed = JSON.parse(rawRefs);
          if (Array.isArray(parsed) && parsed.length > 0) setReferrals(parsed);
        }
      } catch {
        // Keep defaults
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const addApplication = useCallback(({ id, loanType, amount }) => {
    const { date, time } = formatNowParts();
    const entry = {
      id,
      loanType: loanType || 'Home Loan',
      icon: getIconForLoanType(loanType),
      status: 'Pending',
      statusKey: 'pending',
      date,
      time,
      amount: amount || '₹ 5,00,000',
    };
    setApplications((prev) => {
      const next = [entry, ...prev.filter((a) => a.id !== id)].slice(0, 20);
      SecureStore.setItemAsync(APPS_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const addReferral = useCallback(({ name, loanType, amount }) => {
    const entry = {
      id: `REF${Date.now().toString().slice(-4)}`,
      name,
      loanType,
      amount,
      status: 'In Progress',
      payoutNote: '',
    };
    setReferrals((prev) => {
      const next = [entry, ...prev].slice(0, 20);
      SecureStore.setItemAsync(REFS_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  return (
    <ApplicationsContext.Provider value={{ applications, referrals, addApplication, addReferral }}>
      {children}
    </ApplicationsContext.Provider>
  );
}

export function useApplications() {
  return useContext(ApplicationsContext);
}
