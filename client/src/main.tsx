import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";
import "./lib/i18n";

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').then((registration) => {
      registration.addEventListener('updatefound', () => {
        const newWorker = registration.installing;
        if (newWorker) {
          newWorker.addEventListener('statechange', () => {
            if (newWorker.state === 'activated' && navigator.serviceWorker.controller) {
              console.log('New version available. Refresh to update.');
            }
          });
        }
      });
    }).catch((error) => {
      console.error('Service Worker registration failed:', error);
    });
  });
}

(window as any).__splashStart = performance.now();
createRoot(document.getElementById("root")!).render(<App />);
