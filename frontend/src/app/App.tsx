import { Suspense, lazy, useEffect, type ComponentType } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider } from '../auth/AuthProvider';
import { StatusProvider } from './status';
import { Shell } from './Shell';
import { WorkspaceLayout } from './WorkspaceLayout';
import { RouteErrorBoundary } from './ErrorBoundary';
import { PRODUCT_NAME } from '../brand';

/** Route-level code splitting: each area loads its own chunk (the demo, diagram and economics only where they're used). */
const named = <T, K extends keyof T>(load: () => Promise<T>, name: K) => lazy(() => load().then(m => ({ default: m[name] as unknown as ComponentType<any> })));
const OnboardingRoute = named(() => import('./OnboardingRoute'), 'OnboardingRoute');
const SharePage = named(() => import('./SharePage'), 'SharePage');
const Home = named(() => import('../screens/workspace/Home'), 'Home');
const Clients = named(() => import('../screens/workspace/Clients'), 'Clients');
const AddClient = named(() => import('../screens/workspace/Clients'), 'AddClient');
const ClientDetail = named(() => import('../screens/workspace/Clients'), 'ClientDetail');
const IntakeRoute = named(() => import('./IntakeRoute'), 'IntakeRoute');
const SolutionRoute = named(() => import('./SolutionRoute'), 'SolutionRoute');
const Projects = named(() => import('../screens/workspace/Projects'), 'Projects');
const NewProject = named(() => import('../screens/workspace/Projects'), 'NewProject');
const ProjectRoute = named(() => import('../screens/project/Project'), 'ProjectRoute');
const Billing = named(() => import('../screens/workspace/Billing'), 'Billing');
const ClientBilling = named(() => import('../screens/workspace/Billing'), 'ClientBilling');
const Settings = named(() => import('../screens/workspace/Settings'), 'Settings');
const Help = named(() => import('../screens/workspace/Help'), 'Help');
const Templates = named(() => import('../screens/workspace/Templates'), 'Templates');
const TemplateDetail = named(() => import('../screens/workspace/Templates'), 'TemplateDetail');
const ResumeRoute = named(() => import('./ResumeRoute'), 'ResumeRoute');
const Loading = () => <div className="page-loading" aria-busy="true">Loading…</div>;

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo({ top: 0 }); }, [pathname]);
  return null;
}

function NotFound() {
  return <main className="page narrow standalone" id="main" tabIndex={-1}><h1>Page not found</h1><p className="lede">This link doesn’t match anything here.</p><a className="btn-primary" href="/">Go to the start</a></main>;
}

export function App() {
  useEffect(() => { document.title = PRODUCT_NAME; }, []);
  return <BrowserRouter>
    <AuthProvider>
      <ScrollToTop/>
      <Routes>
        <Route path="/share/:templateId" element={<Shell publicPage><RouteErrorBoundary><Suspense fallback={<Loading/>}><SharePage/></Suspense></RouteErrorBoundary></Shell>}/>
        <Route path="*" element={<Shell><StatusProvider><RouteErrorBoundary><Suspense fallback={<Loading/>}><AppRoutes/></Suspense></RouteErrorBoundary></StatusProvider></Shell>}/>
      </Routes>
    </AuthProvider>
  </BrowserRouter>;
}

/** Workspace sections that are ported so far; the sidebar only links to these. */
const SECTIONS = ['/home', '/clients', '/projects', '/templates', '/billing', '/settings', '/help'];

function AppRoutes() {
  return <Routes>
    <Route path="/" element={<OnboardingRoute/>}/>
    <Route path="/start" element={<OnboardingRoute/>}/>
    <Route path="/start/:step" element={<OnboardingRoute/>}/>
    <Route element={<WorkspaceLayout sections={SECTIONS}/>}>
      <Route path="/home" element={<Home/>}/>
      <Route path="/resume" element={<ResumeRoute/>}/>
      <Route path="/clients" element={<Clients/>}/>
      <Route path="/clients/add" element={<AddClient/>}/>
      <Route path="/clients/:clientId" element={<ClientDetail key={location.pathname}/>}/>
      <Route path="/projects" element={<Projects/>}/>
      <Route path="/projects/new" element={<NewProject key={location.search}/>}/>
      <Route path="/projects/:id" element={<ProjectRoute/>}/>
      <Route path="/projects/:id/:phase" element={<ProjectRoute/>}/>
      <Route path="/projects/:id/:phase/:step" element={<ProjectRoute/>}/>
      <Route path="/templates" element={<Templates/>}/>
      <Route path="/templates/:templateId" element={<TemplateDetail key={location.pathname}/>}/>
      <Route path="/billing" element={<Billing/>}/>
      <Route path="/settings" element={<Navigate to="/settings/profile" replace/>}/>
      <Route path="/settings/:tab" element={<Settings/>}/>
      <Route path="/account" element={<Navigate to="/settings/profile" replace/>}/>
      <Route path="/help" element={<Help/>}/>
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
