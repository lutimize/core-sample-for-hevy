import './style.css';
import '@fontsource-variable/archivo/wdth.css';

const saved = localStorage.getItem('light');
document.documentElement.dataset.light = saved ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'uv' : 'day');
