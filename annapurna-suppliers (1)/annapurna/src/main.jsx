import React from 'react';
import {createRoot} from 'react-dom/client';
import {StorefrontProvider} from './storefrontData.jsx';
import {CartProvider} from './cartStore.jsx';
import App from './App.jsx';
import './index.css';
createRoot(document.getElementById('root')).render(<StorefrontProvider><CartProvider><App/></CartProvider></StorefrontProvider>);
