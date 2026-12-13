import { createRoot } from 'react-dom/client';
import '@fontsource/oswald/500.css';
import '@fontsource/oswald/700.css';
import './styles.css';
import { Viewer } from './Viewer';
createRoot(document.getElementById('root')!).render(<Viewer />);
