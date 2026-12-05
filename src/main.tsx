import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles/fonts';
import './styles/globals.css';
import { ready } from './lib/local-db';
import { initTheme } from './lib/theme';

// Set light/dark before anything paints
initTheme();

// Load the on-device database before the first render so every screen
// sees the user's data immediately.
ready().finally(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
});
