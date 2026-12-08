import { useState, useEffect, useCallback } from 'react';
import type { AuthUser } from './types';
import LandingView from './components/LandingView';
import LeagueDashboard from './components/LeagueDashboard';

function getCleanPathname(): string {
  const raw = window.location.pathname || '/';
  if (raw.length > 1 && raw.endsWith('/')) {
    return raw.slice(0, -1);
  }
  return raw;
}

export default function App() {
  const [pathname, setPathname] = useState<string>(() => getCleanPathname());
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);

  const navigate = useCallback((path: string) => {
    const normalized = path.startsWith('/') ? path : `/${path}`;
    if (window.location.pathname !== normalized) {
      window.history.pushState({}, '', normalized);
    }
    setPathname(normalized);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      setPathname(getCleanPathname());
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    const fetchCurrentUser = async () => {
      try {
        const res = await fetch('/api/auth/me');
        if (res.ok) {
          const data = await res.json();
          if (data.authenticated && data.user) {
            setAuthUser(data.user);
            return;
          }
        }
        setAuthUser(null);
      } catch {
        setAuthUser(null);
      }
    };
    fetchCurrentUser();
  }, []);

  if (pathname === '/' || pathname === '') {
    return (
      <LandingView
        authUser={authUser}
        onNavigate={navigate}
        onAuthChange={setAuthUser}
      />
    );
  }

  if (pathname === '/login') {
    return (
      <LandingView
        authUser={authUser}
        onNavigate={navigate}
        onAuthChange={setAuthUser}
        initialOpenLogin
      />
    );
  }

  const slug = pathname.replace(/^\/+/, '').split('/')[0];

  return (
    <LeagueDashboard
      slug={slug}
      authUser={authUser}
      onNavigate={navigate}
      onAuthChange={setAuthUser}
    />
  );
}
