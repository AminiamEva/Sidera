import './styles.css';
import { SideraApp } from './app';
import type { SideraDebug } from './app';

declare global {
  interface Window {
    __sidera?: SideraDebug;
  }
}

const canvas = document.getElementById('sky');
if (!(canvas instanceof HTMLCanvasElement)) {
  throw new Error('Sidera: #sky canvas is missing');
}

const app = new SideraApp(canvas);
window.__sidera = app.debug;
