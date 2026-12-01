"use client";

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import styles from './adminLayout.module.css';

export default function AdminShell({ children }) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [authStatus, setAuthStatus] = useState('checking'); // 'checking' | 'authorized' | 'unauthorized'
  const [adminUser, setAdminUser] = useState(null);
  const pathname = usePathname();
  const [prevPathname, setPrevPathname] = useState(pathname);

  if (pathname !== prevPathname) {
    setPrevPathname(pathname);
    setIsSidebarOpen(false);
  }

  useEffect(() => {
    let active = true;

    const verifyAdminSession = async () => {
      try {
        const token = localStorage.getItem('asg_token');
        const headers = token ? { Authorization: `Bearer ${token}` } : {};
        const res = await fetch('/api/auth/session', {
          headers,
          cache: 'no-store',
        });

        if (!res.ok) {
          if (active) {
            setAuthStatus('unauthorized');
            localStorage.removeItem('asg_token');
            localStorage.removeItem('asg_role');
            localStorage.removeItem('asg_user');
            window.location.replace(`/login?redirect=${encodeURIComponent(pathname || '/admin')}`);
          }
          return;
        }

        const data = await res.json();
        if (!data.authenticated || !data.user || data.user.role !== 'admin') {
          if (active) {
            setAuthStatus('unauthorized');
            window.location.replace('/');
          }
          return;
        }

        if (active) {
          setAdminUser(data.user);
          setAuthStatus('authorized');
        }
      } catch (err) {
        if (active) {
          setAuthStatus('unauthorized');
          window.location.replace('/login?redirect=/admin');
        }
      }
    };

    verifyAdminSession();

    return () => {
      active = false;
    };
  }, [pathname]);

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch (e) {}
    localStorage.removeItem('asg_token');
    localStorage.removeItem('asg_role');
    localStorage.removeItem('asg_user');
    window.location.href = '/login';
  };

  if (authStatus !== 'authorized') {
    return (
      <div style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#F8FAFC',
        color: '#334155',
        gap: '0.75rem',
        padding: '2rem',
        textAlign: 'center'
      }}>
        <div style={{ fontSize: '2rem' }}>🔒</div>
        <h2 style={{ margin: 0, fontSize: '1.25rem', color: '#0F172A' }}>
          {authStatus === 'checking' ? 'Verifying admin access...' : 'Unauthorized access. Redirecting...'}
        </h2>
      </div>
    );
  }

  return (
    <div className={styles.adminWrapper}>
      {/* Mobile Backdrop */}
      {isSidebarOpen && (
        <div 
          className={styles.sidebarOverlay} 
          onClick={() => setIsSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
      <aside className={`${styles.sidebar} ${isSidebarOpen ? styles.sidebarOpen : ''}`}>
        <div className={styles.sidebarHeader}>
          <div className={styles.logo}>
            Avinash<span>Admin</span>
          </div>
          <button 
            className={styles.sidebarCloseBtn}
            onClick={() => setIsSidebarOpen(false)}
            aria-label="Close menu"
          >
            &times;
          </button>
        </div>

        <nav className={styles.nav}>
          <Link href="/admin">Dashboard Overview</Link>
          <Link href="/admin/orders">Order Management</Link>
          <Link href="/admin/ecommerce">Books &amp; Store Catalog</Link>
          <Link href="/admin/career-guidance">Career Guidance</Link>
          <Link href="/admin/startup-guidance">Start-up Guidance &amp; Video</Link>
          <Link href="/admin/coupons">Coupons &amp; Discounts</Link>
          <Link href="/admin/webinars">Webinars</Link>
          <Link href="/admin/webinar-registrations">Webinar Attendees</Link>
          <Link href="/admin/seminars">Seminars</Link>
          <Link href="/admin/seminar-registrations">Seminar Attendees</Link>
          <Link href="/admin/past-workshops">Past Workshops &amp; Gallery</Link>
          <Link href="/admin/scanner">QR Check-In Scanner</Link>
          <Link href="/admin/appointments">Consulting &amp; Start-up</Link>
          <Link href="/admin/content">Content &amp; Blogs</Link>
          <Link href="/admin/reviews">Reviews &amp; Feedback</Link>
          <Link href="/admin/college-reviews">College Reviews &amp; QR</Link>
        </nav>

        <div className={styles.bottomNav}>
          <Link href="/" className={styles.backLink}>&larr; Back to Public Site</Link>
          <button onClick={handleLogout} className={styles.logoutBtn}>Logout</button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className={styles.mainContent}>
        <header className={styles.topbar}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <button 
              className={styles.menuToggleBtn}
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              aria-label="Toggle admin sidebar"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ width: '22px', height: '22px' }}>
                <line x1="3" y1="12" x2="21" y2="12"></line>
                <line x1="3" y1="6" x2="21" y2="6"></line>
                <line x1="3" y1="18" x2="21" y2="18"></line>
              </svg>
            </button>
            <div className={styles.search}>
              <input type="text" placeholder="Search orders, clients, or content..." />
            </div>
          </div>

          <div className={styles.profile}>
            <span>{adminUser?.name || 'Admin User'}</span>
            <div className={styles.avatar}>{(adminUser?.name || 'A')[0].toUpperCase()}</div>
          </div>
        </header>

        <div className={styles.pageContent}>
          {children}
        </div>
      </main>
    </div>
  );
}
