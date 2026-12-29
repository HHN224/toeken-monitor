import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { App } from './App';
import { EdgeDock } from './EdgeDock';
import './styles.css';
import './styles-pixel.css';
import './edge-dock.css';

const root = document.getElementById('root');

if (!root) throw new Error('Root element was not found.');

const dock = window.edgeDock;
if (dock) document.documentElement.dataset.dock = 'true';

createRoot(root).render(<StrictMode>{dock ? <EdgeDock api={dock} /> : <App />}</StrictMode>);
