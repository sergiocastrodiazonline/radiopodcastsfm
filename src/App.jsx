import { useEffect, useState } from 'preact/hooks';
import { startRuntime } from './runtime/runtime.js';
import Header from './components/Header.jsx';
import Navigation from './components/Navigation.jsx';
import Workspace from './components/Workspace.jsx';
import Player from './components/Player.jsx';
import PodcastPlayer from './components/PodcastPlayer.jsx';
import RadioModals from './components/RadioModals.jsx';
import DatasetMenu from './components/DatasetMenu.jsx';
import Podcasts from './components/Podcasts.jsx';
import MediaModals from './components/MediaModals.jsx';
import Experience from './components/Experience.jsx';

const BOOT_ERRORS = {
  es: 'No se pudo iniciar la aplicación. Recarga la página para volver a intentarlo.',
  en: 'The application could not start. Reload the page to try again.',
  fr: "L'application n'a pas pu démarrer. Recharge la page pour réessayer.",
  de: 'Die Anwendung konnte nicht gestartet werden. Lade die Seite neu, um es erneut zu versuchen.',
  it: "Impossibile avviare l'applicazione. Ricarica la pagina per riprovare.",
  pt: 'Não foi possível iniciar a aplicação. Recarrega a página para tentar novamente.',
};
function bootErrorMessage() {
  let saved = '';
  try { saved = JSON.parse(localStorage.getItem('lang') || '""'); } catch {}
  const languages = [saved, ...(navigator.languages || [navigator.language || 'es'])];
  const language = languages.map(value => String(value).slice(0, 2).toLowerCase()).find(code => BOOT_ERRORS[code]);
  return BOOT_ERRORS[language || 'es'];
}

export default function App() {
  const [bootError, setBootError] = useState('');

  useEffect(() => {
    let mounted = true;
    startRuntime().catch((error) => {
      console.error('No se pudo iniciar Mi Radio FM', error);
      document.body.classList.remove('boot-loading');
      document.getElementById('bootSplash')?.classList.add('hidden');
      if (mounted) setBootError(bootErrorMessage());
    });
    return () => { mounted = false; };
  }, []);

  return (
    <>
      <a class="skip-link" href="#main-content">Saltar al contenido</a>
      {bootError && <div class="boot-error" role="alert">{bootError}</div>}
      <Header />
      <Navigation />
      <Workspace />
      <Player />
      <PodcastPlayer />
      <RadioModals />
      <DatasetMenu />
      <Podcasts />
      <MediaModals />
      <Experience />
    </>
  );
}
