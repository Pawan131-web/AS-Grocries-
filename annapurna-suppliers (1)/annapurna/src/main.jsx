import React from 'react';
import {createRoot} from 'react-dom/client';
import {ThemeProvider} from './theme.jsx';
import {StorefrontProvider} from './storefrontData.jsx';
import {CartProvider} from './cartStore.jsx';
import App from './App.jsx';
import './theme.css';
import './index.css';
createRoot(document.getElementById('root')).render(<ThemeProvider><StorefrontProvider><CartProvider><App/></CartProvider></StorefrontProvider></ThemeProvider>);
