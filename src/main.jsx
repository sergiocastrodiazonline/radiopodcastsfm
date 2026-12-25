import { render } from 'preact';
import App from './App.jsx';
import { startIconHydration } from './utils/icons.js';
import 'flag-icons/css/flag-icons.min.css';
import './styles/tailwind.css';
import './styles/legacy.css';
import './styles/responsive.css';
import './styles/player-map.css';
import './styles/experience.css';
import './styles/podcasts.css';

startIconHydration();
render(<App />, document.getElementById('app'));
