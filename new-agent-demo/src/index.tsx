import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css'; // 如果需要全局样式
import App from './App.tsx';
import reportWebVitals from './reportWebVitals.ts'; // Keep .js for now if needed by build tools, or change later

const rootElement = document.getElementById('root');

// Type guard to ensure rootElement is not null
if (!rootElement) {
  throw new Error("Could not find root element with id 'root'");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// If you want to start measuring performance in your app, pass a function
// to log results (for example: reportWebVitals(console.log))
// or send to an analytics endpoint. Learn more: https://bit.ly/CRA-vitals
reportWebVitals(); 