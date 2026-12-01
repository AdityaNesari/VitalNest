import { useEffect } from 'react';
import { BrowserRouter, Link, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { useApp } from './application/store.ts';
import { bootstrap } from './composition.ts';
import { Layout } from './presentation/components/Layout.tsx';
import { Loading } from './presentation/components/ui.tsx';
import Dashboard from './presentation/pages/Dashboard.tsx';
import Reports from './presentation/pages/Reports.tsx';
import ReportDetail from './presentation/pages/ReportDetail.tsx';
import Trends from './presentation/pages/Trends.tsx';
import Upload, { EditReport } from './presentation/pages/Upload.tsx';
import Settings from './presentation/pages/Settings.tsx';
import Auth from './presentation/pages/Auth.tsx';

function Protected() {
  const ready = useApp(state => state.ready);
  const mode = useApp(state => state.mode);
  if (!ready) return <Loading />;
  return mode === 'signed-out' ? <Navigate to="/login" replace /> : <Outlet />;
}

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}

export default function App() {
  const ready = useApp(state => state.ready);
  useEffect(() => { void bootstrap(); }, []);
  if (!ready) return <Loading />;
  return <BrowserRouter><ScrollToTop /><a className="skip-link" href="#main-content">Skip to content</a><Routes>
    <Route path="/login" element={<Auth key="login" />} />
    <Route path="/signup" element={<Auth key="signup" />} />
    <Route path="/forgot-password" element={<Auth key="forgot" />} />
    <Route path="/reset-password" element={<Auth key="reset" />} />
    <Route element={<Protected />}><Route element={<Layout />}>
      <Route index element={<Dashboard />} />
      <Route path="/reports" element={<Reports />} />
      <Route path="/reports/:id" element={<ReportDetail />} />
      <Route path="/reports/:id/edit" element={<EditReport />} />
      <Route path="/trends" element={<Trends />} />
      <Route path="/upload" element={<Upload />} />
      <Route path="/settings" element={<Settings />} />
      <Route path="*" element={<div className="panel p-12 text-center"><h1 className="page-title">A little off the path.</h1><p className="my-5 text-sm text-muted">We couldn&apos;t find that page.</p><Link to="/" className="btn btn-primary">Back to your overview</Link></div>} />
    </Route></Route>
  </Routes></BrowserRouter>;
}
