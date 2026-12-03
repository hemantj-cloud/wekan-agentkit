import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import './styles/product.css';
import './styles/wekan.css';
import './styles/base.css';

createRoot(document.getElementById('root')!).render(<StrictMode><App/></StrictMode>);
