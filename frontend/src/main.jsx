import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { Provider } from 'react-redux';
import 'bootstrap/dist/css/bootstrap.min.css';
import './styles/index.css';
import './styles/refine.css';
import './styles/tokens.css';
// Importing the store applies the dark theme + persisted accent/density to
// <html> synchronously,
// before first paint, so there is no theme flash.
import { store } from './store/index.js';
import App from './App.jsx';
// Imported after App so it layers after every page stylesheet: the scroll
// overlap root-cause fix must win over page-level polish layers.
import './styles/scroll-fix.css';
import './styles/final-polish.css';
import './styles/vintra.css';
import { AuthProvider } from './context/AuthContext.jsx';
import { DatasetProvider } from './context/DatasetContext.jsx';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <Provider store={store}>
      <BrowserRouter>
        <AuthProvider>
          <DatasetProvider>
            <App />
          </DatasetProvider>
        </AuthProvider>
      </BrowserRouter>
    </Provider>
  </React.StrictMode>,
);
