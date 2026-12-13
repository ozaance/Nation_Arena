import { createRoot } from 'react-dom/client';
import '@fontsource/oswald/500.css';
import '@fontsource/oswald/700.css';
import './styles.css';
import { Admin } from './Admin';
createRoot(document.getElementById('root')!).render(<Admin />);
