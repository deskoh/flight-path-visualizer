import { render } from 'preact';
import { App } from './ui/App';
import { initPwa } from './pwa/register';
import './styles.css';

render(<App />, document.getElementById('app')!);
initPwa();
