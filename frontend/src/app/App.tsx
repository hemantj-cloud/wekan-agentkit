import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider } from '../auth/AuthProvider';
import { StatusProvider } from './status';
import { Shell } from './Shell';
import { OnboardingRoute } from './OnboardingRoute';
import { SharePage } from './SharePage';
import { WorkspaceLayout } from './WorkspaceLayout';
import { Home } from '../screens/workspace/Home';
import { AddClient, ClientDetail, Clients } from '../screens/workspace/Clients';
import { IntakeRoute } from './IntakeRoute';
import { SolutionRoute } from './SolutionRoute';
import { Billing, ClientBilling } from '../screens/workspace/Billing';
import { Account } from '../screens/workspace/Account';
import { TemplateDetail, Templates } from '../screens/workspace/Templates';
import { ErrorBoundary } from './ErrorBoundary';
import { PRODUCT_NAME } from '../brand';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo({ top: 0 }); }, [pathname]);
  return null;
}

function NotFound() {
  return <main className="page" id="main" tabIndex={-1}><h1>Page not found</h1><p className="lede">This link doesn’t match anything here.</p><a className="btn-primary" href="/">Go to the start</a></main>;
}

export function App() {
  useEffect(() => { document.title = PRODUCT_NAME; }, []);
  return <BrowserRouter>
    <AuthProvider>
      <ScrollToTop/>
      <Routes>
        <Route path="/share/:templateId" element={<Shell publicPage><ErrorBoundary><SharePage/></ErrorBoundary></Shell>}/>
        <Route path="*" element={<Shell><StatusProvider><ErrorBoundary><AppRoutes/></ErrorBoundary></StatusProvider></Shell>}/>
      </Routes>
    </AuthProvider>
  </BrowserRouter>;
}

/** Workspace sections that are ported so far; the sidebar only links to these. */
const SECTIONS = ['/home', '/clients', '/templates', '/billing', '/account'];

function AppRoutes() {
  return <Routes>
    <Route path="/" element={<OnboardingRoute/>}/>
    <Route path="/start" element={<OnboardingRoute/>}/>
    <Route path="/start/:step" element={<OnboardingRoute/>}/>
    <Route element={<WorkspaceLayout sections={SECTIONS}/>}>
      <Route path="/home" element={<Home/>}/>
      <Route path="/clients" element={<Clients/>}/>
      <Route path="/clients/add" element={<AddClient/>}/>
      <Route path="/clients/:clientId" element={<ClientDetail key={location.pathname}/>}/>
      <Route path="/templates" element={<Templates/>}/>
      <Route path="/templates/:templateId" element={<TemplateDetail key={location.pathname}/>}/>
      <Route path="/billing" element={<Billing/>}/>
      <Route path="/account" element={<Account/>}/>
      <Route path="/billing/:clientId" element={<ClientBilling key={location.pathname}/>}/>
      <Route path="/solutions/:workId" element={<SolutionRoute/>}/>
      <Route path="/solutions/:workId/:stage" element={<SolutionRoute/>}/>
    </Route>
    {/* The intake is a full-screen journey like onboarding, so it sits outside the sidebar. */}
    <Route element={<WorkspaceLayout sections={SECTIONS} bare/>}>
      <Route path="/clients/new" element={<IntakeRoute/>}/>
      <Route path="/clients/new/:step" element={<IntakeRoute/>}/>
    </Route>
    <Route path="/solutions" element={<Navigate to="/clients" replace/>}/>
    <Route path="*" element={<NotFound/>}/>
  </Routes>;
}
