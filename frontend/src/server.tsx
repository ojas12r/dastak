import { renderToString } from 'react-dom/server';
import { Landing } from './pages/Landing.tsx';

/** Only the landing page is built ahead. The desk needs its server, or the recording, before it can show anything. */
export const pages = () => ({ 'index.html': renderToString(<Landing />) });
