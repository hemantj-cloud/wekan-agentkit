import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
// The v34 visual layer in v34's load order (DESIGN.md; studio.css is the canonical primitives layer), then agentkit's app states.
import './styles/product.css';
import './styles/wekan.css';
import './styles/refinement.css';
import './styles/onboarding28.css';
import './styles/workspace28.css';
import './styles/revision.css';
import './styles/studio.css';
import './styles/v34.css';
import './styles/base.css';
import './styles/v39.css';

createRoot(document.getElementById('root')!).render(<StrictMode><App/></StrictMode>);
