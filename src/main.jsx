import { createRoot } from 'react-dom/client';
import './style.css';
import App from './App.jsx';
const start = (saved) => createRoot(document.getElementById('root')).render(<App saved={saved || {}} />);
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data);
