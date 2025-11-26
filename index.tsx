import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { ThemeProvider } from './hooks/useTheme';
import { SettingsProvider } from './hooks/useSettings';
import { LanguageProvider } from './hooks/useLanguage';
import { FontSizeProvider } from './hooks/useFontSize';

// Register Service Worker for PWA
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').then(registration => {
      console.log('SW registered: ', registration);
    }).catch(registrationError => {
      console.log('SW registration failed: ', registrationError);
    });
  });
}

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <ThemeProvider>
      <SettingsProvider>
        <FontSizeProvider>
          <LanguageProvider>
            <App />
          </LanguageProvider>
        </FontSizeProvider>
      </SettingsProvider>
    </ThemeProvider>
  </React.StrictMode>
);