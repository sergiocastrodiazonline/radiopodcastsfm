import EmblaCarousel from 'embla-carousel';
import { $, $$ } from '../utils/dom.js';
import { languageFlag } from '../utils/languageFlags.js';
import { esc, norm, hash, cleanUrl, host } from '../utils/text.js';
import { LS, IDB } from '../services/storage.js';
import { getDataQuality, setDataQuality, isDataSaver, qualityImageUrl } from '../services/dataSaver.js';
import { upsertRecording, pruneRecordings, deleteRecordingRecord, deleteAllRecordings, listRecordings, cleanupIncompleteRecordings, isPlayableRecording, getStorageInfo, formatBytes, chunkKey } from '../services/recordings.js';
import { installExperience } from '../services/experience.js';
import { installPodcasts } from '../services/podcasts.js';
import { OPFS } from '../services/opfsCache.js';
import { installLibrary } from '../services/library.js';
import { ensureVendor } from '../services/mediaLibraries.js';
import { createSleepTimer } from '../services/sleepTimer.js';
import { createRadioMap, stationLocation } from '../services/radioMap.js';
import { renderPagedMapList, setupMapSheet } from '../services/mapUi.js';
import { RADIO_FILTERS, emptyRadioSelection, normalizeRadioSelection, toggleRadioSelection, radioSelectionKey, radioBrowserRequests } from '../services/onlineRadio.js';
import { RADIO_CATALOG } from '../services/radioCatalog.js';
import { isPlaylistFile, parsePlaylist, serializePlaylist, entriesToM3u } from '../services/playlistFormats.js';
import { bundledParquetDatasets } from '../services/assetDatasets.js';
import { hfList, hfFileUrl } from '../services/dataSource.js';
import { makeParquetSource, readParquetSource } from '../services/parquetSource.js';
import { countryCode } from '../services/countryLocations.js';
import { readUserLocation, saveGpsPosition, requestUserPosition, geolocationErrorMessage, distanceKm } from '../services/userLocation.js';
import { installImageCache, clearImageCache, releaseImageKind } from '../services/imageCache.js';
import { SPOTIFY_ICON, YOUTUBE_ICON } from '../utils/serviceIcons.js';
import { iconSvg, setIconTranslator, localizeIconElements, stripUiGlyphs } from '../utils/icons.js';

export function startRuntime() {
  if (globalThis.__miRadioRuntime) return globalThis.__miRadioRuntime;
  globalThis.__miRadioRuntime = (async () => {
const fmtN = n => n.toLocaleString(I18N.loc);
/* ---------- Idiomas (es, en, fr, de, it, pt) ----------
   El texto de la app está escrito en español; aquí se traduce al vuelo (texto, title, placeholder, aria-label)
   con un diccionario exacto + unidades + patrones. Para añadir un idioma: una columna más en ROWS/UNITS/PATS. */
const I18N = (() => {
  const LANGS = { es: ['Español', 'es-ES'], en: ['English', 'en-GB'], fr: ['Français', 'fr-FR'], de: ['Deutsch', 'de-DE'], it: ['Italiano', 'it-IT'], pt: ['Português', 'pt-PT'] };
  const COL = { en: 1, fr: 2, de: 3, it: 4, pt: 5 };
  const ROWS = [["Abrir directamente el último conjunto al iniciar","Open the last set automatically on startup","Ouvrir automatiquement le dernier jeu au démarrage","Beim Start automatisch den letzten Datensatz öffnen","Apri automaticamente l'ultimo set all'avvio","Abrir automaticamente o último conjunto ao iniciar"],["Activar ecualizador","Enable equalizer","Activer l'égaliseur","Equalizer aktivieren","Attiva l'equalizzatore","Ativar equalizador"],["Ahora en antena","On air now","À l'antenne maintenant","Jetzt auf Sendung","In onda ora","No ar agora"],["Ahora suena","Now playing","En cours de lecture","Läuft gerade","In riproduzione","A tocar agora"],["Añadir emisora","Add station","Ajouter une station","Sender hinzufügen","Aggiungi stazione","Adicionar estação"],["Borra favoritas, emisoras añadidas, ecualizador, historial, canciones y portadas para empezar de cero.","Deletes favourites, added stations, equalizer, history, songs and covers to start from scratch.","Efface favoris, stations ajoutées, égaliseur, historique, titres et pochettes pour repartir de zéro.","Löscht Favoriten, hinzugefügte Sender, Equalizer, Verlauf, Songs und Cover, um ganz neu zu beginnen.","Cancella preferiti, stazioni aggiunte, equalizzatore, cronologia, brani e copertine per ricominciare da zero.","Apaga favoritas, estações adicionadas, equalizador, histórico, músicas e capas para começar do zero."],["Cambiar de conjunto","Switch set","Changer de jeu","Datensatz wechseln","Cambia set","Mudar de conjunto"],["Cancelar","Cancel","Annuler","Abbrechen","Annulla","Cancelar"],["Canciones que me gustan","Songs I like","Titres que j'aime","Songs, die mir gefallen","Brani che mi piacciono","Músicas de que gosto"],["Cargar copia","Load backup","Charger une copie","Kopie laden","Carica copia","Carregar cópia"],["Direcciones de reserva (opcional, una por línea; se prueban si la principal falla)","Backup URLs (optional, one per line; tried if the main one fails)","Adresses de secours (facultatif, une par ligne ; essayées si la principale échoue)","Ersatzadressen (optional, eine pro Zeile; werden probiert, wenn die Hauptadresse ausfällt)","Indirizzi di riserva (facoltativo, uno per riga; provati se il principale fallisce)","Endereços de reserva (opcional, um por linha; testados se o principal falhar)"],["EMISORAS","STATIONS","STATIONS","SENDER","STAZIONI","ESTAÇÕES"],["EN ESPERA","STANDBY","EN ATTENTE","BEREIT","IN ATTESA","EM ESPERA"],["El navegador solo permite modificar el sonido de las emisoras cuyo servidor lo autoriza (CORS). En las demás la radio suena igual, sin ecualizar, y lo verás aquí.","The browser only lets you alter the sound of stations whose server allows it (CORS). Other stations play normally, without equalizing, and you'll see it here.","Le navigateur ne permet de modifier le son que des stations dont le serveur l'autorise (CORS). Les autres jouent normalement, sans égalisation, et tu le verras ici.","Der Browser erlaubt Klanganpassungen nur bei Sendern, deren Server das zulässt (CORS). Alle anderen spielen normal ohne Equalizer, und du siehst es hier.","Il browser consente di modificare l'audio solo delle stazioni il cui server lo permette (CORS). Le altre suonano normalmente, senza equalizzazione, e lo vedrai qui.","O navegador só permite alterar o som das estações cujo servidor o autorize (CORS). As restantes tocam normalmente, sem equalizar, e verás isso aqui."],["El vídeo aparecerá aquí","The video will appear here","La vidéo apparaîtra ici","Das Video erscheint hier","Il video apparirà qui","O vídeo aparecerá aqui"],["Elige tu conjunto de radios","Choose your radio set","Choisis ton jeu de radios","Wähle deinen Radio-Datensatz","Scegli il tuo set di radio","Escolhe o teu conjunto de rádios"],["Exportar","Export","Exporter","Exportieren","Esporta","Exportar"],["Exportar emisoras","Export stations","Exporter les stations","Sender exportieren","Esporta stazioni","Exportar estações"],["Exportar emisoras…","Export stations…","Exporter les stations…","Sender exportieren…","Esporta stazioni…","Exportar estações…"],["Exportar canciones","Export songs","Exporter les titres","Songs exportieren","Esporta brani","Exportar músicas"],["Importa un JSON exportado con «Exportar» (emisoras o canciones) o una copia de seguridad completa.","Import a JSON exported with “Export” (stations or songs) or a full backup.","Importe un JSON exporté avec « Exporter » (stations ou titres) ou une sauvegarde complète.","Importiere eine mit „Exportieren“ erstellte JSON-Datei (Sender oder Songs) oder ein vollständiges Backup.","Importa un JSON esportato con «Esporta» (stazioni o brani) o un backup completo.","Importa um JSON exportado com «Exportar» (estações ou músicas) ou uma cópia de segurança completa."],["Favoritas","Favourites","Favoris","Favoriten","Preferite","Favoritas"],["Formato","Format","Format","Format","Formato","Formato"],["Genera un QR y un enlace con tus favoritas, emisoras añadidas, ecualizador, modo fútbol y canciones que te gustan. Ábrelo en el otro móvil o en el PC y se carga todo, combinándolo con lo que ya hay. Sin cuentas ni servidores: los datos van dentro del enlace.","Generates a QR and a link with your favourites, added stations, equalizer, football mode and liked songs. Open it on the other phone or on the PC and everything is loaded, merged with what's already there. No accounts or servers: the data travels inside the link.","Génère un QR et un lien avec tes favoris, stations ajoutées, égaliseur, mode football et titres aimés. Ouvre-le sur l'autre téléphone ou sur le PC : tout se charge et se combine avec l'existant. Sans compte ni serveur : les données sont dans le lien.","Erzeugt einen QR-Code und einen Link mit deinen Favoriten, hinzugefügten Sendern, Equalizer, Fußballmodus und gelikten Songs. Öffne ihn auf dem anderen Handy oder am PC, und alles wird geladen und mit dem Vorhandenen zusammengeführt. Keine Konten, keine Server: Die Daten stecken im Link.","Genera un QR e un link con i tuoi preferiti, stazioni aggiunte, equalizzatore, modalità calcio e brani che ti piacciono. Aprilo sull'altro telefono o sul PC e si carica tutto, unendolo a ciò che c'è già. Senza account né server: i dati sono dentro il link.","Gera um QR e uma ligação com as tuas favoritas, estações adicionadas, equalizador, modo futebol e músicas de que gostas. Abre-a no outro telemóvel ou no PC e carrega tudo, combinando com o que já existe. Sem contas nem servidores: os dados vão dentro da ligação."],["Generalistas","General","Généralistes","Allgemein","Generaliste","Generalistas"],["Guardar","Save","Enregistrer","Speichern","Salva","Guardar"],["Guardar copia","Save backup","Enregistrer une copie","Kopie speichern","Salva copia","Guardar cópia"],["Género *","Genre *","Genre *","Genre *","Genere *","Género *"],["Historial","History","Historique","Verlauf","Cronologia","Histórico"],["JSON (se puede volver a cargar como conjunto)","JSON (can be reloaded as a set)","JSON (peut être rechargé comme jeu)","JSON (kann als Datensatz erneut geladen werden)","JSON (si può ricaricare come set)","JSON (pode ser recarregado como conjunto)"],["JSON admitido: lista de objetos con nombre, stream, país, ciudad, web, playlist, géneros… (también el formato de Radio Browser o una exportación de esta app). Tus JSON se guardan en este navegador.","Supported JSON: a list of objects with name, stream, country, city, web, playlist, genres… (also the Radio Browser format or an export from this app). Your JSON files are saved in this browser.","JSON accepté : liste d'objets avec nom, flux, pays, ville, web, playlist, genres… (aussi le format Radio Browser ou un export de cette app). Tes JSON sont enregistrés dans ce navigateur.","Unterstütztes JSON: Liste von Objekten mit Name, Stream, Land, Stadt, Web, Playlist, Genres… (auch das Radio-Browser-Format oder ein Export dieser App). Deine JSON-Dateien werden in diesem Browser gespeichert.","JSON supportato: elenco di oggetti con nome, stream, paese, città, web, playlist, generi… (anche il formato Radio Browser o un'esportazione di questa app). I tuoi JSON sono salvati in questo browser.","JSON suportado: lista de objetos com nome, stream, país, cidade, web, playlist, géneros… (também o formato do Radio Browser ou uma exportação desta app). Os teus JSON ficam guardados neste navegador."],["Letra","Lyrics","Paroles","Songtext","Testo","Letra"],["Lo que suena ahora en tus favoritas. Toca una para escucharla. Se actualiza cada 30 s.","What's playing now on your favourites. Tap one to listen. Updates every 30 s.","Ce qui passe en ce moment sur tes favoris. Touche-en une pour l'écouter. Mise à jour toutes les 30 s.","Was gerade auf deinen Favoriten läuft. Tippe auf einen, um ihn zu hören. Aktualisiert sich alle 30 s.","Cosa suona ora sulle tue preferite. Tocca una per ascoltarla. Si aggiorna ogni 30 s.","O que está a tocar agora nas tuas favoritas. Toca numa para a ouvir. Atualiza a cada 30 s."],["Los logos se buscan en la web de cada emisora y en Radio Browser; las ciudades/países de emisoras nuevas, en Radio Browser y OpenStreetMap. Tus datos (favoritas, historial, copias) se guardan solo en este navegador (IndexedDB / localStorage). Para mostrar la canción en directo se consulta twj.es, Triton Digital, AzuraCast, 3Cat, OnlineRadioBox y los metadatos del propio stream (si un servidor no deja leerlos desde el navegador no se usa ningún proxy: simplemente se omite), y las letras se piden a lyrics.ovh / LRCLIB con el artista y el título.","Logos are searched on each station's website and on Radio Browser; cities/countries of new stations on Radio Browser and OpenStreetMap. Your data (favourites, history, backups) is stored only in this browser (IndexedDB / localStorage). To show the live song, twj.es, Triton Digital, AzuraCast, 3Cat, OnlineRadioBox and the stream's own metadata are queried (if a server doesn't allow reading them from the browser, no proxy is used: it is simply skipped), and lyrics are requested from lyrics.ovh / LRCLIB with the artist and title.","Les logos sont cherchés sur le site de chaque station et sur Radio Browser ; les villes/pays des nouvelles stations sur Radio Browser et OpenStreetMap. Tes données (favoris, historique, copies) restent uniquement dans ce navigateur (IndexedDB / localStorage). Pour afficher le titre en direct, on interroge twj.es, Triton Digital, AzuraCast, 3Cat, OnlineRadioBox et les métadonnées du flux (si un serveur ne les laisse pas lire, aucun proxy n'est utilisé : on l'ignore simplement), et les paroles sont demandées à lyrics.ovh / LRCLIB avec l'artiste et le titre.","Logos werden auf der Website jedes Senders und bei Radio Browser gesucht; Städte/Länder neuer Sender bei Radio Browser und OpenStreetMap. Deine Daten (Favoriten, Verlauf, Backups) liegen nur in diesem Browser (IndexedDB / localStorage). Für den Live-Titel werden twj.es, Triton Digital, AzuraCast, 3Cat, OnlineRadioBox und die Metadaten des Streams abgefragt (erlaubt ein Server das Lesen nicht, wird kein Proxy verwendet: er wird einfach übersprungen), und Songtexte werden bei lyrics.ovh / LRCLIB mit Künstler und Titel angefragt.","I loghi si cercano sul sito di ogni stazione e su Radio Browser; città/paesi delle nuove stazioni su Radio Browser e OpenStreetMap. I tuoi dati (preferiti, cronologia, copie) restano solo in questo browser (IndexedDB / localStorage). Per mostrare il brano in diretta si interrogano twj.es, Triton Digital, AzuraCast, 3Cat, OnlineRadioBox e i metadati dello stream (se un server non permette di leggerli non si usa alcun proxy: viene semplicemente saltato), e i testi si chiedono a lyrics.ovh / LRCLIB con artista e titolo.","Os logótipos são procurados no site de cada estação e no Radio Browser; as cidades/países das estações novas, no Radio Browser e OpenStreetMap. Os teus dados (favoritas, histórico, cópias) ficam apenas neste navegador (IndexedDB / localStorage). Para mostrar a música em direto consultam-se twj.es, Triton Digital, AzuraCast, 3Cat, OnlineRadioBox e os metadados do próprio stream (se um servidor não permitir lê-los, não se usa nenhum proxy: é simplesmente ignorado), e as letras são pedidas a lyrics.ovh / LRCLIB com o artista e o título."],["Modo coche","Car mode","Mode voiture","Automodus","Modalità auto","Modo carro"],["Musicales","Music","Musicales","Musik","Musicali","Musicais"],["MÁS","MORE","PLUS","MEHR","ALTRO","MAIS"],["Nombre *","Name *","Nom *","Name *","Nome *","Nome *"],["Opciones","Options","Options","Optionen","Opzioni","Opções"],["Para copiar favoritas, historial y ecualizador usa «Guardar copia (todo)» en Opciones.","To copy favourites, history and equalizer use “Save full backup” in Options.","Pour copier favoris, historique et égaliseur, utilise « Enregistrer une copie complète » dans Options.","Um Favoriten, Verlauf und Equalizer zu kopieren, nutze „Komplettes Backup speichern“ in den Optionen.","Per copiare preferiti, cronologia ed equalizzatore usa «Salva copia (tutto)» in Opzioni.","Para copiar favoritas, histórico e equalizador usa «Guardar cópia (tudo)» em Opções."],["Pasar a otro dispositivo","Move to another device","Transférer vers un autre appareil","Auf ein anderes Gerät übertragen","Trasferisci su un altro dispositivo","Passar para outro dispositivo"],["Pasar a otro dispositivo (QR)","Move to another device (QR)","Transférer vers un autre appareil (QR)","Auf ein anderes Gerät übertragen (QR)","Trasferisci su un altro dispositivo (QR)","Passar para outro dispositivo (QR)"],["Regionales","Regional","Régionales","Regional","Regionali","Regionais"],["Regional","Regional","Régionale","Regional","Regionale","Regional"],["Restaurar lista original","Restore original list","Restaurer la liste d'origine","Originalliste wiederherstellen","Ripristina lista originale","Restaurar lista original"],["Salir","Exit","Quitter","Beenden","Esci","Sair"],["Se detectan solos los .parquet (y .json) de la carpeta","Automatic detection of .parquet (and .json) files in the folder","Détection automatique des .parquet (et .json) du dossier","Automatische Erkennung der .parquet- (und .json-)Dateien im Ordner","Rilevamento automatico dei .parquet (e .json) nella cartella","Deteção automática dos .parquet (e .json) na pasta"],["Selecciona una emisora","Select a station","Sélectionne une station","Sender auswählen","Seleziona una stazione","Seleciona uma estação"],["Solo emisoras con stream directo","Only stations with a direct stream","Uniquement les stations avec flux direct","Nur Sender mit direktem Stream","Solo stazioni con stream diretto","Só estações com stream direto"],["Todas","All","Toutes","Alle","Tutte","Todas"],["Todas las ciudades","All cities","Toutes les villes","Alle Städte","Tutte le città","Todas as cidades"],["Todos los países","All countries","Tous les pays","Alle Länder","Tutti i paesi","Todos os países"],["Web de la emisora (se usa para el logo)","Station website (used for the logo)","Site web de la station (sert pour le logo)","Website des Senders (wird für das Logo verwendet)","Sito web della stazione (usato per il logo)","Site da estação (usado para o logótipo)"],["¿Qué exportar?","What to export?","Que veux-tu exporter ?","Was exportieren?","Cosa esportare?","O que exportar?"],["Directo","Live","En direct","Live","Diretta","Em direto"],["Vaciar caché de catálogos (IndexedDB)","Clear catalogue cache (IndexedDB)","Vider le cache des catalogues (IndexedDB)","Katalog-Cache leeren (IndexedDB)","Svuota la cache dei cataloghi (IndexedDB)","Limpar cache de catálogos (IndexedDB)"],["Mis canciones","My songs","Mes titres","Meine Songs","I miei brani","As minhas músicas"],["Añadir mi conjunto (JSON)","Add my set (JSON)","Ajouter mon jeu (JSON)","Eigenen Datensatz hinzufügen (JSON)","Aggiungi il mio set (JSON)","Adicionar o meu conjunto (JSON)"],["Ecualizador","Equalizer","Égaliseur","Equalizer","Equalizzatore","Equalizador"],["Canciones escuchadas","Songs played","Titres écoutés","Gehörte Songs","Brani ascoltati","Músicas ouvidas"],["Detectar las canciones que suenan (Historial)","Detect the songs that play (History)","Détecter les titres diffusés (Historique)","Laufende Songs erkennen (Verlauf)","Rileva i brani in onda (Cronologia)","Detetar as músicas que tocam (Histórico)"],["Música","Music","Musique","Musik","Musica","Música"],["Guardar copia (todo)","Save full backup","Enregistrer une copie complète","Komplettes Backup speichern","Salva copia (tutto)","Guardar cópia (tudo)"],["Elegir carpeta data…","Choose data folder…","Choisir le dossier data…","Ordner „data“ wählen…","Scegli la cartella data…","Escolher pasta data…"],["Cargar copia de seguridad","Load backup file","Charger une sauvegarde","Backup laden","Carica backup","Carregar cópia de segurança"],["La ciudad y el país se detectan solos al guardar.","City and country are detected automatically when saving.","La ville et le pays sont détectés automatiquement à l'enregistrement.","Stadt und Land werden beim Speichern automatisch erkannt.","Città e paese vengono rilevati automaticamente al salvataggio.","A cidade e o país são detetados automaticamente ao guardar."],["Enviar a…","Send to…","Envoyer vers…","Senden an…","Invia a…","Enviar para…"],["Generalista / Noticias","General / News","Généraliste / Actualités","Allgemein / Nachrichten","Generalista / Notizie","Generalista / Notícias"],["Enviar a mi teléfono (código QR)","Send to my phone (QR code)","Envoyer à mon téléphone (code QR)","An mein Handy senden (QR-Code)","Invia al mio telefono (codice QR)","Enviar para o meu telemóvel (código QR)"],["Buscar de nuevo","Search again","Rechercher à nouveau","Erneut suchen","Cerca di nuovo","Pesquisar de novo"],["Altavoz o salida de audio (Bluetooth, USB…)","Speaker or audio output (Bluetooth, USB…)","Haut-parleur ou sortie audio (Bluetooth, USB…)","Lautsprecher oder Audioausgang (Bluetooth, USB…)","Altoparlante o uscita audio (Bluetooth, USB…)","Altifalante ou saída de áudio (Bluetooth, USB…)"],["Emisoras recientes","Recent stations","Stations récentes","Zuletzt gehörte Sender","Stazioni recenti","Estações recentes"],["Buscar logos de la lista actual","Find logos for the current list","Chercher les logos de la liste actuelle","Logos der aktuellen Liste suchen","Cerca i loghi della lista attuale","Procurar logótipos da lista atual"],["Cambiar de conjunto de radios","Switch radio set","Changer de jeu de radios","Radio-Datensatz wechseln","Cambia set di radio","Mudar de conjunto de rádios"],["Olvidar mis conjuntos JSON guardados","Forget my saved JSON sets","Oublier mes jeux JSON enregistrés","Gespeicherte JSON-Datensätze vergessen","Dimentica i miei set JSON salvati","Esquecer os meus conjuntos JSON guardados"],["Olvidar logos guardados","Forget saved logos","Oublier les logos enregistrés","Gespeicherte Logos vergessen","Dimentica i loghi salvati","Esquecer logótipos guardados"],["Detener la búsqueda de logos","Stop the logo search","Arrêter la recherche de logos","Logo-Suche stoppen","Interrompi la ricerca dei loghi","Parar a pesquisa de logótipos"],["Buscando…","Searching…","Recherche…","Suche läuft…","Ricerca…","A pesquisar…"],["Cargando…","Loading…","Chargement…","Lädt…","Caricamento…","A carregar…"],["Cargando","Loading","Chargement","Lädt","Caricamento","A carregar"],["Todo","All","Tout","Alles","Tutto","Tudo"],["Listas","Lists","Listes","Listen","Liste","Listas"],["Géneros","Genres","Genres","Genres","Generi","Géneros"],["Artistas","Artists","Artistes","Künstler","Artisti","Artistas"],["Años","Years","Années","Jahre","Anni","Anos"],["Mezcla","Mix","Mix","Mix","Mix","Mistura"],["Todos los géneros","All genres","Tous les genres","Alle Genres","Tutti i generi","Todos os géneros"],["Con stream directo","With direct stream","Avec flux direct","Mit direktem Stream","Con stream diretto","Com stream direto"],["Con playlist","With playlist","Avec playlist","Mit Playlist","Con playlist","Com playlist"],["Solo verificadas (online)","Verified only (online)","Vérifiées uniquement (en ligne)","Nur verifizierte (online)","Solo verificate (online)","Só verificadas (online)"],["Todos los tipos","All types","Tous les types","Alle Typen","Tutti i tipi","Todos os tipos"],["Todos los portales","All portals","Tous les portails","Alle Portale","Tutti i portali","Todos os portais"],["Categoría","Category","Catégorie","Kategorie","Categoria","Categoria"],["Abrir menú","Open menu","Ouvrir le menu","Menü öffnen","Apri il menu","Abrir menu"],["Anterior","Previous","Précédent","Zurück","Precedente","Anterior"],["Añadir a favoritas","Add to favourites","Ajouter aux favoris","Zu Favoriten hinzufügen","Aggiungi ai preferiti","Adicionar às favoritas"],["Buscar emisora, ciudad o país…","Search station, city or country…","Rechercher une station, ville ou pays…","Sender, Stadt oder Land suchen…","Cerca stazione, città o paese…","Pesquisar estação, cidade ou país…"],["Buscar canción, artista o álbum…","Search song, artist or album…","Rechercher un titre, artiste ou album…","Song, Künstler oder Album suchen…","Cerca brano, artista o album…","Pesquisar música, artista ou álbum…"],["Buscar en esta playlist…","Search in this playlist…","Rechercher dans cette playlist…","In dieser Playlist suchen…","Cerca in questa playlist…","Pesquisar nesta playlist…"],["Buscar playlist, género o artista…","Search playlist, genre or artist…","Rechercher playlist, genre ou artiste…","Playlist, Genre oder Künstler suchen…","Cerca playlist, genere o artista…","Pesquisar playlist, género ou artista…"],["Cambiar fondo claro u oscuro","Switch light/dark background","Basculer fond clair/sombre","Hell/Dunkel umschalten","Cambia sfondo chiaro/scuro","Alternar fundo claro/escuro"],["Cerrar","Close","Fermer","Schließen","Chiudi","Fechar"],["Compartir por WhatsApp","Share via WhatsApp","Partager via WhatsApp","Per WhatsApp teilen","Condividi su WhatsApp","Partilhar por WhatsApp"],["Emisora anterior","Previous station","Station précédente","Vorheriger Sender","Stazione precedente","Estação anterior"],["Enviar a Chromecast, altavoz o teléfono","Send to Chromecast, speaker or phone","Envoyer vers Chromecast, enceinte ou téléphone","An Chromecast, Lautsprecher oder Handy senden","Invia a Chromecast, altoparlante o telefono","Enviar para Chromecast, altifalante ou telemóvel"],["Menú principal","Main menu","Menu principal","Hauptmenü","Menu principale","Menu principal"],["Modo de reproducción","Playback mode","Mode de lecture","Wiedergabemodus","Modalità di riproduzione","Modo de reprodução"],["Posición","Position","Position","Position","Posizione","Posição"],["Reproducir / pausa","Play / pause","Lecture / pause","Wiedergabe / Pause","Riproduci / pausa","Reproduzir / pausa"],["Reproducir o pausar","Play or pause","Lecture ou pause","Abspielen oder pausieren","Riproduci o metti in pausa","Reproduzir ou pausar"],["Siguiente","Next","Suivant","Weiter","Successivo","Seguinte"],["Siguiente emisora","Next station","Station suivante","Nächster Sender","Stazione successiva","Estação seguinte"],["Silenciar","Mute","Couper le son","Stummschalten","Silenzia","Silenciar"],["Volumen","Volume","Volume","Lautstärke","Volume","Volume"],["Ordenar","Sort","Trier","Sortieren","Ordina","Ordenar"],["Quitar","Remove","Retirer","Entfernen","Rimuovi","Remover"],["Quitar este conjunto","Remove this set","Retirer ce jeu","Diesen Datensatz entfernen","Rimuovi questo set","Remover este conjunto"],["Quitar de favoritas","Remove from favourites","Retirer des favoris","Aus Favoriten entfernen","Rimuovi dai preferiti","Remover das favoritas"],["Quitar de Mis canciones","Remove from My songs","Retirer de Mes titres","Aus Meine Songs entfernen","Rimuovi da I miei brani","Remover de As minhas músicas"],["Favorita","Favourite","Favori","Favorit","Preferita","Favorita"],["Me gusta","Like","J'aime","Gefällt mir","Mi piace","Gosto"],["Me gusta (Mis canciones)","Like (My songs)","J'aime (Mes titres)","Gefällt mir (Meine Songs)","Mi piace (I miei brani)","Gosto (As minhas músicas)"],["Más","More","Plus","Mehr","Altro","Mais"],["Más opciones","More options","Plus d'options","Weitere Optionen","Altre opzioni","Mais opções"],["Escuchar","Listen","Écouter","Anhören","Ascolta","Ouvir"],["Pausar","Pause","Pause","Pausieren","Pausa","Pausar"],["Más vistas","Most viewed","Plus vues","Meistgesehen","Più viste","Mais vistas"],["Más recientes","Most recent","Plus récentes","Neueste","Più recenti","Mais recentes"],["Título A–Z","Title A–Z","Titre A–Z","Titel A–Z","Titolo A–Z","Título A–Z"],["Artista A–Z","Artist A–Z","Artiste A–Z","Künstler A–Z","Artista A–Z","Artista A–Z"],["Aleatorio","Shuffle","Aléatoire","Zufällig","Casuale","Aleatório"],["Repetir canción","Repeat song","Répéter le titre","Song wiederholen","Ripeti brano","Repetir música"],["Siguiente canción (en orden)","Next song (in order)","Titre suivant (dans l'ordre)","Nächster Song (der Reihe nach)","Brano successivo (in ordine)","Música seguinte (por ordem)"],["Modo","Mode","Mode","Modus","Modalità","Modo"],["pulsa para cambiar","tap to change","touche pour changer","tippen zum Wechseln","tocca per cambiare","toca para mudar"],["Fuente","Source","Source","Quelle","Fonte","Fonte"],["A CONTINUACIÓN","UP NEXT","À SUIVRE","ALS NÄCHSTES","A SEGUIRE","A SEGUIR"],["HA SONADO","PLAYED","DÉJÀ JOUÉ","ZULETZT GESPIELT","RIPRODOTTO","JÁ TOCOU"],["TÍTULO","TITLE","TITRE","TITEL","TITOLO","TÍTULO"],["ÁLBUM","ALBUM","ALBUM","ALBUM","ALBUM","ÁLBUM"],["AÑO","YEAR","ANNÉE","JAHR","ANNO","ANO"],["VISTAS","VIEWS","VUES","AUFRUFE","VISUAL.","VISUALIZ."],["Nada sonando","Nothing playing","Rien en lecture","Nichts läuft","Nulla in riproduzione","Nada a tocar"],["Pulsa una playlist o una canción para empezar.","Tap a playlist or a song to start.","Touche une playlist ou un titre pour commencer.","Tippe auf eine Playlist oder einen Song, um zu starten.","Tocca una playlist o un brano per iniziare.","Toca numa playlist ou numa música para começar."],["Elige una emisora","Choose a station","Choisis une station","Wähle einen Sender","Scegli una stazione","Escolhe uma estação"],["Elige un conjunto de radios","Choose a radio set","Choisis un jeu de radios","Wähle einen Radio-Datensatz","Scegli un set di radio","Escolhe um conjunto de rádios"],["Elige una emisora primero","Choose a station first","Choisis d'abord une station","Wähle zuerst einen Sender","Scegli prima una stazione","Escolhe primeiro uma estação"],["Ninguna canción coincide.","No songs match.","Aucun titre ne correspond.","Kein Song passt.","Nessun brano corrisponde.","Nenhuma música corresponde."],["Aún no tienes favoritas. Pulsa ☆ en una tarjeta.","You have no favourites yet. Tap ☆ on a card.","Tu n'as pas encore de favoris. Touche ☆ sur une carte.","Du hast noch keine Favoriten. Tippe auf ☆ bei einer Karte.","Non hai ancora preferiti. Tocca ☆ su una scheda.","Ainda não tens favoritas. Toca em ☆ num cartão."],["Ninguna emisora coincide con los filtros.","No stations match the filters.","Aucune station ne correspond aux filtres.","Kein Sender passt zu den Filtern.","Nessuna stazione corrisponde ai filtri.","Nenhuma estação corresponde aos filtros."],["Todavía no has escuchado nada.","You haven't listened to anything yet.","Tu n'as encore rien écouté.","Du hast noch nichts gehört.","Non hai ancora ascoltato nulla.","Ainda não ouviste nada."],["Aún no hay canciones","No songs yet","Pas encore de titres","Noch keine Songs","Ancora nessun brano","Ainda não há músicas"],["Aún no tienes canciones guardadas","You have no saved songs yet","Tu n'as pas encore de titres enregistrés","Du hast noch keine gespeicherten Songs","Non hai ancora brani salvati","Ainda não tens músicas guardadas"],["Pulsa «Me gusta» en el panel «Ahora suena» cuando te guste lo que suena.","Tap “Like” in the “Now playing” panel when you like what's playing.","Touche « J'aime » dans le panneau « En cours de lecture » quand tu aimes ce qui passe.","Tippe im Bereich „Läuft gerade“ auf „Gefällt mir“, wenn dir gefällt, was läuft.","Tocca «Mi piace» nel pannello «In riproduzione» quando ti piace ciò che suona.","Toca em «Gosto» no painel «A tocar agora» quando gostares do que está a tocar."],["Marca alguna emisora como favorita ★ para verla aquí.","Mark a station as favourite ★ to see it here.","Marque une station comme favorite ★ pour la voir ici.","Markiere einen Sender mit ★ als Favorit, um ihn hier zu sehen.","Segna una stazione come preferita ★ per vederla qui.","Marca uma estação como favorita ★ para a ver aqui."],["Esta emisora no tiene stream directo.","This station has no direct stream.","Cette station n'a pas de flux direct.","Dieser Sender hat keinen direkten Stream.","Questa stazione non ha uno stream diretto.","Esta estação não tem stream direto."],["Sin stream directo en los datos.","No direct stream in the data.","Pas de flux direct dans les données.","Kein direkter Stream in den Daten.","Nessuno stream diretto nei dati.","Sem stream direto nos dados."],["Sin conjunto cargado","No set loaded","Aucun jeu chargé","Kein Datensatz geladen","Nessun set caricato","Nenhum conjunto carregado"],["Esta playlist no tiene canciones con el filtro actual","This playlist has no songs with the current filter","Cette playlist n'a aucun titre avec le filtre actuel","Diese Playlist hat mit dem aktuellen Filter keine Songs","Questa playlist non ha brani con il filtro attuale","Esta playlist não tem músicas com o filtro atual"],["Esta radio no tiene canciones con el filtro actual","This radio has no songs with the current filter","Cette radio n'a aucun titre avec le filtre actuel","Dieses Radio hat mit dem aktuellen Filter keine Songs","Questa radio non ha brani con il filtro attuale","Esta rádio não tem músicas com o filtro atual"],["Canciones de","Songs from","Titres de","Songs aus","Brani del","Músicas de"],["Lista filtrada actual","Current filtered list","Liste filtrée actuelle","Aktuelle gefilterte Liste","Lista filtrata attuale","Lista filtrada atual"],["Todo el conjunto (y mis emisoras)","Whole set (and my stations)","Tout le jeu (et mes stations)","Gesamter Datensatz (und meine Sender)","Intero set (e le mie stazioni)","Todo o conjunto (e as minhas estações)"],["Mis favoritas","My favourites","Mes favoris","Meine Favoriten","Le mie preferite","As minhas favoritas"],["Emisoras añadidas por mí","Stations I added","Stations ajoutées par moi","Von mir hinzugefügte Sender","Stazioni aggiunte da me","Estações adicionadas por mim"],["Mis canciones (Me gusta)","My songs (Liked)","Mes titres (J'aime)","Meine Songs (Gefällt mir)","I miei brani (Mi piace)","As minhas músicas (Gosto)"],["Playlist abierta","Open playlist","Playlist ouverte","Geöffnete Playlist","Playlist aperta","Playlist aberta"],["Todo el conjunto de canciones","Whole song set","Tout le jeu de titres","Gesamter Song-Datensatz","Intero set di brani","Todo o conjunto de músicas"],["Todo el conjunto","Whole set","Tout le jeu","Gesamter Datensatz","Intero set","Todo o conjunto"],["activo","active","actif","aktiv","attivo","ativo"],["último","last","dernier","zuletzt","ultimo","último"],["guardado en este navegador","saved in this browser","enregistré dans ce navigateur","in diesem Browser gespeichert","salvato in questo browser","guardado neste navegador"],["Conjunto de emisoras","Station set","Jeu de stations","Sender-Datensatz","Set di stazioni","Conjunto de estações"],["Conjunto propio (JSON)","Own set (JSON)","Jeu personnel (JSON)","Eigener Datensatz (JSON)","Set personale (JSON)","Conjunto próprio (JSON)"],["Programación local","Local programming","Programmation locale","Lokalprogramm","Programmazione locale","Programação local"],["Radio compartida","Shared radio","Radio partagée","Geteiltes Radio","Radio condivisa","Rádio partilhada"],["cambiar","change","changer","ändern","cambia","mudar"],["radio","radio","radio","Radio","radio","rádio"],["sin datos cargados","no data loaded","aucune donnée chargée","keine Daten geladen","nessun dato caricato","sem dados carregados"],["Búsqueda detenida","Search stopped","Recherche arrêtée","Suche gestoppt","Ricerca interrotta","Pesquisa parada"],["Siguiente ›","Next ›","Suivant ›","Weiter ›","Avanti ›","Seguinte ›"],["‹ Anterior","‹ Previous","‹ Précédent","‹ Zurück","‹ Indietro","‹ Anterior"],["‹ Playlists","‹ Playlists","‹ Playlists","‹ Playlists","‹ Playlist","‹ Playlists"],["Página","Page","Page","Seite","Pagina","Página"],["Reproducir","Play","Lire","Abspielen","Riproduci","Reproduzir"],["Reproducir en orden","Play in order","Lire dans l'ordre","In Reihenfolge abspielen","Riproduci in ordine","Reproduzir por ordem"],["Reproducir en aleatorio","Play shuffled","Lire en aléatoire","Zufällig abspielen","Riproduci in casuale","Reproduzir aleatoriamente"],["Compartir","Share","Partager","Teilen","Condividi","Partilhar"],["Compartir con otra app…","Share with another app…","Partager avec une autre app…","Mit anderer App teilen…","Condividi con un'altra app…","Partilhar com outra app…"],["Compartir enlace…","Share link…","Partager le lien…","Link teilen…","Condividi il link…","Partilhar ligação…"],["Copiar","Copy","Copier","Kopieren","Copia","Copiar"],["Copiar enlace","Copy link","Copier le lien","Link kopieren","Copia il link","Copiar ligação"],["Copiar enlace de la radio","Copy radio link","Copier le lien de la radio","Radio-Link kopieren","Copia il link della radio","Copiar ligação da rádio"],["Copiar lista","Copy list","Copier la liste","Liste kopieren","Copia la lista","Copiar lista"],["Enviar por WhatsApp","Send via WhatsApp","Envoyer par WhatsApp","Per WhatsApp senden","Invia su WhatsApp","Enviar por WhatsApp"],["Buscar en Spotify","Search on Spotify","Chercher sur Spotify","Auf Spotify suchen","Cerca su Spotify","Pesquisar no Spotify"],["Buscar playlist en Spotify","Search playlist on Spotify","Chercher la playlist sur Spotify","Playlist auf Spotify suchen","Cerca la playlist su Spotify","Pesquisar playlist no Spotify"],["Buscar en Deezer","Search on Deezer","Chercher sur Deezer","Auf Deezer suchen","Cerca su Deezer","Pesquisar no Deezer"],["Buscarla en Google","Search it on Google","La chercher sur Google","Bei Google suchen","Cercala su Google","Pesquisar no Google"],["Buscando la letra…","Looking for the lyrics…","Recherche des paroles…","Songtext wird gesucht…","Cerco il testo…","A procurar a letra…"],["No se ha encontrado la letra de esta canción en lyrics.ovh ni en LRCLIB.","The lyrics for this song weren't found on lyrics.ovh or LRCLIB.","Les paroles de ce titre n'ont été trouvées ni sur lyrics.ovh ni sur LRCLIB.","Der Songtext wurde weder bei lyrics.ovh noch bei LRCLIB gefunden.","Il testo di questo brano non è stato trovato né su lyrics.ovh né su LRCLIB.","A letra desta música não foi encontrada no lyrics.ovh nem no LRCLIB."],["Detectar ciudad y país de nuevo","Detect city and country again","Détecter à nouveau ville et pays","Stadt und Land erneut erkennen","Rileva di nuovo città e paese","Detetar cidade e país de novo"],["Eliminar mi emisora","Delete my station","Supprimer ma station","Meinen Sender löschen","Elimina la mia stazione","Eliminar a minha estação"],["Consultando…","Checking…","Consultation…","Abfrage läuft…","Consultazione…","A consultar…"],["Generando código QR…","Generating QR code…","Génération du code QR…","QR-Code wird erzeugt…","Generazione del codice QR…","A gerar código QR…"],["Generando enlace y código QR…","Generating link and QR code…","Génération du lien et du code QR…","Link und QR-Code werden erzeugt…","Generazione di link e codice QR…","A gerar ligação e código QR…"],["Escanéalo con el otro dispositivo: se cargará todo y se combinará con lo que ya tenga.","Scan it with the other device: everything will load and merge with what it already has.","Scanne-le avec l'autre appareil : tout sera chargé et combiné avec l'existant.","Scanne ihn mit dem anderen Gerät: Alles wird geladen und mit dem Vorhandenen zusammengeführt.","Scansionalo con l'altro dispositivo: si caricherà tutto unendolo a ciò che ha già.","Digitaliza-o com o outro dispositivo: tudo será carregado e combinado com o que já tiver."],["Escanéalo con la cámara de tu teléfono y pulsa ▶","Scan it with your phone's camera and press ▶","Scanne-le avec l'appareil photo de ton téléphone et appuie sur ▶","Scanne ihn mit der Handykamera und drücke ▶","Scansionalo con la fotocamera del telefono e premi ▶","Digitaliza-o com a câmara do telemóvel e carrega em ▶"],["Tienes tantos datos que no caben en un QR. Usa «Copiar enlace» o «Guardar copia».","You have so much data it doesn't fit in a QR. Use “Copy link” or “Save backup”.","Tu as tant de données qu'elles ne tiennent pas dans un QR. Utilise « Copier le lien » ou « Enregistrer une copie ».","Du hast so viele Daten, dass sie nicht in einen QR-Code passen. Nutze „Link kopieren“ oder „Kopie speichern“.","Hai così tanti dati che non stanno in un QR. Usa «Copia il link» o «Salva copia».","Tens tantos dados que não cabem num QR. Usa «Copiar ligação» ou «Guardar cópia»."],["No se pudo generar el enlace.","Couldn't generate the link.","Impossible de générer le lien.","Der Link konnte nicht erzeugt werden.","Impossibile generare il link.","Não foi possível gerar a ligação."],["No se pudo generar el QR (sin conexión). Usa el enlace.","Couldn't generate the QR (no connection). Use the link.","Impossible de générer le QR (hors ligne). Utilise le lien.","QR-Code konnte nicht erzeugt werden (keine Verbindung). Nutze den Link.","Impossibile generare il QR (offline). Usa il link.","Não foi possível gerar o QR (sem ligação). Usa a ligação."],["No se ha encontrado ningún conjunto en","No set was found in","Aucun jeu trouvé dans","Kein Datensatz gefunden in","Nessun set trovato in","Nenhum conjunto encontrado em"],["Se detectan solos los .parquet de la carpeta /data, o añade tu propio JSON.","The .parquet files in the /data folder are detected automatically, or add your own JSON.","Les .parquet du dossier /data sont détectés automatiquement, ou ajoute ton propre JSON.","Die .parquet-Dateien im Ordner /data werden automatisch erkannt, oder füge dein eigenes JSON hinzu.","I .parquet della cartella /data vengono rilevati automaticamente, oppure aggiungi il tuo JSON.","Os .parquet da pasta /data são detetados automaticamente, ou adiciona o teu próprio JSON."],["Suelta un archivo .parquet o .json","Drop a .parquet or .json file","Dépose un fichier .parquet ou .json","Ziehe eine .parquet- oder .json-Datei hierher","Rilascia un file .parquet o .json","Larga um ficheiro .parquet ou .json"],["ERROR","ERROR","ERREUR","FEHLER","ERRORE","ERRO"],["Fondo oscuro","Dark background","Fond sombre","Dunkler Hintergrund","Sfondo scuro","Fundo escuro"],["Fondo claro","Light background","Fond clair","Heller Hintergrund","Sfondo chiaro","Fundo claro"],["Playlists recientes","Recent playlists","Playlists récentes","Zuletzt gehörte Playlists","Playlist recenti","Playlists recentes"],["GÉNERO","GENRE","GENRE","GENRE","GENERE","GÉNERO"],["ARTISTA","ARTIST","ARTISTE","KÜNSTLER","ARTISTA","ARTISTA"],["MEZCLA","MIX","MIX","MIX","MIX","MISTURA"],["BÚSQUEDA","SEARCH","RECHERCHE","SUCHE","RICERCA","PESQUISA"],["LISTA","LIST","LISTE","LISTE","LISTA","LISTA"],["En espera","Standby","En attente","Bereit","In attesa","Em espera"],["En pausa","Paused","En pause","Pausiert","In pausa","Em pausa"],["Pausado","Paused","En pause","Pausiert","In pausa","Em pausa"],["EN DIRECTO","LIVE","EN DIRECT","LIVE","IN DIRETTA","EM DIRETO"],["SONANDO","PLAYING","EN LECTURE","LÄUFT","IN RIPRODUZIONE","A TOCAR"],["Conectando…","Connecting…","Connexion…","Verbinde…","Connessione…","A ligar…"],["Conexión lenta…","Slow connection…","Connexion lente…","Langsame Verbindung…","Connessione lenta…","Ligação lenta…"],["Reintentando por HTTPS…","Retrying over HTTPS…","Nouvelle tentative en HTTPS…","Neuer Versuch über HTTPS…","Nuovo tentativo via HTTPS…","A tentar novamente por HTTPS…"],["Reintentando · sin conexión…","Retrying · offline…","Nouvelle tentative · hors ligne…","Neuer Versuch · offline…","Nuovo tentativo · offline…","A tentar novamente · sem ligação…"],["Buscando otra dirección…","Looking for another address…","Recherche d'une autre adresse…","Suche nach anderer Adresse…","Cerco un altro indirizzo…","A procurar outro endereço…"],["Probando otra dirección…","Trying another address…","Essai d'une autre adresse…","Andere Adresse wird getestet…","Provo un altro indirizzo…","A testar outro endereço…"],["Reconectado","Reconnected","Reconnecté","Wieder verbunden","Riconnesso","Religado"],["Fin de la lista","End of list","Fin de la liste","Ende der Liste","Fine della lista","Fim da lista"],["Pulsa ▶ para escuchar","Press ▶ to listen","Appuie sur ▶ pour écouter","Drücke ▶ zum Hören","Premi ▶ per ascoltare","Carrega em ▶ para ouvir"],["Pulsa ▶ para empezar a escuchar y vuelve a intentarlo","Press ▶ to start listening and try again","Appuie sur ▶ pour commencer l'écoute et réessaie","Drücke ▶, um zu starten, und versuche es erneut","Premi ▶ per iniziare ad ascoltare e riprova","Carrega em ▶ para começar a ouvir e tenta de novo"],["Se perdió la señal. Pulsa ▶ para reintentar","Signal lost. Press ▶ to retry","Signal perdu. Appuie sur ▶ pour réessayer","Signal verloren. Drücke ▶, um es erneut zu versuchen","Segnale perso. Premi ▶ per riprovare","Sinal perdido. Carrega em ▶ para tentar de novo"],["Elige una emisora","Choose a station","Choisis une station","Wähle einen Sender","Scegli una stazione","Escolhe uma estação"],["Pulsa play para empezar","Press play to start","Appuie sur lecture pour commencer","Drücke Play zum Starten","Premi play per iniziare","Carrega em play para começar"],["Elige una emisora","Choose a station","Choisis une station","Wähle einen Sender","Scegli una stazione","Escolhe uma estação"],["El navegador pide un toque: pulsa ▶","The browser needs a tap: press ▶","Le navigateur demande un geste : appuie sur ▶","Der Browser braucht einen Tipp: Drücke ▶","Il browser richiede un tocco: premi ▶","O navegador pede um toque: carrega em ▶"],["Vídeo no disponible: salto al siguiente","Video unavailable: skipping to the next one","Vidéo indisponible : passage au suivant","Video nicht verfügbar: weiter zum nächsten","Video non disponibile: passo al successivo","Vídeo indisponível: a saltar para o seguinte"],["Varios vídeos seguidos no se pueden reproducir. ¿Sin conexión?","Several videos in a row can't be played. Offline?","Plusieurs vidéos de suite ne peuvent pas être lues. Hors ligne ?","Mehrere Videos hintereinander lassen sich nicht abspielen. Offline?","Diversi video di fila non si possono riprodurre. Sei offline?","Vários vídeos seguidos não podem ser reproduzidos. Sem ligação?"],["No se pudo reproducir (stream caído, CORS o http en página https)","Couldn't play (stream down, CORS or http on an https page)","Lecture impossible (flux coupé, CORS ou http sur une page https)","Wiedergabe nicht möglich (Stream ausgefallen, CORS oder http auf https-Seite)","Impossibile riprodurre (stream non attivo, CORS o http su pagina https)","Não foi possível reproduzir (stream em baixo, CORS ou http numa página https)"],["Este stream no se puede enviar (HLS o formato no compatible)","This stream can't be sent (HLS or unsupported format)","Ce flux ne peut pas être envoyé (HLS ou format non compatible)","Dieser Stream kann nicht gesendet werden (HLS oder nicht unterstütztes Format)","Questo stream non si può inviare (HLS o formato non compatibile)","Este stream não pode ser enviado (HLS ou formato não compatível)"],["Este navegador no puede enviar a Chromecast: usa Chrome/Edge, o AirPlay en Safari","This browser can't cast to Chromecast: use Chrome/Edge, or AirPlay in Safari","Ce navigateur ne peut pas envoyer vers Chromecast : utilise Chrome/Edge, ou AirPlay dans Safari","Dieser Browser kann nicht an Chromecast senden: Nutze Chrome/Edge oder AirPlay in Safari","Questo browser non può inviare a Chromecast: usa Chrome/Edge, o AirPlay in Safari","Este navegador não pode enviar para o Chromecast: usa Chrome/Edge, ou AirPlay no Safari"],["No se encontraron dispositivos en tu red","No devices found on your network","Aucun appareil trouvé sur ton réseau","Keine Geräte in deinem Netzwerk gefunden","Nessun dispositivo trovato sulla tua rete","Nenhum dispositivo encontrado na tua rede"],["No se encontraron salidas de audio","No audio outputs found","Aucune sortie audio trouvée","Keine Audioausgänge gefunden","Nessuna uscita audio trovata","Nenhuma saída de áudio encontrada"],["No se pudieron leer las salidas de audio","Couldn't read the audio outputs","Impossible de lire les sorties audio","Audioausgänge konnten nicht gelesen werden","Impossibile leggere le uscite audio","Não foi possível ler as saídas de áudio"],["No se pudo abrir el selector de dispositivos","Couldn't open the device picker","Impossible d'ouvrir le sélecteur d'appareils","Geräteauswahl konnte nicht geöffnet werden","Impossibile aprire il selettore dei dispositivi","Não foi possível abrir o seletor de dispositivos"],["No se pudo usar esa salida","Couldn't use that output","Impossible d'utiliser cette sortie","Dieser Ausgang konnte nicht verwendet werden","Impossibile usare quell'uscita","Não foi possível usar essa saída"],["Tu navegador no permite elegir salida. En móvil usa el selector de Bluetooth / AirPlay del sistema","Your browser doesn't allow choosing an output. On mobile use the system Bluetooth / AirPlay picker","Ton navigateur ne permet pas de choisir la sortie. Sur mobile, utilise le sélecteur Bluetooth / AirPlay du système","Dein Browser erlaubt keine Ausgangswahl. Nutze auf dem Handy die Bluetooth-/AirPlay-Auswahl des Systems","Il tuo browser non permette di scegliere l'uscita. Su mobile usa il selettore Bluetooth / AirPlay del sistema","O teu navegador não permite escolher a saída. No telemóvel usa o seletor Bluetooth / AirPlay do sistema"],["predeterminada","default","par défaut","Standard","predefinita","predefinida"],["No se pudo copiar","Couldn't copy","Impossible de copier","Kopieren nicht möglich","Impossibile copiare","Não foi possível copiar"],["Lista copiada","List copied","Liste copiée","Liste kopiert","Lista copiata","Lista copiada"],["Letra copiada","Lyrics copied","Paroles copiées","Songtext kopiert","Testo copiato","Letra copiada"],["Enlace copiado","Link copied","Lien copié","Link kopiert","Link copiato","Ligação copiada"],["Enlace de la radio copiado","Radio link copied","Lien de la radio copié","Radio-Link kopiert","Link della radio copiato","Ligação da rádio copiada"],["Copia guardada","Backup saved","Copie enregistrée","Kopie gespeichert","Copia salvata","Cópia guardada"],["Archivo de copia no válido","Invalid backup file","Fichier de copie non valide","Ungültige Backup-Datei","File di copia non valido","Ficheiro de cópia inválido"],["El archivo no contiene canciones válidas","The file contains no valid songs","Le fichier ne contient aucun titre valide","Die Datei enthält keine gültigen Songs","Il file non contiene brani validi","O ficheiro não contém músicas válidas"],["El enlace de transferencia no es válido o está incompleto","The transfer link is invalid or incomplete","Le lien de transfert n'est pas valide ou est incomplet","Der Übertragungslink ist ungültig oder unvollständig","Il link di trasferimento non è valido o è incompleto","A ligação de transferência é inválida ou está incompleta"],["No hay emisoras que exportar con esa selección","No stations to export with that selection","Aucune station à exporter avec cette sélection","Keine Sender zum Exportieren bei dieser Auswahl","Nessuna stazione da esportare con questa selezione","Não há estações para exportar com essa seleção"],["No hay canciones que exportar con esa selección","No songs to export with that selection","Aucun titre à exporter avec cette sélection","Keine Songs zum Exportieren bei dieser Auswahl","Nessun brano da esportare con questa selezione","Não há músicas para exportar com essa seleção"],,["No se pudo crear el parquet (¿sin conexión?). Prueba con JSON o CSV","Couldn't create the parquet (offline?). Try JSON or CSV","Impossible de créer le parquet (hors ligne ?). Essaie JSON ou CSV","Parquet konnte nicht erstellt werden (offline?). Versuche JSON oder CSV","Impossibile creare il parquet (offline?). Prova con JSON o CSV","Não foi possível criar o parquet (sem ligação?). Experimenta JSON ou CSV"],["Emisora añadida · detectando ciudad y país…","Station added · detecting city and country…","Station ajoutée · détection de la ville et du pays…","Sender hinzugefügt · Stadt und Land werden erkannt…","Stazione aggiunta · rilevo città e paese…","Estação adicionada · a detetar cidade e país…"],["Pon un nombre y una URL de stream válida (http/https)","Enter a name and a valid stream URL (http/https)","Indique un nom et une URL de flux valide (http/https)","Gib einen Namen und eine gültige Stream-URL ein (http/https)","Inserisci un nome e un URL di stream valido (http/https)","Indica um nome e um URL de stream válido (http/https)"],["Categoría cambiada","Category changed","Catégorie modifiée","Kategorie geändert","Categoria cambiata","Categoria alterada"],["Detectando ubicación…","Detecting location…","Détection de la position…","Standort wird ermittelt…","Rilevamento della posizione…","A detetar localização…"],["No he podido detectar la ubicación","Couldn't detect the location","Impossible de détecter la position","Standort konnte nicht ermittelt werden","Impossibile rilevare la posizione","Não foi possível detetar a localização"],["Indexando canciones…","Indexing songs…","Indexation des titres…","Songs werden indiziert…","Indicizzazione dei brani…","A indexar músicas…"],["Buscando logos…","Searching logos…","Recherche des logos…","Logos werden gesucht…","Ricerca dei loghi…","A procurar logótipos…"],["Deteniendo…","Stopping…","Arrêt…","Wird gestoppt…","Interruzione…","A parar…"],["Todas las emisoras de esta lista ya tienen su logo buscado","All stations in this list already have their logo searched","Toutes les stations de cette liste ont déjà leur logo cherché","Für alle Sender dieser Liste wurde das Logo schon gesucht","Tutte le stazioni di questa lista hanno già il logo cercato","Todas as estações desta lista já têm o logótipo procurado"],["Caché de catálogos vaciada","Catalogue cache cleared","Cache des catalogues vidé","Katalog-Cache geleert","Cache dei cataloghi svuotata","Cache de catálogos limpa"],["Lista original restaurada","Original list restored","Liste d'origine restaurée","Originalliste wiederhergestellt","Lista originale ripristinata","Lista original restaurada"],["Pulsa otra vez «Restaurar lista original» para confirmar (se borrará todo lo tuyo)","Press “Restore original list” again to confirm (all your data will be deleted)","Appuie à nouveau sur « Restaurer la liste d'origine » pour confirmer (tout ce qui est à toi sera effacé)","Drücke noch einmal „Originalliste wiederherstellen“ zur Bestätigung (alle deine Daten werden gelöscht)","Premi di nuovo «Ripristina lista originale» per confermare (verrà cancellato tutto ciò che è tuo)","Carrega outra vez em «Restaurar lista original» para confirmar (será apagado tudo o que é teu)"],["Pulsa otra vez \"Borrar historial\" para confirmar","Press “Clear history” again to confirm","Appuie à nouveau sur « Effacer l'historique » pour confirmer","Drücke noch einmal „Verlauf löschen“ zur Bestätigung","Premi di nuovo «Cancella cronologia» per confermare","Carrega outra vez em «Limpar histórico» para confirmar"],["Conjuntos JSON guardados olvidados","Saved JSON sets forgotten","Jeux JSON enregistrés oubliés","Gespeicherte JSON-Datensätze vergessen","Set JSON salvati dimenticati","Conjuntos JSON guardados esquecidos"],["Logos guardados olvidados","Saved logos forgotten","Logos enregistrés oubliés","Gespeicherte Logos vergessen","Loghi salvati dimenticati","Logótipos guardados esquecidos"],["Quitada de favoritas","Removed from favourites","Retirée des favoris","Aus Favoriten entfernt","Rimossa dai preferiti","Removida das favoritas"],["Quitada de Me gusta","Removed from Likes","Retirée des J'aime","Aus „Gefällt mir“ entfernt","Rimossa da Mi piace","Removida de Gosto"],["Quitada de Mis canciones","Removed from My songs","Retirée de Mes titres","Aus Meine Songs entfernt","Rimossa da I miei brani","Removida de As minhas músicas"],["Añadida a favoritas","Added to favourites","Ajoutée aux favoris","Zu Favoriten hinzugefügt","Aggiunta ai preferiti","Adicionada às favoritas"],["Quitar de favoritas","Remove from favourites","Retirer des favoris","Aus Favoriten entfernen","Rimuovi dai preferiti","Remover das favoritas"],["Guardada en Me gusta","Saved to Likes","Enregistrée dans J'aime","In „Gefällt mir“ gespeichert","Salvata in Mi piace","Guardada em Gosto"],["Guardada en Mis canciones","Saved to My songs","Enregistrée dans Mes titres","In Meine Songs gespeichert","Salvata in I miei brani","Guardada em As minhas músicas"],["Ecualizando esta emisora","Equalizing this station","Égalisation de cette station","Dieser Sender wird equalisiert","Equalizzazione di questa stazione","A equalizar esta estação"],["Esta emisora no permite procesar el audio: suena sin ecualizar","This station doesn't allow audio processing: it plays unequalized","Cette station ne permet pas le traitement audio : elle joue sans égalisation","Dieser Sender erlaubt keine Audiobearbeitung: Er spielt ohne Equalizer","Questa stazione non permette l'elaborazione audio: suona senza equalizzazione","Esta estação não permite processar o áudio: toca sem equalizar"],["sin EQ (la emisora no lo permite)","no EQ (the station doesn't allow it)","sans EQ (la station ne le permet pas)","kein EQ (der Sender erlaubt es nicht)","senza EQ (la stazione non lo permette)","sem EQ (a estação não o permite)"],["Activado: se aplicará al reproducir una emisora","Enabled: it will apply when a station plays","Activé : s'appliquera à la lecture d'une station","Aktiviert: wird beim Abspielen eines Senders angewendet","Attivato: si applicherà alla riproduzione di una stazione","Ativado: será aplicado ao reproduzir uma estação"],["Se omitirán vídeos con pocas vistas desde la próxima radio","Videos with few views will be skipped from the next radio","Les vidéos avec peu de vues seront ignorées dès la prochaine radio","Videos mit wenigen Aufrufen werden ab dem nächsten Radio übersprungen","I video con poche visualizzazioni verranno saltati dalla prossima radio","Os vídeos com poucas visualizações serão ignorados a partir da próxima rádio"],["Se incluirán todos los vídeos desde la próxima radio","All videos will be included from the next radio","Toutes les vidéos seront incluses dès la prochaine radio","Ab dem nächsten Radio werden alle Videos einbezogen","Tutti i video saranno inclusi dalla prossima radio","Todos os vídeos serão incluídos a partir da próxima rádio"],["Sin stream directo: abro su página en otra pestaña","No direct stream: opening its page in another tab","Pas de flux direct : j'ouvre sa page dans un autre onglet","Kein direkter Stream: Ich öffne die Seite in einem neuen Tab","Nessuno stream diretto: apro la sua pagina in un'altra scheda","Sem stream direto: abro a página noutro separador"],["esta emisora no envía títulos (o el servidor no deja leerlos desde el navegador)","this station doesn't send titles (or the server doesn't allow reading them from the browser)","cette station n'envoie pas de titres (ou le serveur ne permet pas de les lire depuis le navigateur)","dieser Sender sendet keine Titel (oder der Server erlaubt das Lesen im Browser nicht)","questa stazione non invia titoli (o il server non ne permette la lettura dal browser)","esta estação não envia títulos (ou o servidor não permite lê-los a partir do navegador)"],["Error en worker","Worker error","Erreur du worker","Worker-Fehler","Errore del worker","Erro no worker"],["Fallo de sistema","System failure","Défaillance du système","Systemfehler","Errore di sistema","Falha do sistema"],["respuesta no válida","invalid response","réponse non valide","ungültige Antwort","risposta non valida","resposta inválida"],["El JSON no contiene una lista de emisoras","The JSON doesn't contain a list of stations","Le JSON ne contient pas de liste de stations","Das JSON enthält keine Senderliste","Il JSON non contiene un elenco di stazioni","O JSON não contém uma lista de estações"],["El conjunto no tiene emisoras","The set has no stations","Le jeu n'a aucune station","Der Datensatz enthält keine Sender","Il set non ha stazioni","O conjunto não tem estações"],["No hay archivos .parquet ni .json","No .parquet or .json files","Aucun fichier .parquet ou .json","Keine .parquet- oder .json-Dateien","Nessun file .parquet o .json","Sem ficheiros .parquet nem .json"],["No se pudo cargar la librería de parquet (¿sin conexión?):","Couldn't load the parquet library (offline?):","Impossible de charger la bibliothèque parquet (hors ligne ?) :","Parquet-Bibliothek konnte nicht geladen werden (offline?):","Impossibile caricare la libreria parquet (offline?):","Não foi possível carregar a biblioteca parquet (sem ligação?):"],["Radio","Radio","Radio","Radio","Radio","Rádio"],["Cargado","Loaded","Chargé","Geladen","Caricato","Carregado"],["Mis emisoras de Mi Radio FM","My Mi Radio FM stations","Mes stations Mi Radio FM","Meine Mi-Radio-FM-Sender","Le mie stazioni Mi Radio FM","As minhas estações Mi Radio FM"],["en Mi Radio FM","on Mi Radio FM","sur Mi Radio FM","auf Mi Radio FM","su Mi Radio FM","na Mi Radio FM"],["Cargar playlist (lista de canciones)","Load playlist (list of songs)","Charger la playlist (liste de titres)","Playlist laden (Songliste)","Carica playlist (elenco di brani)","Carregar playlist (lista de músicas)"],["Músicas posibles","Possible matches","Titres possibles","Mögliche Treffer","Brani possibili","Músicas possíveis"],["Más escuchadas","Most played","Les plus écoutées","Meistgehört","Più ascoltate","Mais ouvidas"],["Los más escuchados","Most played","Les plus écoutés","Meistgehört","I più ascoltati","Os mais ouvidos"],["Con OnlineRadioBox","With OnlineRadioBox","Avec OnlineRadioBox","Mit OnlineRadioBox","Con OnlineRadioBox","Com OnlineRadioBox"],["Todo el conjunto (y mis emisoras)","Whole set (and my stations)","Tout le jeu (et mes stations)","Gesamter Datensatz (und meine Sender)","Intero set (e le mie stazioni)","Todo o conjunto (e as minhas estações)"],["Radio Browser · streams verificados, géneros y país","Radio Browser · verified streams, genres and country","Radio Browser · flux vérifiés, genres et pays","Radio Browser · geprüfte Streams, Genres und Land","Radio Browser · stream verificati, generi e paese","Radio Browser · streams verificados, géneros e país"],["Portales de radio de todo el mundo · stream y playlist","Radio portals from around the world · stream and playlist","Portails radio du monde entier · flux et playlist","Radioportale aus aller Welt · Stream und Playlist","Portali radio da tutto il mondo · stream e playlist","Portais de rádio de todo o mundo · stream e playlist"],["OnlineRadioBox · géneros y playlists (sin stream)","OnlineRadioBox · genres and playlists (no stream)","OnlineRadioBox · genres et playlists (sans flux)","OnlineRadioBox · Genres und Playlists (ohne Stream)","OnlineRadioBox · generi e playlist (senza stream)","OnlineRadioBox · géneros e playlists (sem stream)"],["Top Radio · enlaces y playlists (sin stream)","Top Radio · links and playlists (no stream)","Top Radio · liens et playlists (sans flux)","Top Radio · Links und Playlists (ohne Stream)","Top Radio · link e playlist (senza stream)","Top Radio · ligações e playlists (sem stream)"],["Elige una emisora","Choose a station","Choisis une station","Wähle einen Sender","Scegli una stazione","Escolhe uma estação"],["Ordenar","Sort","Trier","Sortieren","Ordina","Ordenar"]];
  const UNITS = [["canciones","songs","titres","Songs","brani","músicas"],["emisoras","stations","stations","Sender","stazioni","estações"],["emisoras exportadas","stations exported","stations exportées","Sender exportiert","stazioni esportate","estações exportadas"],["playlists","playlists","playlists","Playlists","playlist","playlists"],["logos encontrados","logos found","logos trouvés","Logos gefunden","loghi trovati","logótipos encontrados"],["encontrados","found","trouvés","gefunden","trovati","encontrados"],["favoritas","favourites","favoris","Favoriten","preferite","favoritas"],["tuyas","yours","à toi","von dir","tue","tuas"]];
  const PATS = [["^Reintentando \\((\\d+)\\/(\\d+)\\)…$","Retrying ($1/$2)…","Nouvelle tentative ($1/$2)…","Neuer Versuch ($1/$2)…","Nuovo tentativo ($1/$2)…","A tentar novamente ($1/$2)…"],["^Se ha perdido la señal de (.+)\\. Pulsa ▶ para reintentar\\.$","Lost the signal from $1. Press ▶ to retry.","Signal de $1 perdu. Appuie sur ▶ pour réessayer.","Das Signal von $1 ist verloren. Drücke ▶, um es erneut zu versuchen.","Segnale di $1 perso. Premi ▶ per riprovare.","Perdeu-se o sinal de $1. Carrega em ▶ para tentar de novo."],["^(.+): pulsa ▶ para escuchar$","$1: press ▶ to listen","$1 : appuie sur ▶ pour écouter","$1: ▶ drücken zum Hören","$1: premi ▶ per ascoltare","$1: carrega em ▶ para ouvir"],["^Cargando (.+)…$","Loading $1…","Chargement de $1…","$1 wird geladen…","Caricamento di $1…","A carregar $1…"],["^Abriendo (.+)…$","Opening $1…","Ouverture de $1…","$1 wird geöffnet…","Apertura di $1…","A abrir $1…"],["^(.+): ([\\d.]+) canciones · ([\\d.]+) playlists( \\(caché\\))?$","$1: $2 songs · $3 playlists$4","$1 : $2 titres · $3 playlists$4","$1: $2 Songs · $3 Playlists$4","$1: $2 brani · $3 playlist$4","$1: $2 músicas · $3 playlists$4"],["^(.+): ([\\d.]+) emisoras( \\(caché\\))?$","$1: $2 stations$3","$1 : $2 stations$3","$1: $2 Sender$3","$1: $2 stazioni$3","$1: $2 estações$3"],["^Cargado: ([\\d.]+) favoritas, ([\\d.]+) emisoras, ([\\d.]+) canciones nuevas$","Loaded: $1 favourites, $2 stations, $3 new songs","Chargé : $1 favoris, $2 stations, $3 nouveaux titres","Geladen: $1 Favoriten, $2 Sender, $3 neue Songs","Caricato: $1 preferite, $2 stazioni, $3 nuovi brani","Carregado: $1 favoritas, $2 estações, $3 músicas novas"],["^Buscando ([\\d.]+) logos en segundo plano…$","Searching $1 logos in the background…","Recherche de $1 logos en arrière-plan…","$1 Logos werden im Hintergrund gesucht…","Ricerca di $1 loghi in background…","A procurar $1 logótipos em segundo plano…"],["^Buscando logos… ([\\d.,\\/  ]+)$","Searching logos… $1","Recherche des logos… $1","Logos werden gesucht… $1","Ricerca dei loghi… $1","A procurar logótipos… $1"],["^Logos listos: ([\\d.]+) encontrados de ([\\d.]+)$","Logos ready: $1 found out of $2","Logos prêts : $1 trouvés sur $2","Logos fertig: $1 von $2 gefunden","Loghi pronti: $1 trovati su $2","Logótipos prontos: $1 encontrados de $2"],["^([\\d.]+) emisoras \\+ ([\\d.]+) tuyas$","$1 stations + $2 of yours","$1 stations + $2 à toi","$1 Sender + $2 eigene","$1 stazioni + $2 tue","$1 estações + $2 tuas"],["^Búsqueda: (.+)$","Search: $1","Recherche : $1","Suche: $1","Ricerca: $1","Pesquisa: $1"],["^Canciones de (.+)$","Songs from $1","Titres de $1","Songs aus $1","Brani del $1","Músicas de $1"],["^Fuente: (.+)$","Source: $1","Source : $1","Quelle: $1","Fonte: $1","Fonte: $1"],["^Salida: (.+)$","Output: $1","Sortie : $1","Ausgang: $1","Uscita: $1","Saída: $1"],["^Playlist abierta: (.+)$","Open playlist: $1","Playlist ouverte : $1","Geöffnete Playlist: $1","Playlist aperta: $1","Playlist aberta: $1"],["^Modo: (.+) \\(pulsa para cambiar\\)$","Mode: $1 (tap to change)","Mode : $1 (touche pour changer)","Modus: $1 (tippen zum Wechseln)","Modalità: $1 (tocca per cambiare)","Modo: $1 (toca para mudar)"],["^(\\d+) por página$","$1 per page","$1 par page","$1 pro Seite","$1 per pagina","$1 por página"],["^de ([\\d.]+)$","of $1","sur $1","von $1","di $1","de $1"],["^Escucha (.+) en Mi Radio FM$","Listen to $1 on Mi Radio FM","Écoute $1 sur Mi Radio FM","Hör $1 auf Mi Radio FM","Ascolta $1 su Mi Radio FM","Ouve $1 na Mi Radio FM"]];
  ROWS.push(...[,,["Funcionalidad","Feature","Fonctionnalité","Funktion","Funzionalità","Funcionalidade"],["Radios","Radios","Radios","Radios","Radio","Rádios"],["Nombra los archivos con","Name the files with","Nomme les fichiers avec","Benenne die Dateien mit","Dai ai file il nome","Dá aos ficheiros o nome"],["(radios) o","(radios) or","(radios) ou","(Radios) oder","(radio) oppure","(rádios) ou"],["o","or","ou","oder","oppure","ou"],["Origen de los datos","Data source","Source des données","Datenquelle","Origine dei dati","Origem dos dados"],["Copia offline","Offline copy","Copie hors ligne","Offline-Kopie","Copia offline","Cópia offline"],["Los datos se descargan de internet y se guardan en caché; si no hay conexión se usa la caché o, si existe, la copia offline (.parquet).","Data is downloaded from the internet and cached; without a connection the cache or, if available, the offline copy (.parquet) is used.","Les données sont téléchargées depuis internet et mises en cache ; sans connexion, on utilise le cache ou, s'il existe, la copie hors ligne (.parquet).","Die Daten werden aus dem Internet geladen und zwischengespeichert; ohne Verbindung wird der Cache oder, falls vorhanden, die Offline-Kopie (.parquet) verwendet.","I dati vengono scaricati da internet e salvati in cache; senza connessione si usa la cache o, se esiste, la copia offline (.parquet).","Os dados são descarregados da internet e guardados em cache; sem ligação usa-se a cache ou, se existir, a cópia offline (.parquet)."],["Se usan solo los .parquet de la carpeta /data (funciona sin internet).","Only the .parquet files in the /data folder are used (works without internet).","Seuls les .parquet du dossier /data sont utilisés (fonctionne sans internet).","Es werden nur die .parquet-Dateien im Ordner /data verwendet (funktioniert ohne Internet).","Si usano solo i .parquet della cartella /data (funziona senza internet).","Usam-se apenas os .parquet da pasta /data (funciona sem internet)."],["en línea","online","en ligne","online","online","online"],["Radio Browser en directo · streams verificados, géneros y país (se renueva cada 24 h)","Radio Browser live · verified streams, genres and country (refreshed every 24 h)","Radio Browser en direct · flux vérifiés, genres et pays (renouvelé toutes les 24 h)","Radio Browser live · geprüfte Streams, Genres und Land (wird alle 24 h erneuert)","Radio Browser in diretta · stream verificati, generi e paese (si aggiorna ogni 24 h)","Radio Browser em direto · streams verificados, géneros e país (renova a cada 24 h)"],["datos en línea","online data","données en ligne","Online-Daten","dati online","dados online"],["caché en este navegador","cached in this browser","en cache dans ce navigateur","in diesem Browser zwischengespeichert","in cache in questo browser","em cache neste navegador"],["Volver a descargar ahora","Download again now","Retélécharger maintenant","Jetzt erneut herunterladen","Scarica di nuovo adesso","Transferir de novo agora"],["Actualizar","Refresh","Actualiser","Aktualisieren","Aggiorna","Atualizar"],["un archivo cuyo nombre lleve","a file whose name contains","un fichier dont le nom contient","eine Datei ab, deren Name","un file il cui nome contenga","um ficheiro cujo nome contenha"],["(por ejemplo","(for example","(par exemple","enthält (zum Beispiel","(ad esempio","(por exemplo"],[") o añade uno con «Elegir carpeta data…».",") or add one with “Choose data folder…”.",") ou ajoute-en un avec « Choisir le dossier data… ».",") oder füge eines über «Ordner „data“ wählen…» hinzu.",") oppure aggiungine uno con «Scegli la cartella data…».",") ou adiciona um com «Escolher pasta data…»."],[". Si abres el HTML con doble clic (file://) el navegador no puede leer carpetas: usa «Elegir carpeta data…» o sírvelo con",". If you open the HTML by double-clicking (file://) the browser can't read folders: use “Choose data folder…” or serve it with",". Si tu ouvres le HTML par double-clic (file://), le navigateur ne peut pas lire les dossiers : utilise « Choisir le dossier data… » ou sers-le avec",". Wenn du die HTML-Datei per Doppelklick öffnest (file://), kann der Browser keine Ordner lesen: Nutze «Ordner „data“ wählen…» oder starte sie mit",". Se apri l'HTML con un doppio clic (file://), il browser non può leggere le cartelle: usa «Scegli la cartella data…» oppure servilo con",". Se abres o HTML com duplo clique (file://), o navegador não consegue ler pastas: usa «Escolher pasta data…» ou serve-o com"],["Usar lo descargado hasta ahora","Use what's been downloaded so far","Utiliser ce qui est déjà téléchargé","Bisher Heruntergeladenes verwenden","Usa quanto scaricato finora","Usar o que já foi transferido"]]); PATS.push(...[["^Descargando Radio Browser… ([\\d.,\\s\\u00a0\\u202f]+) emisoras$","Downloading Radio Browser… $1 stations","Téléchargement de Radio Browser… $1 stations","Radio Browser wird heruntergeladen… $1 Sender","Download di Radio Browser… $1 stazioni","A transferir o Radio Browser… $1 estações"]]);
  ROWS.push(...[["Multimedia","Media","Multimédia","Multimedia","Multimedia","Multimédia"]]);
  ROWS.push(...[
    ["Emisoras populares actuales","Popular Current Stations","Stations populaires actuelles","Aktuell beliebte Sender","Stazioni popolari attuali","Estações populares atuais"],
    ["Emisoras de radio populares","Popular radio stations","Stations de radio populaires","Beliebte Radiosender","Stazioni radio popolari","Estações de rádio populares"],
    ["Las emisoras más escuchadas ahora","The most listened-to stations right now","Les stations les plus écoutées en ce moment","Die derzeit meistgehörten Sender","Le stazioni più ascoltate in questo momento","As estações mais ouvidas agora"],
    ["Mostrar número de elementos","Show Number of Items","Afficher le nombre d’éléments","Anzahl der Elemente anzeigen","Mostra il numero di elementi","Mostrar o número de elementos"],
    ["Buscar emisora, ciudad, país o género…","Search station, city, country or genre…","Rechercher une station, une ville, un pays ou un genre…","Sender, Stadt, Land oder Genre suchen…","Cerca emittente, città, paese o genere…","Pesquisar estação, cidade, país ou género…"]
  ]);
  ROWS.push(...[["Ver todo","View all","Tout voir","Alle ansehen","Vedi tutto","Ver tudo"],["Al azar","Random","Au hasard","Zufall","Casuale","Aleatório"],["Catálogo completo","Full catalogue","Catalogue complet","Gesamter Katalog","Catalogo completo","Catálogo completo"],["Proxy local activo (server.py)","Local proxy active (server.py)","Proxy local actif (server.py)","Lokaler Proxy aktiv (server.py)","Proxy locale attivo (server.py)","Proxy local ativo (server.py)"]]);
  ROWS.push(...[["Mis conjuntos","My sets","Mes jeux","Meine Datensätze","I miei set","Os meus conjuntos"],["Aún no has añadido ningún conjunto. Usa «Añadir mi conjunto (JSON)» para cargar un archivo .json o .parquet: los JSON se guardan aquí en este navegador.","You haven't added any sets yet. Use “Add my set (JSON)” to load a .json or .parquet file: JSON sets are saved here in this browser.","Tu n'as encore ajouté aucun jeu. Utilise « Ajouter mon jeu (JSON) » pour charger un fichier .json ou .parquet : les JSON sont enregistrés ici, dans ce navigateur.","Du hast noch keinen Datensatz hinzugefügt. Nutze „Eigenen Datensatz hinzufügen (JSON)“, um eine .json- oder .parquet-Datei zu laden: JSON-Datensätze werden hier in diesem Browser gespeichert.","Non hai ancora aggiunto nessun set. Usa «Aggiungi il mio set (JSON)» per caricare un file .json o .parquet: i JSON vengono salvati qui, in questo browser.","Ainda não adicionaste nenhum conjunto. Usa «Adicionar o meu conjunto (JSON)» para carregar um ficheiro .json ou .parquet: os JSON ficam guardados aqui, neste navegador."]]);
  ROWS.push(...[["🗑️ Conjunto eliminado: la app se ha reiniciado","🗑️ Set deleted: the app has been reset","🗑️ Jeu supprimé : l’application a été réinitialisée","🗑️ Datensatz gelöscht: die App wurde zurückgesetzt","🗑️ Set eliminato: l’app è stata reimpostata","🗑️ Conjunto eliminado: a app foi reiniciada"],["🗑️ Conjuntos eliminados: la app se ha reiniciado","🗑️ Sets deleted: the app has been reset","🗑️ Jeux supprimés : l’application a été réinitialisée","🗑️ Datensätze gelöscht: die App wurde zurückgesetzt","🗑️ Set eliminati: l’app è stata reimpostata","🗑️ Conjuntos eliminados: a app foi reiniciada"]]);
  ROWS.push(...[["Volver al menú de inicio (Esc)","Back to the start menu (Esc)","Retour au menu d'accueil (Échap)","Zurück zum Startmenü (Esc)","Torna al menu iniziale (Esc)","Voltar ao menu inicial (Esc)"],["Volver","Back","Retour","Zurück","Indietro","Voltar"],,["Qué echan","What's on","Au programme","Was läuft","Cosa danno","O que dá"],["Menú","Menu","Menu","Menü","Menu","Menu"],["País","Country","Pays","Land","Paese","País"],["Lista","List","Liste","Liste","Lista","Lista"],["Orden","Order","Ordre","Reihenfolge","Ordine","Ordem"],["Favoritos primero","Favourites first","Favoris d'abord","Favoriten zuerst","Preferiti per primi","Favoritos primeiro"],["Nombre A–Z","Name A–Z","Nom A–Z","Name A–Z","Nome A–Z","Nome A–Z"],["Solo favoritos","Favourites only","Favoris uniquement","Nur Favoriten","Solo preferiti","Só favoritos"],["Favorito (F)","Favourite (F)","Favori (F)","Favorit (F)","Preferito (F)","Favorito (F)"],["Favorito","Favourite","Favori","Favorit","Preferito","Favorito"],["Salir del cine","Exit cinema mode","Quitter le mode cinéma","Kinomodus verlassen","Esci dalla modalità cinema","Sair do modo cinema"],,["Pausa o reanudar","Pause or resume","Pause ou reprise","Pause oder fortsetzen","Pausa o riprendi","Pausar ou retomar"],["Probar otra señal","Try another signal","Essayer un autre signal","Anderes Signal versuchen","Prova un altro segnale","Tentar outro sinal"],["Otra señal","Other signal","Autre signal","Anderes Signal","Altro segnale","Outro sinal"],["Imagen en imagen","Picture in picture","Image dans l'image","Bild-in-Bild","Picture in picture","Imagem na imagem"],["Solo audio","Audio only","Audio seul","Nur Audio","Solo audio","Só áudio"],["Pausa / reanudar (Espacio)","Pause / resume (Space)","Pause / reprise (Espace)","Pause / fortsetzen (Leertaste)","Pausa / riprendi (Spazio)","Pausa / retomar (Espaço)"],,["Silenciar (M)","Mute (M)","Couper le son (M)","Stummschalten (M)","Silenzia (M)","Silenciar (M)"],["Imagen en imagen (sigue viéndose al salir de la app)","Picture in picture (keeps playing when you leave the app)","Image dans l'image (reste visible quand tu quittes l'app)","Bild-in-Bild (bleibt sichtbar, wenn du die App verlässt)","Picture in picture (resta visibile quando esci dall'app)","Imagem na imagem (continua visível ao sair da app)"],["Solo audio: la imagen se oculta, gasta menos datos y sigue sonando en segundo plano","Audio only: the picture is hidden, it uses less data and keeps playing in the background","Audio seul : l'image est masquée, consomme moins de données et continue en arrière-plan","Nur Audio: Das Bild wird ausgeblendet, verbraucht weniger Daten und läuft im Hintergrund weiter","Solo audio: l'immagine viene nascosta, consuma meno dati e continua in background","Só áudio: a imagem fica oculta, gasta menos dados e continua a tocar em segundo plano"],["Modo cine (F11 o doble clic)","Cinema mode (F11 or double-click)","Mode cinéma (F11 ou double-clic)","Kinomodus (F11 oder Doppelklick)","Modalità cinema (F11 o doppio clic)","Modo cinema (F11 ou duplo clique)"],["Cine","Cinema","Cinéma","Kino","Cinema","Cinema"],["Programación","Schedule","Programmation","Programm","Programmazione","Programação"],["Modo cine","Cinema mode","Mode cinéma","Kinomodus","Modalità cinema","Modo cinema"],["Qué echan (buscar en la guía)","What's on (search the guide)","Au programme (chercher dans le guide)","Was läuft (im Programmführer suchen)","Cosa danno (cerca nella guida)","O que dá (procurar no guia)"],,["Actualizar listas y guías ahora","Update lists and guides now","Actualiser les listes et guides maintenant","Listen und Guides jetzt aktualisieren","Aggiorna ora liste e guide","Atualizar listas e guias agora"],["Seguir sonando en segundo plano","Keep playing in the background","Continuer en arrière-plan","Im Hintergrund weiterspielen","Continua a riprodurre in background","Continuar a tocar em segundo plano"],["Solo audio (sin imagen, menos datos)","Audio only (no picture, less data)","Audio seul (sans image, moins de données)","Nur Audio (ohne Bild, weniger Daten)","Solo audio (senza immagine, meno dati)","Só áudio (sem imagem, menos dados)"],,["Volver al menú de inicio (radios y conjuntos)","Back to the start menu (radios and sets)","Retour au menu d'accueil (radios et jeux)","Zurück zum Startmenü (Radios und Datensätze)","Torna al menu iniziale (radio e set)","Voltar ao menu inicial (rádios e conjuntos)"],["Segundo plano: al bloquear la pantalla o cambiar de app el sonido continúa. Si tu navegador pausa el vídeo, usa «Solo audio» o la imagen en imagen (▣).","Background: the sound keeps playing when you lock the screen or switch apps. If your browser pauses the video, use “Audio only” or picture in picture (▣).","Arrière-plan : le son continue quand tu verrouilles l'écran ou changes d'app. Si ton navigateur met la vidéo en pause, utilise « Audio seul » ou l'image dans l'image (▣).","Hintergrund: Der Ton läuft weiter, wenn du den Bildschirm sperrst oder die App wechselst. Pausiert dein Browser das Video, nutze „Nur Audio“ oder Bild-in-Bild (▣).","Background: l'audio continua quando blocchi lo schermo o cambi app. Se il browser mette in pausa il video, usa «Solo audio» o picture in picture (▣).","Segundo plano: ao bloquear o ecrã ou mudar de app o som continua. Se o teu navegador pausar o vídeo, usa «Só áudio» ou a imagem na imagem (▣)."],["Listas habituales","Common lists","Listes courantes","Gängige Listen","Liste comuni","Listas habituais"],["Nombre (opcional)","Name (optional)","Nom (facultatif)","Name (optional)","Nome (facoltativo)","Nome (opcional)"],,["Si una lista no carga por el bloqueo CORS del navegador, descárgala y cárgala como archivo (no se usa ningún proxy). Las señales http:// se intentan por https://.","If a list doesn't load because of the browser's CORS block, download it and load it as a file (no proxy is used). http:// signals are tried over https://.","Si une liste ne se charge pas à cause du blocage CORS du navigateur, télécharge-la et charge-la comme fichier (aucun proxy n'est utilisé). Les signaux http:// sont essayés en https://.","Lädt eine Liste wegen der CORS-Sperre des Browsers nicht, lade sie herunter und öffne sie als Datei (es wird kein Proxy verwendet). http://-Signale werden über https:// versucht.","Se una lista non si carica per il blocco CORS del browser, scaricala e caricala come file (non si usa alcun proxy). I segnali http:// vengono provati via https://.","Se uma lista não carregar por causa do bloqueio CORS do navegador, descarrega-a e carrega-a como ficheiro (não se usa nenhum proxy). Os sinais http:// são tentados por https://."],,,,["Programa o tema: fútbol, noticias, anime…","Show or topic: football, news, anime…","Émission ou thème : football, infos, anime…","Sendung oder Thema: Fußball, Nachrichten, Anime…","Programma o tema: calcio, notizie, anime…","Programa ou tema: futebol, notícias, anime…"],["Emitiéndose ahora","On air now","En cours de diffusion","Läuft gerade","In onda ora","A emitir agora"],["Resto de hoy","Rest of today","Reste de la journée","Rest des Tages","Resto di oggi","Resto de hoje"],["Próximas 24 h","Next 24 h","24 h à venir","Nächste 24 Std.","Prossime 24 h","Próximas 24 h"],["Toda la guía guardada","The whole saved guide","Tout le guide enregistré","Der gesamte gespeicherte Guide","Tutta la guida salvata","Todo o guia guardado"],["Buscar en la descripción","Search in the description","Chercher dans la description","In der Beschreibung suchen","Cerca nella descrizione","Pesquisar na descrição"],["Escribe al menos 2 letras.","Type at least 2 letters.","Saisis au moins 2 lettres.","Gib mindestens 2 Buchstaben ein.","Scrivi almeno 2 lettere.","Escreve pelo menos 2 letras."],["Categoría: todas","Category: all","Catégorie : toutes","Kategorie: alle","Categoria: tutte","Categoria: todas"],["País: todos","Country: all","Pays : tous","Land: alle","Paese: tutti","País: todos"],["Lista: todas","List: all","Liste : toutes","Liste: alle","Lista: tutte","Lista: todas"],["Sin país","No country","Sans pays","Kein Land","Senza paese","Sem país"],["Sin categoría","Uncategorised","Sans catégorie","Ohne Kategorie","Senza categoria","Sem categoria"],["Sin título","Untitled","Sans titre","Ohne Titel","Senza titolo","Sem título"],["nunca","never","jamais","nie","mai","nunca"],["ahora","now","maintenant","jetzt","adesso","agora"],["Sin señal","No signal","Pas de signal","Kein Signal","Nessun segnale","Sem sinal"],["sin imagen, sigue sonando en segundo plano","no picture, keeps playing in the background","sans image, continue en arrière-plan","ohne Bild, läuft im Hintergrund weiter","senza immagine, continua in background","sem imagem, continua a tocar em segundo plano"],["conectando …","connecting …","connexion …","verbinde …","connessione …","a ligar …"],["conectando","connecting","connexion","verbinde","connessione","a ligar"],["pulsa ▶ para ver","press ▶ to watch","appuie sur ▶ pour regarder","drücke ▶ zum Ansehen","premi ▶ per guardare","carrega em ▶ para ver"],["inestable","unstable","instable","instabil","instabile","instável"],["protocolo no compatible con el navegador","protocol not supported by the browser","protocole non compatible avec le navigateur","vom Browser nicht unterstütztes Protokoll","protocollo non compatibile con il browser","protocolo não compatível com o navegador"],["el navegador no reproduce HLS","the browser can't play HLS","le navigateur ne lit pas le HLS","der Browser spielt kein HLS ab","il browser non riproduce HLS","o navegador não reproduz HLS"],["el navegador no reproduce MPEG-TS","the browser can't play MPEG-TS","le navigateur ne lit pas le MPEG-TS","der Browser spielt kein MPEG-TS ab","il browser non riproduce MPEG-TS","o navegador não reproduz MPEG-TS"],["error de reproducción","playback error","erreur de lecture","Wiedergabefehler","errore di riproduzione","erro de reprodução"],["sin respuesta","no response","pas de réponse","keine Antwort","nessuna risposta","sem resposta"],["se quedó cargando","got stuck loading","est resté en chargement","blieb beim Laden hängen","è rimasto in caricamento","ficou a carregar"],["La imagen en imagen no está disponible en «Solo audio»","Picture in picture isn't available in “Audio only”","L'image dans l'image n'est pas disponible en « Audio seul »","Bild-in-Bild ist bei „Nur Audio“ nicht verfügbar","Il picture in picture non è disponibile in «Solo audio»","A imagem na imagem não está disponível em «Só áudio»"],["Este navegador no permite imagen en imagen","This browser doesn't support picture in picture","Ce navigateur ne permet pas l'image dans l'image","Dieser Browser unterstützt kein Bild-in-Bild","Questo browser non supporta il picture in picture","Este navegador não permite imagem na imagem"],["No se pudo activar la imagen en imagen (espera a que cargue el vídeo)","Couldn't enable picture in picture (wait for the video to load)","Impossible d'activer l'image dans l'image (attends que la vidéo se charge)","Bild-in-Bild konnte nicht aktiviert werden (warte, bis das Video geladen ist)","Impossibile attivare il picture in picture (aspetta che il video si carichi)","Não foi possível ativar a imagem na imagem (espera que o vídeo carregue)"],["Ahora:","Now:","Maintenant :","Jetzt:","Ora:","Agora:"],["A continuación:","Up next:","À suivre :","Als Nächstes:","A seguire:","A seguir:"],,["Sin programación.","No schedule.","Pas de programmation.","Kein Programm.","Nessuna programmazione.","Sem programação."],["Sin descripción.","No description.","Pas de description.","Keine Beschreibung.","Nessuna descrizione.","Sem descrição."],,,["No se pudo cargar ninguna lista.","No list could be loaded.","Aucune liste n'a pu être chargée.","Es konnte keine Liste geladen werden.","Non è stato possibile caricare nessuna lista.","Não foi possível carregar nenhuma lista."],,["— elegir una lista habitual —","— choose a common list —","— choisir une liste courante —","— gängige Liste wählen —","— scegli una lista comune —","— escolher uma lista habitual —"],["Pega el enlace de una lista o elige un archivo.","Paste a list link or choose a file.","Colle le lien d'une liste ou choisis un fichier.","Füge den Link einer Liste ein oder wähle eine Datei.","Incolla il link di una lista o scegli un file.","Cola a ligação de uma lista ou escolhe um ficheiro."],["El enlace debe empezar por http:// o https://","The link must start with http:// or https://","Le lien doit commencer par http:// ou https://","Der Link muss mit http:// oder https:// beginnen","Il link deve iniziare con http:// o https://","A ligação deve começar por http:// ou https://"],["Esa lista ya está añadida.","That list has already been added.","Cette liste est déjà ajoutée.","Diese Liste wurde bereits hinzugefügt.","Quella lista è già stata aggiunta.","Essa lista já foi adicionada."],["Esa lista ya está añadida","That list has already been added","Cette liste est déjà ajoutée","Diese Liste wurde bereits hinzugefügt","Quella lista è già stata aggiunta","Essa lista já foi adicionada"],["Esa guía ya está añadida","That guide has already been added","Ce guide est déjà ajouté","Dieser Guide wurde bereits hinzugefügt","Quella guida è già stata aggiunta","Esse guia já foi adicionado"],["Guía añadida: procesando…","Guide added: processing…","Guide ajouté : traitement…","Guide hinzugefügt: wird verarbeitet…","Guida aggiunta: elaborazione…","Guia adicionado: a processar…"],["archivo del dispositivo","file on this device","fichier de cet appareil","Datei auf diesem Gerät","file di questo dispositivo","ficheiro do dispositivo"],["Sin listas.","No lists.","Aucune liste.","Keine Listen.","Nessuna lista.","Sem listas."],["automática (carpeta data)","automatic (data folder)","automatique (dossier data)","automatisch (Ordner data)","automatica (cartella data)","automática (pasta data)"],["no se pudo descargar (sin conexión o bloqueado por CORS: carga el archivo en su lugar)","couldn't be downloaded (offline or blocked by CORS: load the file instead)","téléchargement impossible (hors ligne ou bloqué par CORS : charge plutôt le fichier)","Download nicht möglich (offline oder durch CORS blockiert: lade stattdessen die Datei)","impossibile scaricare (offline o bloccato da CORS: carica invece il file)","não foi possível descarregar (sem ligação ou bloqueado por CORS: carrega antes o ficheiro)"],["este navegador no puede descomprimir .gz: usa un .xml","this browser can't decompress .gz: use an .xml","ce navigateur ne peut pas décompresser les .gz : utilise un .xml","dieser Browser kann .gz nicht entpacken: nutze eine .xml","questo browser non può decomprimere i .gz: usa un .xml","este navegador não consegue descomprimir .gz: usa um .xml"],["archivo no encontrado: vuelve a cargarlo","file not found: load it again","fichier introuvable : recharge-le","Datei nicht gefunden: lade sie erneut","file non trovato: caricalo di nuovo","ficheiro não encontrado: carrega-o de novo"],["Cargando las listas guardadas …","Loading the saved lists …","Chargement des listes enregistrées …","Gespeicherte Listen werden geladen …","Caricamento delle liste salvate …","A carregar as listas guardadas …"],["Listas y guías al día.","Lists and guides are up to date.","Listes et guides à jour.","Listen und Guides sind aktuell.","Liste e guide aggiornate.","Listas e guias atualizadas."],["Guías al día.","Guides are up to date.","Guides à jour.","Guides sind aktuell.","Guide aggiornate.","Guias atualizados."],["Sin resultados (la guía solo incluye los programas descargados).","No results (the guide only includes the programmes downloaded).","Aucun résultat (le guide n'inclut que les programmes téléchargés).","Keine Ergebnisse (der Guide enthält nur die heruntergeladenen Sendungen).","Nessun risultato (la guida include solo i programmi scaricati).","Sem resultados (o guia só inclui os programas transferidos)."],["Actualizando listas y guías…","Updating lists and guides…","Mise à jour des listes et guides…","Listen und Guides werden aktualisiert…","Aggiornamento di liste e guide…","A atualizar listas e guias…"],["URL de una guía XMLTV (.xml / .xml.gz):","URL of an XMLTV guide (.xml / .xml.gz):","URL d'un guide XMLTV (.xml / .xml.gz) :","URL eines XMLTV-Guides (.xml / .xml.gz):","URL di una guida XMLTV (.xml / .xml.gz):","URL de um guia XMLTV (.xml / .xml.gz):"],,,]); UNITS.push(...[["entradas","entries","entrées","Einträge","voci","entradas"],["programas","programmes","programmes","Sendungen","programmi","programas"],["señales","signals","signaux","Signale","segnali","sinais"],["señal","signal","signal","Signal","segnale","sinal"]]); PATS.push(...[["^señal (\\d+)\\/(\\d+)$","signal $1/$2","signal $1/$2","Signal $1/$2","segnale $1/$2","sinal $1/$2"],["^sin señal \\((.+)\\)$","no signal ($1)","pas de signal ($1)","kein Signal ($1)","nessun segnale ($1)","sem sinal ($1)"],["^«(.+)»: ninguna de sus (\\d+) señal\\(es\\) funciona ahora\\.$","“$1”: none of its $2 signal(s) works right now.","« $1 » : aucun de ses $2 signaux ne fonctionne actuellement.","„$1“: Keines der $2 Signale funktioniert gerade.","«$1»: nessuno dei suoi $2 segnali funziona ora.","«$1»: nenhum dos seus $2 sinais funciona agora."],["^Señal (\\d+) caída \\((.+)\\); probando la (\\d+)\\/(\\d+) …$","Signal $1 dropped ($2); trying $3/$4 …","Signal $1 perdu ($2) ; essai du $3/$4 …","Signal $1 ausgefallen ($2); versuche $3/$4 …","Segnale $1 caduto ($2); provo il $3/$4 …","Sinal $1 caiu ($2); a tentar o $3/$4 …"],["^«(.+)» añadida$","“$1” added","« $1 » ajoutée","„$1“ hinzugefügt","«$1» aggiunta","«$1» adicionada"],["^Descargando la guía «(.+)» …$","Downloading the guide “$1” …","Téléchargement du guide « $1 » …","Guide „$1“ wird heruntergeladen …","Download della guida «$1» …","A transferir o guia «$1» …"],["^Leyendo la guía «(.+)» …$","Reading the guide “$1” …","Lecture du guide « $1 » …","Guide „$1“ wird gelesen …","Lettura della guida «$1» …","A ler o guia «$1» …"],["^Procesando la guía «(.+)» …$","Processing the guide “$1” …","Traitement du guide « $1 » …","Guide „$1“ wird verarbeitet …","Elaborazione della guida «$1» …","A processar o guia «$1» …"],["^Actualizando «(.+)» …$","Updating “$1” …","Mise à jour de « $1 » …","„$1“ wird aktualisiert …","Aggiornamento di «$1» …","A atualizar «$1» …"],,["^hace (\\d+) min$","$1 min ago","il y a $1 min","vor $1 Min.","$1 min fa","há $1 min"],["^hace (\\d+) h$","$1 h ago","il y a $1 h","vor $1 Std.","$1 h fa","há $1 h"],["^hace (\\d+) d$","$1 d ago","il y a $1 j","vor $1 T.","$1 g fa","há $1 d"],["^actualizada (.+)$","updated $1","actualisée $1","aktualisiert $1","aggiornata $1","atualizada $1"],["^mañana (.+)$","tomorrow $1","demain $1","morgen $1","domani $1","amanhã $1"]]);
  ROWS.push(...[["Proxy CORS local (opcional · server.py)","Local CORS proxy (optional · server.py)","Proxy CORS local (facultatif · server.py)","Lokaler CORS-Proxy (optional · server.py)","Proxy CORS locale (facoltativo · server.py)","Proxy CORS local (opcional · server.py)"],["Proxy CORS local (opcional)","Local CORS proxy (optional)","Proxy CORS local (facultatif)","Lokaler CORS-Proxy (optional)","Proxy CORS locale (facoltativo)","Proxy CORS local (opcional)"],["Cuándo usarlo","When to use it","Quand l'utiliser","Wann verwenden","Quando usarlo","Quando usar"],["Solo si falla la conexión directa (recomendado)","Only if the direct connection fails (recommended)","Seulement si la connexion directe échoue (recommandé)","Nur wenn die direkte Verbindung fehlschlägt (empfohlen)","Solo se la connessione diretta fallisce (consigliato)","Só se a ligação direta falhar (recomendado)"],["Siempre para listas, metadatos y APIs","Always for lists, metadata and APIs","Toujours pour les listes, métadonnées et API","Immer für Listen, Metadaten und APIs","Sempre per liste, metadati e API","Sempre para listas, metadados e APIs"],["Siempre, también para el audio","Always, audio included","Toujours, audio compris","Immer, auch für Audio","Sempre, anche per l'audio","Sempre, também para o áudio"],["Probar","Test","Tester","Testen","Prova","Testar"],["Quitar","Remove","Retirer","Entfernen","Rimuovi","Remover"],["En este equipo: http://localhost:8000/proxy?url= · En móvil o iPad: usa la IP que muestra server.py al arrancar, conectado a la misma wifi. También admite una ruta con {url} o una URL base.","On this computer: http://localhost:8000/proxy?url= · On mobile or iPad: use the IP shown by server.py at startup, on the same Wi-Fi. A path with {url} or a base URL is also accepted.","Sur cet ordinateur : http://localhost:8000/proxy?url= · Sur mobile ou iPad : utilise l'IP affichée par server.py au démarrage, sur le même wifi. Un chemin avec {url} ou une URL de base est aussi accepté.","Auf diesem Computer: http://localhost:8000/proxy?url= · Auf Mobilgerät oder iPad: verwende die beim Start von server.py angezeigte IP im selben WLAN. Ein Pfad mit {url} oder eine Basis-URL wird ebenfalls akzeptiert.","Su questo computer: http://localhost:8000/proxy?url= · Su mobile o iPad: usa l'IP mostrato all'avvio di server.py, sulla stessa wifi. Sono accettati anche un percorso con {url} o un URL base.","Neste computador: http://localhost:8000/proxy?url= · Em telemóvel ou iPad: usa o IP mostrado pelo server.py ao arrancar, na mesma wifi. Também admite um caminho com {url} ou um URL base."],["Usa la dirección que muestra server.py: localhost en este equipo o su IP local en móvil/iPad. Admite ?url=, una ruta con {url} o una URL base. Sin proxy, las peticiones se hacen directamente.","Use the address shown by server.py: localhost on this computer or its local IP on mobile/iPad. It accepts ?url=, a path with {url} or a base URL. Without a proxy, requests are made directly.","Utilise l'adresse affichée par server.py : localhost sur cet ordinateur ou son IP locale sur mobile/iPad. Accepte ?url=, un chemin avec {url} ou une URL de base. Sans proxy, les requêtes sont directes.","Verwende die von server.py angezeigte Adresse: localhost auf diesem Computer oder seine lokale IP auf Mobilgerät/iPad. Akzeptiert ?url=, einen Pfad mit {url} oder eine Basis-URL. Ohne Proxy erfolgen die Anfragen direkt.","Usa l'indirizzo mostrato da server.py: localhost su questo computer o il suo IP locale su mobile/iPad. Accetta ?url=, un percorso con {url} o un URL base. Senza proxy, le richieste sono dirette.","Usa o endereço mostrado pelo server.py: localhost neste computador ou o seu IP local em telemóvel/iPad. Admite ?url=, um caminho com {url} ou um URL base. Sem proxy, os pedidos são diretos."],["Sin proxy: todo se pide directamente.","No proxy: everything is requested directly.","Sans proxy : tout est demandé directement.","Ohne Proxy: alles wird direkt abgerufen.","Senza proxy: tutto viene richiesto direttamente.","Sem proxy: tudo é pedido diretamente."],["✅ Proxy activo","✅ Proxy active","✅ Proxy actif","✅ Proxy aktiv","✅ Proxy attivo","✅ Proxy ativo"],["❌ Escribe una dirección https:// o la dirección local que muestra server.py, sin espacios","❌ Enter an https:// address or the local address shown by server.py, without spaces","❌ Saisis une adresse https:// ou l'adresse locale affichée par server.py, sans espaces","❌ Gib eine https://-Adresse oder die lokale Adresse aus server.py ohne Leerzeichen ein","❌ Inserisci un indirizzo https:// o quello locale mostrato da server.py, senza spazi","❌ Escreve um endereço https:// ou o endereço local mostrado pelo server.py, sem espaços"],["❌ Escribe primero la dirección local que muestra server.py","❌ Enter the local address shown by server.py first","❌ Saisis d'abord l'adresse locale affichée par server.py","❌ Gib zuerst die lokale Adresse aus server.py ein","❌ Inserisci prima l'indirizzo locale mostrato da server.py","❌ Escreve primeiro o endereço local mostrado pelo server.py"],["Probando…","Testing…","Test en cours…","Teste…","Prova in corso…","A testar…"],["Proxy quitado","Proxy removed","Proxy retiré","Proxy entfernt","Proxy rimosso","Proxy removido"],["Buscando el stream real…","Looking for the real stream…","Recherche du vrai flux…","Suche nach dem echten Stream…","Ricerca dello stream reale…","A procurar o stream real…"],["Probando con el proxy…","Trying with the proxy…","Essai avec le proxy…","Versuch über den Proxy…","Prova con il proxy…","A tentar com o proxy…"],["Añadir mi conjunto (JSON o Parquet)","Add my set (JSON or Parquet)","Ajouter mon jeu (JSON ou Parquet)","Eigenen Datensatz hinzufügen (JSON oder Parquet)","Aggiungi il mio set (JSON o Parquet)","Adicionar o meu conjunto (JSON ou Parquet)"],["JSON o Parquet admitidos: lista de objetos (JSON) o tabla (Parquet, con compresión snappy, gzip, brotli, zstd o lz4) con nombre, stream, país, ciudad, web, playlist, géneros… (también el formato de Radio Browser o una exportación de esta app). Tus conjuntos se guardan en este navegador.","Supported JSON or Parquet: a list of objects (JSON) or a table (Parquet, with snappy, gzip, brotli, zstd or lz4 compression) with name, stream, country, city, web, playlist, genres… (also the Radio Browser format or an export from this app). Your sets are saved in this browser.","JSON ou Parquet acceptés : liste d'objets (JSON) ou table (Parquet, compression snappy, gzip, brotli, zstd ou lz4) avec nom, flux, pays, ville, web, playlist, genres… (aussi le format Radio Browser ou un export de cette app). Tes jeux sont enregistrés dans ce navigateur.","Unterstütztes JSON oder Parquet: Liste von Objekten (JSON) oder Tabelle (Parquet, mit snappy-, gzip-, brotli-, zstd- oder lz4-Kompression) mit Name, Stream, Land, Stadt, Web, Playlist, Genres… (auch das Radio-Browser-Format oder ein Export dieser App). Deine Datensätze werden in diesem Browser gespeichert.","JSON o Parquet supportati: elenco di oggetti (JSON) o tabella (Parquet, con compressione snappy, gzip, brotli, zstd o lz4) con nome, stream, paese, città, web, playlist, generi… (anche il formato Radio Browser o un'esportazione di questa app). I tuoi set sono salvati in questo browser.","JSON ou Parquet suportados: lista de objetos (JSON) ou tabela (Parquet, com compressão snappy, gzip, brotli, zstd ou lz4) com nome, stream, país, cidade, web, playlist, géneros… (também o formato do Radio Browser ou uma exportação desta app). Os teus conjuntos ficam guardados neste navegador."],["Aún no has añadido ningún conjunto. Usa «Añadir mi conjunto (JSON o Parquet)» para cargar un archivo .json o .parquet: se guardan aquí, en este navegador.","You haven't added any sets yet. Use “Add my set (JSON or Parquet)” to load a .json or .parquet file: they are saved here, in this browser.","Tu n'as encore ajouté aucun jeu. Utilise « Ajouter mon jeu (JSON ou Parquet) » pour charger un fichier .json ou .parquet : ils sont enregistrés ici, dans ce navigateur.","Du hast noch keinen Datensatz hinzugefügt. Nutze „Eigenen Datensatz hinzufügen (JSON oder Parquet)“, um eine .json- oder .parquet-Datei zu laden: Sie werden hier in diesem Browser gespeichert.","Non hai ancora aggiunto nessun set. Usa «Aggiungi il mio set (JSON o Parquet)» per caricare un file .json o .parquet: vengono salvati qui, in questo browser.","Ainda não adicionaste nenhum conjunto. Usa «Adicionar o meu conjunto (JSON ou Parquet)» para carregar um ficheiro .json ou .parquet: ficam guardados aqui, neste navegador."],["Conjunto propio (Parquet)","Own set (Parquet)","Jeu personnel (Parquet)","Eigener Datensatz (Parquet)","Set personale (Parquet)","Conjunto próprio (Parquet)"],["Elige Radio Browser online, una copia local en Parquet o una de tus listas de radio.","The .parquet files in the /data folder are detected automatically, or add your own JSON or Parquet.","Les .parquet du dossier /data sont détectés automatiquement, ou ajoute ton propre JSON ou Parquet.","Die .parquet-Dateien im Ordner /data werden automatisch erkannt, oder füge dein eigenes JSON oder Parquet hinzu.","I .parquet della cartella /data vengono rilevati automaticamente, oppure aggiungi il tuo JSON o Parquet.","Os .parquet da pasta /data são detetados automaticamente, ou adiciona o teu próprio JSON ou Parquet."],["Si una lista no carga por el bloqueo CORS del navegador, descárgala y cárgala como archivo, o configura un proxy CORS en Opciones (sin proxy configurado no se usa ninguno). Las señales http:// se intentan por https://.","If a list doesn't load because of the browser's CORS block, download it and load it as a file, or set up a CORS proxy in Options (without a configured proxy none is used). http:// signals are tried over https://.","Si une liste ne se charge pas à cause du blocage CORS du navigateur, télécharge-la et charge-la comme fichier, ou configure un proxy CORS dans Options (sans proxy configuré, aucun n'est utilisé). Les signaux http:// sont essayés en https://.","Lädt eine Liste wegen der CORS-Sperre des Browsers nicht, lade sie herunter und öffne sie als Datei, oder richte in den Optionen einen CORS-Proxy ein (ohne konfigurierten Proxy wird keiner verwendet). http://-Signale werden über https:// versucht.","Se una lista non si carica per il blocco CORS del browser, scaricala e caricala come file, oppure configura un proxy CORS nelle Opzioni (senza proxy configurato non se ne usa nessuno). I segnali http:// vengono provati via https://.","Se uma lista não carregar por causa do bloqueio CORS do navegador, descarrega-a e carrega-a como ficheiro, ou configura um proxy CORS nas Opções (sem proxy configurado não se usa nenhum). Os sinais http:// são tentados por https://."],["🗑️ Olvidar mis conjuntos JSON/Parquet guardados","🗑️ Forget my saved JSON/Parquet sets","🗑️ Oublier mes jeux JSON/Parquet enregistrés","🗑️ Meine gespeicherten JSON-/Parquet-Datensätze vergessen","🗑️ Dimentica i miei set JSON/Parquet salvati","🗑️ Esquecer os meus conjuntos JSON/Parquet guardados"]]);
  ROWS.push(...[["Enlace directo","Direct link","Lien direct","Direktlink","Link diretto","Ligação direta"],["← Catálogo","← Catalogue","← Catalogue","← Katalog","← Catalogo","← Catálogo"],["Anterior (P / RePág)","Previous (P / PgUp)","Précédent (P / Pg préc.)","Zurück (P / Bild↑)","Precedente (P / PagSu)","Anterior (P / PgUp)"],["Siguiente (N / AvPág)","Next (N / PgDn)","Suivant (N / Pg suiv.)","Weiter (N / Bild↓)","Successivo (N / PagGiù)","Seguinte (N / PgDn)"],["Si la pantalla sale negra, pulsa para probar otra variante del reproductor","If the screen stays black, press to try another player variant","Si l'écran reste noir, appuie pour essayer une autre variante du lecteur","Wenn der Bildschirm schwarz bleibt, drücke, um eine andere Player-Variante zu testen","Se lo schermo resta nero, premi per provare un'altra variante del lettore","Se o ecrã ficar preto, carrega para tentar outra variante do leitor"],["Otra variante","Another variant","Autre variante","Andere Variante","Altra variante","Outra variante"],["En esta lista","In this list","Dans cette liste","In dieser Liste","In questa lista","Nesta lista"],["Cargar parquet / CSV…","Load parquet / CSV…","Charger un parquet / CSV…","Parquet / CSV laden…","Carica parquet / CSV…","Carregar parquet / CSV…"],["Buscar de nuevo en /data","Search /data again","Rechercher à nouveau dans /data","Erneut in /data suchen","Cerca di nuovo in /data","Procurar de novo em /data"],["Buscar en /data","Search /data","Rechercher dans /data","In /data suchen","Cerca in /data","Procurar em /data"],["Conjuntos cargados","Loaded sets","Jeux chargés","Geladene Datensätze","Set caricati","Conjuntos carregados"],["Todo el catálogo","Whole catalogue","Tout le catalogue","Gesamter Katalog","Tutto il catalogo","Todo o catálogo"],["Favoritos","Favourites","Favoris","Favoriten","Preferiti","Favoritos"],["Búsqueda","Search","Recherche","Suche","Ricerca","Pesquisa"],,["Tipo","Type","Type","Typ","Tipo","Tipo"],["Tipo: todos","Type: all","Type : tous","Typ: alle","Tipo: tutti","Tipo: todos"],["Año","Year","Année","Jahr","Anno","Ano"],["Año: todos","Year: all","Année : toutes","Jahr: alle","Anno: tutti","Ano: todos"],["Calidad","Quality","Qualité","Qualität","Qualità","Qualidade"],["Calidad: todos","Quality: all","Qualité : toutes","Qualität: alle","Qualità: tutte","Qualidade: todas"],["Idioma","Language","Langue","Sprache","Lingua","Idioma"],["Idioma: todos","Language: all","Langue : toutes","Sprache: alle","Lingua: tutte","Idioma: todos"],["Autor","Author","Auteur","Autor","Autore","Autor"],["Autor: todos","Author: all","Auteur : tous","Autor: alle","Autore: tutti","Autor: todos"],["Orden","Sort by","Trier par","Sortierung","Ordina per","Ordenar por"],["Año ↓","Year ↓","Année ↓","Jahr ↓","Anno ↓","Ano ↓"],["Año ↑","Year ↑","Année ↑","Jahr ↑","Anno ↑","Ano ↑"],["Más vistos","Most viewed","Les plus vus","Meistgesehen","Più visti","Mais vistos"],["Duración ↓","Duration ↓","Durée ↓","Dauer ↓","Durata ↓","Duração ↓"],["Subtitulado","Subtitled","Sous-titré","Untertitelt","Sottotitolato","Legendado"],["Latino","Latin American","Espagnol latino","Lateinamerikanisch","Spagnolo latino","Espanhol latino"],["Español","Spanish","Espagnol","Spanisch","Spagnolo","Espanhol"],["Inglés","English","Anglais","Englisch","Inglese","Inglês"],["Subido","Uploaded","Mis en ligne","Hochgeladen","Caricato","Carregado"],["Duración","Duration","Durée","Dauer","Durata","Duração"],["Vistas","Views","Vues","Aufrufe","Visualizzazioni","Visualizações"],["Likes","Likes","J'aime","Likes","Mi piace","Gostos"],["Comentarios","Comments","Commentaires","Kommentare","Commenti","Comentários"],["Compartidos","Shares","Partages","Geteilt","Condivisioni","Partilhas"],["Calidades","Qualities","Qualités","Qualitäten","Qualità disponibili","Qualidades"],["Estado","Status","Statut","Status","Stato","Estado"],["carpeta /data","/data folder","dossier /data","Ordner /data","cartella /data","pasta /data"],["archivo propio","own file","fichier personnel","eigene Datei","file personale","ficheiro próprio"],["Aún no hay conjuntos cargados.","No sets loaded yet.","Aucun jeu chargé pour le moment.","Noch keine Datensätze geladen.","Nessun set caricato per ora.","Ainda não há conjuntos carregados."],["Buscando datos…","Looking for data…","Recherche de données…","Daten werden gesucht…","Ricerca dei dati…","A procurar dados…"],["el navegador no reproduce HLS","this browser can't play HLS","le navigateur ne lit pas le HLS","der Browser spielt kein HLS ab","il browser non riproduce HLS","o navegador não reproduz HLS"]]);
  
  PATS.push(...[["^Descargando (.+)…$","Downloading $1…","Téléchargement de $1…","$1 wird heruntergeladen…","Download di $1…","A transferir $1…"],["^Leyendo (.+)…$","Reading $1…","Lecture de $1…","$1 wird gelesen…","Lettura di $1…","A ler $1…"],["^Procesando (.+)… ([\\d.,\\s\\u00a0\\u202f]+) / ([\\d.,\\s\\u00a0\\u202f]+)$","Processing $1… $2 / $3","Traitement de $1… $2 / $3","$1 wird verarbeitet… $2 / $3","Elaborazione di $1… $2 / $3","A processar $1… $2 / $3"],["^Probando variante (\\d+) de (\\d+) del reproductor$","Trying player variant $1 of $2","Essai de la variante $1 sur $2 du lecteur","Player-Variante $1 von $2 wird getestet","Provo la variante $1 di $2 del lettore","A testar a variante $1 de $2 do leitor"],["^Directo no disponible: (.+)$","Direct link unavailable: $1","Lien direct indisponible : $1","Direktlink nicht verfügbar: $1","Link diretto non disponibile: $1","Ligação direta indisponível: $1"]]);
  ROWS.push(...[
  ["Inicio", "Home", "Accueil", "Start", "Home", "Início"],
  ["El volumen bajará gradualmente hasta detener el podcast.", "The volume will gradually decrease until the podcast stops.", "Le volume baissera progressivement jusqu’à l’arrêt du podcast.", "Die Lautstärke wird schrittweise verringert, bis der Podcast stoppt.", "Il volume diminuirà gradualmente fino a fermare il podcast.", "O volume vai baixar gradualmente até o podcast parar."],
  ["Desliza para cambiar de podcast", "Swipe to switch podcast", "Glisse pour changer de podcast", "Wischen, um den Podcast zu wechseln", "Scorri per cambiare podcast", "Desliza para mudar de podcast"],
]);
PATS.push(...[
  ["^El volumen bajará gradualmente y se pausará en (.+)\\.$", "The volume will gradually decrease and pause in $1.", "Le volume baissera progressivement et la lecture s’arrêtera dans $1.", "Die Lautstärke wird schrittweise verringert und pausiert in $1.", "Il volume diminuirà gradualmente e si fermerà tra $1.", "O volume vai baixar gradualmente e pausar em $1."],
]);
/* Mapa de radios */
  ROWS.push(...[
    ["Mapa de radios", "Radio map", "Carte des radios", "Radiokarte", "Mappa delle radio", "Mapa de rádios"],
    ["Las emisoras se añaden por lotes. Abre un marcador para escuchar su señal.", "Stations are added in batches. Open a marker to listen to its stream.", "Les radios sont ajoutées par lots. Ouvre un marqueur pour écouter son flux.", "Sender werden stapelweise hinzugefügt. Öffne eine Markierung, um den Stream zu hören.", "Le emittenti vengono aggiunte in gruppi. Apri un segnaposto per ascoltarne il flusso.", "As rádios são adicionadas em lotes. Abre um marcador para ouvir o seu sinal."],
    ["Ver todas", "Show all", "Tout afficher", "Alle anzeigen", "Mostra tutte", "Ver todas"],
    ["Mi zona", "My area", "Ma zone", "Meine Region", "La mia zona", "A minha zona"],
    ["Ir a mi zona", "Go to my area", "Aller dans ma zone", "Zu meiner Region", "Vai alla mia zona", "Ir para a minha zona"],
    ["Cargar de nuevo", "Reload", "Recharger", "Neu laden", "Ricarica", "Carregar de novo"],
    ["Preparando mapa…", "Preparing map…", "Préparation de la carte…", "Karte wird vorbereitet…", "Preparazione della mappa…", "A preparar o mapa…"],
    ["Este mapa empieza vacío con cada conjunto nuevo.", "This map starts empty with each new set.", "Cette carte repart vide avec chaque nouveau jeu.", "Diese Karte beginnt bei jedem neuen Datensatz leer.", "Questa mappa riparte vuota con ogni nuovo set.", "Este mapa começa vazio com cada novo conjunto."],
    ["Emisoras añadidas al mapa", "Stations added to the map", "Radios ajoutées à la carte", "Zur Karte hinzugefügte Sender", "Emittenti aggiunte alla mappa", "Rádios adicionadas ao mapa"],
    ["Mapa interactivo de emisoras", "Interactive station map", "Carte interactive des radios", "Interaktive Senderkarte", "Mappa interattiva delle emittenti", "Mapa interativo de rádios"],
    ["Mapa: © colaboradores de OpenStreetMap · © CARTO. Las posiciones corresponden a las coordenadas facilitadas por la fuente y pueden ser aproximadas.", "Map: © OpenStreetMap contributors · © CARTO. Positions come from source coordinates and may be approximate.", "Carte : © contributeurs OpenStreetMap · © CARTO. Les positions proviennent des coordonnées de la source et peuvent être approximatives.", "Karte: © OpenStreetMap-Mitwirkende · © CARTO. Positionen stammen aus den Quellkoordinaten und können ungefähr sein.", "Mappa: © collaboratori OpenStreetMap · © CARTO. Le posizioni derivano dalle coordinate della fonte e possono essere approssimative.", "Mapa: © colaboradores do OpenStreetMap · © CARTO. As posições derivam das coordenadas da fonte e podem ser aproximadas."],
    ["Sin emisoras cargadas", "No stations loaded", "Aucune radio chargée", "Keine Sender geladen", "Nessuna emittente caricata", "Sem rádios carregadas"],
    ["Cargando el visor del mapa…", "Loading the map viewer…", "Chargement du lecteur de carte…", "Kartenansicht wird geladen…", "Caricamento del visualizzatore della mappa…", "A carregar o visualizador do mapa…"],
    ["Ninguna emisora de este conjunto tiene coordenadas ni un país reconocido.", "No station in this set has coordinates or a recognized country.", "Aucune radio de ce jeu n’a de coordonnées ni de pays reconnu.", "Kein Sender in diesem Datensatz hat Koordinaten oder ein erkanntes Land.", "Nessuna emittente di questo set ha coordinate o un paese riconosciuto.", "Nenhuma rádio deste conjunto tem coordenadas ou um país reconhecido."],
    ["Carga un conjunto para situar sus emisoras.", "Load a set to place its stations.", "Charge un jeu pour situer ses radios.", "Lade einen Datensatz, um seine Sender zu platzieren.", "Carica un set per posizionare le sue emittenti.", "Carrega um conjunto para localizar as suas rádios."],
    ["No hay coordenadas que mostrar en este conjunto.", "There are no coordinates to show in this set.", "Il n’y a aucune coordonnée à afficher dans ce jeu.", "In diesem Datensatz gibt es keine Koordinaten anzuzeigen.", "Non ci sono coordinate da mostrare in questo set.", "Não há coordenadas para mostrar neste conjunto."],
    ["No se pudo cargar el mapa. Comprueba la conexión y pulsa «Cargar de nuevo».", "The map could not be loaded. Check your connection and press “Reload”.", "Impossible de charger la carte. Vérifie la connexion et appuie sur « Recharger ».", "Die Karte konnte nicht geladen werden. Prüfe die Verbindung und tippe auf „Neu laden“.", "Impossibile caricare la mappa. Controlla la connessione e premi «Ricarica».", "Não foi possível carregar o mapa. Verifica a ligação e carrega em «Carregar de novo»."],
    ["Mapa reiniciado: esperando un conjunto de radios.", "Map reset: waiting for a radio set.", "Carte réinitialisée : en attente d’un jeu de radios.", "Karte zurückgesetzt: Warten auf einen Radiodatensatz.", "Mappa reimpostata: in attesa di un set di radio.", "Mapa reiniciado: à espera de um conjunto de rádios."],
    ["Abre el mapa para iniciar una carga nueva.", "Open the map to start a new load.", "Ouvre la carte pour lancer un nouveau chargement.", "Öffne die Karte, um einen neuen Ladevorgang zu starten.", "Apri la mappa per avviare un nuovo caricamento.", "Abre o mapa para iniciar um novo carregamento."],
    ["Ubicación facilitada por la fuente", "Location provided by the source", "Emplacement fourni par la source", "Von der Quelle bereitgestellter Standort", "Posizione fornita dalla fonte", "Localização fornecida pela fonte"],
    ["Posición aproximada de la ciudad", "Approximate city position", "Position approximative de la ville", "Ungefähre Position der Stadt", "Posizione approssimativa della città", "Posição aproximada da cidade"],
    ["Posición aproximada del país; no es la ubicación real de la emisora.", "Approximate country position; this is not the station’s actual location.", "Position approximative du pays ; ce n’est pas l’emplacement réel de la radio.", "Ungefähre Position des Landes; dies ist nicht der tatsächliche Standort des Senders.", "Posizione approssimativa del paese; non è la posizione reale dell’emittente.", "Posição aproximada do país; não é a localização real da rádio."],
    ["Tu ubicación", "Your location", "Votre position", "Ihr Standort", "La tua posizione", "A sua localização"],
    ["Abrir página", "Open website", "Ouvrir le site", "Webseite öffnen", "Apri il sito", "Abrir página"],
    ["Sin stream directo", "No direct stream", "Pas de flux direct", "Kein direkter Stream", "Nessun flusso diretto", "Sem stream direto"],
    ["Emisora", "Station", "Radio", "Sender", "Emittente", "Rádio"],
    ["Acercar", "Zoom in", "Zoomer", "Vergrößern", "Ingrandisci", "Aproximar"],
    ["Alejar", "Zoom out", "Dézoomer", "Verkleinern", "Riduci", "Afastar"]
  ]);
  UNITS.push(...[["emisoras","stations","radios","Sender","emittenti","rádios"]]);
  PATS.push(...[
    ["^Añadiendo (\\d+) de (\\d+) emisoras con coordenadas…$", "Adding $1 of $2 stations with coordinates…", "Ajout de $1 radios sur $2 avec coordonnées…", "$1 von $2 Sendern mit Koordinaten werden hinzugefügt…", "Aggiunta di $1 di $2 emittenti con coordinate…", "A adicionar $1 de $2 rádios com coordenadas…"],
    ["^Mapa completo: 1 emisora añadida\\.$", "Map complete: 1 station added.", "Carte complète : 1 radio ajoutée.", "Karte vollständig: 1 Sender hinzugefügt.", "Mappa completata: 1 emittente aggiunta.", "Mapa completo: 1 rádio adicionada."],
    ["^Mapa completo: (\\d+) emisoras añadidas\\.$", "Map complete: $1 stations added.", "Carte complète : $1 radios ajoutées.", "Karte vollständig: $1 Sender hinzugefügt.", "Mappa completata: $1 emittenti aggiunte.", "Mapa completo: $1 rádios adicionadas."],
    ["^1 emisora lista para añadir progresivamente\\.$", "1 station ready to be added progressively.", "1 radio prête à être ajoutée progressivement.", "1 Sender kann schrittweise hinzugefügt werden.", "1 emittente pronta per essere aggiunta progressivamente.", "1 rádio pronta para ser adicionada progressivamente."],
    ["^(\\d+) emisoras listas para añadir progresivamente\\.$", "$1 stations ready to be added progressively.", "$1 radios prêtes à être ajoutées progressivement.", "$1 Sender können schrittweise hinzugefügt werden.", "$1 emittenti pronte per essere aggiunte progressivamente.", "$1 rádios prontas para serem adicionadas progressivamente."],
    ["^1 emisora no incluye coordenadas ni un país reconocido\\. Sigue disponible en la lista, pero no se le asigna una posición inventada\\.$", "1 station has neither coordinates nor a recognized country. It remains available in the list, but no invented position is assigned to it.", "1 radio n’a ni coordonnées ni pays reconnu. Elle reste disponible dans la liste, mais aucune position inventée ne lui est attribuée.", "1 Sender hat weder Koordinaten noch ein erkanntes Land. Er bleibt in der Liste verfügbar, erhält aber keine erfundene Position.", "1 emittente non ha coordinate né un paese riconosciuto. Resta disponibile nell’elenco, ma non le viene assegnata una posizione inventata.", "1 rádio não tem coordenadas nem um país reconhecido. Continua disponível na lista, mas não lhe é atribuída uma posição inventada."],
    ["^([\\d.,\\s\\u00a0\\u202f]+) emisoras no incluyen coordenadas ni un país reconocido\\. Siguen disponibles en la lista, pero no se les asigna una posición inventada\\.$", "$1 stations have neither coordinates nor a recognized country. They remain available in the list, but no invented position is assigned to them.", "$1 radios n’ont ni coordonnées ni pays reconnu. Elles restent disponibles dans la liste, mais aucune position inventée ne leur est attribuée.", "$1 Sender haben weder Koordinaten noch ein erkanntes Land. Sie bleiben in der Liste verfügbar, erhalten aber keine erfundene Position.", "$1 emittenti non hanno coordinate né un paese riconosciuto. Restano disponibili nell’elenco, ma non viene loro assegnata una posizione inventata.", "$1 rádios não têm coordenadas nem um país reconhecido. Continuam disponíveis na lista, mas não lhes é atribuída uma posição inventada."]
  ]);
  /* Primer uso: idioma y presentación. */
  ROWS.push(...[
    ["Elige tu idioma", "Choose your language", "Choisis ta langue", "Wähle deine Sprache", "Scegli la tua lingua", "Escolhe o teu idioma"],
    ["Podrás cambiarlo después en Ajustes.", "You can change it later in Settings.", "Tu pourras la modifier plus tard dans Réglages.", "Du kannst sie später in den Einstellungen ändern.", "Potrai cambiarla in seguito nelle Impostazioni.", "Podes alterá-lo mais tarde nas Definições."],
    ["Continuar", "Continue", "Continuer", "Weiter", "Continua", "Continuar"],
    ["Omitir", "Skip", "Passer", "Überspringen", "Salta", "Ignorar"],
    ["Empezar", "Get started", "Commencer", "Loslegen", "Inizia", "Começar"],
    ["Progreso de la presentación", "Presentation progress", "Progression de la présentation", "Präsentationsfortschritt", "Avanzamento della presentazione", "Progresso da apresentação"],
    ["Presentación inicial", "Getting started presentation", "Présentation de démarrage", "Einführungspräsentation", "Presentazione iniziale", "Apresentação inicial"],
    ["Explora el mapa", "Explore the map", "Explore la carte", "Entdecke die Karte", "Esplora la mappa", "Explora o mapa"],
    ,
    ,
    ,
    ["Más de 30.000 radios", "Over 30,000 radio stations", "Plus de 30 000 radios", "Über 30.000 Radiosender", "Oltre 30.000 radio", "Mais de 30 000 estações de rádio"],
    ["Escucha Radio Browser online o abre tus copias y listas sin conexión.", "Listen to Radio Browser online or open your offline copies and playlists.", "Écoute Radio Browser en ligne ou ouvre tes copies et listes hors ligne.", "Höre Radio Browser online oder öffne deine Kopien und Listen offline.", "Ascolta Radio Browser online o apri le tue copie e liste offline.", "Ouve o Radio Browser online ou abre as tuas cópias e listas offline."],
    ["Todo lo que te gusta", "Everything you like", "Tout ce que tu aimes", "Alles, was dir gefällt", "Tutto ciò che ti piace", "Tudo o que gostas"],
    ["Guarda favoritos, recupera el historial y lleva tus datos a otro dispositivo.", "Save favourites, recover your history and take your data to another device.", "Enregistre des favoris, retrouve ton historique et emporte tes données sur un autre appareil.", "Speichere Favoriten, rufe den Verlauf wieder auf und nimm deine Daten auf ein anderes Gerät mit.", "Salva i preferiti, recupera la cronologia e porta i tuoi dati su un altro dispositivo.", "Guarda favoritos, recupera o histórico e leva os teus dados para outro dispositivo."],
    ["Busca sin perderte", "Search without getting lost", "Recherche sans te perdre", "Suchen, ohne dich zu verlieren", "Cerca senza perderti", "Pesquisa sem te perderes"],
    ["Combina palabra clave, país, ciudad, género y disponibilidad de señal.", "Combine keyword, country, city, genre and stream availability.", "Combine mot-clé, pays, ville, genre et disponibilité du flux.", "Kombiniere Stichwort, Land, Stadt, Genre und Stream-Verfügbarkeit.", "Combina parola chiave, paese, città, genere e disponibilità del flusso.", "Combina palavra-chave, país, cidade, género e disponibilidade do sinal."]
  ]);
  PATS.push(...[["^Paso (\\d+) de (\\d+)$", "Step $1 of $2", "Étape $1 sur $2", "Schritt $1 von $2", "Passaggio $1 di $2", "Passo $1 de $2"]]);
  /* Selección inicial de Radio y origen del catálogo. */
  ROWS.push(...[
    ,
    ,
    ,
    ["Elige entre la copia online y las copias offline guardadas.", "Choose between the online copy and your saved offline copies.", "Choisis entre la copie en ligne et les copies hors ligne enregistrées.", "Wähle zwischen der Online-Kopie und deinen gespeicherten Offline-Kopien.", "Scegli tra la copia online e le copie offline salvate.", "Escolhe entre a cópia online e as cópias offline guardadas."],
    ,
    ,
    ,
    ["Elegir copia de Radio Browser", "Choose Radio Browser copy", "Choisir une copie de Radio Browser", "Radio-Browser-Kopie auswählen", "Scegli una copia di Radio Browser", "Escolher cópia do Radio Browser"],
    ,
    ["Copia offline de Radio Browser", "Radio Browser offline copy", "Copie hors ligne de Radio Browser", "Radio-Browser-Offline-Kopie", "Copia offline di Radio Browser", "Cópia offline do Radio Browser"],
    ["Elige una copia o una lista guardada en este navegador.", "Choose a copy or playlist saved in this browser.", "Choisis une copie ou une liste enregistrée dans ce navigateur.", "Wähle eine Kopie oder Liste, die in diesem Browser gespeichert ist.", "Scegli una copia o una lista salvata in questo browser.", "Escolhe uma cópia ou lista guardada neste navegador."],
    ["¿Qué copia de Radio Browser quieres cargar?", "Which Radio Browser copy do you want to load?", "Quelle copie de Radio Browser veux-tu charger ?", "Welche Radio-Browser-Kopie möchtest du laden?", "Quale copia di Radio Browser vuoi caricare?", "Que cópia do Radio Browser queres carregar?"],
    ["Después podrás elegir países y colecciones como siempre.", "You can then choose countries and collections as usual.", "Tu pourras ensuite choisir des pays et des collections comme d'habitude.", "Danach kannst du wie gewohnt Länder und Sammlungen auswählen.", "Potrai poi scegliere paesi e collezioni come al solito.", "Depois poderás escolher países e coleções como habitualmente."],
    ["Copia online", "Online copy", "Copie en ligne", "Online-Kopie", "Copia online", "Cópia online"],
    ["Descarga el catálogo actualizado y guárdalo en caché.", "Download the up-to-date catalogue and save it in the cache.", "Télécharge le catalogue à jour et enregistre-le dans le cache.", "Lade den aktuellen Katalog herunter und speichere ihn im Cache.", "Scarica il catalogo aggiornato e salvalo nella cache.", "Transfere o catálogo atualizado e guarda-o em cache."],
    ["Usa una copia Parquet disponible sin descargar Radio Browser.", "Use an available Parquet copy without downloading Radio Browser.", "Utilise une copie Parquet disponible sans télécharger Radio Browser.", "Verwende eine verfügbare Parquet-Kopie, ohne Radio Browser herunterzuladen.", "Usa una copia Parquet disponibile senza scaricare Radio Browser.", "Usa uma cópia Parquet disponível sem transferir o Radio Browser."]
  ]);
  /* Política de privacidad y uso de datos */
  ROWS.push(...[
    ["Privacidad y uso de datos", "Privacy and data usage", "Confidentialité et utilisation des données", "Datenschutz und Datennutzung", "Privacy e utilizzo dei dati", "Privacidade e uso de dados"],
    ["Tu experiencia, bajo tu control", "Your experience, under your control", "Ton expérience, sous ton contrôle", "Dein Erlebnis, unter deiner Kontrolle", "La tua esperienza, sotto il tuo controllo", "A tua experiência, sob o teu controlo"],
    ,
    ["Datos que se guardan en este dispositivo", "Data stored on this device", "Données enregistrées sur cet appareil", "Auf diesem Gerät gespeicherte Daten", "Dati salvati su questo dispositivo", "Dados guardados neste dispositivo"],
    ,
    ["Ubicación y Emisoras Locales", "Location and Local Stations", "Position et Radios locales", "Standort und lokale Sender", "Posizione ed Emittenti locali", "Localização e Estações Locais"],
    ["Si pulsas «Usar mi GPS», el navegador te pedirá permiso para conocer tu ubicación. Las coordenadas se utilizan temporalmente para calcular distancias y ordenar las Emisoras Locales. No se envían a servidores externos propios ni se comparten con terceros para publicidad o seguimiento. La última posición puede quedar guardada únicamente en este dispositivo para no volver a pedírtela; puedes revocar el permiso y borrar los datos locales cuando quieras.", "If you press \"Use my GPS\", the browser will ask for permission to know your location. Coordinates are used temporarily to calculate distances and sort Local Stations. They are not sent to our external servers or shared with third parties for advertising or tracking. The last position may be saved only on this device so you're not asked again; you can revoke the permission and delete local data whenever you want.", "Si tu appuies sur « Utiliser mon GPS », le navigateur te demandera la permission de connaître ta position. Les coordonnées sont utilisées temporairement pour calculer les distances et trier les Radios locales. Elles ne sont pas envoyées à nos serveurs externes ni partagées avec des tiers pour la publicité ou le suivi. La dernière position peut être conservée uniquement sur cet appareil pour ne pas te la redemander ; tu peux révoquer la permission et supprimer les données locales quand tu veux.", "Wenn du auf \"Mein GPS nutzen\" drückst, fragt der Browser nach Erlaubnis für deinen Standort. Koordinaten werden nur vorübergehend genutzt, um Entfernungen zu berechnen und lokale Sender zu sortieren. Sie werden nicht an unsere Server geschickt oder an Dritte für Werbung oder Tracking weitergegeben. Die letzte Position kann nur auf diesem Gerät gespeichert werden, damit du nicht erneut gefragt wirst; du kannst die Erlaubnis widerrufen und lokale Daten jederzeit löschen.", "Se premi \"Usa il mio GPS\", il browser ti chiederà il permesso per conoscere la tua posizione. Le coordinate vengono usate temporaneamente per calcolare le distanze e ordinare le Emittenti locali. Non vengono inviate a server esterni propri né condivise con terzi per pubblicità o tracciamento. L'ultima posizione può restare salvata solo su questo dispositivo per non richiederla più; puoi revocare il permesso e cancellare i dati locali quando vuoi.", "Se carregares em \"Usar o meu GPS\", o navegador pedirá permissão para saber a tua localização. As coordenadas são usadas temporariamente para calcular distâncias e ordenar as Estações Locais. Não são enviadas para servidores externos próprios nem partilhadas com terceiros para publicidade ou rastreio. A última posição pode ficar guardada apenas neste dispositivo para não voltar a ser pedida; podes revogar a permissão e apagar os dados locais quando quiseres."],
    ["Conexiones necesarias para reproducir", "Connections needed to play", "Connexions nécessaires pour la lecture", "Für die Wiedergabe notwendige Verbindungen", "Connessioni necessarie per riprodurre", "Conexões necessárias para reproduzir"],
    ,
    ["Canciones, búsquedas y contenido externo", "Songs, searches and external content", "Titres, recherches et contenu externe", "Songs, Suchen und externe Inhalte", "Brani, ricerche e contenuti esterni", "Músicas, pesquisas e conteúdo externo"],
    ["Para identificar una canción o mostrar su carátula se puede consultar el servicio de metadatos indicado en el reproductor. Los enlaces de letras, Spotify, YouTube Music y webs de emisoras abren servicios independientes, sujetos a sus propias políticas.", "To identify a song or show its cover, the metadata service shown in the player may be queried. Links to lyrics, Spotify, YouTube Music and station websites open independent services, subject to their own policies.", "Pour identifier un titre ou afficher sa pochette, le service de métadonnées indiqué dans le lecteur peut être interrogé. Les liens vers les paroles, Spotify, YouTube Music et les sites des radios ouvrent des services indépendants, soumis à leurs propres politiques.", "Um einen Song zu identifizieren oder sein Cover anzuzeigen, kann der im Player angezeigte Metadaten-Dienst abgefragt werden. Links zu Songtexten, Spotify, YouTube Music und Sender-Websites öffnen unabhängige Dienste, die deren eigenen Richtlinien unterliegen.", "Per identificare un brano o mostrare la sua copertina, si può interrogare il servizio di metadati indicato nel player. I link a testi, Spotify, YouTube Music e siti di emittenti aprono servizi indipendenti, soggetti alle loro politiche.", "Para identificar uma música ou mostrar a sua capa, pode consultar-se o serviço de metadados indicado no leitor. Os links de letras, Spotify, YouTube Music e sites de estações abrem serviços independentes, sujeitos às suas próprias políticas."],
    ["Grabaciones y programación", "Recordings and scheduling", "Enregistrements et programmation", "Aufnahmen und Planung", "Registrazioni e programmazione", "Gravações e programação"],
    ["Las grabaciones solo comienzan cuando las inicias tú. Se guardan en este dispositivo y no se suben a ningún servidor. La reproducción programada funciona mientras la web o la aplicación permanezca abierta; el navegador puede exigir una pulsación para activar el sonido.", "Recordings only start when you initiate them. They are saved on this device and not uploaded to any server. Scheduled playback works while the web page or app remains open; the browser may require a tap to activate sound.", "Les enregistrements ne démarrent que quand tu les lances. Ils sont sauvegardés sur cet appareil et ne sont envoyés sur aucun serveur. La lecture programmée fonctionne tant que la page web ou l'application reste ouverte ; le navigateur peut exiger une interaction pour activer le son.", "Aufnahmen starten nur, wenn du sie startest. Sie werden auf diesem Gerät gespeichert und auf keinen Server hochgeladen. Geplante Wiedergabe funktioniert, solange die Webseite oder App offen bleibt; der Browser kann eine Interaktion verlangen, um Ton zu aktivieren.", "Le registrazioni iniziano solo quando le avvii tu. Si salvano su questo dispositivo e non vengono caricate su alcun server. La riproduzione programmata funziona finché la pagina web o l'app rimangono aperte; il browser può richiedere un tocco per attivare l'audio.", "As gravações só começam quando as inicias. Ficam guardadas neste dispositivo e não são enviadas para nenhum servidor. A reprodução programada funciona enquanto a página web ou a app permanecer aberta; o navegador pode exigir um toque para ativar o som."],
    ["Cookies, caché y eliminación", "Cookies, cache and deletion", "Cookies, cache et suppression", "Cookies, Cache und Löschung", "Cookie, cache ed eliminazione", "Cookies, cache e eliminação"],
    ["La aplicación utiliza localStorage e IndexedDB para recordar tus preferencias y permitir el uso offline. No instala cookies publicitarias ni perfiles de seguimiento. Al borrar los datos de navegación se elimina también la confirmación de este aviso y se repetirá la presentación inicial.", "The app uses localStorage and IndexedDB to remember your preferences and allow offline use. It does not install advertising cookies or tracking profiles. Clearing browsing data also removes this notice's confirmation and the initial presentation will repeat.", "L'application utilise localStorage et IndexedDB pour mémoriser tes préférences et permettre l'utilisation hors ligne. Elle n'installe pas de cookies publicitaires ni de profils de suivi. En effaçant les données de navigation, la confirmation de cet avis est aussi supprimée et la présentation initiale se répétera.", "Die App nutzt localStorage und IndexedDB, um deine Einstellungen zu merken und die Offline-Nutzung zu ermöglichen. Sie installiert keine Werbe-Cookies oder Tracking-Profile. Beim Löschen der Browserdaten wird auch die Bestätigung dieses Hinweises entfernt und die Ersteinrichtung wiederholt sich.", "L'app usa localStorage e IndexedDB per ricordare le tue preferenze e permettere l'uso offline. Non installa cookie pubblicitari né profili di tracciamento. Cancellando i dati di navigazione si elimina anche la conferma di questo avviso e la presentazione iniziale si ripeterà.", "A app usa localStorage e IndexedDB para recordar as tuas preferências e permitir o uso offline. Não instala cookies de publicidade nem perfis de rastreio. Ao apagar os dados de navegação, remove-se também a confirmação deste aviso e a apresentação inicial repete-se."],
    ["Al aceptar, confirmas que has leído esta política y comprendes estas condiciones de uso.", "By accepting, you confirm you have read this policy and understand these terms of use.", "En acceptant, tu confirmes avoir lu cette politique et compris ces conditions d'utilisation.", "Durch Akzeptieren bestätigst du, dass du diese Richtlinie gelesen und diese Nutzungsbedingungen verstanden hast.", "Accettando, confermi di aver letto questa policy e di comprendere queste condizioni d'uso.", "Ao aceitar, confirmas que leste esta política e compreendes estas condições de uso."],
    ["Desplázate hasta el final para poder aceptar.", "Scroll to the end to be able to accept.", "Fais défiler jusqu'à la fin pour pouvoir accepter.", "Scrolle bis zum Ende, um akzeptieren zu können.", "Scorri fino in fondo per poter accettare.", "Desloca até ao fim para poderes aceitar."],
    ["Marca la casilla para confirmar la lectura.", "Tick the box to confirm you have read it.", "Coche la case pour confirmer la lecture.", "Aktiviere das Kontrollkästchen, um das Lesen zu bestätigen.", "Seleziona la casella per confermare la lettura.", "Marca a caixa para confirmar a leitura."],
    ["He leído la Política de Privacidad y Uso de Datos", "I have read the Privacy and Data Usage Policy", "J'ai lu la Politique de confidentialité et d'utilisation des données", "Ich habe die Datenschutz- und Datennutzungsrichtlinie gelesen", "Ho letto la Politica sulla privacy e l'utilizzo dei dati", "Li a Política de Privacidade e Uso de Dados"],
    ["NO SE HA ACEPTADO LA POLÍTICA DE PRIVACIDAD", "PRIVACY POLICY NOT ACCEPTED", "LA POLITIQUE DE CONFIDENTIALITÉ N'A PAS ÉTÉ ACCEPTÉE", "DIE DATENSCHUTZRICHTLINIE WURDE NICHT AKZEPTIERT", "LA POLITICA SULLA PRIVACY NON È STATA ACCETTATA", "A POLÍTICA DE PRIVACIDADE NÃO FOI ACEITE"],
    ["Aceptar y continuar", "Accept and continue", "Accepter et continuer", "Akzeptieren und fortfahren", "Accetta e continua", "Aceitar e continuar"]
  ]);
  /* Proxy CORS local - textos adicionales */
  ROWS.push(...[
    ["Configúralo antes de elegir un conjunto. Se comparte con Opciones y se guarda en este navegador.", "Configure it before choosing a set. It's shared with Options and saved in this browser.", "Configure-le avant de choisir un jeu. Il est partagé avec Options et enregistré dans ce navigateur.", "Konfiguriere es, bevor du einen Datensatz wählst. Es wird mit Optionen geteilt und in diesem Browser gespeichert.", "Configuralo prima di scegliere un set. È condiviso con Opzioni e salvato in questo browser.", "Configura-o antes de escolher um conjunto. É partilhado com Opções e guardado neste navegador."],
    ["Dirección del proxy", "Proxy address", "Adresse du proxy", "Proxy-Adresse", "Indirizzo del proxy", "Endereço do proxy"],
    ["Solo si falla la conexión directa", "Only if direct connection fails", "Seulement si la connexion directe échoue", "Nur wenn direkte Verbindung fehlschlägt", "Solo se la connessione diretta fallisce", "Só se a ligação direta falhar"],
    ["Listas, metadatos y APIs", "Lists, metadata and APIs", "Listes, métadonnées et APIs", "Listen, Metadaten und APIs", "Liste, metadati e API", "Listas, metadados e APIs"],
    ["También para el audio", "Also for audio", "Aussi pour l'audio", "Auch für Audio", "Anche per l'audio", "Também para o áudio"],
    ["Usa la dirección que muestra server.py: localhost en este equipo o su IP local en móvil/iPad. Admite ?url=, una ruta con {url} o una URL base. Sin proxy, las peticiones se hacen directamente.", "Use the address shown by server.py: localhost on this computer or its local IP on mobile/iPad. Accepts ?url=, a path with {url} or a base URL. Without proxy, requests are made directly.", "Utilise l'adresse affichée par server.py : localhost sur cet ordinateur ou son IP locale sur mobile/iPad. Accepte ?url=, un chemin avec {url} ou une URL de base. Sans proxy, les requêtes sont directes.", "Verwende die von server.py angezeigte Adresse: localhost auf diesem Computer oder seine lokale IP auf Mobilgerät/iPad. Akzeptiert ?url=, einen Pfad mit {url} oder eine Basis-URL. Ohne Proxy erfolgen die Anfragen direkt.", "Usa l'indirizzo mostrato da server.py: localhost su questo computer o il suo IP locale su mobile/iPad. Accetta ?url=, un percorso con {url} o un URL base. Senza proxy, le richieste sono dirette.", "Usa o endereço mostrado pelo server.py: localhost neste computador ou o seu IP local em telemóvel/iPad. Admite ?url=, um caminho com {url} ou um URL base. Sem proxy, os pedidos são diretos."],
    
  ]);
  /* Navegación lateral y workspace */
  ROWS.push(...[
    ["EMISORAS", "STATIONS", "RADIOS", "SENDER", "RADIO", "RÁDIOS"],
    ["Top 100 por país", "Top 100 by country", "Top 100 par pays", "Top 100 nach Land", "Top 100 per paese", "Top 100 por país"],
    ["Países", "Countries", "Pays", "Länder", "Paesi", "Países"],
    ["Regiones", "Regions", "Régions", "Regionen", "Regioni", "Regiões"],
    ["Todas", "All", "Toutes", "Alle", "Tutte", "Todas"],
    ["Favoritas", "Favourites", "Favoris", "Favoriten", "Preferite", "Favoritas"],
    ["Mapa de radios", "Radio map", "Carte des radios", "Radiokarte", "Mappa delle radio", "Mapa de rádios"],
    ["Ahora en antena", "On air now", "À l'antenne", "Jetzt auf Sendung", "Ora in onda", "Agora no ar"],
    ["Generalistas", "Generalist", "Généralistes", "Generalisten", "Generaliste", "Generalistas"],
    ["Musicales", "Music", "Musicales", "Musik", "Musicali", "Musicais"],
    ["Regionales", "Regional", "Régionales", "Regionale", "Regionali", "Regionais"],
    ["MÁS", "MORE", "PLUS", "MEHR", "PIÙ", "MAIS"],
    ["Historial", "History", "Historique", "Verlauf", "Cronologia", "Histórico"],
    ,
    ["Pasar a otro dispositivo (QR)", "Pass to another device (QR)", "Passer à un autre appareil (QR)", "Auf anderes Gerät übertragen (QR)", "Passare a un altro dispositivo (QR)", "Passar para outro dispositivo (QR)"],
    ["Añadir emisora", "Add station", "Ajouter une radio", "Sender hinzufügen", "Aggiungi emittente", "Adicionar estação"],
    ["Cambiar de conjunto", "Change set", "Changer de jeu", "Datensatz wechseln", "Cambia set", "Mudar de conjunto"],
    ["Cerrar conjunto", "Close set", "Fermer le jeu", "Datensatz schließen", "Chiudi set", "Fechar conjunto"],
    ["🗑️ Borrar emisoras recientes", "🗑️ Delete recent stations", "🗑️ Supprimer les radios récentes", "🗑️ Aktuelle Sender löschen", "🗑️ Elimina stazioni recenti", "🗑️ Apagar estações recentes"],
    ["← Países", "← Countries", "← Pays", "← Länder", "← Paesi", "← Países"],
    ["Buscar país", "Search country", "Rechercher un pays", "Land suchen", "Cerca paese", "Procurar país"],
    ["Escribe un país o código ISO…", "Type a country or ISO code…", "Saisis un pays ou code ISO…", "Land oder ISO-Code eingeben…", "Scrivi un paese o codice ISO…", "Escreve um país ou código ISO…"],
    ["Los puntos se agrupan según el zoom. Abre una emisora para escuchar su señal.", "Markers cluster by zoom. Open a station to listen to its stream.", "Les points se regroupent selon le zoom. Ouvre une radio pour écouter son flux.", "Markierungen clustern nach Zoom. Öffne einen Sender, um seinen Stream zu hören.", "I punti si raggruppano per zoom. Apri un'emittente per ascoltarne il flusso.", "Os pontos agrupam-se con o zoom. Abre uma estação para ouvir o seu sinal."],
    ["Cerrar", "Close", "Fermer", "Schließen", "Chiudi", "Fechar"],
    ["Verificada", "Verified", "Vérifiée", "Verifiziert", "Verificata", "Verificada"],
    ["No verificada", "Not verified", "Non vérifiée", "Nicht verifiziert", "Non verificata", "Não verificada"],
    ["Mi ubicación", "My location", "Ma position", "Mein Standort", "La mia posizione", "A minha localização"],
    ["Mostrar mi ubicación", "Show my location", "Afficher ma position", "Meinen Standort anzeigen", "Mostra la mia posizione", "Mostrar a minha localização"],
    ["Emisoras visibles en el mapa", "Stations visible on the map", "Radios visibles sur la carte", "Sichtbare Sender auf der Karte", "Emittenti visibili sulla mappa", "Estações visíveis no mapa"],
    ["Desliza para ver las emisoras", "Swipe to see stations", "Balaye pour voir les radios", "Wische, um Sender zu sehen", "Scorri per vedere le emittenti", "Desliza para ver as estações"],
    ["Desliza para cargar más", "Swipe to load more", "Balaye pour charger plus", "Wische, um mehr zu laden", "Scorri per caricare altro", "Desliza para carregar mais"],
    ["Desliza para cambiar de emisora", "Swipe to change station", "Balaye pour changer de radio", "Wische, um den Sender zu wechseln", "Scorri per cambiare emittente", "Desliza para mudar de estação"],
    ["Volver", "Back", "Retour", "Zurück", "Indietro", "Voltar"],
    ["Mostrar u ocultar el menú lateral", "Show or hide the side menu", "Afficher ou masquer le menu latéral", "Seitenmenü ein- oder ausblenden", "Mostra o nascondi il menu laterale", "Mostrar ou ocultar o menu lateral"],
    ,
    ["Mapa: © colaboradores de OpenStreetMap. Las posiciones corresponden a las coordenadas facilitadas por la fuente y pueden ser aproximadas.", "Map: © OpenStreetMap contributors. Positions come from source coordinates and may be approximate.", "Carte : © contributeurs OpenStreetMap. Les positions proviennent des coordonnées de la source et peuvent être approximatives.", "Karte: © OpenStreetMap-Mitwirkende. Positionen stammen aus den Quellkoordinaten und können annähernd sein.", "Mappa: © collaboratori OpenStreetMap. Le posizioni derivano dalle coordinate della fonte e possono essere approssimative.", "Mapa: © colaboradores do OpenStreetMap. As posições derivam das coordenadas da fonte e podem ser aproximadas."],
    ["No hay emisoras con coordenadas en esta zona. Desplaza o aleja el mapa.", "No stations with coordinates in this area. Pan or zoom out the map.", "Aucune radio avec coordonnées dans cette zone. Déplace ou dézoom la carte.", "Keine Sender mit Koordinaten in diesem Bereich. Verschiebe oder zoome die Karte heraus.", "Nessuna emittente con coordinate in questa zona. Sposta o allontana la mappa.", "Nenhuma estação com coordenadas nesta zona. Move ou afasta o mapa."],
    ["Ningún país coincide con la búsqueda.", "No country matches the search.", "Aucun pays ne correspond à la recherche.", "Kein Land stimmt mit der Suche überein.", "Nessun paese corrisponde alla ricerca.", "Nenhum país corresponde à pesquisa."],
    ["Elige un país para ver todas sus emisoras.", "Choose a country to see all its stations.", "Choisis un pays pour voir toutes ses radios.", "Wähle ein Land, um alle seine Sender zu sehen.", "Scegli un paese per vedere tutte le sue emittenti.", "Escolhe um país para ver todas as suas estações."],
    ["Hasta 100 emisoras de cada país, ordenadas por votos de Radio Browser.", "Up to 100 stations per country, sorted by Radio Browser votes.", "Jusqu'à 100 radios par pays, triées par votes Radio Browser.", "Bis zu 100 Sender pro Land, sortiert nach Radio-Browser-Stimmen.", "Fino a 100 emittenti per paese, ordinate per voti di Radio Browser.", "Até 100 estações por país, ordenadas por votos do Radio Browser."],
    ["Todas las emisoras disponibles de este país.", "All available stations from this country.", "Toutes les radios disponibles de ce pays.", "Alle verfügbaren Sender dieses Landes.", "Tutte le emittenti disponibili di questo paese.", "Todas as estações disponíveis deste país."],
    ["Ubicación GPS guardada", "GPS location saved", "Position GPS enregistrée", "GPS-Position gespeichert", "Posizione GPS salvata", "Localização GPS guardada"],
    ["País no detectado", "Country not detected", "Pays non détecté", "Land nicht erkannt", "Paese non rilevato", "País não detetado"],
    ["zona horaria", "time zone", "fuseau horaire", "Zeitzone", "fuso orario", "fuso horário"],
    ["idioma del navegador", "browser language", "langue du navigateur", "Browsersprache", "lingua del browser", "idioma do navegador"],
    ["Aún no tienes favoritas. Pulsa ☆ en una tarjeta.", "You don't have favourites yet. Tap ☆ on a card.", "Tu n'as pas encore de favoris. Touche ☆ sur une carte.", "Du hast noch keine Favoriten. Tippe ☆ auf eine Karte.", "Non hai ancora preferiti. Tocca ☆ su una scheda.", "Ainda não tens favoritas. Toca ☆ num cartão."],
    ["Todavía no has escuchado nada.", "You haven't listened to anything yet.", "Tu n'as encore rien écouté.", "Du hast noch nichts gehört.", "Non hai ancora ascoltato niente.", "Ainda não ouviste nada."],
    ["Ninguna emisora coincide con los filtros.", "No station matches the filters.", "Aucune radio ne correspond aux filtres.", "Kein Sender stimmt mit den Filtern überein.", "Nessuna emittente corrisponde ai filtri.", "Nenhuma estação corresponde aos filtros."],
    ["Este navegador no puede reproducir HLS: faltan HLS nativo y Media Source Extensions", "This browser can't play HLS: missing native HLS and Media Source Extensions", "Ce navigateur ne peut pas lire le HLS : HLS natif et Media Source Extensions manquent.", "Dieser Browser kann kein HLS abspielen: natives HLS und Media Source Extensions fehlen.", "Questo browser non può riprodurre HLS: mancano HLS nativo ed estensioni Media Source.", "Este navegador não consegue reproduzir HLS: faltam HLS nativo e Media Source Extensions"],
    ["· puedes configurar un proxy CORS en Opciones", "· you can configure a CORS proxy in Options", "· tu peux configurer un proxy CORS dans Options", "· du kannst einen CORS-Proxy in den Optionen einrichten", "· puoi configurare un proxy CORS in Opzioni", "· podes configurar um proxy CORS nas Opções"]
  ]);
  /* Modales de radio */
  ROWS.push(...[
    ,
    ,
    ["Importa un JSON de emisoras exportado con «Exportar» o una copia de seguridad completa.", "Import a JSON of stations exported with \"Export\" or a full backup.", "Importe un JSON de stations exporté avec « Exporter » ou une sauvegarde complète.", "Importiere ein JSON von mit \"Exportieren\" exportierten Sendern oder ein komplettes Backup.", "Importa un JSON di stazioni esportato con «Esporta» o un backup completo.", "Importa um JSON de estações exportado com «Exportar» ou uma cópia de segurança completa."],
    ["Archivos de listas o URL de streams", "Playlist files or stream URLs", "Fichiers de listes ou URL de flux", "Listen-Dateien oder Stream-URLs", "File di liste o URL di stream", "Ficheiros de listas ou URLs de streams"],
    ["Directorio de listas de streams", "Stream playlists directory", "Répertoire de listes de flux", "Verzeichnis von Stream-Listen", "Directory di liste di stream", "Diretório de listas de streams"],
    ["https://…", "https://…", "https://…", "https://…", "https://…", "https://…"],
    ["📍 Regional", "📍 Regional", "📍 Régional", "📍 Regional", "📍 Regionale", "📍 Regional"],
    ["📂 Añadir listas de emisoras", "📂 Add station playlists", "📂 Ajouter des listes de radios", "📂 Senderlisten hinzufügen", "📂 Aggiungi liste di emittenti", "📂 Adicionar listas de estações"],
    ,
    ["🔗 Añadir archivos de streams…", "🔗 Add stream files…", "🔗 Ajouter des fichiers de flux…", "🔗 Stream-Dateien hinzufügen…", "🔗 Aggiungi file di stream…", "🔗 Adicionar ficheiros de streams…"],
    ["📁 Añadir directorio de listas…", "📁 Add playlists directory…", "📁 Ajouter un répertoire de listes…", "📁 Listen-Verzeichnis hinzufügen…", "📁 Aggiungi directory di liste…", "📁 Adicionar diretório de listas…"],
    ["En móvil o iPad, si el sistema no permite elegir carpetas, usa «Añadir archivos de streams…» y selecciona varios archivos.", "On mobile or iPad, if the system doesn't allow choosing folders, use \"Add stream files…\" and select multiple files.", "Sur mobile ou iPad, si le système ne permet pas de choisir des dossiers, utilise « Ajouter des fichiers de flux… » et sélectionne plusieurs fichiers.", "Auf Mobilgerät oder iPad, wenn das System keine Ordnerwahl erlaubt, nutze „Stream-Dateien hinzufügen…“ und wähle mehrere Dateien.", "Su mobile o iPad, se il sistema non permette di scegliere cartelle, usa «Aggiungi file di stream…» e seleziona più file.", "No telemóvel ou iPad, se o sistema não permitir escolher pastas, usa «Adicionar ficheiros de streams…» e seleciona vários ficheiros."],
    ["🌙 Temporizador de apagado", "🌙 Sleep timer", "🌙 Minuterie d'extinction", "🌙 Schlaf-Timer", "🌙 Timer di spegnimento", "🌙 Temporizador de desligar"],
    ,
    ["Minutos hasta el apagado", "Minutes until shutdown", "Minutes jusqu'à l'extinction", "Minuten bis zum Abschalten", "Minuti fino allo spegnimento", "Minutos até desligar"],
    ["15 min", "15 min", "15 min", "15 min", "15 min", "15 min"],
    ["30 min", "30 min", "30 min", "30 min", "30 min", "30 min"],
    ["45 min", "45 min", "45 min", "45 min", "45 min", "45 min"],
    ["60 min", "60 min", "60 min", "60 min", "60 min", "60 min"],
    ["O elige otros minutos", "Or choose other minutes", "Ou choisis d'autres minutes", "Oder wähle andere Minuten", "O scegli altri minuti", "Ou escolhe outros minutos"],
    ["Ej. 90", "E.g. 90", "Ex. 90", "Bsp. 90", "Es. 90", "Ex. 90"],
    ["Iniciar", "Start", "Démarrer", "Starten", "Avvia", "Iniciar"],
    ["Escribe un número entero entre 1 y 1440 minutos (24 horas).", "Enter a whole number between 1 and 1440 minutes (24 hours).", "Entre un nombre entier entre 1 et 1440 minutes (24 heures).", "Gib eine ganze Zahl zwischen 1 und 1440 Minuten (24 Stunden) ein.", "Inserisci un numero intero tra 1 e 1440 minuti (24 ore).", "Escreve um número inteiro entre 1 e 1440 minutos (24 horas)."],
    ["Elige cuánto tiempo quieres que siga sonando.", "Choose how long you want it to keep playing.", "Choisis combien de temps tu veux que ça continue à jouer.", "Wähle, wie lange es weiter spielen soll.", "Scegli per quanto tempo vuoi che continui a suonare.", "Escolhe quanto tempo queres que continue a tocar."],
    ["🚫 Cancelar el temporizador", "🚫 Cancel timer", "🚫 Annuler la minuterie", "🚫 Timer abbrechen", "🚫 Annulla timer", "🚫 Cancelar temporizador"],
    ["La cuenta atrás se conserva si cambias de emisora o recargas la página.", "The countdown is preserved if you change stations or reload the page.", "Le compte à rebours est conservé si tu changes de radio ou recharges la page.", "Der Countdown bleibt erhalten, wenn du den Sender wechselst oder die Seite neu lädst.", "Il conto alla rovescia si mantiene se cambi emittente o ricarichi la pagina.", "A contagem regressiva mantém-se se mudares de estação ou recarregares a página."],
    ["Borrar datos", "Delete data", "Supprimer les données", "Daten löschen", "Cancella dati", "Apagar dados"],
    ["¿Quieres descargar una copia antes de borrar?", "Want to download a copy before deleting?", "Veux-tu télécharger une copie avant de supprimer?", "Möchtest du vor dem Löschen eine Kopie herunterladen?", "Vuoi scaricare una copia prima di cancellare?", "Queres descarregar uma cópia antes de apagar?"],
    ["💾 Descargar copia y borrar", "💾 Download copy and delete", "💾 Télécharger la copie et supprimer", "💾 Kopie herunterladen und löschen", "💾 Scarica copia e cancella", "💾 Descarregar cópia e apagar"],
    ["🗑️ Borrar sin descargar", "🗑️ Delete without downloading", "🗑️ Supprimer sans télécharger", "🗑️ Löschen ohne Herunterladen", "🗑️ Cancella senza scaricare", "🗑️ Apagar sem descarregar"],
    ["Borrar la caché automáticamente si no uso la app durante…", "Auto-clear cache if I don't use the app for…", "Vider le cache auto si je n'utilise pas l'app pendant…", "Cache automatisch leeren, wenn ich die App nicht nutze für…", "Svuota cache automaticamente se non uso l'app per…", "Limpar cache automaticamente se não usar a app durante…"],
    ["Nunca", "Never", "Jamais", "Nie", "Mai", "Nunca"],
    ["3 días", "3 days", "3 jours", "3 Tage", "3 giorni", "3 dias"],
    ["1 semana", "1 week", "1 semaine", "1 Woche", "1 settimana", "1 semana"],
    ["2 semanas", "2 weeks", "2 semaines", "2 Wochen", "2 settimane", "2 semanas"],
    ["1 mes", "1 month", "1 mois", "1 Monat", "1 mese", "1 mês"],
    ["La limpieza automática solo borra lo que se puede volver a descargar. El botón de vaciado manual incluye además los historiales de canciones y emisoras; antes te permite descargar una copia.", "Auto-clean only deletes what can be re-downloaded. The manual clear button also includes song and station histories; it lets you download a copy first.", "Le nettoyage auto n'efface que ce qui peut être retéléchargé. Le bouton de vidage manuel inclut aussi les historiques de titres et de radios ; il te permet de télécharger une copie avant.", "Die automatische Bereinigung löscht nur, was neu heruntergeladen werden kann. Der manuelle Leeren-Button umfasst auch Song- und Sender-Historien; er erlaubt vorher einen Download.", "La pulizia automatica cancella solo ciò che si può riscaricare. Il pulsante di svuotamento manuale include anche cronologie brani ed emittenti; prima ti permette di scaricare una copia.", "A limpeza automática apaga só o que pode ser descarregado de novo. O botão de limpeza manual inclui também os históricos de músicas e estações; antes permite descarregar uma cópia."],
    ["🗑️ Vaciar caché e historiales (IndexedDB)", "🗑️ Clear cache and histories (IndexedDB)", "🗑️ Vider le cache et historiques (IndexedDB)", "🗑️ Cache und Verläufe leeren (IndexedDB)", "🗑️ Svuota cache e cronologie (IndexedDB)", "🗑️ Limpar cache e históricos (IndexedDB)"],
    ["🗑️ Olvidar mis listas de radio guardadas", "🗑️ Forget my saved radio lists", "🗑️ Oublier mes listes de radios enregistrées", "🗑️ Meine gespeicherten Radiolisten vergessen", "🗑️ Dimentica le mie liste radio salvate", "🗑️ Esquecer as minhas listas de rádio guardadas"]
  ]);
  /* Modales multimedia */
  ROWS.push(...[
    ,
    ,
    ,
    ,
    ["Tipo de lista (decide en qué carpeta se guarda)", "List type (decides which folder it's saved to)", "Type de liste (décide dans quel dossier elle est enregistrée)", "Listentyp (entscheidet, in welchem Ordner sie gespeichert wird)", "Tipo di lista (decide in quale cartella viene salvata)", "Tipo de lista (decide em que pasta é guardada)"],
    ["Automático (según nombre y contenido)", "Automatic (by name and content)", "Automatique (selon nom et contenu)", "Automatisch (nach Name und Inhalt)", "Automatico (secondo nome e contenuto)", "Automático (conforme nome e conteúdo)"],
    ,
    ["📻 Radio → carpeta LISTAS RADIO", "📻 Radio → RADIO LISTS folder", "📻 Radio → dossier LISTES RADIO", "📻 Radio → ORDNER RADIO-LISTEN", "📻 Radio → cartella LISTE RADIO", "📻 Radio → pasta LISTAS RÁDIO"],
    ,
    ["📂 Elegir uno o varios archivos de lista", "📂 Choose one or more list files", "📂 Choisir un ou plusieurs fichiers de liste", "📂 Eine oder mehrere Listen-Dateien wählen", "📂 Scegli uno o più file di lista", "📂 Escolher um ou vários ficheiros de lista"],
    ["📁 Importar una carpeta de listas", "📁 Import a folder of lists", "📁 Importer un dossier de listes", "📁 Einen Ordner mit Listen importieren", "📁 Importa una cartella di liste", "📁 Importar uma pasta de listas"],
    ["Añadir", "Add", "Ajouter", "Hinzufügen", "Aggiungi", "Adicionar"],
    ,
    ["Carpetas de listas (las guarda el navegador)", "List folders (saved by the browser)", "Dossiers de listes (enregistrés par le navigateur)", "Listen-Ordner (vom Browser gespeichert)", "Cartelle di liste (salvate dal browser)", "Pastas de listas (guardadas pelo navegador)"],
    ["📁 Elegir carpeta…", "📁 Choose folder…", "📁 Choisir le dossier…", "📁 Ordner wählen…", "📁 Scegli cartella…", "📁 Escolher pasta…"],
    ["⬇ Descargar carpetas (.zip)", "⬇ Download folders (.zip)", "⬇ Télécharger les dossiers (.zip)", "⬇ Ordner herunterladen (.zip)", "⬇ Scarica cartelle (.zip)", "⬇ Descarregar pastas (.zip)"],
    ,
    ,
    ,
    ,
    ,
    ["CSV", "CSV", "CSV", "CSV", "CSV", "CSV"],
    ["XML", "XML", "XML", "XML", "XML", "XML"],
    ["JSON", "JSON", "JSON", "JSON", "JSON", "JSON"],
    ["PLS", "PLS", "PLS", "PLS", "PLS", "PLS"],
    ["TXT", "TXT", "TXT", "TXT", "TXT", "TXT"],
    ["XSPF", "XSPF", "XSPF", "XSPF", "XSPF", "XSPF"],
    ["TTL (Turtle)", "TTL (Turtle)", "TTL (Turtle)", "TTL (Turtle)", "TTL (Turtle)", "TTL (Turtle)"],
    ,
    ,
    ,
    ["Ver todos", "Show all", "Tout afficher", "Alle anzeigen", "Mostra tutti", "Ver todos"],
    ,
    ,
    ,
    ,
    ["Buscando la canción…", "Searching for the song…", "Recherche du titre…", "Suche nach dem Song…", "Ricerca del brano…", "A procurar a música…"],
    ["Solo para emisoras de LISTAS RADIO que publiquen sus títulos.", "Only for LISTAS RADIO stations that publish their titles.", "Uniquement pour les radios de LISTES RADIO qui publient leurs titres.", "Nur für LISTAS RADIO-Sender, die ihre Titel veröffentlichen.", "Solo per emittenti LISTAS RADIO che pubblicano i loro titoli.", "Apenas para estações de LISTAS RADIO que publiquem os seus títulos."],
    ["Copiar historial", "Copy history", "Copier l'historique", "Verlauf kopieren", "Copia cronologia", "Copiar histórico"],
    ["Copiar historial de LISTAS RADIO", "Copy LISTAS RADIO history", "Copier l'historique LISTES RADIO", "LISTAS RADIO-Verlauf kopieren", "Copia cronologia LISTAS RADIO", "Copiar histórico LISTAS RADIO"],
    ["Borrar historial", "Delete history", "Supprimer l'historique", "Verlauf löschen", "Cancella cronologia", "Apagar histórico"],
    ["Borrar historial de LISTAS RADIO", "Delete LISTAS RADIO history", "Supprimer l'historique LISTES RADIO", "LISTAS RADIO-Verlauf löschen", "Cancella cronologia LISTAS RADIO", "Apagar histórico LISTAS RADIO"],
    
  ]);
  /* Workspace / Área de trabajo */
  ROWS.push(...[
    ["Área de trabajo", "Workspace", "Espace de travail", "Arbeitsbereich", "Area di lavoro", "Área de trabalho"],
    ["⚙️ Opciones", "⚙️ Options", "⚙️ Options", "⚙️ Optionen", "⚙️ Opzioni", "⚙️ Opções"],
    ["Descubrimiento", "Discovery", "Découverte", "Entdeckung", "Scoperta", "Descoberta"],
    ["Busca emisoras en Radio Browser", "Search stations on Radio Browser", "Chercher des radios sur Radio Browser", "Sender auf Radio Browser suchen", "Cerca stazioni su Radio Browser", "Procurar estações no Radio Browser"],
    ,
    ["Buscar por nombre, país, idioma, etiquetas…", "Search by name, country, language, tags…", "Chercher par nom, pays, langue, étiquettes…", "Suchen nach Name, Land, Sprache, Tags…", "Cerca per nome, paese, lingua, tag…", "Procurar por nome, país, idioma, etiquetas…"],
    ["Explorar Top 100", "Explore Top 100", "Explorer le Top 100", "Top 100 erkunden", "Esplora Top 100", "Explorar Top 100"],
    ["Explorar por país", "Explore by country", "Explorer par pays", "Nach Land erkunden", "Esplora per paese", "Explorar por país"],
    ["Explorar por idioma", "Explore by language", "Explorer par langue", "Nach Sprache erkunden", "Esplora per lingua", "Explorar por idioma"],
    ["Explorar por etiquetas", "Explore by tags", "Explorer par étiquettes", "Nach Tags erkunden", "Esplora per tag", "Explorar por etiquetas"],
    ["Cargar más", "Load more", "Charger plus", "Mehr laden", "Carica altro", "Carregar mais"],
    ["No hay resultados", "No results", "Aucun résultat", "Keine Ergebnisse", "Nessun risultato", "Sem resultados"],
    ["Error al buscar", "Search error", "Erreur de recherche", "Suchfehler", "Errore di ricerca", "Erro na busca"],
    ["📜 Historial", "📜 History", "📜 Historique", "📜 Verlauf", "📜 Cronologia", "📜 Histórico"],
    ["Historial general de reproducción", "General playback history", "Historique de lecture général", "Allgemeiner Wiedergabeverlauf", "Cronologia di riproduzione generale", "Histórico de reprodução geral"],
    ["Tu historial de reproducción aparecerá aquí.", "Your playback history will appear here.", "Votre historique de lecture apparaîtra ici.", "Dein Wiedergabeverlauf erscheint hier.", "La tua cronologia di riproduzione apparirà qui.", "O teu histórico de reprodução aparecerá aqui."],
    ["Se reproduce algo, se guarda. Si no quieres que algo quede registrado, usa una ventana privada.", "When something plays, it gets saved. If you don't want it recorded, use a private window.", "Quand quelque chose joue, c'est enregistré. Si tu ne veux pas qu'il reste, utilise une fenêtre privée.", "Wenn etwas abgespielt wird, wird es gespeichert. Wenn du das nicht willst, nutze ein privates Fenster.", "Quando qualcosa viene riprodotto, viene salvato. Se non vuoi che resti traccia, usa una finestra privata.", "Quando algo toca, é guardado. Se não queres que fique registado, usa uma janela privada."],
    ["LISTAS RADIO", "LISTAS RADIO", "LISTES RADIO", "LISTAS RADIO", "LISTAS RADIO", "LISTAS RADIO"],
    ,
    ["Búsqueda", "Search", "Recherche", "Suche", "Ricerca", "Busca"],
    ["Historial", "History", "Historique", "Verlauf", "Cronologia", "Histórico"],
    ["Emisoras recientes", "Recent stations", "Radios récentes", "Jüngste Sender", "Stazioni recenti", "Estações recentes"],
    
  ]);
  /* Header / Cabecera */
  ROWS.push(...[
    ,
    ,
    ["🌐", "🌐", "🌐", "🌐", "🌐", "🌐"]
  ]);
  /* Experiencia / Onboarding / Privacy */
  ROWS.push(...[
    ,
    ,
    ["Antes de empezar, necesitamos tu consentimiento para:", "Before we start, we need your consent for:", "Avant de commencer, nous avons besoin de ton consentement pour :", "Bevor wir beginnen, brauchen wir deine Einwilligung für:", "Prima di iniziare, abbiamo bisogno del tuo consenso per:", "Antes de começar, precisamos do teu consentimento para:"],
    ["Guardar tus listas, favoritos e historial localmente en tu navegador (sin servidor).", "Save your lists, favorites and history locally in your browser (no server).", "Enregistrer tes listes, favoris et historique localement dans ton navigateur (pas de serveur).", "Deine Listen, Favoriten und der Verlauf lokal in deinem Browser speichern (kein Server).", "Salvare le tue liste, preferiti e cronologia localmente nel browser (nessun server).", "Guardar as tuas listas, favoritos e histórico localmente no teu navegador (sem servidor)."],
    ,
    ,
    ["Acepto y continúo", "I accept and continue", "J'accepte et continue", "Ich stimme zu und fortfahren", "Accetto e continuo", "Aceito e continuo"],
    ["Política de privacidad y uso de datos", "Privacy policy and data usage", "Politique de confidentialité et utilisation des données", "Datenschutzrichtlinie und Datennutzung", "Informativa sulla privacy e utilizzo dei dati", "Política de privacidade e uso de dados"],
    ["Política de privacidad y uso de datos (resumen)", "Privacy policy and data usage (summary)", "Politique de confidentialité et utilisation des données (résumé)", "Datenschutzrichtlinie und Datennutzung (Zusammenfassung)", "Informativa sulla privacy e utilizzo dei dati (riassunto)", "Política de privacidade e uso de dados (resumo)"],
    ["Qué guardamos localmente (en tu navegador, sin servidor):", "What we store locally (in your browser, no server):", "Ce que nous stockons localement (dans ton navigateur, pas de serveur) :", "Was wir lokal speichern (in deinem Browser, kein Server):", "Cosa memorizziamo localmente (nel tuo browser, nessun server):", "O que guardamos localmente (no teu navegador, sem servidor):"],
    ,
    ["Favoritos (estrellas) e historial de reproducción", "Favorites (stars) and playback history", "Favoris (étoiles) et historique de lecture", "Favoriten (Sterne) und Wiedergabeverlauf", "Preferiti (stelle) e cronologia di riproduzione", "Favoritos (estrelas) e histórico de reprodução"],
    ,
    ["Configuración de proxy CORS que definas", "CORS proxy settings you define", "Configuration de proxy CORS que tu définis", "CORS-Proxy-Einstellungen, die du definierst", "Impostazioni proxy CORS che definisci", "Configurações de proxy CORS que definas"],
    ["Qué NO guardamos / no enviamos a ningún servidor:", "What we do NOT store / send to any server:", "Ce que nous ne stockons PAS / n'envoyons à aucun serveur :", "Was wir NICHT speichern / an keinen Server senden:", "Cosa NON memorizziamo / inviamo a nessun server:", "O que NÃO guardamos / enviamos a nenhum servidor:"],
    ["Tu dirección IP, identidad, email, cuentas", "Your IP address, identity, email, accounts", "Ton adresse IP, identité, email, comptes", "Deine IP-Adresse, Identität, E-Mail, Konten", "Il tuo indirizzo IP, identità, email, account", "O teu endereço IP, identidade, email, contas"],
    ["Ningún dato de uso, analítica, telemetría", "No usage data, analytics, telemetry", "Aucune donnée d'usage, analytique, télémétrie", "Keine Nutzungsdaten, Analysen, Telemetrie", "Nessun dato di utilizzo, analisi, telemetria", "Nenhum dado de uso, análise, telemetría"],
    ["No hay cuentas, no hay login, no hay seguimiento entre dispositivos", "No accounts, no login, no cross-device tracking", "Pas de comptes, pas de connexion, pas de suivi inter-appareils", "Keine Konten, kein Login, kein Cross-Device-Tracking", "Nessun account, nessun login, nessun tracciamento cross-device", "Sem contas, sem login, sem rastreamento entre dispositivos"],
    ["Conexiones de red que hace la app:", "Network connections the app makes:", "Connexions réseau que l'appli fait :", "Netzwerkverbindungen, die die App herstellt :", "Connessioni di rete che fa l'app:", "Ligações de rede que a app faz:"],
    ,
    ,
    ["Proxy CORS (si lo configuras) → solo al proxy que elijas", "CORS proxy (if configured) → only to the proxy you choose", "Proxy CORS (si configuré) → seulement vers le proxy que tu choisis", "CORS-Proxy (falls konfiguriert) → nur zum gewählten Proxy", "Proxy CORS (se configurato) → solo al proxy che scegli", "Proxy CORS (se configurado) → apenas para o proxy que escolheste"],
    ["Reproducción de audio/video → directamente a los servidores de streaming", "Audio/video playback → directly to streaming servers", "Lecture audio/vidéo → directement vers les serveurs de streaming", "Audio/Video-Wiedergabe → direkt zu Streaming-Servern", "Riproduzione audio/video → direttamente ai server di streaming", "Reprodução de áudio/vídeo → diretamente para servidores de streaming"],
    ["Puedes borrarlo todo en cualquier momento desde «Opciones» → «Olvidar mis listas…».", "You can delete everything anytime from \"Options\" → \"Forget my lists…\".", "Tu peux tout supprimer à tout moment depuis « Options » → « Oublier mes listes… ».", "Du kannst alles jederzeit über „Optionen“ → „Meine Listen vergessen…“ löschen.", "Puoi cancellare tutto in qualsiasi momento da «Opzioni» → «Dimentica le mie liste…».", "Podes apagar tudo a qualquer momento em «Opções» → «Esquecer as minhas listas…»."],
    ["Esta app no usa cookies, no incrusta trackers y no carga scripts de terceros.", "This app uses no cookies, embeds no trackers, and loads no third-party scripts.", "Cette appli n'utilise pas de cookies, n'intègre pas de trackers et ne charge pas de scripts tiers.", "Diese App nutzt keine Cookies, bettet keine Tracker ein und lädt keine Drittanbieter-Skripte.", "Questa app non usa cookie, non incorpora tracker e non carica script di terze parti.", "Esta app não usa cookies, não incorpora trackers e não carrega scripts de terceiros."],
    ["Código abierto (MIT). Puedes auditarlo, forkearlo y ejecutarlo en tu propio servidor.", "Open source (MIT). You can audit, fork, and run it on your own server.", "Open source (MIT). Tu peux l'auditer, le forker et l'exécuter sur ton propre serveur.", "Open Source (MIT). Du kannst es prüfen, forken und auf deinem eigenen Server laufen lassen.", "Open source (MIT). Puoi auditarlo, forkarlo ed eseguirlo sul tuo server.", "Código aberto (MIT). Podes auditar, fazer fork e executá-lo no teu próprio servidor."]
  ]);
  /* Pantallas multimedia */
  ROWS.push(...[
    ,
    ["Volver al menú de inicio (Esc)", "Back to home menu (Esc)", "Retour au menu d'accueil (Esc)", "Zurück zum Hauptmenü (Esc)", "Torna al menu principale (Esc)", "Voltar ao menu inicial (Esc)"],
    ["Volver", "Back", "Retour", "Zurück", "Indietro", "Voltar"],
    ,
    ,
    ["Qué echan", "What's on", "Qu'est-ce qui passe", "Was läuft", "Cosa danno", "O que passa"],
    ["Categoría", "Category", "Catégorie", "Kategorie", "Categoria", "Categoria"],
    ["País", "Country", "Pays", "Land", "Paese", "País"],
    ["Lista", "List", "Liste", "Liste", "Lista", "Lista"],
    ["Orden", "Order", "Ordre", "Reihenfolge", "Ordine", "Ordem"],
    ["Favoritos primero", "Favorites first", "Favoris d'abord", "Favoriten zuerst", "Preferiti per primi", "Favoritos primeiro"],
    ["Nombre A–Z", "Name A–Z", "Nom A–Z", "Name A–Z", "Nome A–Z", "Nome A–Z"],
    ["★ Solo favoritos", "★ Favorites only", "★ Favoris uniquement", "★ Nur Favoriten", "★ Solo preferiti", "★ Só favoritos"],
    ["🗺️ Mapa", "🗺️ Map", "🗺️ Carte", "🗺️ Karte", "🗺️ Mappa", "🗺️ Mapa"],
    ,
    ,
    ["Ver todos", "Show all", "Tout afficher", "Alle anzeigen", "Mostra tutti", "Ver todos"],
    ["↻ Cargar de nuevo", "↻ Reload", "↻ Recharger", "↻ Neu laden", "↻ Ricarica", "↻ Recarregar"],
    ["Cerrar mapa", "Close map", "Fermer la carte", "Karte schließen", "Chiudi mappa", "Fechar mapa"],
    ["Preparando mapa…", "Preparing map…", "Préparation de la carte…", "Karte wird vorbereitet…", "Preparazione mappa…", "A preparar mapa…"],
    ,
    ,
    ,
    ,
    ,
    ["Favorito (F)", "Favorite (F)", "Favori (F)", "Favorit (F)", "Preferito (F)", "Favorito (F)"],
    ["Favorito", "Favorite", "Favori", "Favorit", "Preferito", "Favorito"],
    ,
    ,
    ["Pausa o reanudar", "Pause or resume", "Pause ou reprendre", "Pause oder fortsetzen", "Pausa o riprendi", "Pausar ou retomar"],
    ["Probar otra señal", "Try another stream", "Essayer un autre flux", "Anderen Stream testen", "Prova un altro flusso", "Tentar outro sinal"],
    ["Otra señal", "Another stream", "Autre flux", "Anderer Stream", "Altro flusso", "Outro sinal"],
    ["Imagen en imagen", "Picture in picture", "Image dans l'image", "Bild im Bild", "Immagine nell'immagine", "Imagem na imagem"],
    ["Solo audio", "Audio only", "Audio seul", "Nur Audio", "Solo audio", "Só áudio"],
    ["Silenciar", "Mute", "Muet", "Stummschalten", "Silenzia", "Silenciar"],
    ["Volumen", "Volume", "Volume", "Lautstärke", "Volume", "Volume"],
    ["Modo cine (F11 o doble clic)", "Cinema mode (F11 or double-click)", "Mode cinéma (F11 ou double-clic)", "Kinomodus (F11 oder Doppelklick)", "Modalità cinema (F11 o doppio clic)", "Modo cinema (F11 ou duplo clique)"],
    ["Cine", "Cinema", "Cinéma", "Kino", "Cinema", "Cinema"],
    ,
    ["Programación", "Schedule", "Programmation", "Programm", "Programmazione", "Programação"],
    ["Canciones radio", "Radio songs", "Chansons radio", "Radio-Songs", "Canzoni radio", "Músicas rádio"],
    ["Historial · LISTAS RADIO", "History · LISTAS RADIO", "Historique · LISTES RADIO", "Verlauf · LISTAS RADIO", "Cronologia · LISTAS RADIO", "Histórico · LISTAS RADIO"],
    ["Copiar historial de LISTAS RADIO", "Copy LISTAS RADIO history", "Copier l'historique LISTES RADIO", "LISTAS RADIO-Verlauf kopieren", "Copia cronologia LISTAS RADIO", "Copiar histórico LISTAS RADIO"],
    ["Borrar historial de LISTAS RADIO", "Delete LISTAS RADIO history", "Supprimer l'historique LISTES RADIO", "LISTAS RADIO-Verlauf löschen", "Cancella cronologia LISTAS RADIO", "Apagar histórico LISTAS RADIO"],
    ,
    ["Buscando la canción…", "Searching for the song…", "Recherche du titre…", "Suche nach dem Song…", "Ricerca del brano…", "A procurar a música…"],
    ["Solo para emisoras de LISTAS RADIO que publiquen sus títulos.", "Only for LISTAS RADIO stations that publish their titles.", "Uniquement pour les radios de LISTES RADIO qui publient leurs titres.", "Nur für LISTAS RADIO-Sender, die ihre Titel veröffentlichen.", "Solo per emittenti LISTAS RADIO che pubblicano i loro titoli.", "Apenas para estações de LISTAS RADIO que publiquem os seus títulos."]
  ]);
  /* Modales multimedia */
  ROWS.push(...[
    ,
    ["🎬 Modo cine", "🎬 Cinema mode", "🎬 Mode cinéma", "🎬 Kinomodus", "🎬 Modalità cinema", "🎬 Modo cinema"],
    ["🔎 Qué echan (buscar en la guía)", "🔎 What's on (search guide)", "🔎 Qu'est-ce qui passe (chercher dans le guide)", "🔎 Was läuft (Guide durchsuchen)", "🔎 Cosa danno (cerca nella guida)", "🔎 O que passa (procurar no guia)"],
    ,
    ,
    ,
    ["⟳ Actualizar listas y guías ahora", "⟳ Refresh lists and guides now", "⟳ Actualiser les listes et guides maintenant", "⟳ Listen und Guides jetzt aktualisieren", "⟳ Aggiorna liste e guide ora", "⟳ Atualizar listas e guias agora"],
    ["🎧 Seguir sonando en segundo plano", "🎧 Keep playing in background", "🎧 Continuer à jouer en arrière-plan", "🎧 Im Hintergrund weiterlaufen lassen", "🎧 Continua a suonare in background", "🎧 Continuar a tocar em segundo plano"],
    ["🔈 Solo audio (sin imagen, menos datos)", "🔈 Audio only (no video, less data)", "🔈 Audio seul (sans image, moins de données)", "🔈 Nur Audio (kein Bild, weniger Daten)", "🔈 Solo audio (senza video, meno dati)", "🔈 Só áudio (sem imagem, menos dados)"],
    ,
    ,
    ["🗂️ Volver al menú de inicio (radios y conjuntos)", "🗂️ Back to home menu (radios and sets)", "🗂️ Retour au menu d'accueil (radios et ensembles)", "🗂️ Zurück zum Hauptmenü (Radios und Sets)", "🗂️ Torna al menu principale (radio e set)", "🗂️ Voltar ao menu inicial (rádios e conjuntos)"],
    ["Segundo plano: al bloquear la pantalla o cambiar de app el sonido continúa. Si tu navegador pausa el vídeo, usa «Solo audio» o la imagen en imagen (▣).", "Background: locking screen or switching apps keeps sound playing. If your browser pauses video, use \"Audio only\" or picture-in-picture (▣).", "Arrière-plan : en verrouillant l'écran ou en changeant d'appli, le son continue. Si ton navigateur met la vidéo en pause, utilise « Audio seul » ou l'image dans l'image (▣).", "Hintergrund: Beim Sperren des Bildschirms oder Wechseln der App läuft der Ton weiter. Falls der Browser das Video pausiert, nutze „Nur Audio“ oder Bild-in-Bild (▣).", "Sfondo: bloccando lo schermo o cambiando app il suono continua. Se il browser mette in pausa il video, usa \"Solo audio\" o picture-in-picture (▣).", "Segundo plano: ao bloquear o ecrã ou mudar de app o som continua. Se o navegador pausar o vídeo, usa «Só áudio» ou imagem na imagem (▣)."],
    ,
    ["Listas habituales", "Common lists", "Listes habituelles", "Übliche Listen", "Liste abituali", "Listas habituais"],
    ,
    ,
    ["Nombre (opcional)", "Name (optional)", "Nom (facultatif)", "Name (optional)", "Nome (opzionale)", "Nome (opcional)"],
    ["Tipo de lista (decide en qué carpeta se guarda)", "List type (decides which folder it's saved to)", "Type de liste (décide dans quel dossier elle est enregistrée)", "Listentyp (entscheidet, in welchem Ordner sie gespeichert wird)", "Tipo di lista (decide in quale cartella viene salvata)", "Tipo de lista (decide em que pasta é guardada)"],
    ["Automático (según nombre y contenido)", "Automatic (by name and content)", "Automatique (selon nom et contenu)", "Automatisch (nach Name und Inhalt)", "Automatico (secondo nome e contenuto)", "Automático (conforme nome e conteúdo)"],
    ,
    ["📻 Radio → carpeta LISTAS RADIO", "📻 Radio → RADIO LISTS folder", "📻 Radio → dossier LISTES RADIO", "📻 Radio → ORDNER RADIO-LISTEN", "📻 Radio → cartella LISTE RADIO", "📻 Radio → pasta LISTAS RÁDIO"],
    ,
    ["https://…/guia.xml o .xml.gz", "https://…/guide.xml or .xml.gz", "https://…/guide.xml ou .xml.gz", "https://…/guide.xml oder .xml.gz", "https://…/guida.xml o .xml.gz", "https://…/guia.xml ou .xml.gz"],
    ["📂 Elegir uno o varios archivos de lista", "📂 Choose one or more list files", "📂 Choisir un ou plusieurs fichiers de liste", "📂 Eine oder mehrere Listen-Dateien wählen", "📂 Scegli uno o più file di lista", "📂 Escolher um ou vários ficheiros de lista"],
    ["📁 Importar una carpeta de listas", "📁 Import a folder of lists", "📁 Importer un dossier de listes", "📁 Einen Ordner mit Listen importieren", "📁 Importa una cartella di liste", "📁 Importar uma pasta de listas"],
    ["Añadir", "Add", "Ajouter", "Hinzufügen", "Aggiungi", "Adicionar"],
    ["Cancelar", "Cancel", "Annuler", "Abbrechen", "Annulla", "Cancelar"],
    ,
    ,
    ,
    ["＋ Lista", "+ List", "+ Liste", "+ Liste", "+ Lista", "+ Lista"],
    ["⟳ Actualizar", "⟳ Refresh", "⟳ Actualiser", "⟳ Aktualisieren", "⟳ Aggiorna", "⟳ Atualizar"],
    ,
    ,
    ,
    ["Carpetas de listas (las guarda el navegador)", "List folders (saved by the browser)", "Dossiers de listes (enregistrés par le navigateur)", "Listen-Ordner (vom Browser gespeichert)", "Cartelle di liste (salvate dal browser)", "Pastas de listas (guardadas pelo navegador)"],
    ["📁 Elegir carpeta…", "📁 Choose folder…", "📁 Choisir le dossier…", "📁 Ordner wählen…", "📁 Scegli cartella…", "📁 Escolher pasta…"],
    ["⬇ Descargar carpetas (.zip)", "⬇ Download folders (.zip)", "⬇ Télécharger les dossiers (.zip)", "⬇ Ordner herunterladen (.zip)", "⬇ Scarica cartelle (.zip)", "⬇ Descarregar pastas (.zip)"],
    ,
    ["¿Qué exportar?", "What to export?", "Quoi exporter ?", "Was exportieren?", "Cosa esportare?", "O que exportar?"],
    ,
    ,
    ["Favoritos", "Favorites", "Favoris", "Favoriten", "Preferiti", "Favoritos"],
    ["Formato", "Format", "Format", "Format", "Formato", "Formato"],
    ,
    ,
    ["CSV", "CSV", "CSV", "CSV", "CSV", "CSV"],
    ["XML", "XML", "XML", "XML", "XML", "XML"],
    ["JSON", "JSON", "JSON", "JSON", "JSON", "JSON"],
    ["PLS", "PLS", "PLS", "PLS", "PLS", "PLS"],
    ["TXT", "TXT", "TXT", "TXT", "TXT", "TXT"],
    ["XSPF", "XSPF", "XSPF", "XSPF", "XSPF", "XSPF"],
    ["TTL (Turtle)", "TTL (Turtle)", "TTL (Turtle)", "TTL (Turtle)", "TTL (Turtle)", "TTL (Turtle)"],
    ["Exportar", "Export", "Exporter", "Exportieren", "Esporta", "Exportar"],
    ,
    ,
    ["Programa o tema: fútbol, noticias, anime…", "Show or topic: football, news, anime…", "Programme ou thème : foot, infos, anime…", "Sendung oder Thema: Fußball, Nachrichten, Anime…", "Programma o tema: calcio, notizie, anime…", "Programa ou tema: futebol, notícias, anime…"],
    ["Emitiéndose ahora", "Airing now", "En cours de diffusion", "Wird gerade gesendet", "In onda ora", "A ser emitido agora"],
    ["Resto de hoy", "Rest of today", "Reste de la journée", "Rest des Tages", "Resto di oggi", "Resto de hoje"],
    ["Próximas 24 h", "Next 24 h", "Prochaines 24 h", "Nächste 24 Std.", "Prossime 24 h", "Próximas 24 h"],
    ["Toda la guía guardada", "Entire saved guide", "Tout le guide enregistré", "Gesamter gespeicherter Guide", "Tutta la guida salvata", "Todo o guia guardado"],
    ["Buscar en la descripción", "Search in description", "Chercher dans la description", "In Beschreibung suchen", "Cerca nella descrizione", "Procurar na descrição"],
    ["Escribe al menos 2 letras.", "Type at least 2 letters.", "Tape au moins 2 lettres.", "Mindestens 2 Buchstaben eingeben.", "Digita almeno 2 lettere.", "Escreve pelo menos 2 letras."]
  ]);
  /* Navigation Sidebar / Navegación lateral */
  ROWS.push(...[
    ["EMISORAS", "STATIONS", "RADIOS", "SENDER", "EMITTENTI", "EMISSORAS"],
    ["Top 100 por país", "Top 100 by country", "Top 100 par pays", "Top 100 nach Land", "Top 100 per paese", "Top 100 por país"],
    ["Países", "Countries", "Pays", "Länder", "Paesi", "Países"],
    ["Todas", "All", "Toutes", "Alle", "Tutte", "Todas"],
    ["Favoritas", "Favorites", "Favorites", "Favoriten", "Preferite", "Favoritas"],
    ["Mapa de radios", "Radio map", "Carte des radios", "Radiokarte", "Mappa radio", "Mapa de rádios"],
    ["Ahora en antena", "Now on air", "À l'antenne", "Jetzt auf Sendung", "Ora in onda", "Agora no ar"],
    ["Generalistas", "Generalist", "Généralistes", "Generalisten", "Generaliste", "Generalistas"],
    ["Musicales", "Music", "Musicales", "Musik", "Musicali", "Musicais"],
    ["Regionales", "Regional", "Régionales", "Regional", "Regionali", "Regionais"],
    ["MÁS", "MORE", "PLUS", "MEHR", "PIÙ", "MAIS"],
    ["Historial", "History", "Historique", "Verlauf", "Cronologia", "Histórico"],
    ,
    ["Pasar a otro dispositivo (QR)", "Switch to another device (QR)", "Passer à un autre appareil (QR)", "Auf anderes Gerät wechseln (QR)", "Passa a un altro dispositivo (QR)", "Mudar para outro dispositivo (QR)"],
    ["Añadir emisora", "Add station", "Ajouter une radio", "Sender hinzufügen", "Aggiungi emittente", "Adicionar emissora"],
    ["Cambiar de conjunto", "Change set", "Changer d'ensemble", "Set wechseln", "Cambia set", "Mudar de conjunto"],
    ["Cerrar conjunto", "Close set", "Fermer l'ensemble", "Set schließen", "Chiudi set", "Fechar conjunto"],
    ["Descargar el conjunto activo", "Download active set", "Télécharger l'ensemble actif", "Aktives Set herunterladen", "Scarica set attivo", "Descarregar conjunto ativo"]
  ]);
  /* Experience / Onboarding / Privacy / Mobile Options */
  ROWS.push(...[
    ["Mi Radio FM", "My Radio FM", "Ma Radio FM", "Mein Radio FM", "La mia Radio FM", "A minha Rádio FM"],
    ["Elige tu idioma", "Choose your language", "Choisis ta langue", "Wähle deine Sprache", "Scegli la tua lingua", "Escolhe o teu idioma"],
    ["Podrás cambiarlo después en Ajustes.", "You can change it later in Settings.", "Tu pourras le changer plus tard dans les Réglages.", "Du kannst es später in den Einstellungen ändern.", "Potrai cambiarlo dopo nelle Impostazioni.", "Podes mudá-lo depois nas Definições."],
    ["Continuar", "Continue", "Continuer", "Fortfahren", "Continua", "Continuar"],
    ["Explora el mapa", "Explore the map", "Explore la carte", "Erkunde die Karte", "Esplora la mappa", "Explora o mapa"],
    ,
    ["Omitir", "Skip", "Ignorer", "Überspringen", "Salta", "Ignorar"],
    ["Siguiente", "Next", "Suivant", "Weiter", "Avanti", "Seguinte"],
    ["Privacidad y uso de datos", "Privacy and data usage", "Confidentialité et utilisation des données", "Datenschutz und Datennutzung", "Privacy e utilizzo dei dati", "Privacidade e uso de dados"],
    ["Cerrar", "Close", "Fermer", "Schließen", "Chiudi", "Fechar"],
    ["Tu experiencia, bajo tu control", "Your experience, under your control", "Ton expérience, sous ton contrôle", "Dein Erlebnis, unter deiner Kontrolle", "La tua esperienza, sotto il tuo controllo", "A tua experiência, sob o teu controle"],
    ,
    ["Datos que se guardan en este dispositivo", "Data stored on this device", "Données enregistrées sur cet appareil", "Daten, die auf diesem Gerät gespeichert werden", "Dati salvati su questo dispositivo", "Dados guardados neste dispositivo"],
    ,
    ["Ubicación y Emisoras Locales", "Location and Local Stations", "Localisation et Radios Locales", "Standort und lokale Sender", "Posizione ed Emittenti Locali", "Localização e Emissoras Locais"],
    ["Si pulsas «Usar mi GPS», el navegador te pedirá permiso para conocer tu ubicación. Las coordenadas se utilizan temporalmente para calcular distancias y ordenar las Emisoras Locales. No se envían a servidores externos propios ni se comparten con terceros para publicidad o seguimiento. La última posición puede quedar guardada únicamente en este dispositivo para no volver a pedírtela; puedes revocar el permiso y borrar los datos locales cuando quieras.", "If you tap \"Use my GPS\", the browser will ask permission for your location. Coordinates are used temporarily to calculate distances and sort Local Stations. They are not sent to our external servers or shared with third parties for advertising or tracking. The last position may be saved only on this device so you're not asked again; you can revoke permission and delete local data anytime.", "Si tu appuies sur « Utiliser mon GPS », le navigateur te demandera la permission pour ta localisation. Les coordonnées sont utilisées temporairement pour calculer les distances et trier les Radios Locales. Elles ne sont pas envoyées à nos serveurs externes ni partagées avec des tiers pour la publicité ou le suivi. La dernière position peut être gardée uniquement sur cet appareil pour ne plus te la demander ; tu peux révoquer la permission et supprimer les données locales quand tu veux.", "Wenn du „Meinen GPS nutzen“ drückst, fragt der Browser nach deinem Standort. Koordinaten werden temporär genutzt, um Entfernungen zu berechnen und lokale Sender zu sortieren. Sie werden nicht an unsere externen Server gesendet oder an Dritte für Werbung oder Tracking weitergegeben. Die letzte Position kann nur auf diesem Gerät gespeichert bleiben, damit du nicht wieder gefragt wirst; du kannst die Erlaubnis widerrufen und lokale Daten jederzeit löschen.", "Se premi \"Usa il mio GPS\", il browser chiederà il permesso per la tua posizione. Le coordinate sono usate temporaneamente per calcolare distanze e ordinare le Emittenti Locali. Non vengono inviate ai nostri server esterni né condivise con terze parti per pubblicità o tracciamento. L'ultima posizione può essere salvata solo su questo dispositivo per non richiederla di nuovo; puoi revocare il permesso e cancellare i dati locali quando vuoi.", "Se tocares em «Usar o meu GPS», o navegador pedirá permissão para a tua localização. As coordenadas são usadas temporariamente para calcular distâncias e ordenar as Emissoras Locais. Não são enviadas para os nossos servidores externos nem partilhadas com terceiros para publicidade ou rastreamento. A última posição pode ficar guardada apenas neste dispositivo para não voltares a ser perguntado; podes revogar a permissão e apagar os dados locais quando quiseres."],
    ["Conexiones necesarias para reproducir", "Connections needed to play", "Connexions nécessaires pour lire", "Verbindungen, die zum Abspielen nötig sind", "Connessioni necessarie per riprodurre", "Ligações necessárias para reproduzir"],
    ,
    ["Canciones, búsquedas y contenido externo", "Songs, searches and external content", "Chansons, recherches et contenu externe", "Songs, Suchen und externe Inhalte", "Canzoni, ricerche e contenuti esterni", "Músicas, buscas e conteúdo externo"],
    ["Para identificar una canción o mostrar su carátula se puede consultar el servicio de metadatos indicado en el reproductor. Los enlaces de letras, Spotify, YouTube Music y webs de emisoras abren servicios independientes, sujetos a sus propias políticas.", "To identify a song or show its cover, the metadata service shown in the player may be queried. Links to lyrics, Spotify, YouTube Music, and station websites open independent services subject to their own policies.", "Pour identifier une chanson ou afficher sa pochette, on peut interroger le service de métadonnées indiqué dans le lecteur. Les liens vers paroles, Spotify, YouTube Music et sites de radios ouvrent des services indépendants, soumis à leurs propres politiques.", "Um einen Song zu identifizieren oder sein Cover anzuzeigen, kann der im Player angezeigte Metadaten-Dienst abgefragt werden. Links zu Texten, Spotify, YouTube Music und Sender-Websites öffnen unabhängige Dienste mit eigenen Richtlinien.", "Per identificare una canzone o mostrare la sua copertina si può consultare il servizio di metadati indicato nel player. I link a testi, Spotify, YouTube Music e siti di emittenti aprono servizi indipendenti, soggetti alle loro politiche.", "Para identificar uma música ou mostrar a sua capa, pode consultar-se o serviço de metadados indicado no leitor. Os links de letras, Spotify, YouTube Music e sites de emissoras abrem serviços independentes, sujeitos às suas próprias políticas."],
    ["Grabaciones y programación", "Recordings and scheduling", "Enregistrements et programmation", "Aufnahmen und Planung", "Registrazioni e programmazione", "Gravações e programação"],
    ["Las grabaciones solo comienzan cuando las inicias tú. Se guardan en este dispositivo y no se suben a ningún servidor. La reproducción programada funciona mientras la web o la aplicación permanezca abierta; el navegador puede exigir una pulsación para activar el sonido.", "Recordings only start when you initiate them. They are saved on this device and not uploaded to any server. Scheduled playback works while the web or app remains open; the browser may require a tap to activate sound.", "Les enregistrements ne commencent que quand tu les lances. Ils sont gardés sur cet appareil et ne sont pas envoyés sur un serveur. La lecture programmée fonctionne tant que le web ou l'appli reste ouverte ; le navigateur peut exiger une interaction pour activer le son.", "Aufnahmen starten erst, wenn du sie startest. Sie werden auf diesem Gerät gespeichert und nicht auf einen Server hochgeladen. Geplante Wiedergabe funktioniert solange das Web oder die App offen ist; der Browser kann eine Interaktion verlangen, um Ton zu aktivieren.", "Le registrazioni iniziano solo quando le avvii tu. Si salvano su questo dispositivo e non vengono caricate su nessun server. La riproduzione programmata funziona finché il web o l'app rimangono aperti; il browser può richiedere un tocco per attivare l'audio.", "As gravações só começam quando as inicias. São guardadas neste dispositivo e não são enviadas para nenhum servidor. A reprodução programada funciona enquanto o web ou a aplicação permanecer aberta; o navegador pode exigir um toque para ativar o som."],
    ["Cookies, caché y eliminación", "Cookies, cache and deletion", "Cookies, cache et suppression", "Cookies, Cache und Löschung", "Cookie, cache ed eliminazione", "Cookies, cache e eliminação"],
    ["La aplicación utiliza localStorage e IndexedDB para recordar tus preferencias y permitir el uso offline. No instala cookies publicitarias ni perfiles de seguimiento. Al borrar los datos de navegación se elimina también la confirmación de este aviso y se repetirá la presentación inicial.", "The app uses localStorage and IndexedDB to remember your preferences and allow offline use. It installs no advertising cookies or tracking profiles. Clearing browsing data also removes this notice's confirmation and the initial onboarding will repeat.", "L'appli utilise localStorage et IndexedDB pour mémoriser tes préférences et permettre l'usage hors ligne. Elle n'installe pas de cookies publicitaires ni de profils de suivi. En effaçant les données de navigation, la confirmation de cet avertissement est aussi supprimée et la présentation initiale se répétera.", "Die App nutzt localStorage und IndexedDB, um deine Einstellungen zu merken und Offline-Nutzung zu ermöglichen. Sie installiert keine Werbe-Cookies oder Tracking-Profile. Beim Löschen der Browserdaten wird auch die Bestätigung dieses Hinweises entfernt und das initiale Onboarding wiederholt sich.", "L'app usa localStorage e IndexedDB per ricordare le tue preferenze e permettere l'uso offline. Non installa cookie pubblicitari né profili di tracciamento. Cancellando i dati di navigazione si rimuove anche la conferma di questo avviso e la presentazione iniziale si ripeterà.", "A aplicação usa localStorage e IndexedDB para lembrar as tuas preferências e permitir o uso offline. Não instala cookies de publicidade nem perfis de rastreamento. Ao apagar os dados de navegação, remove-se também a confirmação deste aviso e a apresentação inicial repetir-se-á."],
    ["Al aceptar, confirmas que has leído esta política y comprendes estas condiciones de uso.", "By accepting, you confirm you have read this policy and understand these terms of use.", "En acceptant, tu confirmes avoir lu cette politique et compris ces conditions d'utilisation.", "Durch Akzeptieren bestätigst du, dass du diese Richtlinie gelesen und diese Nutzungsbedingungen verstanden hast.", "Accettando, confermi di aver letto questa policy e di aver compreso questi termini d'uso.", "Ao aceitar, confirmas que leste esta política e compreendes estes termos de uso."],
    ["Desplázate hasta el final para poder aceptar.", "Scroll to the bottom to accept.", "Fais défiler jusqu'en bas pour pouvoir accepter.", "Scrolle bis zum Ende, um zu akzeptieren.", "Scorri fino in fondo per accettare.", "Desliza até ao fim para poderes aceitar."],
    ["He leído la Política de Privacidad y Uso de Datos", "I have read the Privacy Policy and Data Usage", "J'ai lu la Politique de confidentialité et l'utilisation des données", "Ich habe die Datenschutzrichtlinie und Datennutzung gelesen", "Ho letto l'Informativa sulla privacy e l'utilizzo dei dati", "Li a Política de Privacidade e Uso de Dados"],
    ["NO SE HA ACEPTADO LA POLITICA DE PRIVACIDAD", "PRIVACY POLICY NOT ACCEPTED", "POLITIQUE DE CONFIDENTIALITÉ NON ACCEPTÉE", "DATENSCHUTZRICHTLINIE NICHT AKZEPTIERT", "INFORMATIVA SULLA PRIVACY NON ACCETTATA", "POLÍTICA DE PRIVACIDADE NÃO ACEITE"],
    ["Aceptar y continuar", "Accept and continue", "Accepter et continuer", "Akzeptieren und fortfahren", "Accettare e continuare", "Aceitar e continuar"],
    ["Ajustes", "Settings", "Réglages", "Einstellungen", "Impostazioni", "Definições"],
    ["Idioma", "Language", "Langue", "Sprache", "Lingua", "Idioma"],
    ["Volumen general", "General volume", "Volume général", "Gesamtlautstärke", "Volume generale", "Volume geral"],
    ["🗑️ Limpiar caché", "🗑️ Clear cache", "🗑️ Vider le cache", "🗑️ Cache leeren", "🗑️ Pulisci cache", "🗑️ Limpar cache"],
    ["ℹ️ Sobre la App y privacidad", "ℹ️ About the App and privacy", "ℹ️ À propos de l'appli et confidentialité", "ℹ️ Über die App und Datenschutz", "ℹ️ Info sull'app e privacy", "ℹ️ Sobre a App e privacidade"],
    ["Radio", "Radio", "Radio", "Radio", "Radio", "Rádio"],
    ["🕘 Historial", "🕘 History", "🕘 Historique", "🕘 Verlauf", "🕘 Cronologia", "🕘 Histórico"],
    ["★ Favoritos", "★ Favorites", "★ Favoris", "★ Favoriten", "★ Preferiti", "★ Favoritos"],
    ["⏰ Programar Radio", "⏰ Schedule Radio", "⏰ Programmer la radio", "⏰ Radio planen", "⏰ Programmare Radio", "⏰ Agendar Rádio"],
    ["📲 Pasar a otro dispositivo", "📲 Switch to another device", "📲 Passer à un autre appareil", "📲 Auf anderes Gerät wechseln", "📲 Passa a un altro dispositivo", "📲 Mudar para outro dispositivo"],
    ["📡 Ahora en antena", "📡 Now on air", "📡 À l'antenne", "📡 Jetzt auf Sendung", "📡 Ora in onda", "📡 Agora no ar"],
    ["Recordar automáticamente la última emisora (sin reproducirla)", "Remember the last station automatically (without playing it)", "Retenir automatiquement la dernière radio (sans la lire)", "Letzten Sender automatisch merken (ohne Wiedergabe)", "Ricorda automaticamente l'ultima emittente (senza riprodurla)", "Memorizar automaticamente a última emissora (sem a reproduzir)"],
    ["＋ Añadir emisora", "+ Add station", "+ Ajouter une radio", "+ Sender hinzufügen", "+ Aggiungi emittente", "+ Adicionar emissora"],
    ["📤 Exportar emisoras", "📤 Export stations", "📤 Exporter les radios", "📤 Sender exportieren", "📤 Esporta emittenti", "📤 Exportar emissoras"],
    ,
    ,
    ,
    ,
    ,
    ["Sonar en segundo plano", "Play in background", "Sonner en arrière-plan", "Im Hintergrund spielen", "Suona in background", "Tocar em segundo plano"],
    ["Salir del menú", "Exit menu", "Quitter le menu", "Menü verlassen", "Esci dal menu", "Sair do menu"],
    ["⏰ Programar Radio", "⏰ Schedule Radio", "⏰ Programmer la radio", "⏰ Radio planen", "⏰ Programmare Radio", "⏰ Agendar Rádio"],
    ["La emisora seleccionada empezará a sonar a esa hora mientras la aplicación esté abierta.", "The selected station will start playing at that time while the application is open.", "La radio sélectionnée commencera à jouer à cette heure tant que l'application est ouverte.", "Der gewählte Sender beginnt zu dieser Zeit zu spielen, solange die Anwendung offen ist.", "L'emittente selezionata inizierà a suonare a quell'ora finché l'applicazione rimane aperta.", "A estação selecionada começará a tocar a essa hora enquanto a aplicação estiver aberta."],
    ["Emisora", "Station", "Radio", "Sender", "Emittente", "Emissora"],
    ["Hora de inicio", "Start time", "Heure de début", "Startzeit", "Ora di inizio", "Hora de início"],
    ["No hay ninguna reproducción programada.", "No scheduled playback.", "Aucune lecture programmée.", "Keine geplante Wiedergabe.", "Nessuna riproduzione programmata.", "Nenhuma reprodução agendada."],
    ["Cancelar programación", "Cancel scheduling", "Annuler la programmation", "Planung abbrechen", "Annulla programmazione", "Cancelar agendamento"],
    ["Programar", "Schedule", "Programmer", "Planen", "Programmare", "Agendar"],
    ["⏺ Grabaciones", "⏺ Recordings", "⏺ Enregistrements", "⏺ Aufnahmen", "⏺ Registrazioni", "⏺ Gravações"],
    ["Se guardan solo en este dispositivo. La disponibilidad depende del formato del stream y de los permisos CORS del servidor.", "They are saved only on this device. Availability depends on the stream format and the server's CORS permissions.", "Ils sont gardés uniquement sur cet appareil. La disponibilité dépend du format du flux et des permissions CORS du serveur.", "Sie werden nur auf diesem Gerät gespeichert. Die Verfügbarkeit hängt vom Stream-Format und den CORS-Berechtigungen des Servers ab.", "Si salvano solo su questo dispositivo. La disponibilità dipende dal formato dello stream e dai permessi CORS del server.", "São guardadas apenas neste dispositivo. A disponibilidade depende do formato do stream e das permissões CORS do servidor."],
    ["⏺ Iniciar grabación", "⏺ Start recording", "⏺ Démarrer l'enregistrement", "⏺ Aufnahme starten", "⏺ Avvia registrazione", "⏺ Iniciar gravação"],
    ,
    ,
    ["Buscar emisoras", "Search stations", "Chercher des radios", "Sender suchen", "Cerca emittenti", "Procurar estações"],
    ["Palabra clave", "Keyword", "Mot-clé", "Stichwort", "Parola chiave", "Palavra-chave"],
    ["Nombre, ciudad o palabra clave…", "Name, city or keyword…", "Nom, ville ou mot-clé…", "Name, Stadt oder Stichwort…", "Nome, città o parola chiave…", "Nome, cidade ou palavra-chave…"],
    ["País", "Country", "Pays", "Land", "Paese", "País"],
    ["Todos los países", "All countries", "Tous les pays", "Alle Länder", "Tutti i paesi", "Todos os países"],
    ["Género", "Genre", "Genre", "Genre", "Genere", "Género"],
    ["Todos los géneros", "All genres", "Tous les genres", "Alle Genres", "Tutti i generi", "Todos os géneros"],
    ["Buscar", "Search", "Chercher", "Suchen", "Cerca", "Procurar"],
    ["📺 Buscar en Qué Echan", "📺 Search in What's On", "📺 Chercher dans Qu'est-ce qui passe", "📺 In Was läuft suchen", "📺 Cerca in Cosa danno", "📺 Procurar no Que Passa"],
    ["Buscar país…", "Search country…", "Chercher pays…", "Land suchen…", "Cerca paese…", "Procurar país…"]
  ]);
  /* Dataset Menu / Menú de conjuntos (selección de radio, proxy CORS, etc.) */
  ROWS.push(...[
    ,
    ,
    ["Cerrar", "Close", "Fermer", "Schließen", "Chiudi", "Fechar"],
    ["Cargando conjunto…", "Loading set…", "Chargement du set…", "Set wird geladen…", "Caricamento set…", "A carregar conjunto…"],
    ["El conjunto anterior ya se ha cerrado.", "The previous set has already been closed.", "Le set précédent a déjà été fermé.", "Das vorherige Set wurde bereits geschlossen.", "Il set precedente è già stato chiuso.", "O conjunto anterior já foi fechado."],
    ["Cancelar", "Cancel", "Annuler", "Abbrechen", "Annulla", "Cancelar"],
    ,
    ["Radio", "Radio", "Radio", "Radio", "Radio", "Rádio"],
    ["Elige entre la copia online y las copias offline guardadas.", "Choose between the online copy and saved offline copies.", "Choisis entre la copie en ligne et les copies hors ligne enregistrées.", "Wähle zwischen der Online-Kopie und den gespeicherten Offline-Kopien.", "Scegli tra la copia online e le copie offline salvate.", "Escolhe entre a cópia online e as cópias offline guardadas."],
    ,
    ,
    ,
    ["←", "←", "←", "←", "←", "←"],
    ,
    ["Copia offline de Radio Browser", "Radio Browser offline copy", "Copie hors ligne Radio Browser", "Radio Browser Offline-Kopie", "Copia offline Radio Browser", "Cópia offline Radio Browser"],
    ["Elige una copia o una lista guardada en este navegador.", "Choose a copy or a list saved in this browser.", "Choisis une copie ou une liste enregistrée dans ce navigateur.", "Wähle eine Kopie oder eine in diesem Browser gespeicherte Liste.", "Scegli una copia o una lista salvata in questo browser.", "Escolhe uma cópia ou uma lista guardada neste navegador."],
    ["¿Qué copia de Radio Browser quieres cargar?", "Which Radio Browser copy do you want to load?", "Quelle copie de Radio Browser veux-tu charger ?", "Welche Radio Browser-Kopie möchtest du laden?", "Quale copia di Radio Browser vuoi caricare?", "Qual cópia do Radio Browser queres carregar?"],
    ["Después podrás elegir países y colecciones como siempre.", "Then you can choose countries and collections as usual.", "Ensuite tu pourras choisir pays et collections comme d'habitude.", "Dann kannst du Länder und Sammlungen wie gewohnt wählen.", "Poi potrai scegliere paesi e collezioni come sempre.", "Depois podes escolher países e coleções como sempre."],
    ["🌐", "🌐", "🌐", "🌐", "🌐", "🌐"],
    ["Copia online", "Online copy", "Copie en ligne", "Online-Kopie", "Copia online", "Cópia online"],
    ["Descarga el catálogo actualizado y guárdalo en caché.", "Download the updated catalog and save it to cache.", "Télécharge le catalogue à jour et sauvegarde-le en cache.", "Lade den aktualisierten Katalog herunter und speichere ihn im Cache.", "Scarica il catalogo aggiornato e salvalo in cache.", "Descarrega o catálogo atualizado e guarda-o em cache."],
    ["💾", "💾", "💾", "💾", "💾", "💾"],
    ["Copia offline", "Offline copy", "Copie hors ligne", "Offline-Kopie", "Copia offline", "Cópia offline"],
    ["Usa una copia Parquet disponible sin descargar Radio Browser.", "Use an available Parquet copy without downloading Radio Browser.", "Utilise une copie Parquet disponible sans télécharger Radio Browser.", "Nutze eine verfügbare Parquet-Kopie ohne Radio Browser herunterzuladen.", "Usa una copia Parquet disponibile senza scaricare Radio Browser.", "Usa uma cópia Parquet disponível sem descarregar o Radio Browser."],
    ["Elige qué quieres escuchar", "Choose what you want to listen to", "Choisis ce que tu veux écouter", "Wähle, was du hören möchtest", "Scegli cosa vuoi ascoltare", "Escolhe o que queres ouvir"],
    ["Selecciona antes de descargar.", "Select before downloading.", "Sélectionne avant de télécharger.", "Wähle vor dem Herunterladen.", "Seleziona prima di scaricare.", "Seleciona antes de descarregar."],
    ["🌍", "🌍", "🌍", "🌍", "🌍", "🌍"],
    ["Conjunto completo", "Full set", "Ensemble complet", "Komplettes Set", "Set completo", "Conjunto completo"],
    ["Descarga todo el catálogo. Al elegirlo se desactivan los demás filtros.", "Download the entire catalog. Selecting this disables other filters.", "Télécharge tout le catalogue. Le choisir désactive les autres filtres.", "Lade den gesamten Katalog herunter. Die Auswahl deaktiviert die anderen Filter.", "Scarica tutto il catalogo. Selezionandolo si disattivano gli altri filtri.", "Descarrega todo o catálogo. Ao escolher isto desativam-se os outros filtros."],
    ["Buscando países disponibles…", "Finding available countries…", "Recherche des pays disponibles…", "Suche verfügbare Länder…", "Ricerca paesi disponibili…", "A procurar países disponíveis…"],
    ["Países", "Countries", "Pays", "Länder", "Paesi", "Países"],
    ["Buscar país…", "Search country…", "Chercher pays…", "Land suchen…", "Cerca paese…", "Procurar país…"],
    ["Filtros y colecciones", "Filters and collections", "Filtres et collections", "Filter und Sammlungen", "Filtri e collezioni", "Filtros e coleções"],
    ["Puedes combinar varios. Los géneros se suman y Top 100 limita el resultado final.", "You can combine several. Genres add up and Top 100 limits the final result.", "Tu peux en combiner plusieurs. Les genres s'additionnent et le Top 100 limite le résultat final.", "Du kannst mehrere kombinieren. Genres addieren sich und Top 100 begrenzt das Endergebnis.", "Puoi combinare diversi. I generi si sommano e Top 100 limita il risultato finale.", "Podes combinar vários. Os géneros somam-se e o Top 100 limita o resultado final."],
    ["Elige uno o varios países o filtros.", "Choose one or more countries or filters.", "Choisis un ou plusieurs pays ou filtres.", "Wähle ein oder mehrere Länder oder Filter.", "Scegli uno o più paesi o filtri.", "Escolhe um ou mais países ou filtros."],
    ["Cargar selección", "Load selection", "Charger la sélection", "Auswahl laden", "Carica selezione", "Carregar seleção"],
    ["🛰️ Proxy CORS local (opcional)", "🛰️ Local CORS proxy (optional)", "🛰️ Proxy CORS local (optionnel)", "🛰️ Lokaler CORS-Proxy (optional)", "🛰️ Proxy CORS locale (opzionale)", "🛰️ Proxy CORS local (opcional)"],
    ["Configúralo antes de elegir un conjunto. Se comparte con Opciones y se guarda en este navegador.", "Configure it before choosing a set. It is shared with Options and saved in this browser.", "Configure-le avant de choisir un set. Il est partagé avec les Options et sauvegardé dans ce navigateur.", "Konfiguriere es vor der Set-Auswahl. Es wird mit den Optionen geteilt und in diesem Browser gespeichert.", "Configuralo prima di scegliere un set. È condiviso con Opzioni e salvato in questo browser.", "Configura-o antes de escolher um conjunto. É partilhado com as Opções e guardado neste navegador."],
    ["Dirección del proxy", "Proxy address", "Adresse du proxy", "Proxy-Adresse", "Indirizzo proxy", "Endereço do proxy"],
    ["http://localhost:8000/proxy?url=", "http://localhost:8000/proxy?url=", "http://localhost:8000/proxy?url=", "http://localhost:8000/proxy?url=", "http://localhost:8000/proxy?url=", "http://localhost:8000/proxy?url="],
    ["Cuándo usarlo", "When to use it", "Quand l'utiliser", "Wann es verwenden", "Quando usarlo", "Quando usá-lo"],
    ["Solo si falla la conexión directa", "Only if direct connection fails", "Seulement si la connexion directe échoue", "Nur wenn direkte Verbindung fehlschlägt", "Solo se la connessione diretta fallisce", "Apenas se a ligação direta falhar"],
    ["Listas, metadatos y APIs", "Lists, metadata and APIs", "Listes, métadonnées et APIs", "Listen, Metadaten und APIs", "Liste, metadati e API", "Listas, metadados e APIs"],
    ["También para el audio", "Also for audio", "Aussi pour l'audio", "Auch für Audio", "Anche per l'audio", "Também para o áudio"],
    ["Guardar", "Save", "Enregistrer", "Speichern", "Salva", "Guardar"],
    ["🧪 Probar", "🧪 Test", "🧪 Tester", "🧪 Testen", "🧪 Prova", "🧪 Testar"],
    ["🧹 Quitar", "🧹 Remove", "🧹 Retirer", "🧹 Entfernen", "🧹 Rimuovi", "🧹 Remover"],
    ["Usa la dirección que muestra server.py: localhost en este equipo o su IP local en móvil/iPad. Admite ?url=, una ruta con {url} o una URL base. Sin proxy, las peticiones se hacen directamente.", "Use the address shown by server.py: localhost on this machine or its local IP on mobile/iPad. Supports ?url=, a path with {url}, or a base URL. Without proxy, requests are made directly.", "Utilise l'adresse montrée par server.py : localhost sur cette machine ou son IP locale sur mobile/iPad. Accepte ?url=, un chemin avec {url} ou une URL de base. Sans proxy, les requêtes sont directes.", "Nutze die von server.py angezeigte Adresse: localhost auf diesem Rechner oder seine lokale IP auf Mobilgeräten/iPad. Unterstützt ?url=, einen Pfad mit {url} oder eine Basis-URL. Ohne Proxy werden Anfragen direkt gestellt.", "Usa l'indirizzo mostrato da server.py: localhost su questa macchina o la sua IP locale su mobile/iPad. Supporta ?url=, un percorso con {url} o un URL base. Senza proxy, le richieste sono dirette.", "Usa o endereço que o server.py mostra: localhost neste equipamento ou o seu IP local no telemóvel/iPad. Suporta ?url=, um caminho com {url} ou uma URL base. Sem proxy, os pedidos são feitos diretamente."],
    ["🔄 Buscar de nuevo", "🔄 Search again", "🔄 Chercher à nouveau", "🔄 Erneut suchen", "🔄 Cerca di nuovo", "🔄 Procurar de novo"],
    ["Las copias Parquet incluidas desde /assets o detectadas en /data se abren desde la opción offline de Radio Browser.", "Parquet copies included from /assets or detected in /data are opened from Radio Browser's offline option.", "Les copies Parquet incluses depuis /assets ou détectées dans /data s'ouvrent depuis l'option hors ligne de Radio Browser.", "Parquet-Kopien, die aus /assets enthalten sind oder in /data erkannt werden, werden über die Offline-Option von Radio Browser geöffnet.", "Le copie Parquet incluse da /assets o rilevate in /data si apriscono dall'opzione offline di Radio Browser.", "As cópias Parquet incluídas desde /assets ou detetadas em /data abrem-se a partir da opção offline do Radio Browser."],
    ["📤 Exportar emisoras", "📤 Export stations", "📤 Exporter les radios", "📤 Sender exportieren", "📤 Esporta emittenti", "📤 Exportar emissoras"],
    ["¿Qué exportar?", "What to export?", "Quoi exporter ?", "Was exportieren?", "Cosa esportare?", "O que exportar?"],
    ["Formato", "Format", "Format", "Format", "Formato", "Formato"],
    ["JSON (se puede volver a cargar)", "JSON (can be reloaded)", "JSON (peut être rechargé)", "JSON (kann neu geladen werden)", "JSON (può essere ricaricato)", "JSON (pode ser recarregado)"],
    ["CSV", "CSV", "CSV", "CSV", "CSV", "CSV"],
    ["XML", "XML", "XML", "XML", "XML", "XML"],
    ,
    ,
    ["PLS", "PLS", "PLS", "PLS", "PLS", "PLS"],
    ["TXT", "TXT", "TXT", "TXT", "TXT", "TXT"],
    ["XSPF", "XSPF", "XSPF", "XSPF", "XSPF", "XSPF"],
    ["TTL (Turtle)", "TTL (Turtle)", "TTL (Turtle)", "TTL (Turtle)", "TTL (Turtle)", "TTL (Turtle)"],
    ["Parquet", "Parquet", "Parquet", "Parquet", "Parquet", "Parquet"],
    ["Solo emisoras con stream directo", "Only stations with direct stream", "Seulement radios avec flux direct", "Nur Sender mit direktem Stream", "Solo emittenti con stream diretto", "Apenas estações com stream direto"],
    ["Exportar", "Export", "Exporter", "Exportieren", "Esporta", "Exportar"],
    ["Para copiar favoritas, historial y ecualizador usa «Guardar copia (todo)» en Opciones.", "To copy favorites, history and equalizer use \"Save copy (all)\" in Options.", "Pour copier favoris, historique et égaliseur utilise « Sauvegarder copie (tout) » dans Options.", "Um Favoriten, Verlauf und Equalizer zu kopieren, nutze „Kopie speichern (alles)“ in Optionen.", "Per copiare preferiti, cronologia ed equalizzatore usa «Salva copia (tutto)» in Opzioni.", "Para copiar favoritos, histórico e equalizador usa «Guardar cópia (tudo)» em Opções."]
  ]);
  /* Cobertura final de opciones, estados y mensajes dinámicos. */
  ROWS.push(...[
    ["Controles de reproducción", "Playback controls", "Commandes de lecture", "Wiedergabesteuerung", "Controlli di riproduzione", "Controlos de reprodução"],
    ["Todavía no has reproducido emisoras.", "You haven't played any stations yet.", "Tu n'as encore écouté aucune radio.", "Du hast noch keine Sender wiedergegeben.", "Non hai ancora riprodotto emittenti.", "Ainda não reproduziste estações."],
    ["Todavía no se han detectado canciones.", "No songs have been detected yet.", "Aucun titre n'a encore été détecté.", "Es wurden noch keine Songs erkannt.", "Non è ancora stato rilevato alcun brano.", "Ainda não foram detetadas músicas."],
    ["Navegación de Radio", "Radio navigation", "Navigation Radio", "Radio-Navigation", "Navigazione radio", "Navegação de rádio"],
    ,
    ["Abrir detalles de la aplicación", "Open app details", "Ouvrir les détails de l'application", "App-Details öffnen", "Apri i dettagli dell'app", "Abrir detalhes da aplicação"],
    ,
    ["Las copias Parquet incluidas desde", "Parquet copies included from", "Les copies Parquet incluses depuis", "Enthaltene Parquet-Kopien aus", "Le copie Parquet incluse da", "As cópias Parquet incluídas de"],
    ["o detectadas en", "or detected in", "ou détectées dans", "oder erkannt in", "o rilevate in", "ou detetadas em"],
    ["se abren desde la opción offline de Radio Browser.", "are opened from Radio Browser's offline option.", "s'ouvrent depuis l'option hors ligne de Radio Browser.", "werden über die Offline-Option von Radio Browser geöffnet.", "si aprono dall'opzione offline di Radio Browser.", "abrem-se através da opção offline do Radio Browser."],
    ["El archivo Parquet está incompleto o dañado: no tiene un cierre PAR1 válido. Vuelve a exportarlo; no se han modificado sus datos", "The Parquet file is incomplete or damaged: it does not have a valid PAR1 footer. Export it again; its data has not been modified", "Le fichier Parquet est incomplet ou endommagé : sa terminaison PAR1 n'est pas valide. Exporte-le à nouveau ; ses données n'ont pas été modifiées", "Die Parquet-Datei ist unvollständig oder beschädigt: Sie hat keinen gültigen PAR1-Abschluss. Exportiere sie erneut; ihre Daten wurden nicht verändert", "Il file Parquet è incompleto o danneggiato: non ha un footer PAR1 valido. Esportalo di nuovo; i suoi dati non sono stati modificati", "O ficheiro Parquet está incompleto ou danificado: não tem um rodapé PAR1 válido. Exporta-o novamente; os seus dados não foram alterados"],
    ,
    ["Introduce una duración válida", "Enter a valid duration", "Saisis une durée valide", "Gib eine gültige Dauer ein", "Inserisci una durata valida", "Introduz uma duração válida"],
    ["Diálogo", "Dialog", "Boîte de dialogue", "Dialogfeld", "Finestra di dialogo", "Caixa de diálogo"],
    ["· añadida por ti", "· added by you", "· ajoutée par toi", "· von dir hinzugefügt", "· aggiunta da te", "· adicionada por ti"],
    ["Vaciar caché e historiales", "Clear cache and histories", "Vider le cache et les historiques", "Cache und Verläufe leeren", "Svuota cache e cronologie", "Limpar cache e históricos"],
    ["Se borrarán los catálogos descargados, el historial de canciones y las emisoras recientes. ¿Quieres descargar antes una copia de los dos historiales?", "Downloaded catalogues, song history and recent stations will be deleted. Do you want to download a copy of both histories first?", "Les catalogues téléchargés, l'historique des titres et les radios récentes seront supprimés. Veux-tu d'abord télécharger une copie des deux historiques ?", "Heruntergeladene Kataloge, Song-Verlauf und zuletzt gehörte Sender werden gelöscht. Möchtest du vorher eine Kopie beider Verläufe herunterladen?", "I cataloghi scaricati, la cronologia dei brani e le emittenti recenti verranno eliminati. Vuoi prima scaricare una copia di entrambe le cronologie?", "Os catálogos transferidos, o histórico de músicas e as estações recentes serão eliminados. Queres transferir primeiro uma cópia dos dois históricos?"],
    ["Caché e historiales vaciados", "Cache and histories cleared", "Cache et historiques vidés", "Cache und Verläufe geleert", "Cache e cronologie svuotate", "Cache e históricos limpos"],
    ["¿Quieres descargar una copia de los datos existentes antes de borrarlos?", "Do you want to download a copy of the existing data before deleting it?", "Veux-tu télécharger une copie des données existantes avant de les supprimer ?", "Möchtest du eine Kopie der vorhandenen Daten herunterladen, bevor du sie löschst?", "Vuoi scaricare una copia dei dati esistenti prima di eliminarli?", "Queres transferir uma cópia dos dados existentes antes de os apagar?"],
    ["· no envía X-Final-Url; algunas redirecciones pueden fallar", "· does not send X-Final-Url; some redirects may fail", "· n'envoie pas X-Final-Url ; certaines redirections peuvent échouer", "· sendet kein X-Final-Url; einige Weiterleitungen können fehlschlagen", "· non invia X-Final-Url; alcuni reindirizzamenti potrebbero non riuscire", "· não envia X-Final-Url; alguns redirecionamentos podem falhar"],
    ["✅ Proxy guardado", "✅ Proxy saved", "✅ Proxy enregistré", "✅ Proxy gespeichert", "✅ Proxy salvato", "✅ Proxy guardado"],
    ["📍 Ubicación GPS guardada. Buscando el nombre de tu ciudad…", "📍 GPS location saved. Looking up your city name…", "📍 Position GPS enregistrée. Recherche du nom de ta ville…", "📍 GPS-Position gespeichert. Der Name deiner Stadt wird gesucht…", "📍 Posizione GPS salvata. Ricerca del nome della tua città…", "📍 Localização GPS guardada. A procurar o nome da tua cidade…"],
    ["Emisoras de todo el mundo · stream y playlist", "Stations from around the world · stream and playlist", "Radios du monde entier · flux et playlist", "Sender aus aller Welt · Stream and Playlist", "Emittenti da tutto il mondo · stream e playlist", "Estações de todo o mundo · stream e playlist"],
    ["Elige al menos un país o filtro", "Choose at least one country or filter", "Choisis au moins un pays ou un filtre", "Wähle mindestens ein Land oder einen Filter", "Scegli almeno un paese o un filtro", "Escolhe pelo menos um país ou filtro"],
    ["Radio Browser no encontró emisoras con esa selección", "Radio Browser found no stations for that selection", "Radio Browser n'a trouvé aucune radio pour cette sélection", "Radio Browser hat für diese Auswahl keine Sender gefunden", "Radio Browser non ha trovato emittenti per questa selezione", "O Radio Browser não encontrou estações para essa seleção"],
    ["sin emisoras válidas", "no valid stations", "aucune radio valide", "keine gültigen Sender", "nessuna emittente valida", "sem estações válidas"],
    ["No se encontraron países", "No countries found", "Aucun pays trouvé", "Keine Länder gefunden", "Nessun paese trovato", "Nenhum país encontrado"],
    ["país", "country", "pays", "Land", "paese", "país"],
    ["países", "countries", "pays", "Länder", "paesi", "países"],
    ["filtro", "filter", "filtre", "Filter", "filtro", "filtro"],
    ["filtros", "filters", "filtres", "Filter", "filtri", "filtros"],
    ["Se cargará el catálogo completo; los demás filtros están desactivados.", "The full catalogue will be loaded; the other filters are disabled.", "Le catalogue complet sera chargé ; les autres filtres sont désactivés.", "Der vollständige Katalog wird geladen; die anderen Filter sind deaktiviert.", "Verrà caricato il catalogo completo; gli altri filtri sono disattivati.", "Será carregado o catálogo completo; os restantes filtros estão desativados."],
    ["en todos los países", "in all countries", "dans tous les pays", "in allen Ländern", "in tutti i paesi", "em todos os países"],
    ["Elige uno o varios países o filtros, o marca «Conjunto completo».", "Choose one or more countries or filters, or select “Full set”.", "Choisis un ou plusieurs pays ou filtres, ou coche « Ensemble complet ».", "Wähle ein oder mehrere Länder oder Filter oder markiere „Vollständiger Datensatz“.", "Scegli uno o più paesi o filtri oppure seleziona «Set completo».", "Escolhe um ou vários países ou filtros, ou marca «Conjunto completo»."],
    ["Radio Browser · elige países y colecciones antes de descargar.", "Radio Browser · choose countries and collections before downloading.", "Radio Browser · choisis des pays et des collections avant de télécharger.", "Radio Browser · wähle vor dem Herunterladen Länder und Sammlungen aus.", "Radio Browser · scegli paesi e collezioni prima di scaricare.", "Radio Browser · escolhe países e coleções antes de transferir."],
    ["No hay copias offline disponibles. Añade un archivo Parquet desde una carpeta o vuelve y elige la copia online.", "No offline copies are available. Add a Parquet file from a folder or go back and choose the online copy.", "Aucune copie hors ligne n'est disponible. Ajoute un fichier Parquet depuis un dossier ou reviens choisir la copie en ligne.", "Keine Offline-Kopien verfügbar. Füge eine Parquet-Datei aus einem Ordner hinzu oder gehe zurück und wähle die Online-Kopie.", "Nessuna copia offline disponibile. Aggiungi un file Parquet da una cartella o torna indietro e scegli la copia online.", "Não há cópias offline disponíveis. Adiciona um ficheiro Parquet a partir de uma pasta ou volta atrás e escolhe a cópia online."],
    ["Carga cancelada: no hay ningún conjunto activo", "Loading cancelled: no set is active", "Chargement annulé : aucun ensemble n'est actif", "Laden abgebrochen: Kein Datensatz ist aktiv", "Caricamento annullato: nessun set attivo", "Carregamento cancelado: não existe nenhum conjunto ativo"],
    ["No se encontró el contenido de este conjunto: añádelo de nuevo", "This set's content could not be found: add it again", "Le contenu de cet ensemble est introuvable : ajoute-le à nouveau", "Der Inhalt dieses Datensatzes wurde nicht gefunden: Füge ihn erneut hinzu", "Impossibile trovare il contenuto di questo set: aggiungilo di nuovo", "Não foi possível encontrar o conteúdo deste conjunto: adiciona-o novamente"],
    ["incluido en la compilación ·", "included in the build ·", "inclus dans la compilation ·", "im Build enthalten ·", "incluso nella build ·", "incluído na compilação ·"],
    ["Lista filtrada ·", "Filtered list ·", "Liste filtrée ·", "Gefilterte Liste ·", "Lista filtrata ·", "Lista filtrada ·"],
    ["La caché no se borrará sola", "The cache will not clear itself", "Le cache ne se videra pas automatiquement", "Der Cache wird nicht automatisch gelöscht", "La cache non si svuoterà automaticamente", "A cache não será limpa automaticamente"]
  ]);
  ROWS.push(...[
    ,
    ,
    ,
    ["listas:", "lists:", "listes :", "Listen:", "liste:", "listas:"],
    ["HLS.js no permite configurar su cargador", "HLS.js does not allow its loader to be configured", "HLS.js ne permet pas de configurer son chargeur", "HLS.js erlaubt keine Konfiguration seines Loaders", "HLS.js non consente di configurare il suo caricatore", "O HLS.js não permite configurar o seu carregador"],
    ["Consultando los títulos que publica la emisora…", "Checking the titles published by the station…", "Consultation des titres publiés par la radio…", "Die vom Sender veröffentlichten Titel werden abgefragt…", "Consultazione dei titoli pubblicati dall'emittente…", "A consultar os títulos publicados pela estação…"],
    ["La emisora no publica títulos o su servidor no permite leerlos desde el navegador.", "The station does not publish titles or its server does not allow the browser to read them.", "La radio ne publie pas de titres ou son serveur ne permet pas au navigateur de les lire.", "Der Sender veröffentlicht keine Titel oder sein Server erlaubt dem Browser nicht, sie zu lesen.", "L'emittente non pubblica titoli o il suo server non consente al browser di leggerli.", "A estação não publica títulos ou o seu servidor não permite que o navegador os leia."],
    ["Esta señal HLS no expone los títulos de la emisora.", "This HLS stream does not expose the station's titles.", "Ce flux HLS n'expose pas les titres de la radio.", "Dieser HLS-Stream stellt die Titel des Senders nicht bereit.", "Questo flusso HLS non espone i titoli dell'emittente.", "Este sinal HLS não expõe os títulos da estação."],
    ["conectando por proxy …", "connecting via proxy …", "connexion via le proxy …", "Verbindung über Proxy …", "connessione tramite proxy …", "a ligar através do proxy …"],
    ["a través del proxy", "via the proxy", "via le proxy", "über den Proxy", "tramite il proxy", "através do proxy"],
    ["probando con el proxy …", "trying the proxy …", "essai avec le proxy …", "Proxy wird ausprobiert …", "prova con il proxy …", "a experimentar o proxy …"],
    ["probando conexión directa …", "trying a direct connection …", "essai de connexion directe …", "Direktverbindung wird ausprobiert …", "prova della connessione diretta …", "a experimentar a ligação direta …"],
    ,
    ["Cambia su nombre, tipo o guía. También puedes sustituir el archivo conservando la misma lista.", "Change its name, type or guide. You can also replace the file while keeping the same list.", "Modifie son nom, son type ou son guide. Tu peux aussi remplacer le fichier en conservant la même liste.", "Ändere Namen, Typ oder Guide. Du kannst auch die Datei ersetzen und dieselbe Liste behalten.", "Cambia nome, tipo o guida. Puoi anche sostituire il file mantenendo la stessa lista.", "Altera o nome, tipo ou guia. Também podes substituir o ficheiro mantendo a mesma lista."],
    ["Cambia su nombre, enlace, tipo o guía. La lista se actualiza sin borrarla ni volver a añadirla.", "Change its name, link, type or guide. The list is updated without deleting or adding it again.", "Modifie son nom, son lien, son type ou son guide. La liste est mise à jour sans être supprimée ni ajoutée à nouveau.", "Ändere Namen, Link, Typ oder Guide. Die Liste wird aktualisiert, ohne sie zu löschen oder erneut hinzuzufügen.", "Cambia nome, link, tipo o guida. La lista viene aggiornata senza eliminarla né aggiungerla di nuovo.", "Altera o nome, ligação, tipo ou guia. A lista é atualizada sem a apagar nem voltar a adicionar."],
    ["Archivo de esta lista (usa el botón inferior para sustituirlo)", "File for this list (use the button below to replace it)", "Fichier de cette liste (utilise le bouton inférieur pour le remplacer)", "Datei dieser Liste (zum Ersetzen die Schaltfläche unten verwenden)", "File di questa lista (usa il pulsante in basso per sostituirlo)", "Ficheiro desta lista (usa o botão inferior para o substituir)"],
    ["📂 Sustituir esta lista desde un archivo", "📂 Replace this list from a file", "📂 Remplacer cette liste depuis un fichier", "📂 Diese Liste aus einer Datei ersetzen", "📂 Sostituisci questa lista da un file", "📂 Substituir esta lista a partir de um ficheiro"],
    ,
    ["Cada lista que descargas se guarda aquí, en el almacenamiento del navegador, y se recupera sola si se borra la caché.", "Every list you download is saved here in browser storage and restored automatically if the cache is cleared.", "Chaque liste téléchargée est enregistrée ici, dans le stockage du navigateur, et restaurée automatiquement si le cache est effacé.", "Jede heruntergeladene Liste wird hier im Browserspeicher gesichert und nach dem Löschen des Caches automatisch wiederhergestellt.", "Ogni lista scaricata viene salvata qui, nell'archivio del browser, e ripristinata automaticamente se la cache viene cancellata.", "Cada lista transferida é guardada aqui, no armazenamento do navegador, e recuperada automaticamente se a cache for limpa."],
    ["Este navegador no permite guardar archivos en segundo plano: usa «Descargar carpetas (.zip)».", "This browser cannot save files in the background: use “Download folders (.zip)”.", "Ce navigateur ne permet pas d'enregistrer des fichiers en arrière-plan : utilise « Télécharger les dossiers (.zip) ».", "Dieser Browser kann Dateien nicht im Hintergrund speichern: Verwende „Ordner herunterladen (.zip)“.", "Questo browser non consente di salvare file in background: usa «Scarica cartelle (.zip)».", "Este navegador não permite guardar ficheiros em segundo plano: usa «Transferir pastas (.zip)»."],
    ["(toca «Reactivar» para dar permiso)", "(tap “Reactivate” to grant permission)", "(touche « Réactiver » pour donner la permission)", "(tippe auf „Reaktivieren“, um die Berechtigung zu erteilen)", "(tocca «Riattiva» per concedere il permesso)", "(toca em «Reativar» para dar permissão)"],
    ["Todavía no hay listas descargadas", "No lists have been downloaded yet", "Aucune liste n'a encore été téléchargée", "Noch keine Listen heruntergeladen", "Non ci sono ancora liste scaricate", "Ainda não há listas transferidas"],
    ,
    ["No hay señales que exportar con esa selección", "There are no streams to export with that selection", "Aucun flux à exporter avec cette sélection", "Mit dieser Auswahl gibt es keine Streams zum Exportieren", "Non ci sono flussi da esportare con questa selezione", "Não há sinais para exportar com essa seleção"],
    ["mañana", "tomorrow", "demain", "morgen", "domani", "amanhã"],
    ["¿Borrar el historial de canciones de LISTAS RADIO?", "Delete the LISTAS RADIO song history?", "Supprimer l'historique des titres de LISTAS RADIO ?", "Song-Verlauf von LISTAS RADIO löschen?", "Eliminare la cronologia dei brani di LISTAS RADIO?", "Apagar o histórico de músicas de LISTAS RADIO?"],
    ["Todavía no hay canciones que copiar", "There are no songs to copy yet", "Il n'y a pas encore de titres à copier", "Es gibt noch keine Songs zum Kopieren", "Non ci sono ancora brani da copiare", "Ainda não há músicas para copiar"],
    ["Este navegador no permite copiar automáticamente", "This browser cannot copy automatically", "Ce navigateur ne permet pas de copier automatiquement", "Dieser Browser kann nicht automatisch kopieren", "Questo browser non consente di copiare automaticamente", "Este navegador não permite copiar automaticamente"]
  ]);
  ROWS.push(...[
    ["■ Detener y guardar", "■ Stop and save", "■ Arrêter et enregistrer", "■ Stopp und speichern", "■ Ferma e salva", "■ Parar e guardar"],
    ["La grabación se ha interrumpido.", "The recording was interrupted.", "L'enregistrement a été interrompu.", "Die Aufnahme wurde unterbrochen.", "La registrazione è stata interrotta.", "A gravação foi interrompida."],
    ["No se pudo capturar audio de esta señal.", "Audio could not be captured from this stream.", "Impossible de capturer l'audio de ce flux.", "Audio von diesem Stream konnte nicht aufgenommen werden.", "Impossibile acquisire audio da questo flusso.", "Não foi possível captar áudio deste sinal."],
    ["Grabación guardada en este dispositivo.", "Recording saved on this device.", "Enregistrement sauvegardé sur cet appareil.", "Aufnahme auf diesem Gerät gespeichert.", "Registrazione salvata su questo dispositivo.", "Gravação guardada neste dispositivo."],
    ["No hay espacio suficiente para guardar esta grabación. Borra alguna o descárgala antes.", "There is not enough space to save this recording. Delete another recording or download it first.", "L'espace est insuffisant pour sauvegarder cet enregistrement. Supprime-en un autre ou télécharge-le d'abord.", "Nicht genug Speicherplatz für diese Aufnahme. Lösche eine andere oder lade sie zuerst herunter.", "Spazio insufficiente per salvare questa registrazione. Eliminane un'altra o scaricala prima.", "Não há espaço suficiente para guardar esta gravação. Apaga outra ou transfere-a primeiro."],
    ["Esta señal no permite la captura. Prueba otra emisora o un navegador compatible.", "This stream cannot be captured. Try another station or a compatible browser.", "Ce flux ne permet pas la capture. Essaie une autre radio ou un navigateur compatible.", "Dieser Stream kann nicht aufgenommen werden. Probiere einen anderen Sender oder einen kompatiblen Browser.", "Questo flusso non consente l'acquisizione. Prova un'altra emittente o un browser compatibile.", "Este sinal não permite a captação. Experimenta outra estação ou um navegador compatível."],
    ["Grabando", "Recording", "Enregistrement", "Aufnahme", "Registrazione", "A gravar"],
    ["Grabación en pausa", "Recording paused", "Enregistrement en pause", "Aufnahme pausiert", "Registrazione in pausa", "Gravação em pausa"],
    ["Guardando…", "Saving…", "Enregistrement…", "Speichern…", "Salvataggio…", "A guardar…"],
    ["Iniciar grabación", "Start recording", "Démarrer l'enregistrement", "Aufnahme starten", "Avvia registrazione", "Iniciar gravação"],
    ["Pausar grabación", "Pause recording", "Mettre l'enregistrement en pause", "Aufnahme pausieren", "Metti in pausa la registrazione", "Pausar gravação"],
    ["Reanudar grabación", "Resume recording", "Reprendre l'enregistrement", "Aufnahme fortsetzen", "Riprendi la registrazione", "Retomar gravação"],
    ["Detener y guardar", "Stop and save", "Arrêter et enregistrer", "Stopp und speichern", "Ferma e salva", "Parar e guardar"],
    ["Compartir emisora", "Share station", "Partager la radio", "Sender teilen", "Condividi emittente", "Partilhar emissora"],
    ,
    ["Compartir con otra app…", "Share with another app…", "Partager avec une autre appli…", "Mit einer anderen App teilen…", "Condividi con un'altra app…", "Partilhar com outra aplicação…"],
    ["Copiar texto", "Copy text", "Copier le texte", "Text kopieren", "Copia testo", "Copiar texto"],
    ["Copiar texto para compartir", "Copy text to share", "Copier le texte à partager", "Text zum Teilen kopieren", "Copia testo da condividere", "Copiar texto para partilhar"],
    ,
    ["El mapa no respondió a tiempo.", "The map did not respond in time.", "La carte n'a pas répondu à temps.", "Die Karte hat nicht rechtzeitig geantwortet.", "La mappa non ha risposto in tempo.", "O mapa não respondeu a tempo."],
    ["Las 100 más votadas; con países, el top de tu selección.", "The 100 most voted; with countries, the top of your selection.", "Les 100 mieux notées ; avec des pays, le meilleur de ta sélection.", "Die 100 bestbewerteten; mit Ländern die Top-Auswahl deiner Auswahl.", "Le 100 più votate; con i paesi, le migliori della tua selezione.", "As 100 mais votadas; com países, o top da tua seleção."],
    ["Emisoras que identifican su programación como continua.", "Stations that describe their programming as continuous.", "Radios qui décrivent leur programmation comme continue.", "Sender, die ihr Programm als durchgehend kennzeichnen.", "Emittenti che descrivono la propria programmazione come continua.", "Estações que identificam a sua programação como contínua."],
    ["Clásica", "Classical", "Classique", "Klassik", "Classica", "Clássica"],
    ["Música clásica y ópera.", "Classical music and opera.", "Musique classique et opéra.", "Klassische Musik und Oper.", "Musica classica e opera.", "Música clássica e ópera."],
    ["Electrónica", "Electronic", "Électronique", "Elektronisch", "Elettronica", "Eletrónica"],
    ["Dance, techno y música electrónica.", "Dance, techno and electronic music.", "Dance, techno et musique électronique.", "Dance, Techno und elektronische Musik.", "Dance, techno e musica elettronica.", "Dance, techno e música eletrónica."],
    ["Actualidad e información.", "News and information.", "Actualités et informations.", "Nachrichten und Informationen.", "Attualità e informazione.", "Atualidade e informação."],
    ["XML no válido", "Invalid XML", "XML non valide", "Ungültiges XML", "XML non valido", "XML inválido"],
    ["el archivo está vacío", "the file is empty", "le fichier est vide", "die Datei ist leer", "il file è vuoto", "o ficheiro está vazio"],
    ["no contiene enlaces HTTP/HTTPS válidos", "contains no valid HTTP/HTTPS links", "ne contient aucun lien HTTP/HTTPS valide", "enthält keine gültigen HTTP/HTTPS-Links", "non contiene link HTTP/HTTPS validi", "não contém ligações HTTP/HTTPS válidas"],
    ["no hay enlaces válidos para exportar", "there are no valid links to export", "il n'y a aucun lien valide à exporter", "es gibt keine gültigen Links zum Exportieren", "non ci sono link validi da esportare", "não há ligações válidas para exportar"],
    ["No hay emisoras con coordenadas o un país reconocido que coincidan con los filtros actuales.", "No stations with coordinates or a recognized country match the current filters.", "Aucune radio avec coordonnées ou pays reconnu ne correspond aux filtres actuels.", "Keine Sender mit Koordinaten oder einem erkannten Land entsprechen den aktuellen Filtern.", "Nessuna emittente con coordinate o un paese riconosciuto corrisponde ai filtri attuali.", "Nenhuma estação com coordenadas ou um país reconhecido corresponde aos filtros atuais."],
    ["emisora añadida", "station added", "radio ajoutée", "Sender hinzugefügt", "emittente aggiunta", "estação adicionada"],
    ["emisoras añadidas", "stations added", "radios ajoutées", "Sender hinzugefügt", "emittenti aggiunte", "estações adicionadas"],
    ["No hay coordenadas ni países reconocidos que mostrar en este conjunto.", "There are no coordinates or recognized countries to show in this set.", "Il n'y a ni coordonnées ni pays reconnus à afficher dans cet ensemble.", "In diesem Datensatz gibt es keine Koordinaten oder erkannten Länder anzuzeigen.", "Non ci sono coordinate né paesi riconosciuti da mostrare in questo set.", "Não há coordenadas nem países reconhecidos para mostrar neste conjunto."],
    ["La duración debe ser 15, 30, 45 o 60 minutos", "Duration must be 15, 30, 45 or 60 minutes", "La durée doit être de 15, 30, 45 ou 60 minutes", "Die Dauer muss 15, 30, 45 oder 60 Minuten betragen", "La durata deve essere di 15, 30, 45 o 60 minuti", "A duração deve ser de 15, 30, 45 ou 60 minutos"],
    ,
    ,
    ,
    ,
    ["No se pudo cargar el mapa. Comprueba la conexión y vuelve a abrirlo.", "The map could not be loaded. Check your connection and open it again.", "Impossible de charger la carte. Vérifie la connexion et rouvre-la.", "Die Karte konnte nicht geladen werden. Prüfe die Verbindung und öffne sie erneut.", "Impossibile caricare la mappa. Controlla la connessione e riaprila.", "Não foi possível carregar o mapa. Verifica a ligação e volta a abri-lo."],
    ["Geolocalización no disponible", "Geolocation unavailable", "Géolocalisation indisponible", "Geolokalisierung nicht verfügbar", "Geolocalizzazione non disponibile", "Geolocalização indisponível"],
    ["La ubicación GPS necesita HTTPS o localhost. Abre la app en un contexto seguro y vuelve a intentarlo.", "GPS location requires HTTPS or localhost. Open the app in a secure context and try again.", "La position GPS nécessite HTTPS ou localhost. Ouvre l'application dans un contexte sécurisé et réessaie.", "GPS-Standort erfordert HTTPS oder localhost. Öffne die App in einem sicheren Kontext und versuche es erneut.", "La posizione GPS richiede HTTPS o localhost. Apri l'app in un contesto sicuro e riprova.", "A localização GPS requer HTTPS ou localhost. Abre a aplicação num contexto seguro e tenta novamente."],
    ["Permiso de ubicación denegado. Actívalo para esta app en los ajustes del navegador y vuelve a intentarlo.", "Location permission denied. Enable it for this app in your browser settings and try again.", "Autorisation de localisation refusée. Active-la pour cette application dans les réglages du navigateur et réessaie.", "Standortberechtigung verweigert. Aktiviere sie für diese App in den Browsereinstellungen und versuche es erneut.", "Permesso di localizzazione negato. Attivalo per questa app nelle impostazioni del browser e riprova.", "Permissão de localização negada. Ativa-a para esta aplicação nas definições do navegador e tenta novamente."],
    ["El GPS ha tardado demasiado. Sal al exterior o activa la ubicación del dispositivo y vuelve a intentarlo.", "GPS took too long. Go outside or enable device location and try again.", "Le GPS a mis trop de temps. Sors ou active la localisation de l'appareil, puis réessaie.", "GPS hat zu lange gedauert. Gehe nach draußen oder aktiviere den Gerätestandort und versuche es erneut.", "Il GPS ha impiegato troppo tempo. Vai all'aperto o attiva la localizzazione del dispositivo e riprova.", "O GPS demorou demasiado. Vai para o exterior ou ativa a localização do dispositivo e tenta novamente."],
    ["No se pudo obtener tu ubicación. Comprueba que el GPS y los servicios de localización estén activados.", "Your location could not be obtained. Check that GPS and location services are enabled.", "Impossible d'obtenir ta position. Vérifie que le GPS et les services de localisation sont activés.", "Dein Standort konnte nicht ermittelt werden. Prüfe, ob GPS und Ortungsdienste aktiviert sind.", "Impossibile ottenere la tua posizione. Controlla che GPS e servizi di localizzazione siano attivi.", "Não foi possível obter a tua localização. Verifica se o GPS e os serviços de localização estão ativados."]
  ]);
  PATS.push(...[
    ["^El parquet usa la compresión ([A-Z0-9]+) y no se pudo cargar su descompresor$", "The Parquet file uses $1 compression and its decompressor could not be loaded", "Le fichier Parquet utilise la compression $1 et son décompresseur n'a pas pu être chargé", "Die Parquet-Datei verwendet $1-Komprimierung und ihr Dekomprimierer konnte nicht geladen werden", "Il file Parquet usa la compressione $1 e non è stato possibile caricare il suo decompressore", "O ficheiro Parquet usa compressão $1 e não foi possível carregar o seu descompressor"],
    ["^✅ El proxy funciona \\((\\d+) ms\\) · no envía X-Final-Url; algunas redirecciones pueden fallar$", "✅ Proxy works ($1 ms) · does not send X-Final-Url; some redirects may fail", "✅ Le proxy fonctionne ($1 ms) · n'envoie pas X-Final-Url ; certaines redirections peuvent échouer", "✅ Proxy funktioniert ($1 ms) · sendet kein X-Final-Url; einige Weiterleitungen können fehlschlagen", "✅ Il proxy funziona ($1 ms) · non invia X-Final-Url; alcuni reindirizzamenti potrebbero non riuscire", "✅ O proxy funciona ($1 ms) · não envia X-Final-Url; alguns redirecionamentos podem falhar"],
    ["^✅ El proxy funciona \\((\\d+) ms\\)$", "✅ Proxy works ($1 ms)", "✅ Le proxy fonctionne ($1 ms)", "✅ Proxy funktioniert ($1 ms)", "✅ Il proxy funziona ($1 ms)", "✅ O proxy funciona ($1 ms)"],
    ["^❌ No responde o no añade las cabeceras CORS \\((.*)\\)$", "❌ No response or CORS headers not added ($1)", "❌ Aucune réponse ou en-têtes CORS non ajoutés ($1)", "❌ Keine Antwort oder CORS-Header nicht hinzugefügt ($1)", "❌ Nessuna risposta o header CORS non aggiunti ($1)", "❌ Sem resposta ou cabeçalhos CORS não adicionados ($1)"],
    ["^el proxy respondió (\\d+)$", "the proxy responded $1", "le proxy a répondu $1", "der Proxy hat mit $1 geantwortet", "il proxy ha risposto $1", "o proxy respondeu $1"],
    ["^Programada: (.+) · (.+)$", "Scheduled: $1 · $2", "Programmée : $1 · $2", "Geplant: $1 · $2", "Programmata: $1 · $2", "Agendada: $1 · $2"],
    ["^Grabando (.+)…$", "Recording $1…", "Enregistrement de $1…", "$1 wird aufgenommen…", "Registrazione di $1…", "A gravar $1…"],
    ["^Descargar (.+)$", "Download $1", "Télécharger $1", "$1 herunterladen", "Scarica $1", "Transferir $1"],
    ["^Borrar (.+)$", "Delete $1", "Supprimer $1", "$1 löschen", "Elimina $1", "Apagar $1"],
    ["^Se cargarán ([\\d.,\\s]+) (país|países) y ([\\d.,\\s]+) (filtro|filtros)\\.$", "Will load $1 $2 and $3 $4.", "Chargement de $1 $2 et de $3 $4.", "$1 $2 und $3 $4 werden geladen.", "Verranno caricati $1 $2 e $3 $4.", "Serão carregados $1 $2 e $3 $4."],
    ["^Se cargarán ([\\d.,\\s]+) (país|países)\\.$", "Will load $1 $2.", "Chargement de $1 $2.", "$1 $2 werden geladen.", "Verranno caricati $1 $2.", "Serão carregados $1 $2."],
    ["^Se cargarán ([\\d.,\\s]+) (filtro|filtros) en todos los países\\.$", "Will load $1 $2 in all countries.", "Chargement de $1 $2 dans tous les pays.", "$1 $2 aus allen Ländern werden geladen.", "Verranno caricati $1 $2 in tutti i paesi.", "Serão carregados $1 $2 em todos os países."],
    ["^\\((\\d+) seleccionados\\)$", "($1 selected)", "($1 sélectionnés)", "($1 ausgewählt)", "($1 selezionati)", "($1 selecionados)"],
    ["^🧹 La caché se borrará tras (.+) sin usar la app$", "🧹 Cache will be cleared after $1 without using the app", "🧹 Le cache sera vidé après $1 sans utiliser l'application", "🧹 Der Cache wird nach $1 ohne App-Nutzung gelöscht", "🧹 La cache verrà cancellata dopo $1 senza usare l'app", "🧹 A cache será limpa após $1 sem usar a aplicação"],
    ["^🧹 Caché borrada: llevabas (\\d+) días sin usar la app$", "🧹 Cache cleared: you had not used the app for $1 days", "🧹 Cache vidé : tu n'avais pas utilisé l'application depuis $1 jours", "🧹 Cache gelöscht: Du hattest die App $1 Tage nicht verwendet", "🧹 Cache cancellata: non usavi l'app da $1 giorni", "🧹 Cache limpa: não usavas a aplicação há $1 dias"],
    ,
    ["^✅ ([\\d.,\\s]+) lista\\(s\\) importada\\(s\\)$", "✅ $1 list(s) imported", "✅ $1 liste(s) importée(s)", "✅ $1 Liste(n) importiert", "✅ $1 lista/e importata/e", "✅ $1 lista(s) importada(s)"],
    ["^([\\d.,\\s]+) ya existía\\(n\\)$", "$1 already existed", "$1 existait déjà", "$1 bereits vorhanden", "$1 già esistente/i", "$1 já existia(m)"],
    ["^([\\d.,\\s]+) error\\(es\\)$", "$1 error(s)", "$1 erreur(s)", "$1 Fehler", "$1 errore/i", "$1 erro(s)"],
    ["^📤 ([\\d.,\\s]+) señal\\(es\\) exportada\\(s\\)$", "📤 $1 stream(s) exported", "📤 $1 flux exporté(s)", "📤 $1 Stream(s) exportiert", "📤 $1 flusso/i esportato/i", "📤 $1 sinal/is exportado(s)"],
    ["^Mostrar (\\d+) más · quedan (\\d+)$", "Show $1 more · $2 remaining", "Afficher $1 de plus · il en reste $2", "$1 weitere anzeigen · $2 übrig", "Mostra altri $1 · ne restano $2", "Mostrar mais $1 · restam $2"],
    ["^Apagado automático en (.+)$", "Automatic shutdown in $1", "Arrêt automatique dans $1", "Automatische Abschaltung in $1", "Spegnimento automatico tra $1", "Desligar automaticamente em $1"],
    ["^El sonido de radio o música se detendrá en (.+)\\.$", "Radio or music audio will stop in $1.", "Le son de la radio ou de la musique s'arrêtera dans $1.", "Radio- oder Musikton stoppt in $1.", "L'audio della radio o della musica si fermerà tra $1.", "O som da rádio ou música irá parar em $1."],
    ["^Descargando Radio Browser… selección ([\\d.,\\s]+) de ([\\d.,\\s]+) · ([\\d.,\\s]+) emisoras$", "Downloading Radio Browser… selection $1 of $2 · $3 stations", "Téléchargement de Radio Browser… sélection $1 sur $2 · $3 radios", "Radio Browser wird heruntergeladen… Auswahl $1 von $2 · $3 Sender", "Download di Radio Browser… selezione $1 di $2 · $3 emittenti", "A transferir o Radio Browser… seleção $1 de $2 · $3 estações"],
    ["^Cargando (.+)…$", "Loading $1…", "Chargement de $1…", "$1 wird geladen…", "Caricamento di $1…", "A carregar $1…"],
    ["^No se pudo descargar (.+) \\((.*)\\) y no hay copia de esta selección$", "Could not download $1 ($2) and there is no copy of this selection", "Impossible de télécharger $1 ($2) et aucune copie de cette sélection n'existe", "$1 ($2) konnte nicht heruntergeladen werden und es gibt keine Kopie dieser Auswahl", "Impossibile scaricare $1 ($2) e non esiste una copia di questa selezione", "Não foi possível transferir $1 ($2) e não existe uma cópia desta seleção"],
    ["^No se pudo cargar la lista de países \\((.*)\\)\\. Puedes probar de nuevo al volver a entrar o usar los filtros mundiales\\.$", "The country list could not be loaded ($1). You can try again by reopening it or use the global filters.", "Impossible de charger la liste des pays ($1). Tu peux réessayer en la rouvrant ou utiliser les filtres mondiaux.", "Die Länderliste konnte nicht geladen werden ($1). Versuche es durch erneutes Öffnen oder verwende die globalen Filter.", "Impossibile caricare la lista dei paesi ($1). Puoi riprovare riaprendola o usare i filtri globali.", "Não foi possível carregar a lista de países ($1). Podes tentar novamente ao voltar a entrar ou usar os filtros globais."],
    ["^❌ No se pudo usar la carpeta:\\s*(.*)$", "❌ The folder could not be used: $1", "❌ Impossible d'utiliser le dossier : $1", "❌ Der Ordner konnte nicht verwendet werden: $1", "❌ Impossibile usare la cartella: $1", "❌ Não foi possível usar a pasta: $1"],
    ["^❌ No se añadió ninguna lista \\(([\\d.,\\s]+) ya existía\\(n\\)\\): (.*)$", "❌ No list was added ($1 already existed): $2", "❌ Aucune liste ajoutée ($1 existait déjà) : $2", "❌ Keine Liste hinzugefügt ($1 bereits vorhanden): $2", "❌ Nessuna lista aggiunta ($1 già esistente/i): $2", "❌ Não foi adicionada nenhuma lista ($1 já existia(m)): $2"],
    ["^❌ No se añadió ninguna lista \\(([\\d.,\\s]+) ya existía\\(n\\)\\)$", "❌ No list was added ($1 already existed)", "❌ Aucune liste ajoutée ($1 existait déjà)", "❌ Keine Liste hinzugefügt ($1 bereits vorhanden)", "❌ Nessuna lista aggiunta ($1 già esistente/i)", "❌ Não foi adicionada nenhuma lista ($1 já existia(m))"],
    ["^❌ No se añadió ninguna lista: (.*)$", "❌ No list was added: $1", "❌ Aucune liste ajoutée : $1", "❌ Keine Liste hinzugefügt: $1", "❌ Nessuna lista aggiunta: $1", "❌ Não foi adicionada nenhuma lista: $1"],
    ["^❌ No se añadió ninguna lista$", "❌ No list was added", "❌ Aucune liste ajoutée", "❌ Keine Liste hinzugefügt", "❌ Nessuna lista aggiunta", "❌ Não foi adicionada nenhuma lista"],
    ,
    ,
    ,
    
  ]);
  ROWS.push(...[
    ["RADIO","RADIO","RADIO","RADIO","RADIO","RÁDIO"],
    ["GESTIÓN","MANAGE","GESTION","VERWALTUNG","GESTIONE","GESTÃO"],
    ["Top 100","Top 100","Top 100","Top 100","Top 100","Top 100"],
    ["Mapa de Radios","Radio Map","Carte des radios","Radios auf der Karte","Mappa delle radio","Mapa das rádios"],
    ["Ahora en Antena","On Air Now","À l'antenne","Jetzt auf Sendung","In onda ora","No ar agora"],
    ["Añadir Emisoras","Add Stations","Ajouter des radios","Sender hinzufügen","Aggiungi radio","Adicionar estações"],
    ["Exportar Emisoras","Export Stations","Exporter les radios","Sender exportieren","Esporta radio","Exportar estações"],
    ["Guardar Copia","Save Backup","Enregistrer une copie","Sicherung speichern","Salva copia","Guardar cópia"],
    ["Cargar Copia de Seguridad","Load Backup","Charger une copie","Sicherung laden","Carica copia","Carregar cópia"],
    ["Grabaciones","Recordings","Enregistrements","Aufnahmen","Registrazioni","Gravações"],
    ,
    ,
    ["Buscar dentro de Favoritos","Search within Favorites","Rechercher dans les favoris","In Favoriten suchen","Cerca nei preferiti","Procurar nos favoritos"],
    ,
    ,
    ["Secciones de ajustes","Settings sections","Sections des réglages","Einstellungsbereiche","Sezioni delle impostazioni","Secções de definições"],
    ["App / Página","App / Page","App / Page","App / Seite","App / Pagina","App / Página"],
    ["Todo lo que necesitas para gestionar tus emisoras.","Everything you need to manage your stations.","Tout ce qu'il faut pour gérer tes radios.","Alles, um deine Sender zu verwalten.","Tutto per gestire le tue radio.","Tudo o que precisa para gerir as suas estações."],
    ["Favoritas","Favorites","Favorites","Favoriten","Preferiti","Favoritas"],
    ["Abre tus emisoras guardadas como favoritas","Open your starred stations","Ouvre tes radios favorites","Öffnet deine Lieblingssender","Apri le tue radio preferite","Abre as tuas estações favoritas"],
    ,
    ["Guardar Copia Completa","Save Full Backup","Enregistrer une copie complète","Vollständige Sicherung speichern","Salva copia completa","Guardar cópia completa"],
    ["Incluye favoritas, historial, ecualizador y ajustes","Includes favorites, history, equalizer and settings","Inclut favoris, historique, égaliseur et réglages","Enthält Favoriten, Verlauf, Equalizer und Einstellungen","Include preferiti, cronologia, equalizzatore e impostazioni","Inclui favoritas, histórico, equalizador e definições"],
    ["Cargar Copia de Seguridad","Load Backup","Charger une copie","Sicherung laden","Carica copia","Carregar cópia"],
    ["Restaura un archivo exportado o una copia completa","Restore an exported file or a full backup","Restaure un fichier exporté ou une copie complète","Stellt eine exportierte Datei oder eine vollständige Sicherung wieder her","Ripristina un file esportato o una copia completa","Restaura um ficheiro exportado ou uma cópia completa"],
    ["Salir de la App","Exit App","Quitter l'application","App verlassen","Esci dall'app","Sair da app"],
    ["Cierra la sección de radios y vuelve al inicio","Close the radio section and return to the start","Ferme la section radios et revient à l'accueil","Schließt den Radiobereich und kehrt zum Start zurück","Chiude la sezione radio e torna all'inizio","Fecha a secção de rádios e volta ao início"],
    ,
    ["Favoritos","Favorites","Favorites","Favoriten","Preferiti","Favoritos"],
    ,
    ,
    ["Vuelve a descargar las listas y las guías guardadas","Download the saved lists and guides again","Télécharge à nouveau les listes et guides enregistrés","Lädt die gespeicherten Listen und Guides erneut herunter","Scarica di nuovo gli elenchi e le guide salvati","Transfere novamente as listas e guias guardadas"],
    ,
    ,
    ["Sonar en Segundo Plano","Play in the Background","Lire en arrière-plan","Im Hintergrund wiedergeben","Riproduci in background","Reproduzir em segundo plano"],
    ["Sigue escuchando al cambiar de app o bloquear la pantalla","Keep playing when switching apps or locking the screen","Continue la lecture en changeant d'application ou en verrouillant l'écran","Spielt weiter beim App-Wechsel oder Sperren des Bildschirms","Continua ad ascoltare cambiando app o bloccando lo schermo","Continua a ouvir ao mudar de app ou bloquear o ecrã"],
    ,
    ["Preferencias generales, privacidad y conexión.","General preferences, privacy and connection.","Préférences générales, confidentialité et connexion.","Allgemeine Einstellungen, Datenschutz und Verbindung.","Preferenze generali, privacy e connessione.","Preferências gerais, privacidade e ligação."],
    ["Tamaño de letra","Font size","Taille du texte","Schriftgröße","Dimensione del testo","Tamanho do texto"],
    ["Elige el tamaño del texto de la aplicación","Choose the text size of the application","Choisis la taille du texte de l'application","Wähle die Textgröße der App","Scegli la dimensione del testo dell'app","Escolhe o tamanho do texto da aplicação"],
    ["Pequeño","Small","Petit","Klein","Piccolo","Pequeno"],
    ["Mediano","Medium","Moyen","Mittel","Medio","Médio"],
    ["Grande","Large","Grand","Groß","Grande","Grande"],
    ["Extra grande","Extra-large","Très grand","Sehr groß","Molto grande","Muito grande"],
    ["Elige el Idioma","Choose Language","Choisir la langue","Sprache wählen","Scegli la lingua","Escolher o idioma"],
    ["Cambia el idioma de toda la interfaz","Change the language for the whole interface","Change la langue de toute l'interface","Ändert die Sprache der gesamten Oberfläche","Cambia la lingua di tutta l'interfaccia","Muda o idioma de toda a interface"],
    ["Volumen General","Master Volume","Volume général","Gesamtlautstärke","Volume generale","Volume geral"],
    ,
    ["Limpiar Caché","Clear Cache","Vider le cache","Cache leeren","Svuota cache","Limpar cache"],
    ["Vacía IndexedDB, catálogos, guías en caché y olvida logos guardados","Clear IndexedDB, catalogs, cached guides and forget saved logos","Vide IndexedDB, catalogues, guides en cache et oublie les logos enregistrés","Leert IndexedDB, Kataloge, zwischengespeicherte Guides und vergisst gespeicherte Logos","Svuota IndexedDB, cataloghi, guide in cache e dimentica i loghi salvati","Esvazia IndexedDB, catálogos, guias em cache e esquece logótipos guardados"],
    ["Pasar a Otro Dispositivo (QR)","Send to Another Device (QR)","Envoyer sur un autre appareil (QR)","Auf anderes Gerät senden (QR)","Invia a un altro dispositivo (QR)","Enviar para outro dispositivo (QR)"],
    ["Comparte la lista o ábrela en otro equipo","Share the list or open it on another device","Partage la liste ou ouvre-la sur un autre appareil","Teile die Liste oder öffne sie auf einem anderen Gerät","Condividi la lista o aprila su un altro dispositivo","Partilha a lista ou abre-a noutro dispositivo"],
    ["Leer Política de Privacidad","Read Privacy Policy","Lire la politique de confidentialité","Datenschutzerklärung lesen","Leggi l'informativa sulla privacy","Ler política de privacidade"],
    ["Consulta cómo se tratan tus datos y tu ubicación","See how your data and location are handled","Vois comment tes données et ta position sont traitées","Sieh, wie deine Daten und dein Standort behandelt werden","Scopri come vengono trattati dati e posizione","Consulta como os teus dados e localização são tratados"],
    ["Leer Términos de Servicio","Read Terms of Service","Lire les conditions d'utilisation","Nutzungsbedingungen lesen","Leggi i termini di servizio","Ler termos de serviço"],
    ["Condiciones de uso de Mi Radio FM","Terms of use for Mi Radio FM","Conditions d'utilisation de Mi Radio FM","Nutzungsbedingungen von Mi Radio FM","Termini d'uso di Mi Radio FM","Termos de utilização do Mi Radio FM"],
    ["Opcional · solo web y escritorio","Optional · web and desktop only","Facultatif · web et ordinateur uniquement","Optional · nur Web und Desktop","Facoltativo · solo web e desktop","Opcional · apenas web e computador"],
    ["Dirección del proxy local (opcional · server.py)","Local proxy address (optional · server.py)","Adresse du proxy local (facultatif · server.py)","Lokale Proxy-Adresse (optional · server.py)","Indirizzo proxy locale (facoltativo · server.py)","Endereço do proxy local (opcional · server.py)"],
    ["Cuándo usarlo","When to use it","Quand l'utiliser","Wann verwenden","Quando usarlo","Quando utilizá-lo"],
    ["Solo si falla la conexión directa (recomendado)","Only if the direct connection fails (recommended)","Uniquement si la connexion directe échoue (recommandé)","Nur wenn die Direktverbindung fehlschlägt (empfohlen)","Solo se la connessione diretta fallisce (consigliato)","Apenas se a ligação direta falhar (recomendado)"],
    ["Siempre para listas, metadatos y APIs","Always for lists, metadata and APIs","Toujours pour listes, métadonnées et API","Immer für Listen, Metadaten und APIs","Sempre per liste, metadati e API","Sempre para listas, metadados e APIs"],
    ["Siempre, también para el audio","Always, including audio","Toujours, y compris l'audio","Immer, auch für Audio","Sempre, anche per l'audio","Sempre, incluindo o áudio"],
    ["Probar","Test","Tester","Testen","Prova","Testar"],
    ["Quitar","Remove","Retirer","Entfernen","Rimuovi","Remover"],
    ,
    ["Términos de Servicio","Terms of Service","Conditions d'utilisation","Nutzungsbedingungen","Termini di servizio","Termos de serviço"],
    ["Uso de Mi Radio FM","Using Mi Radio FM","Utilisation de Mi Radio FM","Nutzung von Mi Radio FM","Uso di Mi Radio FM","Utilização do Mi Radio FM"],
    ,
    ["Contenido de terceros","Third-party content","Contenu tiers","Inhalte Dritter","Contenuti di terze parti","Conteúdo de terceiros"],
    ,
    ["Uso responsable","Responsible use","Utilisation responsable","Verantwortungsvolle Nutzung","Uso responsabile","Utilização responsável"],
    ["Debes usar la aplicación respetando la legislación aplicable y los derechos de propiedad intelectual. No está permitido utilizarla para redistribuir contenido protegido sin autorización ni para actividades ilícitas.","You must use the app in compliance with applicable law and intellectual property rights. You may not use it to redistribute protected content without authorization or for unlawful activities.","Tu dois utiliser l'application dans le respect de la loi applicable et des droits de propriété intellectuelle. Il est interdit de l'utiliser pour redistribuer des contenus protégés sans autorisation ou pour des activités illicites.","Du musst die App unter Einhaltung des geltenden Rechts und der Rechte am geistigen Eigentum nutzen. Es ist nicht erlaubt, sie zur Weitergabe geschützter Inhalte ohne Genehmigung oder für rechtswidrige Aktivitäten zu verwenden.","Devi usare l'app nel rispetto della legge applicabile e dei diritti di proprietà intellettuale. Non è consentito usarla per ridistribuire contenuti protetti senza autorizzazione o per attività illecite.","Deves usar a aplicação respeitando a legislação aplicável e os direitos de propriedade intelectual. Não é permitido utilizá-la para redistribuir conteúdo protegido sem autorização nem para atividades ilícitas."],
    ["Datos y privacidad","Data and privacy","Données et confidentialité","Daten und Datenschutz","Dati e privacy","Dados e privacidade"],
    ["Tus preferencias, favoritos, historial, grabaciones y copias se guardan en este dispositivo. El tratamiento de los datos se explica en la Política de Privacidad, que forma parte de estas condiciones.","Your preferences, favorites, history, recordings and backups are stored on this device. Data handling is explained in the Privacy Policy, which forms part of these terms.","Tes préférences, favoris, historique, enregistrements et copies sont stockés sur cet appareil. Le traitement des données est expliqué dans la Politique de confidentialité, qui fait partie de ces conditions.","Deine Einstellungen, Favoriten, Verlauf, Aufnahmen und Sicherungen werden auf diesem Gerät gespeichert. Die Datenverarbeitung wird in der Datenschutzerklärung erläutert, die Teil dieser Bedingungen ist.","Le tue preferenze, preferiti, cronologia, registrazioni e copie sono salvati su questo dispositivo. Il trattamento dei dati è spiegato nell'Informativa sulla privacy, che fa parte di questi termini.","As tuas preferências, favoritos, histórico, gravações e cópias são guardados neste dispositivo. O tratamento dos dados é explicado na Política de Privacidade, que faz parte destes termos."],
    ["Disponibilidad y responsabilidad","Availability and liability","Disponibilité et responsabilité","Verfügbarkeit und Haftung","Disponibilità e responsabilità","Disponibilidade e responsabilidade"],
    ["El servicio se ofrece tal como está, sin garantías de funcionamiento ininterrumpido. En la medida permitida por la ley, no nos hacemos responsables de daños derivados del uso de señales externas, de cambios en las listas o de la pérdida de datos locales.","The service is provided as is, without guarantees of uninterrupted operation. To the extent permitted by law, we are not liable for damage arising from the use of external streams, changes to lists or loss of local data.","Le service est fourni tel quel, sans garantie de fonctionnement ininterrompu. Dans la mesure permise par la loi, nous ne sommes pas responsables des dommages liés à l'utilisation de flux externes, aux modifications de listes ou à la perte de données locales.","Der Dienst wird wie besehen ohne Garantie für unterbrechungsfreien Betrieb bereitgestellt. Soweit gesetzlich zulässig, haften wir nicht für Schäden durch externe Streams, Änderungen an Listen oder Verlust lokaler Daten.","Il servizio è fornito così com'è, senza garanzie di funzionamento ininterrotto. Nella misura consentita dalla legge, non siamo responsabili per danni derivanti dall'uso di flussi esterni, modifiche agli elenchi o perdita di dati locali.","O serviço é fornecido tal como está, sem garantias de funcionamento ininterrupto. Na medida permitida por lei, não somos responsáveis por danos decorrentes do uso de sinais externos, alterações nas listas ou perda de dados locais."],
    ["Cambios en las condiciones","Changes to the terms","Modification des conditions","Änderungen der Bedingungen","Modifiche ai termini","Alterações aos termos"],
    ["Estas condiciones pueden actualizarse para reflejar mejoras técnicas o cambios legales. La versión vigente será siempre la que se muestre en esta pantalla.","These terms may be updated to reflect technical improvements or legal changes. The current version is always the one shown on this screen.","Ces conditions peuvent être mises à jour pour refléter des améliorations techniques ou des changements légaux. La version en vigueur est toujours celle affichée sur cet écran.","Diese Bedingungen können aktualisiert werden, um technische Verbesserungen oder rechtliche Änderungen widerzuspiegeln. Es gilt immer die auf diesem Bildschirm angezeigte Version.","Questi termini possono essere aggiornati per riflettere miglioramenti tecnici o modifiche legali. La versione vigente è sempre quella mostrata in questa schermata.","Estes termos podem ser atualizados para refletir melhorias técnicas ou alterações legais. A versão em vigor é sempre a apresentada neste ecrã."],
    ,
    ,
    ,
    ,
    ["Cambia su nombre, tipo o guía. También puedes sustituir el archivo conservando la misma lista.","Change its name, type or guide. You can also replace the file while keeping the same list.","Change son nom, son type ou son guide. Tu peux aussi remplacer le fichier en conservant la même liste.","Ändere Name, Typ oder Guide. Du kannst auch die Datei ersetzen und dieselbe Liste behalten.","Cambia nome, tipo o guida. Puoi anche sostituire il file mantenendo la stessa lista.","Altera o nome, tipo ou guia. Também podes substituir o ficheiro mantendo a mesma lista."],
    ["Cambia su nombre, enlace o guía. La lista se actualiza sin borrarla ni volver a añadirla.","Change its name, link or guide. The list is updated without deleting or re-adding it.","Change son nom, son lien ou son guide. La liste est mise à jour sans la supprimer ni la rajouter.","Ändere Name, Link oder Guide. Die Liste wird aktualisiert, ohne sie zu löschen oder neu hinzuzufügen.","Cambia nome, link o guida. La lista viene aggiornata senza eliminarla o aggiungerla di nuovo.","Altera o nome, ligação ou guia. A lista é atualizada sem a apagar ou voltar a adicionar."],
    ,
    ["Sección de radios cerrada","Radio section closed","Section radios fermée","Radiobereich geschlossen","Sezione radio chiusa","Secção de rádios fechada"],
    ["Términos de Servicio de Mi Radio FM","Mi Radio FM Terms of Service","Conditions d'utilisation de Mi Radio FM","Nutzungsbedingungen von Mi Radio FM","Termini di servizio di Mi Radio FM","Termos de serviço do Mi Radio FM"],
    ["Playlist","Playlist","Playlist","Playlist","Playlist","Playlist"],
    ["Sin playlist","No playlist","Aucune playlist","Keine Playlist","Nessuna playlist","Sem playlist"],
    ["Cargando playlist…","Loading playlist…","Chargement de la playlist…","Playlist wird geladen…","Caricamento playlist…","A carregar playlist…"],
    ["Consultando archivo Parquet…","Checking Parquet file…","Vérification du fichier Parquet…","Parquet-Datei wird geprüft…","Verifica file Parquet…","A verificar ficheiro Parquet…"],
    ["No hay playlist disponible","No playlist available","Aucune playlist disponible","Keine Playlist verfügbar","Nessuna playlist disponibile","Sem playlist disponível"],
    ["No se encontró el archivo de playlist.","The playlist file was not found.","Le fichier de playlist est introuvable.","Die Playlist-Datei wurde nicht gefunden.","Il file della playlist non è stato trovato.","O ficheiro de playlist não foi encontrado."],
    ["No se pudo leer el archivo de playlist.","The playlist file could not be read.","Impossible de lire le fichier de playlist.","Die Playlist-Datei konnte nicht gelesen werden.","Impossibile leggere il file della playlist.","Não foi possível ler o ficheiro de playlist."],
    ["La playlist no contiene canciones para esta emisora.","The playlist has no songs for this station.","La playlist ne contient aucune chanson pour cette station.","Die Playlist enthält keine Songs für diesen Sender.","La playlist non contiene brani per questa stazione.","A playlist não contém músicas para esta estação."],
    ["📻 Abrir playlist en OnlineRadioBox","📻 Open playlist on OnlineRadioBox","📻 Ouvrir la playlist sur OnlineRadioBox","📻 Playlist auf OnlineRadioBox öffnen","📻 Apri playlist su OnlineRadioBox","📻 Abrir playlist no OnlineRadioBox"],
    ["📻 Sin enlace de OnlineRadioBox","📻 No OnlineRadioBox link","📻 Aucun lien OnlineRadioBox","📻 Kein OnlineRadioBox-Link","📻 Nessun link OnlineRadioBox","📻 Sem ligação ao OnlineRadioBox"],
    ["Faltan columnas requeridas en el archivo de playlist.","The playlist file is missing required columns.","Le fichier de playlist ne contient pas les colonnes requises.","In der Playlist-Datei fehlen erforderliche Spalten.","Nel file della playlist mancano colonne obbligatorie.","Faltam colunas obrigatórias no ficheiro de playlist."],
    ["Comprobando OnlineRadioBox…","Checking OnlineRadioBox…","Vérification d'OnlineRadioBox…","OnlineRadioBox wird geprüft…","Verifica di OnlineRadioBox…","A verificar OnlineRadioBox…"],
    ["La emisora existe en OnlineRadioBox.","The station exists on OnlineRadioBox.","La station existe sur OnlineRadioBox.","Der Sender ist auf OnlineRadioBox vorhanden.","La stazione esiste su OnlineRadioBox.","A estação existe no OnlineRadioBox."],
    ["La emisora no se encontró en OnlineRadioBox.","The station was not found on OnlineRadioBox.","La station est introuvable sur OnlineRadioBox.","Der Sender wurde auf OnlineRadioBox nicht gefunden.","La stazione non è stata trovata su OnlineRadioBox.","A estação não foi encontrada no OnlineRadioBox."],
    ["No se pudo comprobar en OnlineRadioBox.","Could not check OnlineRadioBox.","Impossible de vérifier OnlineRadioBox.","OnlineRadioBox konnte nicht geprüft werden.","Impossibile verificare OnlineRadioBox.","Não foi possível verificar o OnlineRadioBox."],
    ["📻 OnlineRadioBox","📻 OnlineRadioBox","📻 OnlineRadioBox","📻 OnlineRadioBox","📻 OnlineRadioBox","📻 OnlineRadioBox"],
    ["🎵 Playlist en OnlineRadioBox","🎵 Playlist on OnlineRadioBox","🎵 Playlist sur OnlineRadioBox","🎵 Playlist auf OnlineRadioBox","🎵 Playlist su OnlineRadioBox","🎵 Playlist no OnlineRadioBox"],
  ]);

  /* Podcasts */
  ROWS.push(...[
    ["Podcasts", "Podcasts", "Podcasts", "Podcasts", "Podcast", "Podcasts"],
    ["Podcast", "Podcast", "Podcast", "Podcast", "Podcast", "Podcast"],
    ["Explorar", "Explore", "Explorer", "Entdecken", "Esplora", "Explorar"],
    ["Mi biblioteca", "My library", "Ma bibliothèque", "Meine Bibliothek", "La mia libreria", "A minha biblioteca"],
    ["Populares", "Popular", "Populaires", "Beliebt", "Di tendenza", "Populares"],
    ["Recientes", "Recent", "Récents", "Neueste", "Recenti", "Recentes"],
    ["Categorías", "Categories", "Catégories", "Kategorien", "Categorie", "Categorias"],
    ["Idiomas", "Languages", "Langues", "Sprachen", "Lingue", "Idiomas"],
    ["Favoritos", "Favourites", "Favoris", "Favoriten", "Preferiti", "Favoritos"],
    ["Historial", "History", "Historique", "Verlauf", "Cronologia", "Histórico"],
    ["Volver al menú", "Back to menu", "Retour au menu", "Zurück zum Menü", "Torna al menu", "Voltar ao menu"],
    ["Navegación de Podcasts", "Podcast navigation", "Navigation des podcasts", "Podcast-Navigation", "Navigazione dei podcast", "Navegação de podcasts"],
    ["Secciones de Podcasts", "Podcast sections", "Sections de podcasts", "Podcast-Bereiche", "Sezioni podcast", "Secções de podcasts"],
    ["Mostrar u ocultar navegación de Podcasts", "Show or hide podcast navigation", "Afficher ou masquer la navigation des podcasts", "Podcast-Navigation ein- oder ausblenden", "Mostra o nascondi la navigazione dei podcast", "Mostrar ou ocultar a navegação de podcasts"],
    ["Volver", "Back", "Retour", "Zurück", "Indietro", "Voltar"],
    ["Buscar podcast, autor o tema…", "Search podcast, author or topic…", "Rechercher un podcast, un auteur ou un thème…", "Podcast, Autor oder Thema suchen…", "Cerca podcast, autore o argomento…", "Pesquisar podcast, autor ou tema…"],
    ["Buscar podcasts", "Search podcasts", "Rechercher des podcasts", "Podcasts suchen", "Cerca podcast", "Pesquisar podcasts"],
    ["Ajustes de Podcasts", "Podcast settings", "Paramètres des podcasts", "Podcast-Einstellungen", "Impostazioni dei podcast", "Definições de podcasts"],
    ["Ajustes", "Settings", "Paramètres", "Einstellungen", "Impostazioni", "Definições"],
    ["Ordenar", "Sort", "Trier", "Sortieren", "Ordina", "Ordenar"],
    ["Más populares", "Most popular", "Les plus populaires", "Am beliebtesten", "I più popolari", "Mais populares"],
    ["Más recientes", "Most recent", "Les plus récents", "Neueste", "I più recenti", "Mais recentes"],
    ["Más episodios", "Most episodes", "Le plus d’épisodes", "Meiste Folgen", "Più episodi", "Mais episódios"],
    ["A – Z", "A – Z", "A – Z", "A – Z", "A – Z", "A – Z"],
    ["Categoría", "Category", "Catégorie", "Kategorie", "Categoria", "Categoria"],
    ["Todas las categorías", "All categories", "Toutes les catégories", "Alle Kategorien", "Tutte le categorie", "Todas as categorias"],
    ["Idioma", "Language", "Langue", "Sprache", "Lingua", "Idioma"],
    ["Todos los idiomas", "All languages", "Toutes les langues", "Alle Sprachen", "Tutte le lingue", "Todos os idiomas"],
    ["Ocultar explícitos", "Hide explicit", "Masquer les contenus explicites", "Explizite ausblenden", "Nascondi espliciti", "Ocultar explícitos"],
    ["Reproductor de Podcasts", "Podcast player", "Lecteur de podcasts", "Podcast-Player", "Lettore podcast", "Reprodutor de podcasts"],
    ["Anterior", "Previous", "Précédent", "Zurück", "Precedente", "Anterior"],
    ["Siguiente", "Next", "Suivant", "Weiter", "Successivo", "Seguinte"],
    ["Reproducir podcast", "Play podcast", "Lire le podcast", "Podcast abspielen", "Riproduci podcast", "Reproduzir podcast"],
    ["Pausar podcast", "Pause podcast", "Mettre le podcast en pause", "Podcast pausieren", "Metti in pausa il podcast", "Pausar podcast"],
    ["Favorito", "Favourite", "Favori", "Favorit", "Preferito", "Favorito"],
    ["Silenciar", "Mute", "Couper le son", "Stummschalten", "Muta", "Silenciar"],
    ["Activar sonido", "Unmute", "Rétablir le son", "Ton einschalten", "Attiva audio", "Ativar som"],
    ["Volumen de Podcasts", "Podcast volume", "Volume des podcasts", "Podcast-Lautstärke", "Volume dei podcast", "Volume dos podcasts"],
    ["Más información", "More information", "Plus d’informations", "Mehr Informationen", "Più informazioni", "Mais informações"],
    ["Cerrar reproductor", "Close player", "Fermer le lecteur", "Player schließen", "Chiudi lettore", "Fechar reprodutor"],
    ["Progreso del podcast", "Podcast progress", "Progression du podcast", "Podcast-Fortschritt", "Avanzamento del podcast", "Progresso do podcast"],
    ["Cerrar", "Close", "Fermer", "Schließen", "Chiudi", "Fechar"],
    ["Cargar más", "Load more", "Charger plus", "Mehr laden", "Carica altro", "Carregar mais"],
    ["Reintentar", "Retry", "Réessayer", "Erneut versuchen", "Riprova", "Tentar novamente"],
    ,
    ,
    ,
    ,
    ,
    ["Abrir Podcasts", "Open Podcasts", "Ouvrir les podcasts", "Podcasts öffnen", "Apri podcast", "Abrir Podcasts"],
    ["Catálogo por categorías e idiomas con reproductor y favoritos.", "Catalogue by category and language with player and favourites.", "Catalogue par catégories et langues avec lecteur et favoris.", "Katalog nach Kategorien und Sprachen mit Player und Favoriten.", "Catalogo per categorie e lingue con lettore e preferiti.", "Catálogo por categorias e idiomas com reprodutor e favoritos."],
    ,
    ,
    ,
    ["Vacía IndexedDB, catálogos de Radio y Podcasts, guías en caché y olvida logos guardados", "Clears IndexedDB, Radio and Podcast catalogues, cached guides and forgets saved logos", "Vide IndexedDB, les catalogues Radio et Podcasts, les guides en cache et oublie les logos enregistrés", "Leert IndexedDB, Radio- und Podcast-Kataloge, zwischengespeicherte Guides und vergisst gespeicherte Logos", "Svuota IndexedDB, cataloghi Radio e Podcast, guide in cache e dimentica i loghi salvati", "Limpa IndexedDB, catálogos de Rádio e Podcasts, guias em cache e esquece logótipos guardados"],
    ,
    ["Gestiona tu biblioteca, filtros y la caché del catálogo.", "Manage your library, filters and catalogue cache.", "Gère ta bibliothèque, tes filtres et le cache du catalogue.", "Verwalte deine Bibliothek, Filter und den Katalog-Cache.", "Gestisci la tua libreria, i filtri e la cache del catalogo.", "Gere a tua biblioteca, filtros e a cache do catálogo."],
    ["Abre los podcasts que has guardado", "Open the podcasts you have saved", "Ouvre les podcasts que tu as enregistrés", "Öffne die gespeicherten Podcasts", "Apri i podcast che hai salvato", "Abre os podcasts que guardaste"],
    ["Últimos podcasts que has reproducido", "Latest podcasts you have played", "Derniers podcasts que tu as écoutés", "Zuletzt abgespielte Podcasts", "Ultimi podcast riprodotti", "Últimos podcasts que reproduziste"],
    ["Explora el catálogo por categoría", "Browse the catalogue by category", "Parcours le catalogue par catégorie", "Durchsuche den Katalog nach Kategorie", "Esplora il catalogo per categoria", "Explora o catálogo por categoria"],
    ["Explora el catálogo por idioma", "Browse the catalogue by language", "Parcours le catalogue par langue", "Durchsuche den Katalog nach Sprache", "Esplora il catalogo per lingua", "Explora o catálogo por idioma"],
    ["Actualizar Catálogo de Podcasts", "Refresh Podcast Catalogue", "Actualiser le catalogue de podcasts", "Podcast-Katalog aktualisieren", "Aggiorna catalogo podcast", "Atualizar catálogo de podcasts"],
    ["Descarga la lista de secciones y la sección actual más recientes", "Downloads the latest list of sections and the current section", "Télécharge la liste des sections et la section actuelle les plus récentes", "Lädt die aktuelle Liste der Bereiche und den aktuellen Bereich herunter", "Scarica l’elenco aggiornato delle sezioni e la sezione attuale", "Descarrega a lista de secções e a secção atual mais recentes"],
    ["Ocultar Podcasts Explícitos", "Hide Explicit Podcasts", "Masquer les podcasts explicites", "Explizite Podcasts ausblenden", "Nascondi podcast espliciti", "Ocultar podcasts explícitos"],
    ["Filtra los podcasts marcados como explícitos", "Filter out podcasts marked as explicit", "Filtre les podcasts marqués comme explicites", "Filtert als explizit markierte Podcasts aus", "Filtra i podcast contrassegnati come espliciti", "Filtra os podcasts marcados como explícitos"],
    ["Limpiar Caché de Podcasts", "Clear Podcast Cache", "Vider le cache des podcasts", "Podcast-Cache leeren", "Svuota cache podcast", "Limpar cache de podcasts"],
    ["Vacía las secciones descargadas; conserva favoritos e historial", "Clears downloaded sections; keeps favourites and history", "Vide les sections téléchargées ; conserve les favoris et l’historique", "Leert heruntergeladene Bereiche; Favoriten und Verlauf bleiben erhalten", "Svuota le sezioni scaricate; conserva preferiti e cronologia", "Limpa as secções descarregadas; mantém favoritos e histórico"],
    ["Cierra la sección de Podcasts y vuelve al inicio", "Closes the Podcasts section and returns to the start", "Ferme la section Podcasts et revient à l’accueil", "Schließt den Podcast-Bereich und kehrt zum Start zurück", "Chiude la sezione Podcast e torna all’inizio", "Fecha a secção de Podcasts e volta ao início"],
    ["Actualizar catálogo de Podcasts", "Refresh podcast catalogue", "Actualiser le catalogue de podcasts", "Podcast-Katalog aktualisieren", "Aggiorna catalogo podcast", "Atualizar catálogo de podcasts"],
    ["Limpiar caché de Podcasts", "Clear podcast cache", "Vider le cache des podcasts", "Podcast-Cache leeren", "Svuota cache podcast", "Limpar cache de podcasts"],
    ["Ocultar podcasts explícitos", "Hide explicit podcasts", "Masquer les podcasts explicites", "Explizite Podcasts ausblenden", "Nascondi podcast espliciti", "Ocultar podcasts explícitos"],
    ["Salir de Podcasts", "Exit Podcasts", "Quitter les podcasts", "Podcasts verlassen", "Esci dai podcast", "Sair dos Podcasts"],
    ["Se borrarán los catálogos descargados (incluido el de Podcasts), los episodios descargados de Podcasts, el historial de canciones, las emisoras recientes y las grabaciones. Antes podrás elegir qué grabaciones quieres descargar. ¿Quieres descargar además una copia de los dos historiales?", "Downloaded catalogues (including Podcasts), downloaded podcast episodes, song history, recent stations and recordings will be deleted. You can choose which recordings to download first. Do you also want to download a copy of both histories?", "Les catalogues téléchargés (dont ceux des podcasts), les épisodes de podcasts téléchargés, l’historique des chansons, les radios récentes et les enregistrements seront supprimés. Tu pourras d’abord choisir quels enregistrements télécharger. Veux-tu aussi télécharger une copie des deux historiques ?", "Heruntergeladene Kataloge (einschließlich Podcasts), heruntergeladene Podcast-Episoden, Songverlauf, letzte Sender und Aufnahmen werden gelöscht. Du kannst zuerst wählen, welche Aufnahmen du herunterladen möchtest. Möchtest du zusätzlich eine Kopie beider Verläufe herunterladen?", "I cataloghi scaricati (inclusi quelli dei podcast), gli episodi dei podcast scaricati, la cronologia dei brani, le emittenti recenti e le registrazioni verranno eliminati. Potrai prima scegliere quali registrazioni scaricare. Vuoi scaricare anche una copia delle due cronologie?", "Os catálogos descarregados (incluindo os de Podcasts), os episódios de Podcasts transferidos, o histórico de músicas, as rádios recentes e as gravações serão apagados. Antes podes escolher que gravações queres descarregar. Queres descarregar também uma cópia dos dois históricos?"],
    ["Podcast sin título", "Untitled podcast", "Podcast sans titre", "Podcast ohne Titel", "Podcast senza titolo", "Podcast sem título"],
    ["Idioma desconocido", "Unknown language", "Langue inconnue", "Unbekannte Sprache", "Lingua sconosciuta", "Idioma desconhecido"],
    ["Cargando podcasts…", "Loading podcasts…", "Chargement des podcasts…", "Podcasts werden geladen…", "Caricamento podcast…", "A carregar podcasts…"],
    ["Leyendo el catálogo en caché o descargando esta sección.", "Reading the cached catalogue or downloading this section.", "Lecture du catalogue en cache ou téléchargement de cette section.", "Katalog wird aus dem Cache gelesen oder dieser Bereich wird heruntergeladen.", "Lettura del catalogo in cache o download di questa sezione.", "A ler o catálogo em cache ou a descarregar esta secção."],
    ["No se pudo cargar esta sección", "This section could not be loaded", "Impossible de charger cette section", "Dieser Bereich konnte nicht geladen werden", "Impossibile caricare questa sezione", "Não foi possível carregar esta secção"],
    ["No se pudo cargar el catálogo de podcasts. Comprueba tu conexión e inténtalo de nuevo.", "The podcast catalogue could not be loaded. Check your connection and try again.", "Impossible de charger le catalogue de podcasts. Vérifie ta connexion et réessaie.", "Der Podcast-Katalog konnte nicht geladen werden. Prüfe deine Verbindung und versuche es erneut.", "Impossibile caricare il catalogo dei podcast. Controlla la connessione e riprova.", "Não foi possível carregar o catálogo de podcasts. Verifica a ligação e tenta novamente."],
    ["No se pudo cargar esta sección. Comprueba tu conexión e inténtalo de nuevo.", "This section could not be loaded. Check your connection and try again.", "Impossible de charger cette section. Vérifie ta connexion et réessaie.", "Dieser Bereich konnte nicht geladen werden. Prüfe deine Verbindung und versuche es erneut.", "Impossibile caricare questa sezione. Controlla la connessione e riprova.", "Não foi possível carregar esta secção. Verifica a ligação e tenta novamente."],
    ["No se pudo cargar el catálogo", "The catalogue could not be loaded", "Impossible de charger le catalogue", "Der Katalog konnte nicht geladen werden", "Impossibile caricare il catalogo", "Não foi possível carregar o catálogo"],
    ["Comprueba tu conexión e inténtalo de nuevo.", "Check your connection and try again.", "Vérifie ta connexion et réessaie.", "Prüfe deine Verbindung und versuche es erneut.", "Controlla la connessione e riprova.", "Verifica a ligação e tenta novamente."],
    ["No se pudo actualizar el catálogo. Comprueba tu conexión e inténtalo de nuevo.", "The catalogue could not be refreshed. Check your connection and try again.", "Impossible d’actualiser le catalogue. Vérifie ta connexion et réessaie.", "Der Katalog konnte nicht aktualisiert werden. Prüfe deine Verbindung und versuche es erneut.", "Impossibile aggiornare il catalogo. Controlla la connessione e riprova.", "Não foi possível atualizar o catálogo. Verifica a ligação e tenta novamente."],
    ["El catálogo no contiene secciones de podcasts.", "The catalogue contains no podcast sections.", "Le catalogue ne contient aucune section de podcasts.", "Der Katalog enthält keine Podcast-Bereiche.", "Il catalogo non contiene sezioni di podcast.", "O catálogo não contém secções de podcasts."],
    ["Todavía no tienes podcasts favoritos", "You have no favourite podcasts yet", "Tu n’as pas encore de podcasts favoris", "Du hast noch keine Lieblings-Podcasts", "Non hai ancora podcast preferiti", "Ainda não tens podcasts favoritos"],
    ["Pulsa la estrella de cualquier podcast para guardarlo aquí.", "Tap the star on any podcast to save it here.", "Touche l’étoile d’un podcast pour l’enregistrer ici.", "Tippe auf den Stern eines Podcasts, um ihn hier zu speichern.", "Tocca la stella di un podcast per salvarlo qui.", "Toca na estrela de qualquer podcast para o guardar aqui."],
    ["Aún no has escuchado podcasts", "You haven’t listened to any podcasts yet", "Tu n’as encore écouté aucun podcast", "Du hast noch keine Podcasts gehört", "Non hai ancora ascoltato podcast", "Ainda não ouviste nenhum podcast"],
    ["Los podcasts que reproduzcas aparecerán en este historial.", "Podcasts you play will appear in this history.", "Les podcasts que tu écoutes apparaîtront dans cet historique.", "Abgespielte Podcasts werden in diesem Verlauf angezeigt.", "I podcast che riproduci appariranno in questa cronologia.", "Os podcasts que reproduzires aparecerão neste histórico."],
    ["Sin resultados", "No results", "Aucun résultat", "Keine Ergebnisse", "Nessun risultato", "Sem resultados"],
    ["Prueba con otra búsqueda o cambia los filtros.", "Try another search or change the filters.", "Essaie une autre recherche ou modifie les filtres.", "Versuche eine andere Suche oder ändere die Filter.", "Prova un’altra ricerca o cambia i filtri.", "Tenta outra pesquisa ou altera os filtros."],
    ["Limpiar filtros", "Clear filters", "Effacer les filtres", "Filter löschen", "Cancella filtri", "Limpar filtros"],
    ["No hay podcasts disponibles", "No podcasts available", "Aucun podcast disponible", "Keine Podcasts verfügbar", "Nessun podcast disponibile", "Sem podcasts disponíveis"],
    ["Esta sección todavía no contiene podcasts.", "This section doesn’t contain any podcasts yet.", "Cette section ne contient encore aucun podcast.", "Dieser Bereich enthält noch keine Podcasts.", "Questa sezione non contiene ancora podcast.", "Esta secção ainda não contém podcasts."],
    ["Cargando…", "Loading…", "Chargement…", "Wird geladen…", "Caricamento…", "A carregar…"],
    ["Cargando catálogo…", "Loading catalogue…", "Chargement du catalogue…", "Katalog wird geladen…", "Caricamento catalogo…", "A carregar catálogo…"],
    ["Cargando secciones…", "Loading sections…", "Chargement des sections…", "Bereiche werden geladen…", "Caricamento sezioni…", "A carregar secções…"],
    ["Guardados en este dispositivo", "Saved on this device", "Enregistrés sur cet appareil", "Auf diesem Gerät gespeichert", "Salvati su questo dispositivo", "Guardados neste dispositivo"],
    ["Últimos escuchados", "Recently played", "Derniers écoutés", "Zuletzt gehört", "Ultimi ascoltati", "Últimos ouvidos"],
    ["Sin conexión", "Offline", "Hors ligne", "Offline", "Offline", "Sem ligação"],
    ["Actualizando…", "Refreshing…", "Actualisation…", "Wird aktualisiert…", "Aggiornamento…", "A atualizar…"],
    ["Actualizado", "Up to date", "À jour", "Aktuell", "Aggiornato", "Atualizado"],
    ["En caché", "Cached", "En cache", "Im Cache", "In cache", "Em cache"],
    ["No hay secciones disponibles.", "No sections available.", "Aucune section disponible.", "Keine Bereiche verfügbar.", "Nessuna sezione disponibile.", "Sem secções disponíveis."],
    ["Elige una categoría para cargar solo sus podcasts destacados.", "Choose a category to load only its featured podcasts.", "Choisis une catégorie pour charger uniquement ses podcasts à la une.", "Wähle eine Kategorie, um nur ihre empfohlenen Podcasts zu laden.", "Scegli una categoria per caricare solo i suoi podcast in evidenza.", "Escolhe uma categoria para carregar apenas os seus podcasts em destaque."],
    ["Elige un idioma para cargar solo sus podcasts destacados.", "Choose a language to load only its featured podcasts.", "Choisis une langue pour charger uniquement ses podcasts à la une.", "Wähle eine Sprache, um nur ihre empfohlenen Podcasts zu laden.", "Scegli una lingua per caricare solo i suoi podcast in evidenza.", "Escolhe um idioma para carregar apenas os seus podcasts em destaque."],
    ["Pausar", "Pause", "Mettre en pause", "Pausieren", "Metti in pausa", "Pausar"],
    ["Reproducir", "Play", "Lire", "Abspielen", "Riproduci", "Reproduzir"],
    ["Pausar (Espacio)", "Pause (Space)", "Mettre en pause (Espace)", "Pausieren (Leertaste)", "Metti in pausa (Spazio)", "Pausar (Espaço)"],
    ["Reproducir (Espacio)", "Play (Space)", "Lire (Espace)", "Abspielen (Leertaste)", "Riproduci (Spazio)", "Reproduzir (Espaço)"],
    ["Explícito", "Explicit", "Explicite", "Explizit", "Esplicito", "Explícito"],
    ["Este podcast no tiene audio disponible", "This podcast has no audio available", "Ce podcast n’a pas d’audio disponible", "Für diesen Podcast ist kein Audio verfügbar", "Questo podcast non ha audio disponibile", "Este podcast não tem áudio disponível"],
    ["No se pudo reproducir este podcast", "This podcast could not be played", "Impossible de lire ce podcast", "Dieser Podcast konnte nicht abgespielt werden", "Impossibile riprodurre questo podcast", "Não foi possível reproduzir este podcast"],
    ["Caché de Podcasts vaciada", "Podcast cache cleared", "Cache des podcasts vidé", "Podcast-Cache geleert", "Cache podcast svuotata", "Cache de Podcasts limpa"],
    ["Actualizando catálogo de podcasts…", "Refreshing podcast catalogue…", "Actualisation du catalogue de podcasts…", "Podcast-Katalog wird aktualisiert…", "Aggiornamento catalogo podcast…", "A atualizar catálogo de podcasts…"],
    ["Catálogo de podcasts actualizado", "Podcast catalogue updated", "Catalogue de podcasts mis à jour", "Podcast-Katalog aktualisiert", "Catalogo podcast aggiornato", "Catálogo de podcasts atualizado"],
    ["No se pudo actualizar el catálogo de podcasts", "The podcast catalogue could not be refreshed", "Impossible d’actualiser le catalogue de podcasts", "Der Podcast-Katalog konnte nicht aktualisiert werden", "Impossibile aggiornare il catalogo podcast", "Não foi possível atualizar o catálogo de podcasts"],
    ["No se encontró esa sección de podcasts", "That podcast section was not found", "Cette section de podcasts est introuvable", "Dieser Podcast-Bereich wurde nicht gefunden", "Sezione podcast non trovata", "Essa secção de podcasts não foi encontrada"],
    ["Autor desconocido", "Unknown author", "Auteur inconnu", "Unbekannter Autor", "Autore sconosciuto", "Autor desconhecido"],
    ["Sin descripción disponible.", "No description available.", "Aucune description disponible.", "Keine Beschreibung verfügbar.", "Nessuna descrizione disponibile.", "Sem descrição disponível."],
    ["Añadir a favoritos", "Add to favourites", "Ajouter aux favoris", "Zu Favoriten hinzufügen", "Aggiungi ai preferiti", "Adicionar aos favoritos"],
    ["Quitar de favoritos", "Remove from favourites", "Retirer des favoris", "Aus Favoriten entfernen", "Rimuovi dai preferiti", "Remover dos favoritos"],
    ["Episodios", "Episodes", "Épisodes", "Folgen", "Episodi", "Episódios"],
    ["Popularidad", "Popularity", "Popularité", "Beliebtheit", "Popolarità", "Popularidade"],
    ["Último episodio", "Latest episode", "Dernier épisode", "Letzte Folge", "Ultimo episodio", "Último episódio"],
    ["Primer episodio", "First episode", "Premier épisode", "Erste Folge", "Primo episodio", "Primeiro episódio"],
    ["Última duración", "Latest duration", "Dernière durée", "Letzte Dauer", "Ultima durata", "Última duração"],
    ["Tipo", "Type", "Type", "Typ", "Tipo", "Tipo"],
    ["Frecuencia", "Frequency", "Fréquence", "Häufigkeit", "Frequenza", "Frequência"],
    ["Serie", "Serial", "Série", "Serie", "Serie", "Série"],
    ["Episódico", "Episodic", "Épisodique", "Episodisch", "Episodico", "Episódico"],
    ["Siempre", "Always", "Toujours", "Immer", "Sempre", "Sempre"],
    ["Cada hora", "Hourly", "Toutes les heures", "Stündlich", "Ogni ora", "A cada hora"],
    ["Diaria", "Daily", "Quotidien", "Täglich", "Giornaliera", "Diária"],
    ["Semanal", "Weekly", "Hebdomadaire", "Wöchentlich", "Settimanale", "Semanal"],
    ["Mensual", "Monthly", "Mensuel", "Monatlich", "Mensile", "Mensal"],
    ["Anual", "Yearly", "Annuel", "Jährlich", "Annuale", "Anual"],
    ["Irregular", "Irregular", "Irrégulier", "Unregelmäßig", "Irregolare", "Irregular"],
    ["Web", "Web", "Web", "Web", "Web", "Web"],
    ["Feed RSS", "RSS feed", "Flux RSS", "RSS-Feed", "Feed RSS", "Feed RSS"],
    ["Sociedad", "Society", "Société", "Gesellschaft", "Società", "Sociedade"],
    ["Educación", "Education", "Éducation", "Bildung", "Istruzione", "Educação"],
    ["Empresa", "Business", "Entreprise", "Unternehmen", "Impresa", "Empresa"],
    ["Arte", "Art", "Art", "Kunst", "Arte", "Arte"],
    ["Religión", "Religion", "Religion", "Religion", "Religione", "Religião"],
    ["Música", "Music", "Musique", "Musik", "Musica", "Música"],
    ["Salud", "Health", "Santé", "Gesundheit", "Salute", "Saúde"],
    ["Comedia", "Comedy", "Comédie", "Comedy", "Commedia", "Comédia"],
    ["Noticias", "News", "Actualités", "Nachrichten", "Notizie", "Notícias"],
    ["Deportes", "Sports", "Sport", "Sport", "Sport", "Desporto"],
    ["Ocio", "Leisure", "Loisirs", "Freizeit", "Tempo libero", "Lazer"],
    ,
    ["Infantil", "Kids", "Enfants", "Kinder", "Bambini", "Infantil"],
    ["Tecnología", "Technology", "Technologie", "Technologie", "Tecnologia", "Tecnologia"],
    ["Historia", "History", "Histoire", "Geschichte", "Storia", "História"],
    ["Ciencia", "Science", "Science", "Wissenschaft", "Scienza", "Ciência"],
    ["Ficción", "Fiction", "Fiction", "Fiktion", "Narrativa", "Ficção"],
    ["Gobierno", "Government", "Gouvernement", "Regierung", "Governo", "Governo"],
    ["True crime", "True crime", "True crime", "True Crime", "True crime", "True crime"],
    ["Juegos", "Games", "Jeux", "Spiele", "Giochi", "Jogos"],
    ["Política", "Politics", "Politique", "Politik", "Politica", "Política"],
    ["Cristianismo", "Christianity", "Christianisme", "Christentum", "Cristianesimo", "Cristianismo"],
    ["Mascotas", "Pets", "Animaux", "Haustiere", "Animali domestici", "Animais de estimação"],
    ["Entretenimiento", "Entertainment", "Divertissement", "Unterhaltung", "Intrattenimento", "Entretenimento"],
    ["Gastronomía", "Food", "Gastronomie", "Essen", "Gastronomia", "Gastronomia"],
    ["Social", "Social", "Social", "Sozial", "Social", "Social"],
    ["Viajes", "Travel", "Voyage", "Reisen", "Viaggi", "Viagens"],
    ["Crecimiento personal", "Self-improvement", "Développement personnel", "Persönlichkeitsentwicklung", "Crescita personale", "Desenvolvimento pessoal"],
    ["Cultura", "Culture", "Culture", "Kultur", "Cultura", "Cultura"],
    ["Emprendimiento", "Entrepreneurship", "Entrepreneuriat", "Unternehmertum", "Imprenditoria", "Empreendedorismo"],
    ["Libros", "Books", "Livres", "Bücher", "Libri", "Livros"],
    ["Personal", "Personal", "Personnel", "Persönlich", "Personale", "Pessoal"],
    ["Lugares", "Places", "Lieux", "Orte", "Luoghi", "Lugares"],
    ["Filosofía", "Philosophy", "Philosophie", "Philosophie", "Filosofia", "Filosofia"],
    ["Familia", "Family", "Famille", "Familie", "Famiglia", "Família"],
    ["Salud mental", "Mental health", "Santé mentale", "Psychische Gesundheit", "Salute mentale", "Saúde mental"],
    ["Artes visuales", "Visual arts", "Arts visuels", "Bildende Kunst", "Arti visive", "Artes visuais"],
    ["Medicina", "Medicine", "Médecine", "Medizin", "Medicina", "Medicina"],
    ["Aficiones", "Hobbies", "Passe-temps", "Hobbys", "Hobby", "Passatempos"],
    ["Artes escénicas", "Performing arts", "Arts du spectacle", "Darstellende Kunst", "Arti performative", "Artes cénicas"],
    ["Fantasía", "Fantasy", "Fantaisie", "Fantasie", "Fantasy", "Fantasia"],
    ["Espiritualidad", "Spirituality", "Spiritualité", "Spiritualität", "Spiritualità", "Espiritualidade"],
    ["Alternativo", "Alternative", "Alternatif", "Alternative", "Alternativo", "Alternativo"],
    ["Carrera", "Careers", "Carrière", "Karriere", "Carriera", "Carreira"],
    ["Gestión", "Management", "Gestion", "Management", "Gestione", "Gestão"],
    ["Inglés", "English", "Anglais", "Englisch", "Inglese", "Inglês"],
    ["Inglés (EE. UU.)", "English (US)", "Anglais (É.-U.)", "Englisch (USA)", "Inglese (USA)", "Inglês (EUA)"],
    ["Español", "Spanish", "Espagnol", "Spanisch", "Spagnolo", "Espanhol"],
    ["Español (España)", "Spanish (Spain)", "Espagnol (Espagne)", "Spanisch (Spanien)", "Spagnolo (Spagna)", "Espanhol (Espanha)"],
    ["Portugués", "Portuguese", "Portugais", "Portugiesisch", "Portoghese", "Português"],
    ["Portugués (Brasil)", "Portuguese (Brazil)", "Portugais (Brésil)", "Portugiesisch (Brasilien)", "Portoghese (Brasile)", "Português (Brasil)"],
    ["Francés", "French", "Français", "Französisch", "Francese", "Francês"],
    ["Alemán", "German", "Allemand", "Deutsch", "Tedesco", "Alemão"],
    ["Italiano", "Italian", "Italien", "Italienisch", "Italiano", "Italiano"],
    ["Hindi", "Hindi", "Hindi", "Hindi", "Hindi", "Hindi"],
    ["Indonesio", "Indonesian", "Indonésien", "Indonesisch", "Indonesiano", "Indonésio"],
    ["Árabe", "Arabic", "Arabe", "Arabisch", "Arabo", "Árabe"],
    ["Japonés", "Japanese", "Japonais", "Japanisch", "Giapponese", "Japonês"],
    ["Chino simplificado", "Simplified Chinese", "Chinois simplifié", "Vereinfachtes Chinesisch", "Cinese semplificato", "Chinês simplificado"],
    ["Ruso", "Russian", "Russe", "Russisch", "Russo", "Russo"],
    ["Todos", "All", "Tous", "Alle", "Tutti", "Todos"],
    ["Todos los podcasts", "All podcasts", "Tous les podcasts", "Alle Podcasts", "Tutti i podcast", "Todos os podcasts"],
    ["Carga la base de datos completa por bloques", "Loads the full database in batches", "Charge la base de données complète par blocs", "Lädt die gesamte Datenbank in Blöcken", "Carica l’intero database a blocchi", "Carrega a base de dados completa por blocos"],
    ["El catálogo no contiene la sección completa de podcasts.", "The catalogue does not contain the full podcast section.", "Le catalogue ne contient pas la section complète des podcasts.", "Der Katalog enthält nicht den vollständigen Podcast-Bereich.", "Il catalogo non contiene la sezione completa dei podcast.", "O catálogo não contém a secção completa de podcasts."],
    ["El bloque de podcasts no es válido", "The podcast block is not valid", "Le bloc de podcasts n’est pas valide", "Der Podcast-Block ist ungültig", "Il blocco di podcast non è valido", "O bloco de podcasts não é válido"],
    ["El navegador no admite la descompresión gzip", "The browser does not support gzip decompression", "Le navigateur ne prend pas en charge la décompression gzip", "Der Browser unterstützt keine gzip-Dekomprimierung", "Il browser non supporta la decompressione gzip", "O navegador não suporta a descompressão gzip"],
    ["Cargando episodios…", "Loading episodes…", "Chargement des épisodes…", "Folgen werden geladen…", "Caricamento episodi…", "A carregar episódios…"],
    ["No se pudieron cargar los episodios", "The episodes could not be loaded", "Impossible de charger les épisodes", "Die Folgen konnten nicht geladen werden", "Impossibile caricare gli episodi", "Não foi possível carregar os episódios"],
    ["No se pudieron cargar los episodios. Comprueba tu conexión o configura el proxy CORS en Opciones.", "The episodes could not be loaded. Check your connection or set up the CORS proxy in Options.", "Impossible de charger les épisodes. Vérifie ta connexion ou configure le proxy CORS dans Options.", "Die Folgen konnten nicht geladen werden. Prüfe deine Verbindung oder richte den CORS-Proxy in den Optionen ein.", "Impossibile caricare gli episodi. Controlla la connessione o configura il proxy CORS nelle Opzioni.", "Não foi possível carregar os episódios. Verifica a ligação ou configura o proxy CORS nas Opções."],
    ["No se encontró el feed RSS de este podcast.", "The RSS feed for this podcast was not found.", "Le flux RSS de ce podcast est introuvable.", "Der RSS-Feed dieses Podcasts wurde nicht gefunden.", "Il feed RSS di questo podcast non è stato trovato.", "O feed RSS deste podcast não foi encontrado."],
    ["No hay episodios disponibles en este podcast", "There are no episodes available for this podcast", "Aucun épisode disponible pour ce podcast", "Für diesen Podcast sind keine Folgen verfügbar", "Non ci sono episodi disponibili per questo podcast", "Não há episódios disponíveis neste podcast"],
    ["Sin resultados en los podcasts cargados", "No results in the loaded podcasts", "Aucun résultat dans les podcasts chargés", "Keine Ergebnisse in den geladenen Podcasts", "Nessun risultato nei podcast caricati", "Sem resultados nos podcasts carregados"],
    ["Carga más bloques para seguir buscando en la base de datos.", "Load more batches to keep searching the database.", "Charge plus de blocs pour continuer la recherche dans la base de données.", "Lade weitere Blöcke, um die Datenbank weiter zu durchsuchen.", "Carica altri blocchi per continuare la ricerca nel database.", "Carrega mais blocos para continuar a pesquisar na base de dados."],
    ["Episodio sin título", "Untitled episode", "Épisode sans titre", "Folge ohne Titel", "Episodio senza titolo", "Episódio sem título"],
    ["Este episodio no tiene audio disponible", "This episode has no audio available", "Cet épisode n’a pas d’audio disponible", "Für diese Folge ist kein Audio verfügbar", "Questo episodio non ha audio disponibile", "Este episódio não tem áudio disponível"],
    ["No se pudo reproducir este episodio", "This episode could not be played", "Impossible de lire cet épisode", "Diese Folge konnte nicht abgespielt werden", "Impossibile riprodurre questo episodio", "Não foi possível reproduzir este episódio"],
    ["A – Z", "A – Z", "A – Z", "A – Z", "A – Z", "A – Z"],
    ["Búsqueda", "Search", "Recherche", "Suche", "Ricerca", "Pesquisa"],
    ["Buscando…", "Searching…", "Recherche…", "Suche läuft…", "Ricerca…", "A pesquisar…"],
    ["Buscando en toda la base de datos…", "Searching the entire database…", "Recherche dans toute la base de données…", "Gesamte Datenbank wird durchsucht…", "Ricerca nell’intera banca dati…", "A pesquisar em toda a base de dados…"],
    ["Recorriendo los bloques del catálogo completo.", "Scanning the blocks of the full catalogue.", "Parcours des blocs du catalogue complet.", "Blöcke des gesamten Katalogs werden durchsucht.", "Scansione dei blocchi del catalogo completo.", "A percorrer os blocos do catálogo completo."],
    ["No se pudo completar la búsqueda", "The search could not be completed", "La recherche n’a pas pu aboutir", "Die Suche konnte nicht abgeschlossen werden", "Impossibile completare la ricerca", "Não foi possível concluir a pesquisa"],
    ["El índice de búsqueda de podcasts no está disponible.", "The podcast search index is not available.", "L’index de recherche des podcasts n’est pas disponible.", "Der Podcast-Suchindex ist nicht verfügbar.", "L’indice di ricerca dei podcast non è disponibile.", "O índice de pesquisa de podcasts não está disponível."],
    ["No se pudo buscar en la base de datos. Comprueba tu conexión e inténtalo de nuevo.", "The database could not be searched. Check your connection and try again.", "Impossible de rechercher dans la base de données. Vérifie ta connexion et réessaie.", "Die Datenbank konnte nicht durchsucht werden. Prüfe deine Verbindung und versuche es erneut.", "Impossibile cercare nella banca dati. Controlla la connessione e riprova.", "Não foi possível pesquisar na base de dados. Verifica a ligação e tenta novamente."],
    ["Mostrando los resultados más populares de la base de datos", "Showing the most popular results from the database", "Affichage des résultats les plus populaires de la base de données", "Die beliebtesten Ergebnisse der Datenbank werden angezeigt", "Visualizzazione dei risultati più popolari della banca dati", "A mostrar os resultados mais populares da base de dados"],
    ["Búsqueda completada en toda la base de datos", "Search completed across the entire database", "Recherche terminée dans toute la base de données", "Suche in der gesamten Datenbank abgeschlossen", "Ricerca completata nell’intera banca dati", "Pesquisa concluída em toda a base de dados"],
    ["No se pudo completar la búsqueda en la base de datos", "The database search could not be completed", "La recherche dans la base de données n’a pas pu aboutir", "Die Datenbanksuche konnte nicht abgeschlossen werden", "Impossibile completare la ricerca nella banca dati", "Não foi possível concluir a pesquisa na base de dados"]
  ]);
  UNITS.push(...[
    ["podcast", "podcast", "podcast", "Podcast", "podcast", "podcast"],
    ["Podcasts de", "Podcasts from", "Podcasts de", "Podcasts aus", "Podcast di", "Podcasts de"],
    ["Descubre podcasts por categorías", "Discover podcasts by category", "Découvre des podcasts par catégorie", "Entdecke Podcasts nach Kategorie", "Scopri podcast per categoria", "Descobre podcasts por categoria"],
    ["Explora emisoras de radio por país", "Explore radio stations by country", "Explore les stations de radio par pays", "Entdecke Radiosender nach Land", "Esplora stazioni radio per paese", "Explora estações de rádio por país"],
    ["Explora podcasts por país", "Explore podcasts by country", "Explore les podcasts par pays", "Entdecke Podcasts nach Land", "Esplora podcast per paese", "Explora podcasts por país"],
    ["Categorías populares", "Popular categories", "Catégories populaires", "Beliebte Kategorien", "Categorie popolari", "Categorias populares"],
    ["Países populares", "Popular countries", "Pays populaires", "Beliebte Länder", "Paesi popolari", "Países populares"],
    ["Buscar categorías...", "Search categories...", "Rechercher des catégories…", "Kategorien suchen…", "Cerca categorie…", "Pesquisar categorias…"],
    ["Buscar países...", "Search countries...", "Rechercher des pays…", "Länder suchen…", "Cerca paesi…", "Pesquisar países…"],
    ["podcasts", "podcasts", "podcasts", "Podcasts", "podcast", "podcasts"],
    ["episodio", "episode", "épisode", "Folge", "episodio", "episódio"],
    ["episodios", "episodes", "épisodes", "Folgen", "episodi", "episódios"],
    ["categorías", "categories", "catégories", "Kategorien", "categorie", "categorias"],
    ["categoría", "category", "catégorie", "Kategorie", "categoria", "categoria"],
    ["idiomas", "languages", "langues", "Sprachen", "lingue", "idiomas"],
    ["idioma", "language", "langue", "Sprache", "lingua", "idioma"],
    ["resultado", "result", "résultat", "Ergebnis", "risultato", "resultado"],
    ["resultados", "results", "résultats", "Ergebnisse", "risultati", "resultados"]
  ]);
  PATS.push(...[
    ["^([\\d.,\\s\\u00a0\\u202f]+) podcasts en esta sección · ([\\d.,\\s\\u00a0\\u202f]+) destacados cargados$", "$1 podcasts in this section · $2 featured loaded", "$1 podcasts dans cette section · $2 à la une chargés", "$1 Podcasts in diesem Bereich · $2 empfohlene geladen", "$1 podcast in questa sezione · $2 in evidenza caricati", "$1 podcasts nesta secção · $2 em destaque carregados"],
    ["^([\\d.,\\s\\u00a0\\u202f]+) de ([\\d.,\\s\\u00a0\\u202f]+) podcasts$", "$1 of $2 podcasts", "$1 sur $2 podcasts", "$1 von $2 Podcasts", "$1 di $2 podcast", "$1 de $2 podcasts"],
    ["^Pausar (.+)$", "Pause $1", "Mettre en pause $1", "$1 pausieren", "Metti in pausa $1", "Pausar $1"],
    ["^Reproducir (.+)$", "Play $1", "Lire $1", "$1 abspielen", "Riproduci $1", "Reproduzir $1"],
    ["^Favorito (.+)$", "Favourite $1", "Favori $1", "Favorit $1", "Preferito $1", "Favorito $1"],
    ["^Más información sobre (.+)$", "More information about $1", "Plus d’informations sur $1", "Mehr Informationen über $1", "Più informazioni su $1", "Mais informações sobre $1"],
    ["^Episodios de (.+)$", "Episodes of $1", "Épisodes de $1", "Folgen von $1", "Episodi di $1", "Episódios de $1"],
    ["^Cargar más \((.+)\)$", "Load more ($1)", "Charger plus ($1)", "Mehr laden ($1)", "Carica altro ($1)", "Carregar mais ($1)"],
    ["^Página ([\d.,\s\u00a0\u202f]+) de ([\d.,\s\u00a0\u202f]+)$", "Page $1 of $2", "Page $1 sur $2", "Seite $1 von $2", "Pagina $1 di $2", "Página $1 de $2"],
    ["^Buscando en la base de datos… ([\d.,\s\u00a0\u202f]+) de ([\d.,\s\u00a0\u202f]+) bloques$", "Searching the database… $1 of $2 blocks", "Recherche dans la base de données… $1 sur $2 blocs", "Datenbank wird durchsucht… $1 von $2 Blöcke", "Ricerca nella banca dati… $1 di $2 blocchi", "A pesquisar na base de dados… $1 de $2 blocos"]
  ]);
  ROWS.push(...[
    ["Descubre emisoras de radio según tus géneros musicales favoritos", "Discover radio stations by your favorite music genres", "Découvre des stations de radio selon tes genres musicaux préférés", "Entdecke Radiosender nach deinen Lieblingsmusikgenres", "Scopri stazioni radio in base ai tuoi generi musicali preferiti", "Descobre estações de rádio segundo os teus géneros musicais favoritos"],
    ["Buscar géneros...", "Search genres...", "Rechercher des genres…", "Genres suchen…", "Cerca generi…", "Pesquisar géneros…"],
    ["Géneros populares", "Popular genres", "Genres populaires", "Beliebte Genres", "Generi popolari", "Géneros populares"],
    ["Mostrar", "Show", "Afficher", "Anzeigen", "Mostra", "Mostrar"],
    ["Ordenar por", "Sort by", "Trier par", "Sortieren nach", "Ordina per", "Ordenar por"],
    ["Vista", "View", "Vue", "Ansicht", "Vista", "Vista"],
    ["Vista de lista", "List view", "Vue liste", "Listenansicht", "Visualizzazione elenco", "Visualização em lista"],
    ["Vista de tarjetas", "Card view", "Vue cartes", "Kartenansicht", "Visualizzazione schede", "Visualização em cartões"],
    ["General", "General", "Général", "Allgemein", "Generale", "Geral"],
    ["Autonómicas", "Regional", "Régionales", "Regional", "Regionali", "Regionais"],
    ["Locales", "Local", "Locales", "Lokal", "Locali", "Locais"],
    ["Series", "Series", "Séries", "Serien", "Serie", "Séries"],
    ["Documentales", "Documentaries", "Documentaires", "Dokumentationen", "Documentari", "Documentários"],
    ["Compras", "Shopping", "Shopping", "Shopping", "Shopping", "Compras"],
    ["Clima", "Weather", "Météo", "Wetter", "Meteo", "Clima"],
    ["Emisora no disponible", "Station unavailable", "Station indisponible", "Sender nicht verfügbar", "Stazione non disponibile", "Estação indisponível"],
    ["Aún no tienes podcasts favoritos.", "You have no favourite podcasts yet.", "Tu n'as pas encore de podcasts favoris.", "Du hast noch keine Lieblings-Podcasts.", "Non hai ancora podcast preferiti.", "Ainda não tens podcasts favoritos."],
    ["Radio y Podcasts", "Radio and Podcasts", "Radio et Podcasts", "Radio und Podcasts", "Radio e Podcast", "Rádio e Podcasts"],
    ["Emisoras locales", "Local stations", "Radios locales", "Lokale Sender", "Emittenti locali", "Estações locais"],
    ["Emisoras Locales", "Local Stations", "Radios locales", "Lokale Sender", "Radio locali", "Estações locais"],
    ["Emisoras ordenadas cerca de tu ubicación", "Stations sorted near your location", "Radios triées près de ta position", "Sender nach Nähe zu deinem Standort sortiert", "Emittenti ordinate vicino alla tua posizione", "Estações ordenadas perto da tua localização"],
    ["📍 Usar mi GPS", "📍 Use my GPS", "📍 Utiliser mon GPS", "📍 Mein GPS nutzen", "📍 Usa il mio GPS", "📍 Usar o meu GPS"],
    ["📍 Coordenadas guardadas. No se pudo consultar el nombre de la ciudad; las radios cercanas ya están ordenadas por distancia.", "📍 Coordinates saved. The city name could not be looked up; nearby stations are already sorted by distance.", "📍 Coordonnées enregistrées. Impossible de consulter le nom de la ville ; les radios proches sont déjà triées par distance.", "📍 Koordinaten gespeichert. Der Stadtname konnte nicht abgefragt werden; nahe Sender sind bereits nach Entfernung sortiert.", "📍 Coordinate salvate. Impossibile consultare il nome della città; le emittenti vicine sono già ordinate per distanza.", "📍 Coordenadas guardadas. Não foi possível consultar o nome da cidade; as rádios próximas já estão ordenadas por distância."],
    ["emisoras con coordenadas ordenadas de más cercana a más lejana.", "stations with coordinates sorted from nearest to farthest.", "radios avec coordonnées triées de la plus proche à la plus éloignée.", "Sender mit Koordinaten von nah nach fern sortiert.", "emittenti con coordinate ordinate dalla più vicina alla più lontana.", "estações com coordenadas ordenadas da mais próxima para a mais distante."],
    ["detección instantánea por", "instant detection using", "détection instantanée par", "Soforterkennung über", "rilevamento immediato tramite", "deteção instantânea através de"],
    ["Usa el GPS para ordenar por distancia.", "Use GPS to sort by distance.", "Utilise le GPS pour trier par distance.", "Nutze GPS, um nach Entfernung zu sortieren.", "Usa il GPS per ordinare per distanza.", "Usa o GPS para ordenar por distância."],
    ["Quitar del historial", "Remove from history", "Retirer de l'historique", "Aus dem Verlauf entfernen", "Rimuovi dalla cronologia", "Remover do histórico"],
    ["¿Quieres quitar este episodio del historial?", "Do you want to remove this episode from history?", "Veux-tu retirer cet épisode de l'historique ?", "Möchtest du diese Folge aus dem Verlauf entfernen?", "Vuoi rimuovere questo episodio dalla cronologia?", "Queres remover este episódio do histórico?"],
    ["Quitar de Emisoras recientes", "Remove from Recent stations", "Retirer des Stations récentes", "Aus Zuletzt gehörte Sender entfernen", "Rimuovi dalle Stazioni recenti", "Remover de Estações recentes"],
    ["Eliminada de Emisoras recientes", "Removed from Recent stations", "Retirée des Stations récentes", "Aus Zuletzt gehörte Sender entfernt", "Rimossa dalle Stazioni recenti", "Removida de Estações recentes"],
    ["Historial borrado", "History cleared", "Historique effacé", "Verlauf gelöscht", "Cronologia cancellata", "Histórico apagado"],
    ["Solo favoritos", "Favorites only", "Favoris uniquement", "Nur Favoriten", "Solo preferiti", "Só favoritos"],
    ["Lista completa de podcasts", "Full podcast list", "Liste complète des podcasts", "Vollständige Podcast-Liste", "Elenco completo dei podcast", "Lista completa de podcasts"],
    ["Buscar episodio por título…", "Search episodes by title…", "Rechercher un épisode par titre…", "Folgen nach Titel suchen…", "Cerca episodi per titolo…", "Pesquisar episódios por título…"],
    ["Buscar episodios", "Search episodes", "Rechercher des épisodes", "Folgen suchen", "Cerca episodi", "Pesquisar episódios"],
    ["Todas las emisoras", "All stations", "Toutes les radios", "Alle Sender", "Tutte le emittenti", "Todas as estações"],
    ["Mapa", "Map", "Carte", "Karte", "Mappa", "Mapa"],
    ["Explorar por región", "Explore by region", "Explorer par région", "Nach Region erkunden", "Esplora per regione", "Explorar por região"],
    ["Modo aleatorio", "Random Mode", "Mode aléatoire", "Zufallsmodus", "Modalità casuale", "Modo aleatório"],
    ["Zapping", "Zapping", "Zapping", "Zapping", "Zapping", "Zapping"],
    ["Popular en", "Popular in", "Populaire en", "Beliebt in", "Popolari in", "Popular em"],
    ["Popular en tu país", "Popular in your country", "Populaire dans ton pays", "Beliebt in deinem Land", "Popolari nel tuo paese", "Popular no teu país"],
    ["Sugerencias de tus favoritas", "Favorite Suggestions", "Suggestions de favoris", "Favoritenvorschläge", "Suggerimenti dai preferiti", "Sugestões de favoritos"],
    ["Tendencias cerca de ti", "Trends Near You", "Tendances près de chez toi", "Trends in deiner Nähe", "Tendenze vicino a te", "Tendências perto de ti"],
    ["Más escuchados", "Most Listened To", "Les plus écoutés", "Meistgehört", "Più ascoltati", "Mais ouvidos"],
    ["Podcasts recomendados", "Recommended Podcasts", "Podcasts recommandés", "Empfohlene Podcasts", "Podcast consigliati", "Podcasts recomendados"],
    ["Artistas populares", "Popular Artists", "Artistes populaires", "Beliebte Künstler", "Artisti popolari", "Artistas populares"],
    ["Canciones populares", "Popular Songs", "Chansons populaires", "Beliebte Songs", "Canzoni popolari", "Músicas populares"],
    ["Según tu historial de música", "Based on your music history", "D'après ton historique musical", "Basierend auf deinem Musikverlauf", "In base alla tua cronologia musicale", "Com base no teu histórico de música"],
    ["Cargando ubicaciones de podcasts…", "Loading podcast locations…", "Chargement des emplacements des podcasts…", "Podcast-Standorte werden geladen…", "Caricamento delle posizioni dei podcast…", "A carregar localizações dos podcasts…"],
    ["Abrir", "Open", "Ouvrir", "Öffnen", "Apri", "Abrir"],
    ["Escuchadas recientemente", "Recently Played", "Écoutées récemment", "Zuletzt gehört", "Ascoltate di recente", "Ouvidas recentemente"],
    ["Distancia", "Distance", "Distance", "Entfernung", "Distanza", "Distância"],
    ["Tendencia", "Trend", "Tendance", "Trend", "Tendenza", "Tendência"],
    ["Coincidencia", "Match", "Correspondance", "Übereinstimmung", "Corrispondenza", "Correspondência"],
    ["Nuevos", "New", "Nouveautés", "Neu", "Nuovi", "Novos"],
    ["Debates", "Debates", "Débats", "Debatten", "Dibattiti", "Debates"],
    ["Top 100", "Top 100", "Top 100", "Top 100", "Top 100", "Top 100"],
    ["Buscar podcast...", "Search podcast...", "Rechercher un podcast...", "Podcast suchen...", "Cerca podcast...", "Pesquisar podcast..."],
    ["Filtro de región", "Region filter", "Filtre de région", "Regionsfilter", "Filtro regione", "Filtro de região"],
    ["Categorías de géneros", "Genre categories", "Catégories de genres", "Genre-Kategorien", "Categorie di generi", "Categorias de géneros"],
    ["podcasts", "podcasts", "podcasts", "Podcasts", "podcast", "podcasts"],
    ["podcast", "podcast", "podcast", "Podcast", "podcast", "podcast"],
    ["Buscar en toda la app…", "Search across the app…", "Rechercher dans toute l’app…", "In der ganzen App suchen…", "Cerca in tutta l’app…", "Pesquisar em toda a app…"],
    ["Tendencias en", "Trending in", "Tendances en", "Trends in", "Tendenze in", "Tendências em"],
    ["Aprender inglés", "Learn English", "Apprendre l’anglais", "Englisch lernen", "Impara l’inglese", "Aprender inglês"],
    ["Aprender español", "Learn Spanish", "Apprendre l’espagnol", "Spanisch lernen", "Impara lo spagnolo", "Aprender espanhol"],
    ["Aprender francés", "Learn French", "Apprendre le français", "Französisch lernen", "Impara il francese", "Aprender francês"],
    ["Aprender portugués (Brasil)", "Learn Portuguese (Brazil)", "Apprendre le portugais (Brésil)", "Portugiesisch (Brasilien) lernen", "Impara il portoghese (Brasile)", "Aprender português (Brasil)"],
    ["Aprender japonés", "Learn Japanese", "Apprendre le japonais", "Japanisch lernen", "Impara il giapponese", "Aprender japonês"],
    ["Aprender alemán", "Learn German", "Apprendre l’allemand", "Deutsch lernen", "Impara il tedesco", "Aprender alemão"],
    ["Aprender chino", "Learn Chinese", "Apprendre le chinois", "Chinesisch lernen", "Impara il cinese", "Aprender chinês"],
    ["Buscando podcasts…", "Searching podcasts…", "Recherche de podcasts…", "Podcasts werden gesucht…", "Ricerca podcast…", "A pesquisar podcasts…"],
    ["Escribe al menos 2 letras para buscar en Radio y Podcasts.", "Type at least 2 letters to search Radio and Podcasts.", "Tape au moins 2 lettres pour rechercher dans Radio et Podcasts.", "Mindestens 2 Buchstaben eingeben, um in Radio und Podcasts zu suchen.", "Digita almeno 2 lettere per cercare in Radio e Podcast.", "Escreve pelo menos 2 letras para pesquisar em Rádio e Podcasts."]
  ]);
  PATS.push(...[
    ["^Podcasts en (.+)$", "Podcasts in $1", "Podcasts en $1", "Podcasts auf $1", "Podcast in $1", "Podcasts em $1"],
    ["^Popular en (.+)$", "Popular in $1", "Populaire en $1", "Beliebt in $1", "Popolari in $1", "Popular em $1"],
    ["^Tendencias en (.+)$", "Trending in $1", "Tendances en $1", "Trends in $1", "Tendenze in $1", "Tendências em $1"],
    ["^Resultados para «(.+)»$", "Results for “$1”", "Résultats pour « $1 »", "Ergebnisse für „$1“", "Risultati per «$1»", "Resultados para «$1»"],
    ["^Podcasts de (.+)$", "$1 podcasts", "Podcasts $1", "Podcasts aus $1", "Podcast $1", "Podcasts de $1"],
    ["^Emisoras de radio de (.+)$", "$1 radio stations", "Radios $1", "$1-Radiosender", "Stazioni radio $1", "Estações de rádio $1"],
    ["^([\\d.,\\s\\u00a0\\u202f]+) emisoras$", "$1 stations", "$1 radios", "$1 Sender", "$1 stazioni", "$1 estações"],
    ["^([\\d.,\\s\\u00a0\\u202f]+) emisoras de radio disponibles$", "$1 radio stations available", "$1 radios disponibles", "$1 Radiosender verfügbar", "$1 stazioni radio disponibili", "$1 estações de rádio disponíveis"],
    ["^Emisoras en esta zona: (.+)$", "Stations in this area: $1", "Radios dans cette zone : $1", "Sender in diesem Bereich: $1", "Emittenti in questa zona: $1", "Estações nesta zona: $1"],
    ["^([\\d.,\\s\\u00a0\\u202f]+) de ([\\d.,\\s\\u00a0\\u202f]+) situadas · ([\\d.,\\s\\u00a0\\u202f]+) encontradas$", "$1 of $2 located · $3 found", "$1 sur $2 localisées · $3 trouvées", "$1 von $2 positioniert · $3 gefunden", "$1 di $2 posizionate · $3 trovate", "$1 de $2 localizadas · $3 encontradas"],
    ["^(.+) · detección instantánea por (.+) y (.+)\\. Usa el GPS para ordenar por distancia\\.$", "$1 · instant detection using $2 and $3. Use GPS to sort by distance.", "$1 · détection instantanée par $2 et $3. Utilise le GPS pour trier par distance.", "$1 · Sofortige Erkennung anhand von $2 und $3. Verwende GPS, um nach Entfernung zu sortieren.", "$1 · rilevamento istantaneo tramite $2 e $3. Usa il GPS per ordinare per distanza.", "$1 · deteção instantânea por $2 e $3. Usa o GPS para ordenar por distância."]
  ]);
  // Traducciones adicionales: interfaz, avisos, mapas, reproductores y podcasts
  ROWS.push(
    ["Cargar radios", "Load stations", "Charger les stations", "Sender laden", "Carica stazioni", "Carregar estações"],
    ["Radio Browser en línea o copias offline en Parquet.", "Radio Browser online or offline Parquet copies.", "Radio Browser en ligne ou copies hors ligne en Parquet.", "Radio Browser online oder Offline-Parquet-Kopien.", "Radio Browser online o copie offline in Parquet.", "Radio Browser online ou cópias offline em Parquet."],
    ["Radio offline (Parquet y ORB)", "Offline radio (Parquet and ORB)", "Radio hors ligne (Parquet et ORB)", "Offline-Radio (Parquet und ORB)", "Radio offline (Parquet e ORB)", "Rádio offline (Parquet e ORB)"],
    ["Elige una copia Parquet detectada o una lista guardada en este navegador. Los enlaces ORB solo se cargan desde el Parquet.", "Choose a detected Parquet copy or a list saved in this browser. ORB links are only loaded from the Parquet.", "Choisis une copie Parquet détectée ou une liste enregistrée dans ce navigateur. Les liens ORB ne se chargent que depuis le Parquet.", "Wähle eine erkannte Parquet-Kopie oder eine in diesem Browser gespeicherte Liste. ORB-Links werden nur aus der Parquet-Datei geladen.", "Scegli una copia Parquet rilevata o una lista salvata in questo browser. I link ORB vengono caricati solo dal Parquet.", "Escolhe uma cópia Parquet detetada ou uma lista guardada neste navegador. As ligações ORB só são carregadas a partir do Parquet."],
    ["se abren desde la opción offline de Radio. Si no hay Parquet disponible, no se cargan enlaces ORB.", "they open from Radio's offline option. If no Parquet is available, ORB links are not loaded.", "elles s'ouvrent depuis l'option hors ligne de Radio. Sans Parquet disponible, les liens ORB ne se chargent pas.", "sie werden über die Offline-Option von Radio geöffnet. Ohne verfügbare Parquet-Datei werden keine ORB-Links geladen.", "si aprono dall'opzione offline di Radio. Se non è disponibile un Parquet, i link ORB non vengono caricati.", "abrem-se a partir da opção offline de Rádio. Sem Parquet disponível, as ligações ORB não são carregadas."],
    ["Abrir archivo Parquet…", "Open Parquet file…", "Ouvrir un fichier Parquet…", "Parquet-Datei öffnen…", "Apri file Parquet…", "Abrir ficheiro Parquet…"],
    ["Al abrir Radio Browser, una lista de radio, un mapa o una señal, tu dispositivo conecta directamente con el proveedor correspondiente. Ese proveedor puede registrar datos técnicos propios de toda conexión, como la dirección IP, la fecha y el agente del navegador. Mi Radio FM no recibe ni almacena esa información en un servidor propio.", "When you open Radio Browser, a radio list, a map or a stream, your device connects directly to the relevant provider. That provider may log technical data typical of any connection, such as IP address, date and browser agent. Mi Radio FM does not receive or store that information on its own server.", "En ouvrant Radio Browser, une liste de radios, une carte ou un flux, ton appareil se connecte directement au fournisseur concerné. Celui-ci peut enregistrer des données techniques propres à toute connexion, comme l'adresse IP, la date et l'agent du navigateur. Mi Radio FM ne reçoit ni ne stocke ces informations sur son propre serveur.", "Wenn du Radio Browser, eine Senderliste, eine Karte oder einen Stream öffnest, verbindet sich dein Gerät direkt mit dem jeweiligen Anbieter. Dieser kann technische Verbindungsdaten wie IP-Adresse, Datum und Browser-Agent protokollieren. Mi Radio FM empfängt und speichert diese Informationen nicht auf einem eigenen Server.", "Quando apri Radio Browser, una lista di radio, una mappa o un flusso, il dispositivo si collega direttamente al fornitore corrispondente. Quest'ultimo può registrare dati tecnici tipici di ogni connessione, come indirizzo IP, data e agente del browser. Mi Radio FM non riceve né archivia questi dati su un server proprio.", "Ao abrir o Radio Browser, uma lista de rádios, um mapa ou uma emissão, o teu dispositivo liga-se diretamente ao fornecedor correspondente. Esse fornecedor pode registar dados técnicos próprios de qualquer ligação, como o endereço IP, a data e o agente do navegador. O Mi Radio FM não recebe nem armazena essa informação num servidor próprio."],
    ["Buscar Top 100", "Search Top 100", "Rechercher dans le Top 100", "Top 100 durchsuchen", "Cerca nella Top 100", "Pesquisar no Top 100"],
    ["Continuar sin cargar radios", "Continue without loading stations", "Continuer sans charger de stations", "Ohne Laden von Sendern fortfahren", "Continua senza caricare stazioni", "Continuar sem carregar estações"],
    ["El idioma, el tema, el volumen, tus emisoras favoritas, tus listas, el historial y las grabaciones se conservan en el almacenamiento local de este navegador o de la aplicación. Puedes borrarlos desde Ajustes o desde las opciones de cada sección.", "Language, theme, volume, favorite stations, lists, history and recordings are stored in this browser's or app's local storage. You can delete them from Settings or from each section's options.", "La langue, le thème, le volume, tes radios favorites, tes listes, l'historique et les enregistrements sont conservés dans le stockage local de ce navigateur ou de l'application. Tu peux les effacer depuis Réglages ou depuis les options de chaque section.", "Sprache, Design, Lautstärke, Lieblingssender, Listen, Verlauf und Aufnahmen werden im lokalen Speicher dieses Browsers bzw. der App gespeichert. Du kannst sie in den Einstellungen oder den Optionen der jeweiligen Bereiche löschen.", "Lingua, tema, volume, stazioni preferite, liste, cronologia e registrazioni sono conservati nello spazio locale di questo browser o dell'app. Puoi eliminarli da Impostazioni o dalle opzioni di ogni sezione.", "O idioma, tema, volume, estações favoritas, listas, histórico e gravações ficam guardados no armazenamento local deste navegador ou da aplicação. Podes eliminá-los em Definições ou nas opções de cada secção."],
    ["Las emisiones y listas de radio pertenecen a sus titulares. La aplicación no aloja ni controla esos contenidos y no garantiza su disponibilidad, calidad, legalidad o continuidad. Si detectas un contenido inadecuado, deja de reproducirlo y comunícalo a su proveedor.", "Radio broadcasts and lists belong to their respective owners. The app does not host or control that content and does not guarantee its availability, quality, legality or continuity. If you find inappropriate content, stop playing it and report it to its provider.", "Les émissions et listes de radios appartiennent à leurs titulaires. L'application n'héberge ni ne contrôle ces contenus et ne garantit pas leur disponibilité, qualité, légalité ou continuité. Si tu repères un contenu inapproprié, arrête sa lecture et signale-le à son fournisseur.", "Sendungen und Senderlisten gehören ihren jeweiligen Inhabern. Die App hostet oder kontrolliert diese Inhalte nicht und garantiert weder Verfügbarkeit noch Qualität, Rechtmäßigkeit oder Fortbestand. Wenn du unangemessene Inhalte bemerkst, beende die Wiedergabe und melde es dem Anbieter.", "Trasmissioni e liste radio appartengono ai rispettivi titolari. L'app non ospita né controlla tali contenuti e non ne garantisce disponibilità, qualità, legalità o continuità. Se rilevi contenuti inappropriati, interrompi la riproduzione e segnalalo al fornitore.", "As emissões e listas de rádio pertencem aos seus titulares. A aplicação não aloja nem controla esses conteúdos e não garante a sua disponibilidade, qualidade, legalidade ou continuidade. Se detetares conteúdo inadequado, deixa de o reproduzir e comunica-o ao fornecedor."],
    ["Mi Radio FM es una aplicación para escuchar emisoras de radio que publiques o que estén disponibles en listas y servicios externos. Al utilizarla aceptas estas condiciones de uso.", "Mi Radio FM is an app for listening to radio stations that you publish or that are available in external lists and services. By using it you accept these terms of use.", "Mi Radio FM est une application pour écouter des radios que tu publies ou qui sont disponibles dans des listes et services externes. En l'utilisant, tu acceptes ces conditions d'utilisation.", "Mi Radio FM ist eine App zum Hören von Radiosendern, die du veröffentlichst oder die in externen Listen und Diensten verfügbar sind. Mit der Nutzung akzeptierst du diese Nutzungsbedingungen.", "Mi Radio FM è un'app per ascoltare stazioni radio che pubblichi o disponibili in liste e servizi esterni. Utilizzandola accetti queste condizioni d'uso.", "O Mi Radio FM é uma aplicação para ouvir estações de rádio que publiques ou que estejam disponíveis em listas e serviços externos. Ao utilizá-la aceitas estas condições de utilização."],
    ["Mi Radio FM reproduce señales públicas de radio. No necesitas crear una cuenta ni facilitar tu nombre, correo electrónico o teléfono.", "Mi Radio FM plays public radio streams. You do not need to create an account or provide your name, email or phone number.", "Mi Radio FM lit des flux radio publics. Tu n'as pas besoin de créer un compte ni de fournir ton nom, ton e-mail ou ton téléphone.", "Mi Radio FM gibt öffentliche Radiostreams wieder. Du musst kein Konto erstellen oder Name, E-Mail oder Telefonnummer angeben.", "Mi Radio FM riproduce flussi radio pubblici. Non serve creare un account né fornire nome, email o telefono.", "O Mi Radio FM reproduz sinais públicos de rádio. Não precisas de criar uma conta nem fornecer o teu nome, e-mail ou telefone."],
    ["Tus grabaciones se guardan solo en este dispositivo. Puedes descargarlas en formato Opus o eliminarlas.", "Your recordings are saved only on this device. You can download them in Opus format or delete them.", "Tes enregistrements sont enregistrés uniquement sur cet appareil. Tu peux les télécharger au format Opus ou les supprimer.", "Deine Aufnahmen werden nur auf diesem Gerät gespeichert. Du kannst sie im Opus-Format herunterladen oder löschen.", "Le tue registrazioni sono salvate solo su questo dispositivo. Puoi scaricarle in formato Opus o eliminarle.", "As tuas gravações são guardadas apenas neste dispositivo. Podes descarregá-las em formato Opus ou eliminá-las."],
    ["Eliminar grabaciones", "Delete recordings", "Supprimer les enregistrements", "Aufnahmen löschen", "Elimina registrazioni", "Eliminar gravações"],
    ["Selecciona las grabaciones que quieres descargar a tu dispositivo antes de eliminarlas.", "Select the recordings you want to download to your device before deleting them.", "Sélectionne les enregistrements à télécharger sur ton appareil avant de les supprimer.", "Wähle die Aufnahmen aus, die du vor dem Löschen auf dein Gerät herunterladen möchtest.", "Seleziona le registrazioni da scaricare sul dispositivo prima di eliminarle.", "Seleciona as gravações que queres descarregar para o teu dispositivo antes de as eliminares."],
    ["No se pudo preparar una grabación para descargar.", "One recording could not be prepared for download.", "Un enregistrement n'a pas pu être préparé pour le téléchargement.", "Eine Aufnahme konnte nicht zum Herunterladen vorbereitet werden.", "Non è stato possibile preparare una registrazione per il download.", "Não foi possível preparar uma gravação para descarregar."],
    ["Eliminar todas las grabaciones", "Delete all recordings", "Supprimer tous les enregistrements", "Alle Aufnahmen löschen", "Elimina tutte le registrazioni", "Eliminar todas as gravações"],
    ["Selecciona las grabaciones que quieres descargar a tu dispositivo antes de borrarlas. Las no seleccionadas se eliminarán sin descargar.", "Select the recordings you want to download to your device before deleting them. Unselected ones will be deleted without downloading.", "Sélectionne les enregistrements à télécharger sur ton appareil avant de les supprimer. Ceux non sélectionnés seront supprimés sans téléchargement.", "Wähle die Aufnahmen aus, die du vor dem Löschen auf dein Gerät herunterladen möchtest. Nicht ausgewählte werden ohne Download gelöscht.", "Seleziona le registrazioni da scaricare sul dispositivo prima di eliminarle. Quelle non selezionate verranno eliminate senza download.", "Seleciona as gravações que queres descarregar para o teu dispositivo antes de as apagares. As não selecionadas serão eliminadas sem descarregar."],
    ["No se pudo reproducir la grabación.", "The recording could not be played.", "Impossible de lire l'enregistrement.", "Die Aufnahme konnte nicht abgespielt werden.", "Non è stato possibile riprodurre la registrazione.", "Não foi possível reproduzir a gravação."],
    ["No se pudo preparar la grabación para descargar.", "The recording could not be prepared for download.", "L'enregistrement n'a pas pu être préparé pour le téléchargement.", "Die Aufnahme konnte nicht zum Herunterladen vorbereitet werden.", "Non è stato possibile preparare la registrazione per il download.", "Não foi possível preparar a gravação para descarregar."],
    ["Eliminar grabación", "Delete recording", "Supprimer l'enregistrement", "Aufnahme löschen", "Elimina registrazione", "Eliminar gravação"],
    ["Selecciona si quieres descargar esta grabación a tu dispositivo antes de eliminarla.", "Select whether you want to download this recording to your device before deleting it.", "Choisis si tu veux télécharger cet enregistrement sur ton appareil avant de le supprimer.", "Wähle, ob du diese Aufnahme vor dem Löschen auf dein Gerät herunterladen möchtest.", "Scegli se scaricare questa registrazione sul dispositivo prima di eliminarla.", "Seleciona se queres descarregar esta gravação para o teu dispositivo antes de a eliminares."],
    ["Emisora, podcast, ciudad o género…", "Station, podcast, city or genre…", "Radio, podcast, ville ou genre…", "Sender, Podcast, Stadt oder Genre…", "Stazione, podcast, città o genere…", "Estação, podcast, cidade ou género…"],
    ["Música popular", "Popular music", "Musique populaire", "Beliebte Musik", "Musica popolare", "Música popular"],
    ["Navegación principal", "Main navigation", "Navigation principale", "Hauptnavigation", "Navigazione principale", "Navegação principal"],
    ["No se pudo conectar con el servidor de Radio Browser. ¿Quieres cargar una copia Parquet offline?", "Could not connect to the Radio Browser server. Do you want to load an offline Parquet copy?", "Impossible de se connecter au serveur Radio Browser. Veux-tu charger une copie Parquet hors ligne ?", "Verbindung zum Radio-Browser-Server fehlgeschlagen. Möchtest du eine Offline-Parquet-Kopie laden?", "Impossibile connettersi al server di Radio Browser. Vuoi caricare una copia Parquet offline?", "Não foi possível ligar ao servidor do Radio Browser. Queres carregar uma cópia Parquet offline?"],
    ["Nombre, ciudad, país o género…", "Name, city, country or genre…", "Nom, ville, pays ou genre…", "Name, Stadt, Land oder Genre…", "Nome, città, paese o genere…", "Nome, cidade, país ou género…"],
    ["Radio Browser no responde", "Radio Browser is not responding", "Radio Browser ne répond pas", "Radio Browser antwortet nicht", "Radio Browser non risponde", "O Radio Browser não responde"],
    ["Resultados", "Results", "Résultats", "Ergebnisse", "Risultati", "Resultados"],
    ["Resultados de búsqueda", "Search results", "Résultats de recherche", "Suchergebnisse", "Risultati di ricerca", "Resultados da pesquisa"],
    ["Seleccionar todas", "Select all", "Tout sélectionner", "Alle auswählen", "Seleziona tutte", "Selecionar todas"],
    ["Usar copia guardada en el navegador", "Use copy saved in browser", "Utiliser la copie enregistrée dans le navigateur", "Im Browser gespeicherte Kopie verwenden", "Usa copia salvata nel browser", "Usar cópia guardada no navegador"],
    ["Cargar copia Parquet offline", "Load offline Parquet copy", "Charger une copie Parquet hors ligne", "Offline-Parquet-Kopie laden", "Carica copia Parquet offline", "Carregar cópia Parquet offline"],
    ["Elegir archivo Parquet…", "Choose Parquet file…", "Choisir un fichier Parquet…", "Parquet-Datei auswählen…", "Scegli file Parquet…", "Escolher ficheiro Parquet…"],
    ["Reintentar conexión", "Retry connection", "Réessayer la connexion", "Verbindung erneut versuchen", "Riprova connessione", "Tentar ligação novamente"],
    ["Buscar en toda la app", "Search the whole app", "Rechercher dans toute l'app", "Gesamte App durchsuchen", "Cerca in tutta l'app", "Pesquisar em toda a app"],
    ["Eliminar todas", "Delete all", "Tout supprimer", "Alle löschen", "Elimina tutte", "Eliminar todas"],
    ["Radio Browser · sin datos cargados", "Radio Browser · no data loaded", "Radio Browser · aucune donnée chargée", "Radio Browser · keine Daten geladen", "Radio Browser · nessun dato caricato", "Radio Browser · sem dados carregados"],
    ["Radio Browser", "Radio Browser", "Radio Browser", "Radio Browser", "Radio Browser", "Radio Browser"],
    ["Podcasts destacados", "Featured podcasts", "Podcasts à la une", "Empfohlene Podcasts", "Podcast in evidenza", "Podcasts em destaque"],
    ["Afecta a Radio y Podcasts", "Affects Radio and Podcasts", "Concerne Radio et Podcasts", "Betrifft Radio und Podcasts", "Interessa Radio e Podcast", "Afeta Rádio e Podcasts"],
    ["Añade emisoras sueltas, listas o archivos de streams", "Add individual stations, lists or stream files", "Ajouter des radios individuelles, des listes ou des fichiers de flux", "Einzelne Sender, Listen oder Stream-Dateien hinzufügen", "Aggiungi singole stazioni, liste o file di flussi", "Adiciona estações individuais, listas ou ficheiros de streams"],
    ["Baja el volumen gradualmente hasta apagar la radio.", "Gradually lowers the volume until the radio turns off.", "Baisse progressivement le volume jusqu'à éteindre la radio.", "Senkt die Lautstärke schrittweise, bis das Radio ausgeht.", "Abbassa gradualmente il volume fino a spegnere la radio.", "Baixa gradualmente o volume até desligar o rádio."],
    ["Cambia la selección de Radio Browser antes de descargar", "Change the Radio Browser selection before downloading", "Modifie la sélection Radio Browser avant de télécharger", "Ändere die Radio-Browser-Auswahl vor dem Herunterladen", "Cambia la selezione di Radio Browser prima di scaricare", "Altera a seleção do Radio Browser antes de descarregar"],
    ["Chromecast: necesita Chrome o Edge y estar en la misma red. En iPhone/iPad usa AirPlay (Safari). Los streams .m3u8 (HLS) no se pueden enviar a Chromecast desde el navegador.", "Chromecast: requires Chrome or Edge and being on the same network. On iPhone/iPad use AirPlay (Safari). .m3u8 (HLS) streams cannot be sent to Chromecast from the browser.", "Chromecast : nécessite Chrome ou Edge et être sur le même réseau. Sur iPhone/iPad, utilise AirPlay (Safari). Les flux .m3u8 (HLS) ne peuvent pas être envoyés vers Chromecast depuis le navigateur.", "Chromecast: erfordert Chrome oder Edge im selben Netzwerk. Auf iPhone/iPad AirPlay (Safari) verwenden. .m3u8-Streams (HLS) können nicht aus dem Browser an Chromecast gesendet werden.", "Chromecast: richiede Chrome o Edge e la stessa rete. Su iPhone/iPad usa AirPlay (Safari). I flussi .m3u8 (HLS) non possono essere inviati a Chromecast dal browser.", "Chromecast: requer Chrome ou Edge e estar na mesma rede. No iPhone/iPad usa AirPlay (Safari). Os streams .m3u8 (HLS) não podem ser enviados para Chromecast a partir do navegador."],
    ["Descarga TXT al alcanzar el límite de canciones", "Download TXT when the song limit is reached", "Télécharger le TXT à la limite de morceaux", "TXT herunterladen, wenn das Titel-Limit erreicht ist", "Scarica TXT al raggiungimento del limite di brani", "Descarrega TXT ao atingir o limite de músicas"],
    ["Descarga la lista actual en M3U, JSON, CSV y más", "Download the current list in M3U, JSON, CSV and more", "Télécharger la liste actuelle en M3U, JSON, CSV et plus", "Aktuelle Liste als M3U, JSON, CSV und mehr herunterladen", "Scarica l'elenco attuale in M3U, JSON, CSV e altro", "Descarrega a lista atual em M3U, JSON, CSV e mais"],
    ["Descarga o elimina tus grabaciones guardadas", "Download or delete your saved recordings", "Télécharger ou supprimer tes enregistrements sauvegardés", "Gespeicherte Aufnahmen herunterladen oder löschen", "Scarica o elimina le registrazioni salvate", "Descarrega ou elimina as gravações guardadas"],
    ["El proxy local evita el bloqueo CORS y envía al origen el User-Agent y Referer declarados por cada emisora en la lista. Un 403 de autorización, una georrestricción o una señal retirada pueden seguir sin estar disponibles.", "The local proxy avoids CORS blocking and sends the User-Agent and Referer declared for each station in the list to the origin. An authorization 403, geo-restriction or withdrawn stream may still remain unavailable.", "Le proxy local évite le blocage CORS et envoie à l'origine le User-Agent et le Referer déclarés pour chaque radio de la liste. Un 403 d'autorisation, une géo-restriction ou un flux retiré peuvent rester indisponibles.", "Der lokale Proxy umgeht CORS-Blockaden und sendet User-Agent sowie Referer, die für jeden Sender in der Liste angegeben sind, an den Ursprung. Ein Berechtigungs-403, eine Geosperre oder ein eingestellter Stream können weiterhin nicht verfügbar sein.", "Il proxy locale evita il blocco CORS e invia all'origine User-Agent e Referer dichiarati per ogni stazione nella lista. Un 403 di autorizzazione, una georestrizione o un flusso rimosso possono restare non disponibili.", "O proxy local evita o bloqueio CORS e envia à origem o User-Agent e Referer declarados para cada estação na lista. Um 403 de autorização, uma georrestrição ou um sinal retirado podem continuar indisponíveis."],
    ["Elegir Países y Colecciones Online", "Choose Countries and Online Collections", "Choisir pays et collections en ligne", "Länder und Online-Sammlungen wählen", "Scegli paesi e raccolte online", "Escolher países e coleções online"],
    ["Emisoras Añadidas", "Added Stations", "Radios ajoutées", "Hinzugefügte Sender", "Stazioni aggiunte", "Estações adicionadas"],
    ["Emisoras en CSV, XML, JSON, M3U, M3U8, PLS, TXT, XSPF, TTL o Parquet.", "Stations in CSV, XML, JSON, M3U, M3U8, PLS, TXT, XSPF, TTL or Parquet.", "Radios en CSV, XML, JSON, M3U, M3U8, PLS, TXT, XSPF, TTL ou Parquet.", "Sender in CSV, XML, JSON, M3U, M3U8, PLS, TXT, XSPF, TTL oder Parquet.", "Stazioni in CSV, XML, JSON, M3U, M3U8, PLS, TXT, XSPF, TTL o Parquet.", "Estações em CSV, XML, JSON, M3U, M3U8, PLS, TXT, XSPF, TTL ou Parquet."],
    ["Emisoras y canciones que has escuchado", "Stations and songs you have listened to", "Radios et morceaux que tu as écoutés", "Gehörte Sender und Songs", "Stazioni e brani che hai ascoltato", "Estações e músicas que ouviste"],
    ["Explora emisoras por país", "Explore stations by country", "Explorer les radios par pays", "Sender nach Land entdecken", "Esplora stazioni per paese", "Explora estações por país"],
    ["Exportación Automática del Historial", "Automatic History Export", "Export automatique de l'historique", "Automatischer Verlaufsexport", "Esportazione automatica della cronologia", "Exportação automática do histórico"],
    ["Genera un QR y un enlace con tus datos de Radio y Podcasts: favoritas, emisoras añadidas, ecualizador, favoritos e historial de Podcasts. Ábrelo en el otro dispositivo y se combinará con lo que ya tenga. Sin cuentas ni servidores: los datos van dentro del enlace.", "Generate a QR and a link with your Radio and Podcasts data: favorites, added stations, equalizer, Podcasts favorites and history. Open it on the other device and it will merge with what it already has. No accounts or servers: data is inside the link.", "Génère un QR et un lien avec tes données Radio et Podcasts : favorites, radios ajoutées, égaliseur, favoris Podcasts et historique. Ouvre-le sur l'autre appareil pour fusionner avec ce qu'il possède déjà. Sans compte ni serveur : les données sont dans le lien.", "Erzeuge einen QR-Code und Link mit deinen Radio- und Podcast-Daten: Favoriten, hinzugefügte Sender, Equalizer, Podcast-Favoriten und Verlauf. Öffne ihn auf dem anderen Gerät, um sie mit vorhandenen Daten zusammenzuführen. Ohne Konten oder Server: Die Daten stecken im Link.", "Genera un QR e un link con i tuoi dati Radio e Podcast: preferiti, stazioni aggiunte, equalizzatore, preferiti Podcast e cronologia. Aprilo sull'altro dispositivo e si unirà ai dati già presenti. Senza account né server: i dati sono nel link.", "Gera um QR e uma ligação com os teus dados de Rádio e Podcasts: favoritas, estações adicionadas, equalizador, favoritos e histórico de Podcasts. Abre-a no outro dispositivo e será combinada com o que já tiver. Sem contas nem servidores: os dados vão dentro da ligação."],
    ["Gestiona las emisoras que has añadido a mano", "Manage stations you have added manually", "Gère les radios que tu as ajoutées manuellement", "Verwalte manuell hinzugefügte Sender", "Gestisci le stazioni aggiunte manualmente", "Gere as estações que adicionaste manualmente"],
    ["MI RADIO FM", "MI RADIO FM", "MI RADIO FM", "MI RADIO FM", "MI RADIO FM", "MI RADIO FM"],
    ["Migra Radio y Podcasts a otro equipo", "Migrate Radio and Podcasts to another device", "Migrer Radio et Podcasts vers un autre appareil", "Radio und Podcasts auf ein anderes Gerät übertragen", "Migra Radio e Podcast su un altro dispositivo", "Migra Rádio e Podcasts para outro dispositivo"],
    ["Proxy CORS", "CORS proxy", "Proxy CORS", "CORS-Proxy", "Proxy CORS", "Proxy CORS"],
    ["Radio, Podcasts y preferencias en un solo lugar. Los cambios se guardan en este dispositivo.", "Radio, Podcasts and preferences in one place. Changes are saved on this device.", "Radio, Podcasts et préférences au même endroit. Les modifications sont enregistrées sur cet appareil.", "Radio, Podcasts und Einstellungen an einem Ort. Änderungen werden auf diesem Gerät gespeichert.", "Radio, Podcast e preferenze in un unico posto. Le modifiche vengono salvate su questo dispositivo.", "Rádio, Podcasts e preferências num só lugar. As alterações são guardadas neste dispositivo."],
    ["Recordar Última Emisora", "Remember Last Station", "Se souvenir de la dernière radio", "Letzten Sender merken", "Ricorda ultima stazione", "Lembrar última estação"],
    ["Recupera la última emisora al iniciar, sin reproducirla", "Restores the last station on startup without playing it", "Restaure la dernière radio au démarrage sans la lire", "Stellt beim Start den letzten Sender wieder her, ohne ihn abzuspielen", "Ripristina l'ultima stazione all'avvio senza riprodurla", "Restaura a última estação ao iniciar, sem a reproduzir"],
    ["Selecciona archivos con URL de streams o un directorio completo. Formatos: TXT, M3U, M3U8, PLS, CSV, XML, JSON, XSPF y TTL. Las listas se guardan en la caché local del navegador.", "Select files with stream URLs or a whole directory. Formats: TXT, M3U, M3U8, PLS, CSV, XML, JSON, XSPF and TTL. Lists are saved in the browser's local cache.", "Sélectionne des fichiers avec URL de flux ou un dossier entier. Formats : TXT, M3U, M3U8, PLS, CSV, XML, JSON, XSPF et TTL. Les listes sont enregistrées dans le cache local du navigateur.", "Wähle Dateien mit Stream-URLs oder einen ganzen Ordner. Formate: TXT, M3U, M3U8, PLS, CSV, XML, JSON, XSPF und TTL. Listen werden im lokalen Browser-Cache gespeichert.", "Seleziona file con URL di flussi o un'intera cartella. Formati: TXT, M3U, M3U8, PLS, CSV, XML, JSON, XSPF e TTL. Le liste sono salvate nella cache locale del browser.", "Seleciona ficheiros com URL de streams ou uma pasta completa. Formatos: TXT, M3U, M3U8, PLS, CSV, XML, JSON, XSPF e TTL. As listas são guardadas na cache local do navegador."],
    ["Selecciona las emisoras que quieras eliminar o bórralas todas de una vez.", "Select the stations you want to delete or remove them all at once.", "Sélectionne les radios à supprimer ou supprime-les toutes d'un coup.", "Wähle die zu löschenden Sender oder lösche alle auf einmal.", "Seleziona le stazioni da eliminare o eliminale tutte insieme.", "Seleciona as estações que queres eliminar ou apaga-as todas de uma vez."],
    ["URL del stream (MP3, AAC, M3U8, PLS) *", "Stream URL (MP3, AAC, M3U8, PLS) *", "URL du flux (MP3, AAC, M3U8, PLS) *", "Stream-URL (MP3, AAC, M3U8, PLS) *", "URL del flusso (MP3, AAC, M3U8, PLS) *", "URL do stream (MP3, AAC, M3U8, PLS) *"],
    ["Vacía IndexedDB, catálogos de Radio y Podcasts y olvida logos guardados", "Clears IndexedDB, Radio and Podcasts catalogs and forgets saved logos", "Vide IndexedDB, les catalogues Radio et Podcasts et oublie les logos enregistrés", "Leert IndexedDB, Radio- und Podcast-Kataloge und vergisst gespeicherte Logos", "Svuota IndexedDB, cataloghi Radio e Podcast e dimentica i loghi salvati", "Esvazia o IndexedDB, catálogos de Rádio e Podcasts e esquece logótipos guardados"],
    ["Chromecast / AirPlay", "Chromecast / AirPlay", "Chromecast / AirPlay", "Chromecast / AirPlay", "Chromecast / AirPlay", "Chromecast / AirPlay"],
    ["Emisoras añadidas", "Added stations", "Radios ajoutées", "Hinzugefügte Sender", "Stazioni aggiunte", "Estações adicionadas"],
    ["Eliminar seleccionadas", "Delete selected", "Supprimer la sélection", "Ausgewählte löschen", "Elimina selezionate", "Eliminar selecionadas"],
    ["Encuentra emisoras por su ubicación y abre su señal directamente.", "Find stations by location and open their stream directly.", "Trouve des radios par localisation et ouvre leur flux directement.", "Finde Sender nach Standort und öffne ihren Stream direkt.", "Trova stazioni per posizione e apri il flusso direttamente.", "Encontra estações pela localização e abre o seu sinal diretamente."],
    ["Falta la cabecera PAR1 del archivo Parquet", "The Parquet file is missing the PAR1 header", "L'en-tête PAR1 du fichier Parquet est manquant", "Der PAR1-Header der Parquet-Datei fehlt", "Manca l'intestazione PAR1 del file Parquet", "Falta o cabeçalho PAR1 do ficheiro Parquet"],
    ["Origen Parquet no válido", "Invalid Parquet source", "Source Parquet non valide", "Ungültige Parquet-Quelle", "Origine Parquet non valida", "Origem Parquet inválida"],
    ["Televisión", "Television", "Télévision", "Fernsehen", "Televisione", "Televisão"],
    ["Temporizador: podcast pausado", "Timer: podcast paused", "Minuteur : podcast en pause", "Timer: Podcast pausiert", "Timer: podcast in pausa", "Temporizador: podcast pausado"],
    ["Temporizador cancelado", "Timer cancelled", "Minuteur annulé", "Timer abgebrochen", "Timer annullato", "Temporizador cancelado"],
    ["El catálogo de podcasts no es válido", "The podcasts catalog is not valid", "Le catalogue de podcasts n'est pas valide", "Der Podcast-Katalog ist ungültig", "Il catalogo dei podcast non è valido", "O catálogo de podcasts não é válido"],
    ["La sección de podcasts no es válida", "The podcasts section is not valid", "La section de podcasts n'est pas valide", "Der Podcast-Bereich ist ungültig", "La sezione dei podcast non è valida", "A secção de podcasts não é válida"],
    ["No se encontró el bloque de podcasts", "The podcasts block was not found", "Le bloc de podcasts est introuvable", "Der Podcast-Block wurde nicht gefunden", "Il blocco dei podcast non è stato trovato", "O bloco de podcasts não foi encontrado"],
    ["No se pudo compartir este podcast", "This podcast could not be shared", "Impossible de partager ce podcast", "Dieser Podcast konnte nicht geteilt werden", "Non è stato possibile condividere questo podcast", "Não foi possível partilhar este podcast"],
    ["Enlace copiado al portapapeles", "Link copied to clipboard", "Lien copié dans le presse-papiers", "Link in die Zwischenablage kopiert", "Link copiato negli appunti", "Ligação copiada para a área de transferência"],
    ["El archivo de ubicaciones de podcasts no es válido", "The podcast locations file is not valid", "Le fichier de localisations de podcasts n'est pas valide", "Die Podcast-Standortdatei ist ungültig", "Il file delle posizioni dei podcast non è valido", "O ficheiro de localizações de podcasts não é válido"],
    ["No hay elementos con coordenadas o un país reconocido que coincidan con los filtros actuales.", "There are no items with coordinates or a recognized country matching the current filters.", "Aucun élément avec coordonnées ou pays reconnu ne correspond aux filtres actuels.", "Es gibt keine Elemente mit Koordinaten oder erkanntem Land, die den aktuellen Filtern entsprechen.", "Nessun elemento con coordinate o un paese riconosciuto corrisponde ai filtri attuali.", "Não há elementos com coordenadas ou um país reconhecido que correspondam aos filtros atuais."],
    ["Carga del mapa cancelada.", "Map load cancelled.", "Chargement de la carte annulé.", "Kartenladen abgebrochen.", "Caricamento della mappa annullato.", "Carregamento do mapa cancelado."],
    ["No encuentro la columna del nombre de la radio. Columnas:", "Cannot find the station name column. Columns:", "Impossible de trouver la colonne du nom de la radio. Colonnes :", "Die Spalte für den Sendernamen wurde nicht gefunden. Spalten:", "Impossibile trovare la colonna del nome della stazione. Colonne:", "Não encontro a coluna do nome da estação. Colunas:"],
    ["El archivo no es un Parquet válido: falta la cabecera PAR1. Si es JSON o M3U, se detectará por su contenido", "The file is not a valid Parquet: PAR1 header is missing. If it is JSON or M3U, it will be detected by its content", "Le fichier n'est pas un Parquet valide : l'en-tête PAR1 manque. S'il s'agit de JSON ou M3U, il sera détecté par son contenu", "Die Datei ist kein gültiges Parquet: PAR1-Header fehlt. Wenn es JSON oder M3U ist, wird es am Inhalt erkannt", "Il file non è un Parquet valido: manca l'intestazione PAR1. Se è JSON o M3U, verrà rilevato dal contenuto", "O ficheiro não é um Parquet válido: falta o cabeçalho PAR1. Se for JSON ou M3U, será detetado pelo conteúdo"],
    ["No se pudo cargar el lector local de parquet", "Could not load the local parquet reader", "Impossible de charger le lecteur Parquet local", "Der lokale Parquet-Reader konnte nicht geladen werden", "Non è stato possibile caricare il lettore Parquet locale", "Não foi possível carregar o leitor local de parquet"],
    ["No se pudo leer el parquet", "Could not read the parquet", "Impossible de lire le Parquet", "Die Parquet-Datei konnte nicht gelesen werden", "Non è stato possibile leggere il Parquet", "Não foi possível ler o parquet"],
    ["Tiempo de espera agotado al leer el parquet", "Timed out while reading the parquet", "Délai d'attente dépassé lors de la lecture du Parquet", "Zeitüberschreitung beim Lesen der Parquet-Datei", "Tempo scaduto durante la lettura del Parquet", "Tempo esgotado ao ler o parquet"],
    ["No se pudieron cargar las ubicaciones de podcasts", "Could not load podcast locations", "Impossible de charger les localisations des podcasts", "Podcast-Standorte konnten nicht geladen werden", "Non è stato possibile caricare le posizioni dei podcast", "Não foi possível carregar as localizações de podcasts"],
    ["Temporizador: sonido detenido", "Timer: sound stopped", "Minuteur : son arrêté", "Timer: Ton beendet", "Timer: audio interrotto", "Temporizador: som parado"],
    ["Detén la grabación antes de usar el temporizador", "Stop recording before using the timer", "Arrête l'enregistrement avant d'utiliser le minuteur", "Stoppe die Aufnahme, bevor du den Timer verwendest", "Ferma la registrazione prima di usare il timer", "Para a gravação antes de usar o temporizador"],
    ["No se pudo leer la playlist Parquet:", "Could not read the Parquet playlist:", "Impossible de lire la playlist Parquet :", "Die Parquet-Playlist konnte nicht gelesen werden:", "Non è stato possibile leggere la playlist Parquet:", "Não foi possível ler a playlist Parquet:"],
    ["Emisora eliminada", "Station deleted", "Radio supprimée", "Sender gelöscht", "Stazione eliminata", "Estação eliminada"],
    ["Quitar selección", "Clear selection", "Effacer la sélection", "Auswahl aufheben", "Deseleziona", "Limpar seleção"],
    ["Emisora añadida", "Station added", "Radio ajoutée", "Sender hinzugefügt", "Stazione aggiunta", "Estação adicionada"],
    ["Eliminar emisora", "Delete station", "Supprimer la radio", "Sender löschen", "Elimina stazione", "Eliminar estação"],
    ["Abre un conjunto de radios para escuchar esta emisora", "Open a station set to listen to this station", "Ouvre un ensemble de radios pour écouter cette radio", "Öffne einen Sendersatz, um diesen Sender zu hören", "Apri un insieme di stazioni per ascoltare questa stazione", "Abre um conjunto de estações para ouvir esta estação"],
    ["¿Eliminar todas tus emisoras añadidas?", "Delete all your added stations?", "Supprimer toutes tes radios ajoutées ?", "Alle hinzugefügten Sender löschen?", "Eliminare tutte le stazioni aggiunte?", "Eliminar todas as estações adicionadas?"],
    ["Vaciar caché · grabaciones", "Clear cache · recordings", "Vider le cache · enregistrements", "Cache leeren · Aufnahmen", "Svuota cache · registrazioni", "Limpar cache · gravações"],
    ["Suelta una lista de radio compatible", "Drop a compatible radio list", "Dépose une liste de radios compatible", "Lege eine kompatible Senderliste ab", "Trascina una lista radio compatibile", "Larga uma lista de rádio compatível"],
    ["el proxy respondió", "the proxy responded", "le proxy a répondu", "der Proxy antwortete", "il proxy ha risposto", "o proxy respondeu"],
    ["No responde o no añade las cabeceras CORS (", "Does not respond or does not add CORS headers (", "Ne répond pas ou n'ajoute pas les en-têtes CORS (", "Antwortet nicht oder fügt keine CORS-Header hinzu (", "Non risponde o non aggiunge le intestazioni CORS (", "Não responde ou não adiciona os cabeçalhos CORS ("],
    ["Sin emisora", "No station", "Aucune radio", "Kein Sender", "Nessuna stazione", "Sem estação"],
    ["No hay canciones que exportar", "There are no songs to export", "Aucun morceau à exporter", "Keine Songs zum Exportieren", "Nessun brano da esportare", "Não há músicas para exportar"],
    ["Historial completo: exportación automática TXT descargada", "History complete: automatic TXT export downloaded", "Historique complet : export TXT automatique téléchargé", "Verlauf vollständig: automatischer TXT-Export heruntergeladen", "Cronologia completa: esportazione TXT automatica scaricata", "Histórico completo: exportação automática TXT descarregada"],
    ["Mis canciones borradas", "My songs deleted", "Mes morceaux supprimés", "Meine Songs gelöscht", "I miei brani eliminati", "As minhas músicas apagadas"],
    ["Historial de canciones borrado", "Song history cleared", "Historique des morceaux effacé", "Song-Verlauf gelöscht", "Cronologia dei brani cancellata", "Histórico de músicas apagado"],
    ["Texto para compartir copiado", "Share text copied", "Texte de partage copié", "Teilen-Text kopiert", "Testo per condividere copiato", "Texto para partilhar copiado"],
    ["Cancelar grabación", "Cancel recording", "Annuler l'enregistrement", "Aufnahme abbrechen", "Annulla registrazione", "Cancelar gravação"],
    ["Grabación desactivada: configura un proxy CORS en Opciones", "Recording disabled: configure a CORS proxy in Options", "Enregistrement désactivé : configure un proxy CORS dans Options", "Aufnahme deaktiviert: Richte in Optionen einen CORS-Proxy ein", "Registrazione disattivata: configura un proxy CORS in Opzioni", "Gravação desativada: configura um proxy CORS em Opções"],
    ["AudioWorklet de grabación", "Recording AudioWorklet", "AudioWorklet d'enregistrement", "Aufnahme-AudioWorklet", "AudioWorklet di registrazione", "AudioWorklet de gravação"],
    ["Se ha guardado la parte grabada.", "The recorded part has been saved.", "La partie enregistrée a été sauvegardée.", "Der aufgenommene Teil wurde gespeichert.", "La parte registrata è stata salvata.", "A parte gravada foi guardada."],
    ["Cancela el temporizador antes de grabar", "Cancel the timer before recording", "Annule le minuteur avant d'enregistrer", "Brich den Timer vor der Aufnahme ab", "Annulla il timer prima di registrare", "Cancela o temporizador antes de gravar"],
    ["Configura un proxy CORS en Opciones para activar la grabación", "Configure a CORS proxy in Options to enable recording", "Configure un proxy CORS dans Options pour activer l'enregistrement", "Richte in Optionen einen CORS-Proxy ein, um die Aufnahme zu aktivieren", "Configura un proxy CORS in Opzioni per attivare la registrazione", "Configura um proxy CORS em Opções para ativar a gravação"],
    ["No hay espacio suficiente para grabar. Borra alguna grabación o descárgala antes.", "Not enough space to record. Delete a recording or download it first.", "Espace insuffisant pour enregistrer. Supprime un enregistrement ou télécharge-le d'abord.", "Nicht genügend Speicherplatz für Aufnahmen. Lösche eine Aufnahme oder lade sie zuerst herunter.", "Spazio insufficiente per registrare. Elimina una registrazione o scaricala prima.", "Não há espaço suficiente para gravar. Apaga alguma gravação ou descarrega-a antes."],
    ["No se pudo capturar el audio de esta emisora. Prueba con otra o configura el proxy local en Opciones.", "Could not capture audio from this station. Try another one or configure the local proxy in Options.", "Impossible de capturer l'audio de cette radio. Essaie-en une autre ou configure le proxy local dans Options.", "Audio dieses Senders konnte nicht aufgezeichnet werden. Versuche einen anderen oder richte in Optionen den lokalen Proxy ein.", "Non è stato possibile catturare l'audio di questa stazione. Provane un'altra o configura il proxy locale in Opzioni.", "Não foi possível capturar o áudio desta estação. Tenta outra ou configura o proxy local em Opções."],
    ["No se pudo iniciar la grabación. Inténtalo de nuevo.", "Recording could not be started. Try again.", "Impossible de démarrer l'enregistrement. Réessaie.", "Aufnahme konnte nicht gestartet werden. Versuche es erneut.", "Non è stato possibile avviare la registrazione. Riprova.", "Não foi possível iniciar a gravação. Tenta novamente."],
    ["Conjunto de emisoras de Radio Browser", "Radio Browser station set", "Ensemble de radios Radio Browser", "Radio-Browser-Sendersatz", "Insieme di stazioni Radio Browser", "Conjunto de estações do Radio Browser"],
    ["Radio Browser · en línea", "Radio Browser · online", "Radio Browser · en ligne", "Radio Browser · online", "Radio Browser · online", "Radio Browser · online"],
    ["Cargar conjunto completo", "Load full set", "Charger l'ensemble complet", "Vollständigen Satz laden", "Carica insieme completo", "Carregar conjunto completo"],
    ["No hay copias offline disponibles. Añade un archivo Parquet desde una carpeta o elige la copia online.", "No offline copies available. Add a Parquet file from a folder or choose the online copy.", "Aucune copie hors ligne disponible. Ajoute un fichier Parquet depuis un dossier ou choisis la copie en ligne.", "Keine Offline-Kopien verfügbar. Füge eine Parquet-Datei aus einem Ordner hinzu oder wähle die Online-Kopie.", "Nessuna copia offline disponibile. Aggiungi un file Parquet da una cartella o scegli la copia online.", "Não há cópias offline disponíveis. Adiciona um ficheiro Parquet de uma pasta ou escolhe a cópia online."],
    ["No hay listas ni copias Parquet de Radio Browser compatibles", "No compatible Radio Browser lists or Parquet copies", "Aucune liste ni copie Parquet Radio Browser compatible", "Keine kompatiblen Radio-Browser-Listen oder Parquet-Kopien", "Nessuna lista o copia Parquet di Radio Browser compatibile", "Não há listas nem cópias Parquet do Radio Browser compatíveis"],
    ["No hay listas de radio compatibles", "No compatible radio lists", "Aucune liste de radios compatible", "Keine kompatiblen Senderlisten", "Nessuna lista radio compatibile", "Não há listas de rádio compatíveis"],
    ["No se pudo conectar con el servidor de Radio Browser. ¿Quieres cargar una copia Parquet offline? Los enlaces ORB solo se cargan desde el Parquet.", "Could not connect to the Radio Browser server. Do you want to load an offline Parquet copy? ORB links are only loaded from the Parquet.", "Impossible de se connecter au serveur Radio Browser. Veux-tu charger une copie Parquet hors ligne ? Les liens ORB ne se chargent que depuis le Parquet.", "Verbindung zum Radio-Browser-Server fehlgeschlagen. Möchtest du eine Offline-Parquet-Kopie laden? ORB-Links werden nur aus der Parquet-Datei geladen.", "Impossibile connettersi al server di Radio Browser. Vuoi caricare una copia Parquet offline? I link ORB vengono caricati solo dal Parquet.", "Não foi possível ligar ao servidor do Radio Browser. Queres carregar uma cópia Parquet offline? As ligações ORB só são carregadas a partir do Parquet."],
    ["No se pudo conectar con el servidor de Radio Browser y no se detectó ninguna copia Parquet. Puedes elegir un archivo Parquet, reintentar o continuar sin radios. Sin Parquet no se cargan enlaces ORB.", "Could not connect to the Radio Browser server and no Parquet copy was detected. You can choose a Parquet file, retry or continue without stations. Without Parquet, ORB links are not loaded.", "Impossible de se connecter au serveur Radio Browser et aucune copie Parquet n'a été détectée. Tu peux choisir un fichier Parquet, réessayer ou continuer sans radios. Sans Parquet, les liens ORB ne se chargent pas.", "Verbindung zum Radio-Browser-Server fehlgeschlagen und keine Parquet-Kopie erkannt. Du kannst eine Parquet-Datei wählen, erneut versuchen oder ohne Sender fortfahren. Ohne Parquet werden keine ORB-Links geladen.", "Impossibile connettersi al server di Radio Browser e nessuna copia Parquet rilevata. Puoi scegliere un file Parquet, riprovare o continuare senza stazioni. Senza Parquet i link ORB non vengono caricati.", "Não foi possível ligar ao servidor do Radio Browser e não foi detetada nenhuma cópia Parquet. Podes escolher um ficheiro Parquet, tentar novamente ou continuar sem estações. Sem Parquet, as ligações ORB não são carregadas."],
    ["Radio Browser en línea.", "Radio Browser online.", "Radio Browser en ligne.", "Radio Browser online.", "Radio Browser online.", "Radio Browser online."],
    ["Las copias offline y tus listas guardadas se abren sin descargar Radio Browser.", "Offline copies and your saved lists open without downloading Radio Browser.", "Les copies hors ligne et tes listes enregistrées s'ouvrent sans télécharger Radio Browser.", "Offline-Kopien und deine gespeicherten Listen öffnen ohne Herunterladen von Radio Browser.", "Le copie offline e le tue liste salvate si aprono senza scaricare Radio Browser.", "As cópias offline e as tuas listas guardadas abrem sem descarregar o Radio Browser."],
    ["Esta emisora no tiene un stream directo para exportar", "This station has no direct stream to export", "Cette radio n'a pas de flux direct à exporter", "Dieser Sender hat keinen direkten Stream zum Exportieren", "Questa stazione non ha un flusso diretto da esportare", "Esta estação não tem um stream direto para exportar"],
    ["No se pudo exportar la emisora:", "Could not export the station:", "Impossible d'exporter la radio :", "Sender konnte nicht exportiert werden:", "Non è stato possibile esportare la stazione:", "Não foi possível exportar a estação:"],
    ["Ninguna de estas emisoras tiene stream directo", "None of these stations has a direct stream", "Aucune de ces radios n'a de flux direct", "Keiner dieser Sender hat einen direkten Stream", "Nessuna di queste stazioni ha un flusso diretto", "Nenhuma destas estações tem stream direto"],
    ["Explora podcasts por país", "Explore podcasts by country", "Explorer les podcasts par pays", "Podcasts nach Land entdecken", "Esplora podcast per paese", "Explora podcasts por país"],
    ["Explora emisoras de radio por país", "Explore radio stations by country", "Explorer les radios par pays", "Radiosender nach Land entdecken", "Esplora stazioni radio per paese", "Explora estações de rádio por país"],
    ["Descubre podcasts por categorías", "Discover podcasts by category", "Découvrir les podcasts par catégorie", "Podcasts nach Kategorien entdecken", "Scopri podcast per categoria", "Descobre podcasts por categorias"],
    ["Buscar países...", "Search countries...", "Rechercher des pays...", "Länder suchen...", "Cerca paesi...", "Pesquisar países..."],
    ["Buscar categorías...", "Search categories...", "Rechercher des catégories...", "Kategorien suchen...", "Cerca categorie...", "Pesquisar categorias..."],
    ["Países populares", "Popular countries", "Pays populaires", "Beliebte Länder", "Paesi popolari", "Países populares"],
    ["Categorías populares", "Popular categories", "Catégories populaires", "Beliebte Kategorien", "Categorie popolari", "Categorias populares"],
    ["CARGANDO…", "LOADING…", "CHARGEMENT…", "LÄDT…", "CARICAMENTO…", "A CARREGAR…"],
    ["EN REPRODUCCIÓN", "NOW PLAYING", "EN LECTURE", "LÄUFT", "IN RIPRODUZIONE", "A REPRODUZIR"],
    ["EN PAUSA", "PAUSED", "EN PAUSE", "PAUSIERT", "IN PAUSA", "EM PAUSA"],
    ["Volver y cerrar el podcast", "Back and close the podcast", "Retour et fermer le podcast", "Zurück und Podcast schließen", "Indietro e chiudi il podcast", "Voltar e fechar o podcast"],
    ["Carrusel de podcasts", "Podcast carousel", "Carrousel de podcasts", "Podcast-Karussell", "Carosello dei podcast", "Carrossel de podcasts"],
    ["Podcast anterior", "Previous podcast", "Podcast précédent", "Vorheriger Podcast", "Podcast precedente", "Podcast anterior"],
    ["Siguiente podcast", "Next podcast", "Podcast suivant", "Nächster Podcast", "Podcast successivo", "Podcast seguinte"],
    ["Opciones del podcast", "Podcast options", "Options du podcast", "Podcast-Optionen", "Opzioni del podcast", "Opções do podcast"],
    ["Compartir podcast", "Share podcast", "Partager le podcast", "Podcast teilen", "Condividi podcast", "Partilhar podcast"],
    ["Cerrar episodios", "Close episodes", "Fermer les épisodes", "Episoden schließen", "Chiudi episodi", "Fechar episódios"],
    ["Episodios del podcast", "Podcast episodes", "Épisodes du podcast", "Podcast-Episoden", "Episodi del podcast", "Episódios do podcast"],
    ["Volver y cerrar la emisora", "Back and close the station", "Retour et fermer la radio", "Zurück und Sender schließen", "Indietro e chiudi la stazione", "Voltar e fechar a estação"],
    ["Carrusel de emisoras", "Station carousel", "Carrousel de radios", "Sender-Karussell", "Carosello delle stazioni", "Carrossel de estações"],
    ["Opciones de la emisora", "Station options", "Options de la radio", "Sender-Optionen", "Opzioni della stazione", "Opções da estação"],
    ["Temporizador", "Timer", "Minuteur", "Timer", "Timer", "Temporizador"],
    ["Enviar a Chromecast, Bluetooth o teléfono", "Send to Chromecast, Bluetooth or phone", "Envoyer vers Chromecast, Bluetooth ou téléphone", "An Chromecast, Bluetooth oder Telefon senden", "Invia a Chromecast, Bluetooth o telefono", "Enviar para Chromecast, Bluetooth ou telemóvel"],
    ["Desliza para ver los podcasts", "Swipe to see podcasts", "Glisse pour voir les podcasts", "Wische, um Podcasts zu sehen", "Scorri per vedere i podcast", "Desliza para ver os podcasts"],
    ["No hay podcasts con ubicación en esta zona. Desplaza o aleja el mapa.", "There are no podcasts with a location in this area. Pan or zoom out on the map.", "Aucun podcast localisé dans cette zone. Déplace ou dézoome la carte.", "In diesem Bereich gibt es keine Podcasts mit Standort. Verschiebe oder zoome die Karte heraus.", "Nessun podcast con posizione in questa zona. Sposta o allontana la mappa.", "Não há podcasts com localização nesta zona. Move ou afasta o mapa."]
  );
  PATS.push(
    ["^Podcasts en esta zona: (.+)$", "Podcasts in this area: $1", "Podcasts dans cette zone : $1", "Podcasts in diesem Gebiet: $1", "Podcast in questa zona: $1", "Podcasts nesta zona: $1"],
    ["^Abrir (.+)$", "Open $1", "Ouvrir $1", "Öffnen $1", "Apri $1", "Abrir $1"]
  );
  ROWS.push(
    ["Sin proxy CORS no se puede grabar. Configúralo en Opciones.", "Without a CORS proxy you cannot record. Set it up in Options.", "Sans proxy CORS, impossible d'enregistrer. Configure-le dans Options.", "Ohne CORS-Proxy kannst du nicht aufnehmen. Richte ihn in Optionen ein.", "Senza proxy CORS non puoi registrare. Configuralo in Opzioni.", "Sem proxy CORS não é possível gravar. Configura-o em Opções."],
    ["Grabar", "Record", "Enregistrer", "Aufnehmen", "Registra", "Gravar"],
    ["Enviar", "Send", "Envoyer", "Senden", "Invia", "Enviar"],
    ["Borrar", "Delete", "Supprimer", "Löschen", "Elimina", "Apagar"],
    ["Géneros principales", "Main genres", "Genres principaux", "Hauptgenres", "Generi principali", "Géneros principais"],
    ["Episodio", "Episode", "Épisode", "Episode", "Episodio", "Episódio"],
    ["Ubicaciones de podcasts:", "Podcast locations:", "Localisations des podcasts :", "Podcast-Standorte:", "Posizioni dei podcast:", "Localizações de podcasts:"],
    ["Datos borrados", "Data deleted", "Données supprimées", "Daten gelöscht", "Dati eliminati", "Dados apagados"],
    ["Emisoras recientes borradas", "Recent stations cleared", "Radios récentes effacées", "Letzte Sender gelöscht", "Stazioni recenti cancellate", "Estações recentes apagadas"],
    ["Radio offline", "Offline radio", "Radio hors ligne", "Offline-Radio", "Radio offline", "Rádio offline"],
    ["Copias Parquet y listas guardadas en este dispositivo.", "Parquet copies and lists saved on this device.", "Copies Parquet et listes enregistrées sur cet appareil.", "Parquet-Kopien und auf diesem Gerät gespeicherte Listen.", "Copie Parquet e liste salvate su questo dispositivo.", "Cópias Parquet e listas guardadas neste dispositivo."],
    ["Quitar esta lista", "Remove this list", "Retirer cette liste", "Diese Liste entfernen", "Rimuovi questa lista", "Remover esta lista"],
    ["Favoritas ·", "Favorites ·", "Favoris ·", "Favoriten ·", "Preferite ·", "Favoritas ·"],
    ["Mis emisoras", "My stations", "Mes radios", "Meine Sender", "Le mie stazioni", "As minhas estações"],
    ["Tema", "Theme", "Thème", "Design", "Tema", "Tema"],
    ["Elige entre modo claro y oscuro", "Choose between light and dark mode", "Choisis entre mode clair et sombre", "Wähle zwischen hellem und dunklem Modus", "Scegli tra modalità chiara e scura", "Escolhe entre modo claro e escuro"],
    ["Oscuro", "Dark", "Sombre", "Dunkel", "Scuro", "Escuro"],
    ["Claro", "Light", "Clair", "Hell", "Chiaro", "Claro"],
    ["Desactivado", "Off", "Désactivé", "Aus", "Disattivato", "Desativado"],
    ["Bypass (omitir filtros)", "Bypass (skip filters)", "Bypass (ignorer les filtres)", "Bypass (Filter überspringen)", "Bypass (salta filtri)", "Bypass (ignorar filtros)"],
    ["Bypass activado: el audio suena sin ecualizar", "Bypass enabled: audio plays without equalizing", "Bypass activé : l'audio est lu sans égalisation", "Bypass aktiv: Audio läuft ohne Equalizer", "Bypass attivo: l'audio suona senza equalizzazione", "Bypass ativado: o áudio toca sem equalização"],
    ["Con un proxy CORS configurado en Ajustes se reintenta por el proxy para saltar esa restricción. Si la emisora sigue sin permitirlo, sonará sin ecualizar.", "With a CORS proxy configured in Settings, playback is retried through the proxy to bypass that restriction. If the station still does not allow it, it will play without equalizing.", "Avec un proxy CORS configuré dans Réglages, la lecture est réessayée via le proxy pour contourner cette restriction. Si la radio ne l'autorise toujours pas, elle sera lue sans égalisation.", "Mit einem in den Einstellungen konfigurierten CORS-Proxy wird die Wiedergabe erneut über den Proxy versucht, um diese Einschränkung zu umgehen. Wenn der Sender es weiterhin nicht erlaubt, wird er ohne Equalizer abgespielt.", "Con un proxy CORS configurato in Impostazioni, la riproduzione viene ritentata tramite il proxy per aggirare questa restrizione. Se la stazione continua a non consentirlo, verrà riprodotta senza equalizzazione.", "Com um proxy CORS configurado em Definições, a reprodução é tentada novamente através do proxy para contornar essa restrição. Se a estação continuar a não o permitir, será reproduzida sem equalização."],
    ["Calidad de datos", "Data quality", "Qualité des données", "Datenqualität", "Qualità dei dati", "Qualidade dos dados"],
    ["Reduce el consumo de datos con imágenes y precargas más ligeras", "Reduces data usage with lighter images and prefetching", "Réduit la consommation de données avec des images et préchargements plus légers", "Reduziert den Datenverbrauch mit leichteren Bildern und Vorabladen", "Riduce il consumo di dati con immagini e precaricamenti più leggeri", "Reduz o consumo de dados com imagens e pré-carregamentos mais leves"],
    ["Normal", "Normal", "Normal", "Normal", "Normale", "Normal"],
    ["Ahorro de datos (calidad reducida)", "Data saver (reduced quality)", "Économie de données (qualité réduite)", "Datensparmodus (reduzierte Qualität)", "Risparmio dati (qualità ridotta)", "Poupança de dados (qualidade reduzida)"]
  );
  ROWS.push(...[
    ["Listas Importadas", "Imported lists", "Listes importées", "Importierte Listen", "Liste importate", "Listas importadas"],
    ["Consulta y elimina las listas de radio que has añadido", "View and delete the radio lists you have added", "Consulte et supprime les listes de radios que tu as ajoutées", "Sieh dir die von dir hinzugefügten Radiolisten an und lösche sie", "Consulta ed elimina le liste radio che hai aggiunto", "Consulta e elimina as listas de rádio que adicionaste"],
    ["Permitir duplicados", "Allow duplicates", "Autoriser les doublons", "Duplikate zulassen", "Consenti duplicati", "Permitir duplicados"],
    ["Añade también emisoras repetidas o muy parecidas a las que ya existen.", "Also adds stations that repeat or closely match existing ones.", "Ajoute aussi les radios en double ou très proches de celles qui existent déjà.", "Fügt auch Sender hinzu, die vorhandenen gleichen oder sehr ähnlich sind.", "Aggiunge anche stazioni duplicate o molto simili a quelle già esistenti.", "Adiciona também estações repetidas ou muito semelhantes às que já existem."],
    ["📚 Listas importadas", "📚 Imported lists", "📚 Listes importées", "📚 Importierte Listen", "📚 Liste importate", "📚 Listas importadas"],
    ["Estas son las listas que has añadido. Se guardan en la caché del navegador y se suman como elementos opcionales a la base principal, que siempre se carga primero.", "These are the lists you have added. They are stored in the browser cache and added as optional elements to the main database, which is always loaded first.", "Voici les listes que tu as ajoutées. Elles sont enregistrées dans le cache du navigateur et ajoutées comme éléments facultatifs à la base principale, qui est toujours chargée en premier.", "Dies sind die von dir hinzugefügten Listen. Sie werden im Browser-Cache gespeichert und als optionale Elemente zur Hauptdatenbank hinzugefügt, die immer zuerst geladen wird.", "Queste sono le liste che hai aggiunto. Sono salvate nella cache del browser e aggiunte come elementi facoltativi al database principale, che viene sempre caricato per primo.", "Estas são as listas que adicionaste. Ficam guardadas na cache do navegador e são adicionadas como elementos opcionais à base de dados principal, que é sempre carregada primeiro."],
    ["Eliminar lista", "Delete list", "Supprimer la liste", "Liste löschen", "Elimina lista", "Eliminar lista"],
    ["Seleccionar lista", "Select list", "Sélectionner la liste", "Liste auswählen", "Seleziona lista", "Selecionar lista"],
    ["Lista importada", "Imported list", "Liste importée", "Importierte Liste", "Lista importata", "Lista importada"],
    ["Permitir duplicados activado", "Allow duplicates enabled", "Doublons autorisés", "Duplikate zugelassen", "Duplicati consentiti", "Permitir duplicados ativado"],
    ["duplicadas omitidas", "duplicates skipped", "doublons ignorés", "Duplikate übersprungen", "duplicati ignorati", "duplicadas omitidas"],
    ["No has importado ninguna lista de radio. Usa «Añadir Emisoras» para importar archivos de listas.", "You haven't imported any radio lists yet. Use “Add Stations” to import list files.", "Tu n'as encore importé aucune liste de radios. Utilise « Ajouter des radios » pour importer des fichiers de listes.", "Du hast noch keine Radiolisten importiert. Nutze „Sender hinzufügen“, um Listendateien zu importieren.", "Non hai ancora importato nessuna lista radio. Usa «Aggiungi stazioni» per importare file di liste.", "Ainda não importaste nenhuma lista de rádio. Usa «Adicionar estações» para importar ficheiros de listas."],
    ["¿Eliminar esta lista importada?", "Delete this imported list?", "Supprimer cette liste importée ?", "Diese importierte Liste löschen?", "Eliminare questa lista importata?", "Eliminar esta lista importada?"],
    ["¿Eliminar las listas seleccionadas?", "Delete the selected lists?", "Supprimer les listes sélectionnées ?", "Ausgewählte Listen löschen?", "Eliminare le liste selezionate?", "Eliminar as listas selecionadas?"],
    ["¿Eliminar todas las listas importadas?", "Delete all imported lists?", "Supprimer toutes les listes importées ?", "Alle importierten Listen löschen?", "Eliminare tutte le liste importate?", "Eliminar todas as listas importadas?"],
    ["🗑️ Lista eliminada · base principal recargada", "🗑️ List deleted · main database reloaded", "🗑️ Liste supprimée · base principale rechargée", "🗑️ Liste gelöscht · Hauptdatenbank neu geladen", "🗑️ Lista eliminata · database principale ricaricato", "🗑️ Lista eliminada · base de dados principal recarregada"],
    ["🗑️ Listas eliminadas · base principal recargada", "🗑️ Lists deleted · main database reloaded", "🗑️ Listes supprimées · base principale rechargée", "🗑️ Listen gelöscht · Hauptdatenbank neu geladen", "🗑️ Liste eliminate · database principale ricaricato", "🗑️ Listas eliminadas · base de dados principal recarregada"],
    ["No hay conjuntos guardados", "No saved sets", "Aucun jeu enregistré", "Keine gespeicherten Datensätze", "Nessun set salvato", "Não há conjuntos guardados"],
    ["Conjuntos guardados olvidados", "Saved sets forgotten", "Jeux enregistrés oubliés", "Gespeicherte Datensätze vergessen", "Set salvati dimenticati", "Conjuntos guardados esquecidos"],
    ["emisoras", "stations", "radios", "Sender", "stazioni", "estações"]
  ]);
  ROWS.push([
    ["Explora emisoras de radio por listas importadas", "Explore radio stations by imported lists", "Explore les radios par listes importées", "Entdecke Radiosender nach importierten Listen", "Esplora le radio per liste importate", "Explora estações de rádio por listas importadas"],
    ["Aún no has añadido ninguna lista.", "You haven't added any lists yet.", "Tu n'as encore ajouté aucune liste.", "Du hast noch keine Listen hinzugefügt.", "Non hai ancora aggiunto nessuna lista.", "Ainda não adicionaste nenhuma lista."],
    ["Buscar listas…", "Search lists…", "Rechercher des listes…", "Listen suchen…", "Cerca liste…", "Procurar listas…"],
    ["Buscar emisora…", "Search station…", "Rechercher une radio…", "Sender suchen…", "Cerca stazione…", "Procurar estação…"],
    ["Buscar región…", "Search region…", "Rechercher une région…", "Region suchen…", "Cerca regione…", "Procurar região…"],
    ["Emisoras incluidas en esta lista", "Stations in this list", "Radios de cette liste", "Sender in dieser Liste", "Stazioni in questa lista", "Estações nesta lista"],
    ["Directorios de listas M3U", "M3U playlist directories", "Répertoires de listes M3U", "M3U-Playlist-Verzeichnisse", "Directory di playlist M3U", "Diretórios de listas M3U"],
    ["Guarda enlaces a carpetas o repositorios con playlists M3U existentes (por ejemplo, GitHub). Se guardan en este dispositivo y se cargan desde la caché para ir más rápido.", "Save links to folders or repositories with existing M3U playlists (for example, GitHub). They are stored on this device and loaded from cache for faster access.", "Enregistre des liens vers des dossiers ou dépôts contenant des playlists M3U existantes (par exemple, GitHub). Ils sont stockés sur cet appareil et chargés depuis le cache pour plus de rapidité.", "Speichere Links zu Ordnern oder Repositorys mit vorhandenen M3U-Playlists (zum Beispiel GitHub). Sie werden auf diesem Gerät gespeichert und für schnelleren Zugriff aus dem Cache geladen.", "Salva link a cartelle o repository con playlist M3U esistenti (per esempio GitHub). Vengono salvati su questo dispositivo e caricati dalla cache per maggiore velocità.", "Guarda ligações para pastas ou repositórios com playlists M3U existentes (por exemplo, GitHub). São guardadas neste dispositivo e carregadas da cache para maior rapidez."],
    ["Nombre (opcional)", "Name (optional)", "Nom (facultatif)", "Name (optional)", "Nome (opzionale)", "Nome (opcional)"],
    ["Nombre del directorio", "Directory name", "Nom du répertoire", "Verzeichnisname", "Nome della directory", "Nome do diretório"],
    ["Listas M3U", "M3U lists", "Listes M3U", "M3U-Listen", "Liste M3U", "Listas M3U"],
    ["Lista M3U", "M3U list", "Liste M3U", "M3U-Liste", "Lista M3U", "Lista M3U"],
    ["Cargar listas", "Load lists", "Charger les listes", "Listen laden", "Carica liste", "Carregar listas"],
    ["Cargar", "Load", "Charger", "Laden", "Carica", "Carregar"],
    ["Editar", "Edit", "Modifier", "Bearbeiten", "Modifica", "Editar"],
    ["Eliminar", "Delete", "Supprimer", "Löschen", "Elimina", "Eliminar"],
    ["Actualizar", "Refresh", "Actualiser", "Aktualisieren", "Aggiorna", "Atualizar"],
    ["Actualizar todas", "Refresh all", "Tout actualiser", "Alle aktualisieren", "Aggiorna tutte", "Atualizar todas"],
    ["Cargando directorio…", "Loading directory…", "Chargement du répertoire…", "Verzeichnis wird geladen…", "Caricamento directory…", "A carregar diretório…"],
    ["Cargando listas M3U…", "Loading M3U lists…", "Chargement des listes M3U…", "M3U-Listen werden geladen…", "Caricamento liste M3U…", "A carregar listas M3U…"],
    ["Añadir directorio", "Add directory", "Ajouter un répertoire", "Verzeichnis hinzufügen", "Aggiungi directory", "Adicionar diretório"],
    ["Guardar cambios", "Save changes", "Enregistrer les modifications", "Änderungen speichern", "Salva modifiche", "Guardar alterações"],
    ["Cancelar edición", "Cancel editing", "Annuler la modification", "Bearbeitung abbrechen", "Annulla modifica", "Cancelar edição"],
    ["No hay directorios guardados. Añade un enlace de GitHub o de una web con listas M3U.", "No saved directories. Add a GitHub link or a website with M3U lists.", "Aucun répertoire enregistré. Ajoute un lien GitHub ou un site web avec des listes M3U.", "Keine gespeicherten Verzeichnisse. Füge einen GitHub-Link oder eine Website mit M3U-Listen hinzu.", "Nessuna directory salvata. Aggiungi un link GitHub o un sito web con liste M3U.", "Não há diretórios guardados. Adiciona uma ligação do GitHub ou de um site com listas M3U."],
    ["No se encontraron listas M3U en este directorio.", "No M3U lists were found in this directory.", "Aucune liste M3U trouvée dans ce répertoire.", "In diesem Verzeichnis wurden keine M3U-Listen gefunden.", "Nessuna lista M3U trovata in questa directory.", "Não foram encontradas listas M3U neste diretório."],
    ["No se pudo leer el directorio", "Could not read the directory", "Impossible de lire le répertoire", "Verzeichnis konnte nicht gelesen werden", "Impossibile leggere la directory", "Não foi possível ler o diretório"],
    ["No se pudo leer el directorio. Comprueba el enlace o inténtalo de nuevo.", "Could not read the directory. Check the link or try again.", "Impossible de lire le répertoire. Vérifie le lien ou réessaie.", "Verzeichnis konnte nicht gelesen werden. Prüfe den Link oder versuche es erneut.", "Impossibile leggere la directory. Controlla il link o riprova.", "Não foi possível ler o diretório. Verifica a ligação ou tenta novamente."],
    ["Escribe un enlace http(s) válido", "Enter a valid http(s) link", "Saisis un lien http(s) valide", "Gib einen gültigen http(s)-Link ein", "Inserisci un link http(s) valido", "Introduz uma ligação http(s) válida"],
    ["Directorio añadido", "Directory added", "Répertoire ajouté", "Verzeichnis hinzugefügt", "Directory aggiunta", "Diretório adicionado"],
    ["Directorio actualizado", "Directory updated", "Répertoire mis à jour", "Verzeichnis aktualisiert", "Directory aggiornata", "Diretório atualizado"],
    ["Directorio eliminado", "Directory deleted", "Répertoire supprimé", "Verzeichnis gelöscht", "Directory eliminata", "Diretório eliminado"],
    ["¿Eliminar este directorio?", "Delete this directory?", "Supprimer ce répertoire ?", "Dieses Verzeichnis löschen?", "Eliminare questa directory?", "Eliminar este diretório?"],
    ["No hay listas M3U para cargar", "There are no M3U lists to load", "Aucune liste M3U à charger", "Keine M3U-Listen zum Laden", "Nessuna lista M3U da caricare", "Não há listas M3U para carregar"],
    ["No se pudo cargar ninguna lista", "No list could be loaded", "Aucune liste n'a pu être chargée", "Keine Liste konnte geladen werden", "Impossibile caricare alcuna lista", "Não foi possível carregar nenhuma lista"],
    ["No se pudo cargar la lista", "Could not load the list", "Impossible de charger la liste", "Liste konnte nicht geladen werden", "Impossibile caricare la lista", "Não foi possível carregar a lista"],
    ["✅ Listas añadidas", "✅ Lists added", "✅ Listes ajoutées", "✅ Listen hinzugefügt", "✅ Liste aggiunte", "✅ Listas adicionadas"],
    ["✅ Listas añadidas · base principal recargada", "✅ Lists added · main database reloaded", "✅ Listes ajoutées · base principale rechargée", "✅ Listen hinzugefügt · Hauptdatenbank neu geladen", "✅ Liste aggiunte · database principale ricaricato", "✅ Listas adicionadas · base de dados principal recarregada"],
    ["Todas las emisoras de estas listas ya están añadidas", "All stations in these lists are already added", "Toutes les radios de ces listes sont déjà ajoutées", "Alle Sender dieser Listen sind bereits hinzugefügt", "Tutte le stazioni di queste liste sono già aggiunte", "Todas as estações destas listas já foram adicionadas"],
    ["Listas M3U desde directorios", "M3U lists from directories", "Listes M3U depuis des répertoires", "M3U-Listen aus Verzeichnissen", "Liste M3U da directory", "Listas M3U de diretórios"],
    ["Enlace del directorio o lista M3U", "Directory or M3U list link", "Lien du répertoire ou de la liste M3U", "Link zum Verzeichnis oder zur M3U-Liste", "Link della directory o della lista M3U", "Ligação do diretório ou da lista M3U"],
    ["listas M3U", "M3U lists", "listes M3U", "M3U-Listen", "liste M3U", "listas M3U"],
    ["Emisora de radio", "Radio station", "Station de radio", "Radiosender", "Stazione radio", "Estação de rádio"],
    ["Añade, edita y carga listas M3U desde directorios como GitHub", "Add, edit and load M3U lists from directories such as GitHub", "Ajoute, modifie et charge des listes M3U depuis des répertoires comme GitHub", "M3U-Listen aus Verzeichnissen wie GitHub hinzufügen, bearbeiten und laden", "Aggiungi, modifica e carica liste M3U da directory come GitHub", "Adiciona, edita e carrega listas M3U de diretórios como o GitHub"]
  ]);
  ROWS.push([
    ["Descargar para escuchar sin conexión", "Download to listen offline", "Télécharger pour écouter hors ligne", "Zum Offline-Anhören herunterladen", "Scarica per ascoltare offline", "Transferir para ouvir offline"],
    ["Eliminar descarga", "Remove download", "Supprimer le téléchargement", "Download entfernen", "Rimuovi download", "Remover transferência"],
    ["Descargar MP3 al dispositivo", "Download MP3 to device", "Télécharger le MP3 sur l'appareil", "MP3 auf Gerät herunterladen", "Scarica MP3 sul dispositivo", "Transferir MP3 para o dispositivo"],
    ["Descargado", "Downloaded", "Téléchargé", "Heruntergeladen", "Scaricato", "Transferido"],
    ["Descarga eliminada", "Download removed", "Téléchargement supprimé", "Download entfernt", "Download rimosso", "Transferência removida"],
    ["MP3 descargado al dispositivo", "MP3 downloaded to device", "MP3 téléchargé sur l'appareil", "MP3 auf Gerät heruntergeladen", "MP3 scaricato sul dispositivo", "MP3 transferido para o dispositivo"],
    ["Episodio descargado para escuchar sin conexión", "Episode downloaded to listen offline", "Épisode téléchargé pour écouter hors ligne", "Episode zum Offline-Anhören heruntergeladen", "Episodio scaricato per ascoltare offline", "Episódio transferido para ouvir offline"],
    ["No se pudo descargar el episodio. Comprueba tu conexión.", "Could not download the episode. Check your connection.", "Impossible de télécharger l'épisode. Vérifie ta connexion.", "Episode konnte nicht heruntergeladen werden. Prüfe deine Verbindung.", "Impossibile scaricare l'episodio. Controlla la connessione.", "Não foi possível transferir o episódio. Verifica a ligação."],
    ["Explora podcasts por idioma", "Explore podcasts by language", "Explore les podcasts par langue", "Entdecke Podcasts nach Sprache", "Esplora podcast per lingua", "Explora podcasts por idioma"],
    ["Buscar idiomas...", "Search languages...", "Rechercher des langues...", "Sprachen suchen...", "Cerca lingue...", "Procurar idiomas..."],
    ["Idiomas populares", "Popular languages", "Langues populaires", "Beliebte Sprachen", "Lingue popolari", "Idiomas populares"],
    ["Cargar seleccionadas", "Load selected", "Charger la sélection", "Ausgewählte laden", "Carica selezionate", "Carregar selecionadas"],
    ["seleccionadas", "selected", "sélectionnées", "ausgewählt", "selezionate", "selecionadas"],
    ["Seleccionar todo", "Select all", "Tout sélectionner", "Alle auswählen", "Seleziona tutto", "Selecionar tudo"],
    ["Quitar selección", "Clear selection", "Effacer la sélection", "Auswahl aufheben", "Deseleziona tutto", "Limpar seleção"],
    ["Expandir carpeta", "Expand folder", "Développer le dossier", "Ordner aufklappen", "Espandi cartella", "Expandir pasta"],
    ["Contraer carpeta", "Collapse folder", "Réduire le dossier", "Ordner zuklappen", "Comprimi cartella", "Contrair pasta"],
    ["Seleccionar carpeta", "Select folder", "Sélectionner le dossier", "Ordner auswählen", "Seleziona cartella", "Selecionar pasta"],
    ["Seleccionar enlace", "Select link", "Sélectionner le lien", "Link auswählen", "Seleziona link", "Selecionar ligação"]
  ]);
  ROWS.push(...[
    ["Copiar dirección del stream", "Copy stream address", "Copier l'adresse du flux", "Stream-Adresse kopieren", "Copia indirizzo dello stream", "Copiar endereço do stream"],
    ["Dirección del stream copiada", "Stream address copied", "Adresse du flux copiée", "Stream-Adresse kopiert", "Indirizzo dello stream copiato", "Endereço do stream copiado"],
    ["Descargar nueva versión", "Download new version", "Télécharger la nouvelle version", "Neue Version herunterladen", "Scarica nuova versione", "Transferir nova versão"],
    ["Nueva versión disponible", "New version available", "Nouvelle version disponible", "Neue Version verfügbar", "Nuova versione disponibile", "Nova versão disponível"],
    ["Versión de la app", "App version", "Version de l'app", "App-Version", "Versione dell'app", "Versão da app"],
    ["Versión web", "Web version", "Version web", "Web-Version", "Versione web", "Versão web"]
  ]);
  const CACHE = { en: '(cached)', fr: '(cache)', de: '(Cache)', it: '(cache)', pt: '(cache)' };
  const hooks = [], REC = new WeakMap(), maps = {};
  let lang = 'es', loc = 'es-ES', mo = null;
  const ws = s => s.replace(/\s+/g, ' ').trim();
  function mapsFor(l) {
    if (maps[l]) return maps[l];
    const c = COL[l], M = new Map(), U = new Map(), P = [];
    for (const r of ROWS) if (r && r[c] && !M.has(r[0])) M.set(r[0], r[c]);
    for (const r of ROWS) if (r && r[c]) { const k = stripUiGlyphs(r[0]); if (k && !M.has(k)) M.set(k, r[c]); }
    for (const r of UNITS) if (r) U.set(r[0], r[c]);
    for (const r of PATS) if (r) P.push([new RegExp(r[0]), r[c]]);
    return (maps[l] = { M, U, P });
  }
  function core(c, T) {
    let m, t = T.M.get(c); if (t) return t;
    if ((m = /^([\d.,  ]+) (.+)$/.exec(c)) && (t = T.U.get(m[2]))) return m[1] + ' ' + t;
    for (const [re, tpl] of T.P) if ((m = re.exec(c))) return tpl.replace(/\$(\d)/g, (_, k) => { const g = m[k] || ''; return g === ' (caché)' ? ' ' + CACHE[lang] : full(g, T); });
    if (c.includes(' · ')) { let hit = false; const out = c.split(' · ').map(p => { const r = full(p, T); if (r !== p) hit = true; return r; }); if (hit) return out.join(' · '); }
    if ((m = /^(.+?) (\([\d.,  ]+\))$/.exec(c)) && (t = T.M.get(m[1]))) return t + ' ' + m[2];
    return null;
  }
  function full(s, T) {
    if (!s || s.length > 600) return s;
    let t = T.M.get(s); if (t) return t;
    if ((t = core(s, T))) return t;
    const m = /^([^\p{L}¿¡«"“]*)([\s\S]*?)([\s.…:]*)$/u.exec(s);
    if (!m || !m[2]) return s;
    t = core(m[2] + m[3].trimEnd(), T);
    if (t) return m[1] + t + (/\s$/.test(m[3]) ? ' ' : '');
    t = core(m[2] + (m[3].startsWith('…') ? '…' : ''), T);
    if (t) return m[1] + t + (m[3].startsWith('…') ? m[3].slice(1) : m[3]);
    t = core(m[2], T);
    return t ? m[1] + t + m[3] : s;
  }
  function tr(str) {
    if (lang === 'es' || !str) return str;
    const l = /^\s*/.exec(str)[0], r = /\s*$/.exec(str)[0], body = ws(str);
    if (!body || !/[A-Za-zÁ-ú]/.test(body)) return str;
    const t = full(body, mapsFor(lang));
    return t === body ? str : l + t + r;
  }
  const SKIP = 'script,style,textarea,code,pre,[data-notr]';
  function doText(n) {
    const cur = n.nodeValue; if (!cur) return;
    const option = !!(n.parentElement && n.parentElement.closest('option'));
    const rec = REC.get(n);
    if (!rec && lang === 'es' && !option) return;
    if (!rec && !/\S/.test(cur)) return;
    const orig = rec && cur === rec.t ? rec.o : cur;
    if (n.parentElement && n.parentElement.closest(SKIP)) return;
    const t = lang === 'es' ? orig : tr(orig);
    const shown = option ? stripUiGlyphs(t) : t;
    if (shown !== cur) n.nodeValue = shown;
    if (shown !== orig || rec) REC.set(n, { o: orig, t: shown });
  }
  const ATTRS = ['title', 'placeholder', 'aria-label'];
  function doAttrs(el) {
    for (const a of ATTRS) {
      const cur = el.getAttribute && el.getAttribute(a); if (cur == null) continue;
      const k = '__i18n_' + a, rec = el[k];
      if (!rec && lang === 'es') continue;
      const orig = rec && cur === rec.t ? rec.o : cur, t = lang === 'es' ? orig : tr(orig);
      if (t !== cur) el.setAttribute(a, t);
      if (t !== orig || rec) el[k] = { o: orig, t };
    }
  }
  function apply(root) {
    if (!root) return;
    if (root.nodeType === 3) return doText(root);
    if (root.nodeType !== 1 && root.nodeType !== 11) return;
    if (root.nodeType === 1) { if (root.matches && root.matches(SKIP)) return; doAttrs(root); }
    const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) { if (n.nodeType === 3) doText(n); else if (n.hasAttributes && n.hasAttributes()) doAttrs(n); }
  }
  function watch() {
    if (mo) return;
    mo = new MutationObserver(ms => {
      if (lang === 'es' && !I18N.touched) return;
      mo.disconnect();
      try { for (const m of ms) { if (m.type === 'childList') m.addedNodes.forEach(apply); else if (m.type === 'characterData') doText(m.target); else doAttrs(m.target); } } catch (e) { console.error(e); }
      mo.observe(document.body, OPTS);
    });
    mo.observe(document.body, OPTS);
  }
  const OPTS = { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS };
  function set(l, silent, persist = true) {
    if (!LANGS[l]) l = 'es';
    lang = l; loc = LANGS[l][1]; I18N.touched = I18N.touched || l !== 'es';
    if (persist) LS.set('lang', l);
    document.documentElement.lang = l;
    if (mo) mo.disconnect();
    apply(document.body);
    if (mo) mo.observe(document.body, OPTS);
    for (const id of ['oLang', 'tmLang', 'mobileLang']) { const sel = document.getElementById(id); if (sel) sel.value = l; }
    document.querySelectorAll('.langBtn .lc').forEach(e => { e.textContent = l.toUpperCase(); });
    document.querySelectorAll('[data-lang-flag]').forEach(e => { e.src = languageFlag(l); });
    if (!silent) hooks.forEach(h => { try { h(l); } catch (e) { console.error(e); } });
  }
  function detect() {
    try { const v = LS.get('lang', ''); if (LANGS[v]) return v; } catch {}
    for (const x of (navigator.languages || [navigator.language || 'es'])) { const p = String(x).slice(0, 2).toLowerCase(); if (LANGS[p]) return p; }
    return 'es';
  }
  function init() {
    if (!LS.get('onboardingLanguage', '')) { try { localStorage.removeItem('lang'); } catch {} }
    for (const id of ['oLang', 'tmLang', 'mobileLang']) {
      const sel = document.getElementById(id);
      if (sel) { sel.innerHTML = Object.entries(LANGS).map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join(''); sel.onchange = () => set(sel.value); }
    }
    watch(); set(detect(), true, false);
  }
  function persist() { LS.set('lang', lang); }
  return { LANGS, hooks, tr, set, init, apply, persist, get lang() { return lang; }, get loc() { return loc; }, touched: false };
})();

/* La página no hace scroll (html: overflow hidden); el que hace scroll es body. Se redirige window.scrollTo. */
window.scrollTo = function (a, b) { document.body.scrollTo(typeof a === 'object' ? a : { left: a || 0, top: b || 0 }); };

/* ---------- Estado ---------- */
const S = {
  stations: [], custom: LS.get('custom', []), cats: LS.get('cats', {}), cat: '', liked: LS.get('liked', []), all: [], byId: new Map(),
  favs: new Set(), recents: LS.get('recents', []),
  tab: 'top', q: '', pais: '', extra: '', req: [], pLabel: 'Todos los países', ds: null,
  country: '',
  view: [], page: 1, pageSize: LS.get('pageSize', 48), current: null, hist: LS.get('hist', []), nowSong: '', status: 'En espera', curUrl: '', playerOpen: false, npOpen: false, shared: [], shareSt: null,
  radioReady: false
};

let userLocation = readUserLocation();
const RADIO_HISTORY_MAX = 1000;
const HIST_AUTO_KEY = 'histAutoExport';
const histAutoExportEnabled = () => LS.get(HIST_AUTO_KEY, true) !== false;
const PERSIST = { favs: {}, legacyFavs: [], online: {} };
async function hydratePersistentState() {
  const [storedFavs, legacy, online, history, recents] = await Promise.all([
    IDB.get('radio:favorites'), IDB.get('radio:favoritesLegacy'),
    IDB.get('online:selections'),
    IDB.get('radio:history'), IDB.get('radio:recents'),
  ]);
  const migrated = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith('favs@')) migrated[key] = LS.get(key, []);
    }
  } catch {}
  PERSIST.favs = storedFavs && typeof storedFavs === 'object' ? storedFavs : migrated;
  PERSIST.legacyFavs = Array.isArray(legacy) ? legacy : (LS.get('favs', []) || []);
  PERSIST.online = online && typeof online === 'object' ? online : {};
  S.hist = (Array.isArray(history) ? history : LS.get('hist', [])).filter(x => x && typeof x === 'object').slice(0, RADIO_HISTORY_MAX);
  S.recents = (Array.isArray(recents) ? recents : LS.get('recents', [])).slice(0, 1000);
  PERSIST.hist = S.hist;
  PERSIST.recents = S.recents;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith('onlineSel:') && !PERSIST.online[key.slice(10)]) PERSIST.online[key.slice(10)] = LS.get(key, null);
    }
  } catch {}
  await Promise.all([
    IDB.set('radio:favorites', PERSIST.favs), IDB.set('radio:favoritesLegacy', PERSIST.legacyFavs),
    IDB.set('online:selections', PERSIST.online),
    IDB.set('radio:history', S.hist), IDB.set('radio:recents', S.recents),
  ]);
  try {
    const remove = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && (key.startsWith('favs@') || key.startsWith('onlineSel:') || ['favs', 'hist', 'recents'].includes(key))) remove.push(key);
    }
    remove.forEach(key => localStorage.removeItem(key));
  } catch {}
}
const PERSIST_READY = hydratePersistentState();
const favKey = id => 'favs@' + (id === undefined ? (S.ds ? S.ds.id : '') : id);
function loadFavs() {
  if (!S.ds) { S.favs = new Set(); return; }
  const k = favKey(); let arr = PERSIST.favs[k];
  if (!Array.isArray(arr)) {
    const ids = new Set([...S.stations.map(s => s.id), ...S.custom.map(c => c.id)]);
    arr = PERSIST.legacyFavs.filter(x => ids.has(x));
    PERSIST.favs[k] = arr;
    IDB.set('radio:favorites', PERSIST.favs);
  }
  S.favs = new Set(arr);
}
const saveFavs = () => {
  if (!S.ds) return;
  PERSIST.favs[favKey()] = [...S.favs];
  IDB.set('radio:favorites', PERSIST.favs);
};
const favCount = () => [...S.favs].filter(id => S.byId.has(id)).length;
const favLabel = () => { const n = favCount(); return n ? `(${n})` : ''; };
function allFavSets() {
  const o = {};
  try { for (const [k, v] of Object.entries(PERSIST.favs)) if (k.startsWith('favs@') && Array.isArray(v) && v.length) o[k.slice(5)] = v; } catch {}
  return o;
}
const LIB_STATIONS = new Map();
const stationById = id => S.byId.get(id) || LIB_STATIONS.get(id);
function registerLibraryStation(st) { if (st && st.id != null) LIB_STATIONS.set(st.id, st); }

/* ---------- Toast ---------- */
let toastT;
function toast(msg, ms = 2600) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), ms); }

/* ---------- Normalización de las filas del parquet ---------- */
const COLS = {
  nombre: ['nombre radio', 'nombre', 'name', 'radio', 'station', 'station name', 'radio name', 'emisora', 'nombre emisora', 'nombre de la emisora', 'title', 'titulo', 'n'],
  pais: ['pais', 'country', 'p'],
  cc: ['countrycode', 'country code', 'country iso', 'cc'],
  votes: ['votes', 'votos'],
  clicks: ['clickcount', 'click count', 'clicks'],
  trend: ['clicktrend', 'click trend'],
  ciudad: ['ciudad', 'city', 'c'],
  estado: ['state', 'estado', 'region', 'provincia', 'province'],
  iso2: ['iso_3166_2', 'iso 3166 2', 'iso2'],
  stream: ['url stream', 'stream', 'stream url', 'streamurl', 'url resolved', 'url_resolved', 'url radio', 'url', 'link', 'enlace', 'source', 's'],
  web: ['url sitio web', 'sitio web', 'web', 'homepage', 'website', 'w'],
  orb: ['url onlineradiobox', 'enlace principal', 'onlineradiobox', 'o'],
  pl: ['url playlist onlineradiobox', 'url playlist', 'url de la playlist', 'playlist', 'l'],
  tags: ['generos', 'tags', 'genres', 'genre'],
  lat: ['latitud', 'latitude', 'lat', 'geo_lat', 'geo lat', 'geolat'],
  lon: ['longitud', 'longitude', 'long', 'lng', 'lon', 'geo_long', 'geo long', 'geo_lon'],
  cat: ['categoria', 'category'],
  uuid: ['stationuuid', 'station uuid', 'station_uuid'],
  fecha: ['fecha_extraccion', 'fecha extraccion', 'fecha de extraccion', 'fecha de extracción', 'fecha actualizacion', 'fecha actualización']
};
function mapColumns(keys) {
  const byNorm = new Map(); for (const k of keys) { const a = norm(k); if (!byNorm.has(a)) byNorm.set(a, k); const b = a.replace(/[_\-.]+/g, ' ').trim(); if (b !== a && !byNorm.has(b)) byNorm.set(b, k); }
  const out = {};
  for (const [campo, alias] of Object.entries(COLS)) out[campo] = alias.map(a => byNorm.get(a)).find(Boolean) || null;
  return out;
}
/* ---------- Categorías ---------- */
const CATS = { musica: '🎵 Música', general: '📰 Generalistas / Noticias', regional: '📍 Regionales' };
const RX = {
  music: /\b(music|musica|hits?|pop|rock|jazz|dance|techno|house|trance|electro\w*|lounge|chill\w*|classic\w*|clasica|reggae\w*|reggaeton|salsa|latin\w*|oldies|retro|love|beat\w*|mix|dj|hip hop|hiphop|rap|metal|country|blues|soul|funk|disco|flamenc\w*|rumba|bachata|cumbia|folk|indie|alternativ\w*|los ?40|40 principales|dial|europa fm|kiss|flaix|rac ?105|m80|cadena 100|melodia|nrj|energy|virgin|cherie|nostalgie|fun radio|skyrock|gold|\d0s|decada|maxima|sinfonica|opera|sound\w*|groove|bass|remember|cool|ambient|relax\w*|piano|cancion\w*|musik|musique|muzyka|party|club|urban|latino|tropical|romantic\w*|baladas|baila\w*|radio 3|rock ?fm)\b/,
  news: /\b(noticias|news|info\w*|talk|actualidad|cadena ser|ser|cope|onda cero|ondacero|esradio|es radio|rne|radio nacional|rtve|radio 5|radio 1|radio exterior|bbc|rfi|france (?:info|inter|culture|bleu)|europe 1|rmc|deportes?|sport\w*|futbol|marca|libertad digital|punto radio|euronews|cnn|npr|parlamento|congreso|politica|debate|opinion|world service|nacional|national|am)\b/,
  reg: /\b(regional\w*|local\w*|municipal\w*|comarca\w*|ayuntamiento|canal sur|catalunya|cataluna|euskadi|euskal\w*|galega|galicia|andalucia|aragon|asturias|cantabria|castilla|extremadura|canarias|baleares|ib3|valenci\w*|murcia|navarra|rioja)\b/
};
function classify(st) {
  const t = norm(st.n).replace(/[^a-z0-9]+/g, ' ').trim();
  if (RX.music.test(t)) return 'musica';
  const c = norm(st.c);
  if ((c.length >= 4 && t.includes(c)) || RX.reg.test(t)) return 'regional';
  if (RX.news.test(t)) return 'general';
  return 'general';
}
const catOf = st => (CATS[st.g] ? st.g : '') || classify(st);
function recat() { S.stations.forEach(s => { s.cat = catOf(s); }); }

function geoNumber(value, min, max) {
  if (value === null || value === undefined || String(value).trim() === '') return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= min && number <= max ? number : null;
}
function makeStation(o) {
  const st = { id: o.id, n: o.n, p: o.p, c: o.c, s: o.s, w: o.w, o: o.o, l: o.l, g: o.g || '', k: o.k || '', t: Array.isArray(o.t) ? o.t : [], a: Array.isArray(o.a) ? o.a : [], custom: !!o.custom,
    uuid: o.uuid || '', fecha: o.fecha || '', reg: o.reg || '', regCode: o.regCode || '',
    cc: countryCode(o.cc || o.p).toUpperCase(), votes: Math.max(0, Number(o.votes) || 0),
    clicks: Math.max(0, Number(o.clicks) || 0), trend: Number(o.trend) || 0,
    lat: geoNumber(o.lat, -90, 90), lon: geoNumber(o.lon, -180, 180), geoApprox: !!o.geoApprox,
    setIds: Array.isArray(o.setIds) ? [...new Set(o.setIds.filter(Boolean))] : (o.setId ? [o.setId] : []) };
  const searchGenres = st.t.flatMap(tag => { const genre = genreDetails(tag); return [genre.key, genre.label]; });
  st._q = norm(`${st.n} ${st.c} ${st.p} ${countrySearchNames(st.cc).join(' ')} ${st.t.join(' ')} ${searchGenres.join(' ')}`);
  st.cat = catOf(st);
  return st;
}
function setSubtitle() {
  const nG = S.stations.length;
  $('#subtitle').textContent = !nG ? 'Radio Browser · sin datos cargados' : `${S.ds ? S.ds.label : 'Radio Browser'} · cambiar`;
}
/* Cada faceta cuenta el universo real del modo activo, excluyendo solo su propio filtro. */
function contextStations(ignore = '') {
  const q = norm(S.q), hasReq = S.req.length > 0;
  let stations = S.tab === 'favs' ? S.all.filter(st => S.favs.has(st.id)) : S.tab === 'recientes' ? S.recents.map(id => S.byId.get(id)).filter(Boolean) : S.all;
  if (S.tab === 'top') stations = topStationsByCountry(stations);
  else if (S.tab === 'local') stations = localStations(stations);
  return stations.filter(st => {
    if (ignore !== 'cat' && S.cat && st.cat !== S.cat) return false;
    if (ignore !== 'req' && hasReq && !okReq(st)) return false;
    if (ignore !== 'extra' && S.extra && !stationHasGenre(st, S.extra)) return false;
    if (ignore !== 'country' && ['country', 'top'].includes(S.tab) && S.country && stationCountry(st) !== S.country) return false;
    if (ignore !== 'country' && S.pais && st.p !== S.pais) return false;
    return ignore === 'query' || !q || st._q.includes(q);
  });
}
function renderCats() {
  renderFilterFacets();
}
const GENRE_PRESETS = [
  { keys: ['pop'], label: 'Pop', icon: '🎤' },
  { keys: ['rock'], label: 'Rock', icon: '🎸' },
  { keys: ['dance'], label: 'Dance', icon: '🕺' },
  { keys: ['jazz'], label: 'Jazz', icon: '🎷' },
  { keys: ['latin', 'latino', 'reggaeton', 'salsa', 'bachata', 'cumbia', 'merengue', 'tropical'], label: 'Latin', icon: '🎶' },
  { keys: ['electronic', 'electronica', 'techno', 'house', 'trance', 'edm', 'dubstep', 'drum and bass', 'dnb'], label: 'Electrónica', icon: '🎛️' },
  { keys: ['hip hop', 'hip-hop', 'hiphop', 'rap', 'trap'], label: 'Hip Hop', icon: '🎭' },
  { keys: ['classical', 'clasica', 'opera', 'orchestral', 'symphony'], label: 'Clásica', icon: '🎼' },
  { keys: ['reggae', 'dancehall', 'ska'], label: 'Reggae', icon: '🏳️' },
  { keys: ['indie', 'alternative', 'alternativa'], label: 'Indie', icon: '🎵' },
  { keys: ['metal', 'heavy metal', 'death metal', 'black metal'], label: 'Metal', icon: '🤘' },
  { keys: ['sport', 'sports', 'deportes', 'deporte', 'futbol', 'football', 'baloncesto', 'basketball', 'tenis', 'tennis', 'ciclismo', 'formula 1', 'f1', 'automovilismo'], label: 'Deportes', icon: '🏆' },
  { keys: ['talk', 'debate', 'debates', 'opinion', 'entrevista', 'interview'], label: 'Debates', icon: '💬' },
  { keys: ['news', 'noticias', 'information', 'informativo'], label: 'Noticias', icon: '📰' },
];
function genreDetails(tag) {
  const value = norm(tag);
  let index = GENRE_PRESETS.findIndex(preset => preset.keys.includes(value));
  if (index < 0) index = GENRE_PRESETS.findIndex(preset => preset.keys.some(key => value.includes(key)));
  const preset = GENRE_PRESETS[index];
  return preset ? { key: preset.keys[0], label: preset.label, icon: preset.icon } : { key: '', label: '', icon: '' };
}
function primaryGenre(station) {
  const tag = station.t.find(value => String(value).trim());
  if (!tag) return '';
  const value = String(tag).trim();
  return genreDetails(value).label || value.replace(/(^|[\s-])\p{L}/gu, letter => letter.toLocaleUpperCase(I18N.loc));
}
function stationHasGenre(station, selected) {
  if (!selected) return true;
  const value = norm(selected);
  const preset = GENRE_PRESETS.find(item => item.keys[0] === value);
  if (preset) return station.t.some(tag => genreDetails(tag).key === preset.keys[0]);
  return station.t.some(tag => norm(tag) === value);
}
function renderFilterFacets() {
  const available = contextStations('req');
  for (const input of $$('#fToggles input[data-k]')) {
    const count = available.filter(st => st[input.dataset.k]).length;
    const badge = input.closest('label')?.querySelector('[data-filter-count]');
    if (badge) badge.textContent = `(${fmtN(count)})`;
  }
}
const HIST_TABS = ['historial', 'mis', 'recientes'];
const hKey = () => 'radio:history', rKey = () => 'radio:recents';
function setSideActive(button) {
  $$('#side .sitem').forEach(b => {
    const on = b === button;
    b.classList.toggle('on', on);
    if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
}
function renderNav() {
  const visible = id => { const el = $(id); return !!el && !el.classList.contains('hidden'); };
  const library = $('#libraryScreen');
  const libraryOpen = !!library && !library.classList.contains('hidden');
  const libraryView = libraryOpen ? (library.dataset.view === 'history' ? 'history' : 'favs') : '';
  const recordingsOpen = !!$('#mRecordings') && $('#mRecordings').classList.contains('on');
  const listsOpen = visible('#listsScreen');
  const countryOpen = visible('#countryScreen');
  const genreScreen = $('#genresScreen');
  const genreOpen = !!genreScreen && !genreScreen.classList.contains('hidden');
  const genreSection = genreOpen && (genreScreen.dataset.section === 'countries' || genreScreen.dataset.section === 'languages') ? 'countries' : genreOpen ? 'genres' : '';
  const podcastOpen = document.body.classList.contains('podcast-on');
  const key = libraryOpen ? libraryView
    : recordingsOpen ? 'recordings'
    : listsOpen ? 'lists'
    : countryOpen ? 'countries'
    : genreOpen ? genreSection
    : podcastOpen ? 'podcasts'
    : S.tab === 'map' ? 'map'
    : S.tab === 'top' ? 'top'
    : HIST_TABS.includes(S.tab) ? 'history'
    : S.tab === 'favs' ? 'favs'
    : '';
  const selector = key === 'favs' ? '[data-library="favs"]'
    : key === 'history' ? '[data-library="history"]'
    : key === 'recordings' ? '[data-library="recordings"]'
    : key === 'podcasts' ? '[data-explore-nav="podcasts"]'
    : key === 'lists' ? '[data-explore-nav="lists"]'
    : key === 'countries' ? '[data-explore-nav="countries"]'
    : key === 'genres' ? '[data-explore-nav="genres"]'
    : key === 'map' ? '[data-nav="map"]'
    : key === 'top' ? '[data-nav="top"]'
    : '';
  setSideActive(selector ? ($('#side ' + selector) || null) : null);
  const hsub = $('#hsub');
  if (hsub) {
    hsub.classList.toggle('hidden', !HIST_TABS.includes(S.tab));
    $$('#hsub [data-hs]').forEach(b => b.classList.toggle('on', b.dataset.hs === S.tab));
  }
  $('#clearRecentStations')?.classList.toggle('hidden', S.tab !== 'recientes');
}
const fixUrl = u => { u = String(u ?? '').trim(); if (u && !/^(https?:)?\/\//i.test(u)) u = 'https://' + u; return cleanUrl(u); };

function rowsToStations(rows) {
  if (!rows.length) return [];
  const prof = PROFILES.find(p => p.det(Object.keys(rows[0]))) || {};
  if (prof.pre) rows = prof.pre(rows);
  S.pLabel = prof.pLabel ?? 'Todos los países';
  const m = mapColumns(Object.keys(rows[0]));
  if (!m.nombre) throw new Error('No encuentro la columna del nombre de la radio. Columnas: ' + Object.keys(rows[0]).join(', '));
  const g = (r, k) => (m[k] && r[m[k]] != null) ? String(r[m[k]]).trim() : '', nz = v => v === 'nan' ? '' : v;
  const km = new Map();
  for (const r of rows) {
    const n = g(r, 'nombre'); if (!n || n.toLowerCase() === 'nan') continue;
    const o = { n, p: nz(g(r, 'pais')), c: nz(g(r, 'ciudad')), s: cleanUrl(g(r, 'stream')), w: cleanUrl(g(r, 'web')), o: cleanUrl(g(r, 'orb')), l: cleanUrl(g(r, 'pl')), t: [], g: '',
      uuid: g(r, 'uuid'), fecha: g(r, 'fecha'), reg: nz(g(r, 'estado')), regCode: nz(g(r, 'iso2')),
      cc: countryCode(g(r, 'cc')).toUpperCase(), votes: Math.max(0, Number(g(r, 'votes')) || 0),
      clicks: Math.max(0, Number(g(r, 'clicks')) || 0), trend: Number(g(r, 'trend')) || 0,
      lat: g(r, 'lat'), lon: g(r, 'lon'), geoApprox: !!r.geoApprox };
    if (m.tags) o.t = g(r, 'tags').split(/[,;|]/).map(norm).filter(Boolean);
    if (m.cat && CATS[g(r, 'cat')]) o.g = g(r, 'cat');
    if (prof.post) prof.post(r, o);
    const k = n + '|' + o.c + '|' + o.p + '|' + (o.w || o.o), a = km.get(k);
    if (!a) { km.set(k, [o]); continue; }
    const e = a.find(x => !x.s || x.s === o.s) || (!o.s ? a[0] : null);
    if (e) { for (const f of ['s', 'w', 'o', 'l', 'lat', 'lon', 'cc', 'uuid', 'fecha', 'reg', 'regCode']) if (!e[f]) e[f] = o[f]; e.votes = Math.max(e.votes || 0, o.votes || 0); e.clicks = Math.max(e.clicks || 0, o.clicks || 0); if (o.geoApprox) e.geoApprox = true; } else a.push(o);
  }
  const out = [], seen = new Set();
  for (const a of km.values()) for (const o of a) {
    o.id = 'g' + hash(o.s ? o.n + '|' + o.s + '|' + o.c : o.n + '|' + o.c + '|' + o.p + '|' + (o.o || o.w)).toString(36);
    if (seen.has(o.id)) continue; seen.add(o.id); out.push(o);
  }
  return out;
}

/* ---------- Lectura de Parquet de Radio Browser ---------- */
function parquetErr(error) {
  const message = String((error && error.message) || error || '');
  if (/footer\s*!=\s*PAR1|parquet file invalid/i.test(message)) return 'El archivo Parquet está incompleto o dañado: no tiene un cierre PAR1 válido. Vuelve a exportarlo; no se han modificado sus datos';
  if (/cabecera PAR1/i.test(message)) return 'El archivo no es un Parquet válido: falta la cabecera PAR1. Si es JSON o M3U, se detectará por su contenido';
  const codec = /unsupported compression codec:?\s*(\w+)/i.exec(message);
  if (codec) return `El parquet usa la compresión ${codec[1].toUpperCase()} y no se pudo cargar su descompresor`;
  if (/Failed to fetch|NetworkError|Load failed|dynamically imported module/i.test(message)) return 'No se pudo cargar el lector local de parquet';
  return message.slice(0, 200) || 'No se pudo leer el parquet';
}

let parquetLib;
async function loadParquetLib() {
  if (!parquetLib) {
    parquetLib = Promise.all([import('hyparquet'), import('hyparquet-compressors')])
      .then(([lib, module]) => ({ lib, compressors: module.compressors }))
      .catch((error) => { parquetLib = undefined; throw error; });
  }
  return parquetLib;
}

function pickStationColumns(keys) {
  if (!Array.isArray(keys) || !keys.length) return keys;
  if (keys.length === 1) return keys;
  const mapped = mapColumns(keys);
  const selected = new Set(Object.values(mapped).filter(Boolean));
  if (keys.includes('lastcheckok')) selected.add('lastcheckok');
  if (keys.includes('stationuuid') && keys.includes('url_resolved')) {
    for (const key of ['stationuuid', 'url_resolved', 'votes', 'countrycode', 'url', 'lastcheckok']) if (keys.includes(key)) selected.add(key);
  }
  for (const key of keys) {
    if (/^genero_\d+$/i.test(key) || norm(key) === 'url de la playlist' || /^nombre radio;/i.test(key)) selected.add(key);
  }
  const out = keys.filter(key => selected.has(key));
  return out.length ? out : keys;
}

let parquetWorker = null;
let parquetWorkerSeq = 0;
const parquetWorkerJobs = new Map();

function parquetWorkerFailure(error) {
  const wrapped = error instanceof Error ? error : new Error(String(error || 'Error en worker'));
  wrapped.workerFailure = true;
  return wrapped;
}

function stopParquetWorker(worker, error) {
  if (parquetWorker === worker) parquetWorker = null;
  try { worker.terminate(); } catch {}
  for (const [id, job] of [...parquetWorkerJobs]) {
    if (job.worker !== worker) continue;
    parquetWorkerJobs.delete(id);
    clearTimeout(job.timer);
    job.reject(parquetWorkerFailure(error));
  }
}

function getParquetWorker() {
  if (parquetWorker) return parquetWorker;
  if (!window.Worker) throw new Error('no worker');
  const worker = new Worker(new URL('../workers/parquet.worker.js', import.meta.url), { type: 'module' });
  worker.onmessage = event => {
    const message = event.data || {};
    const job = parquetWorkerJobs.get(message.id);
    if (!job || job.worker !== worker) return;
    if (message.type === 'schema') {
      let columns, skip = false;
      try {
        const picked = job.pickColumns ? job.pickColumns(message.schema) : undefined;
        if (picked === false) skip = true;
        else if (Array.isArray(picked)) columns = picked;
      } catch (error) {
        parquetWorkerJobs.delete(message.id);
        clearTimeout(job.timer);
        try { worker.postMessage({ id: message.id, type: 'cancel' }); } catch {}
        job.reject(error);
        return;
      }
      try { worker.postMessage({ id: message.id, type: 'columns', columns, skip }); }
      catch (error) {
        parquetWorkerJobs.delete(message.id);
        clearTimeout(job.timer);
        job.reject(parquetWorkerFailure(error));
      }
      return;
    }
    if (message.type !== 'result') return;
    parquetWorkerJobs.delete(message.id);
    clearTimeout(job.timer);
    if (message.ok) job.resolve({ rows: Array.isArray(message.rows) ? message.rows : [], schema: Array.isArray(message.schema) ? message.schema : [] });
    else job.reject(new Error(message.error || 'Error en worker'));
  };
  worker.onerror = event => stopParquetWorker(worker, event?.error || new Error(event?.message || 'Error en worker'));
  worker.onmessageerror = () => stopParquetWorker(worker, new Error('Error en worker'));
  parquetWorker = worker;
  return worker;
}

function runParquetRowsWorker(source, { pickColumns, byteLength, timeoutMs = 0, requestInit } = {}) {
  return new Promise((resolve, reject) => {
    let worker;
    try { worker = getParquetWorker(); }
    catch (error) { reject(parquetWorkerFailure(error)); return; }
    const id = ++parquetWorkerSeq;
    let sourceMessage;
    try { sourceMessage = makeParquetSource(source, { byteLength, requestInit }); }
    catch (error) { reject(error); return; }
    const transfer = [];
    if (sourceMessage.buffer instanceof ArrayBuffer) {
      sourceMessage.buffer = sourceMessage.buffer.slice(0);
      transfer.push(sourceMessage.buffer);
    }
    const job = { id, worker, pickColumns, resolve, reject, timer: 0 };
    parquetWorkerJobs.set(id, job);
    if (timeoutMs > 0) {
      job.timer = setTimeout(() => {
        if (!parquetWorkerJobs.has(id)) return;
        parquetWorkerJobs.delete(id);
        try { worker.postMessage({ id, type: 'cancel' }); } catch {}
        const error = new Error('Tiempo de espera agotado al leer el parquet');
        error.name = 'AbortError';
        reject(error);
      }, timeoutMs);
    }
    try { worker.postMessage({ id, type: 'read', source: sourceMessage }, transfer); }
    catch (error) {
      parquetWorkerJobs.delete(id);
      clearTimeout(job.timer);
      stopParquetWorker(worker, error);
      reject(parquetWorkerFailure(error));
    }
  });
}

async function readParquetRowsMainThread(source, { pickColumns, byteLength, timeoutMs = 0, requestInit } = {}) {
  const { lib, compressors } = await loadParquetLib();
  const desc = makeParquetSource(source, { byteLength, requestInit });
  const ctrl = new AbortController();
  const timer = timeoutMs > 0 ? setTimeout(() => ctrl.abort(), timeoutMs) : 0;
  try {
    return await readParquetSource(lib, compressors, desc, { pickColumns, signal: ctrl.signal });
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function readParquetRowsResult(source, options = {}) {
  try {
    return await runParquetRowsWorker(source, options);
  } catch (error) {
    if (!error || !error.workerFailure) throw error;
    return await readParquetRowsMainThread(source, options);
  }
}

async function parseParquet(source, options = {}) {
  try {
    const result = await readParquetRowsResult(source, { ...options, pickColumns: options.pickColumns || pickStationColumns });
    return rowsToStations(result.rows);
  } catch (error) {
    throw new Error(parquetErr(error));
  }
}

async function readParquetRows(source, ms = 30000, options = {}) {
  try {
    const result = await readParquetRowsResult(source, { ...options, timeoutMs: ms });
    return result.rows;
  } catch (error) {
    throw new Error(parquetErr(error));
  }
}

let bootActive = true, bootPendingOffline = null, bootRevealTimer = 0, bootSplashTimer = 0;
function setBootSplashMessage(msg) {
  if (!bootActive || !msg) return;
  const text = $('#bootSplashText'); if (text) text.textContent = msg;
}
function hideBootSplash() {
  clearTimeout(bootSplashTimer); bootSplashTimer = 0;
  const splash = $('#bootSplash'); if (!splash) return;
  splash.classList.add('hidden'); splash.classList.remove('leaving');
}
function finishBootInterface() {
  bootActive = false;
  const splash = $('#bootSplash'), body = document.body;
  body.classList.remove('boot-loading');
  body.classList.add('boot-reveal');
  if (splash && !splash.classList.contains('hidden')) {
    splash.classList.add('leaving');
    bootSplashTimer = setTimeout(() => { splash.classList.add('hidden'); splash.classList.remove('leaving'); bootSplashTimer = 0; }, 240);
  }
  clearTimeout(bootRevealTimer);
  bootRevealTimer = setTimeout(() => { body.classList.remove('boot-reveal'); bootRevealTimer = 0; }, 620);
}
function flushBootPendingOffline() {
  const pending = bootPendingOffline; bootPendingOffline = null;
  if (pending) showOfflinePrompt(pending.d, pending.e);
}
function showLoading(msg) { setBootSplashMessage(msg); $('#empty').className = 'drop'; $('#empty').innerHTML = `<div class="text-3xl mb-2">⏳</div><div>${esc(msg)}</div>`; $('#grid').innerHTML = ''; }

/* ---------- Mapa de radios: solo memoria, sin marcadores persistentes ---------- */
function podcastMapPopup(row, closePopup) {
  const popup = document.createElement('div');
  popup.className = 'radioMapPopup';
  const title = document.createElement('strong');
  title.textContent = row.n || 'Podcast';
  const place = document.createElement('span');
  place.textContent = [row.c, row.cc ? countryDisplayName(row.cc) : ''].filter(Boolean).join(' · ') || 'Podcast';
  popup.append(title, place);
  if (row.url) {
    const link = document.createElement('a');
    link.className = 'btn';
    link.href = row.url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = '↗ ' + I18N.tr('Abrir');
    link.addEventListener('click', () => closePopup?.());
    popup.append(link);
  }
  return popup;
}
const RMAP = createRadioMap({
  container: $('#radioMap'),
  tr: I18N.tr,
  overlayPopupFor: podcastMapPopup,
  formatNumber: value => fmtN(value),
  onPlay: st => play(st),
  onLocate: position => { persistUserPosition(position); },
  onVisible: (items, { total, overlay = [], overlayActive = false }) => {
    const visibleCount = $('#radioMapVisibleCount');
    const hint = visibleCount?.nextElementSibling;
    const list = $('#radioMapList');
    if (overlayActive) {
      if (visibleCount) visibleCount.textContent = `Podcasts en esta zona: ${fmtN(overlay.length)}`;
      if (hint) hint.textContent = 'Desliza para ver los podcasts';
      renderPagedMapList(list, overlay, pod => {
        const details = [pod.c, pod.cc ? countryDisplayName(pod.cc) : ''].filter(Boolean).join(' · ') || 'Podcast';
        const tag = pod.url ? 'a' : 'div';
        const attrs = pod.url ? ` href="${esc(pod.url)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(`Abrir ${pod.n || 'Podcast'}`)}"` : '';
        return `<${tag} class="radioMapStation radioMapPodcast"${attrs}>
          <span class="radioMapLogo" data-empty="true">🎙️</span>
          <span class="radioMapStationText"><strong>${esc(pod.n || 'Podcast')}</strong><small>${esc(details)}</small></span>
          <span class="radioMapStationPlay" aria-hidden="true">↗</span>
        </${tag}>`;
      }, '<p class="radioMapListEmpty">No hay podcasts con ubicación en esta zona. Desplaza o aleja el mapa.</p>');
      return;
    }
    if (visibleCount) visibleCount.textContent = `Emisoras en esta zona: ${fmtN(total)}`;
    if (hint) hint.textContent = 'Desliza para ver las emisoras';
    renderPagedMapList(list, items, st => {
      const logo = isDataSaver() ? '' : qualityImageUrl(LOGO.cache[st.id] || '', 'logo');
      const details = [countryDisplayName(st.cc || st.p), ...st.t.slice(0, 2)].filter(Boolean).join(' · ');
      return `<button type="button" class="radioMapStation" data-station="${esc(st.id)}" aria-label="${esc(`Escuchar ${st.n}`)}">
        <span class="radioMapLogo"${logo ? '' : ' data-empty="true"'}>${logo ? `<img src="${esc(logo)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '📻'}</span>
        <span class="radioMapStationText"><strong>${esc(st.n)}</strong><small>${esc(details || st.c || 'Emisora')}</small></span>
        <span class="radioMapStationStatus ${st.k ? 'is-verified' : 'is-unverified'}" title="${st.k ? 'Verificada' : 'No verificada'}" aria-hidden="true"></span>
        <span class="radioMapStationPlay" aria-hidden="true">▶</span>
      </button>`;
    }, '<p class="radioMapListEmpty">No hay emisoras con coordenadas en esta zona. Desplaza o aleja el mapa.</p>');
  },
  onState: state => {
    $('#radioMapStatus').textContent = I18N.tr(state.message);
    const mapCount = $('#radioMapCount');
    if (mapCount) mapCount.textContent = I18N.tr(state.total ? `${fmtN(state.added)} de ${fmtN(state.located)} situadas · ${fmtN(state.total)} encontradas` : 'Sin emisoras cargadas');
    const progress = $('#radioMapProgress');
    progress.max = Math.max(1, state.located);
    progress.value = Math.min(state.added, progress.max);
    $('#radioMapFit').disabled = !state.added;
    const missing = $('#radioMapMissing');
    missing.classList.toggle('hidden', !state.missing);
    missing.textContent = I18N.tr(state.missing === 1
      ? '1 emisora no incluye coordenadas ni un país reconocido. Sigue disponible en la lista, pero no se le asigna una posición inventada.'
      : state.missing
        ? `${fmtN(state.missing)} emisoras no incluyen coordenadas ni un país reconocido. Siguen disponibles en la lista, pero no se les asigna una posición inventada.`
        : '');
  },
});
const closeRadioMapSheet = setupMapSheet($('#radioMapView'), $('#radioMapSheetToggle'));
$('#radioMapClose').onclick = () => { closeRadioMapSheet(); S.tab = 'top'; S.cat = ''; applyFilters(); $('#side [data-nav="top"]')?.focus(); };
$('#radioMapReload').onclick = () => RMAP.reload();
$('#radioMapFit').onclick = () => RMAP.fit();
$('#radioMapZone')?.addEventListener('click', () => RMAP.zone({ code: detectedCountryCode(), gps: userLocation.gps }));
$('#radioMapLocate').onclick = () => RMAP.locate();
let mapPodcastToken = 0;
async function toggleMapPodcasts(enabled) {
  const token = ++mapPodcastToken;
  if (!enabled) { RMAP.setPodcastsVisible(false); RMAP.refresh(); return; }
  $('#radioMapStatus').textContent = I18N.tr('Cargando ubicaciones de podcasts…');
  try {
    const rows = await PODCASTS.podcastLocations();
    if (token !== mapPodcastToken) return;
    const items = rows.map(row => ({
      n: row.title, c: row.locale, cc: row.country, p: row.country,
      lat: row.lat, lon: row.lon, url: row.url, id: row.id,
    }));
    RMAP.setPodcastItems(items);
    RMAP.setPodcastsVisible(true);
    $('#radioMapStatus').textContent = `${fmtN(items.length)} podcasts`;
    if (items.length) RMAP.fitPodcasts();
  } catch (error) {
    console.warn('Mapa podcasts:', error);
    if (token === mapPodcastToken) toast('No se pudieron cargar las ubicaciones de podcasts', 4500);
  }
}
$('#radioMapVerification').onchange = event => {
  const input = event.target.closest('input[type="checkbox"]');
  if (!input) return;
  if (input.value === 'podcasts') { toggleMapPodcasts(input.checked); return; }
  RMAP.setVerification(input.value, input.checked);
};
$('#radioMapList').onclick = event => { const button = event.target.closest('[data-station]'); const station = button && S.byId.get(button.dataset.station); if (station) play(station); };
$('#radioMapList').addEventListener('error', event => { if (event.target instanceof HTMLImageElement) event.target.closest('.radioMapLogo')?.replaceChildren('📻'); }, true);

/* ---------- Construcción de listas y filtros ---------- */
function rebuild() {
  document.body.classList.toggle('no-ds', !S.stations.length);   // sin conjunto cargado no hay pantalla principal
  $('#btnCloseSet')?.classList.toggle('hidden', !S.stations.length);
  S.all = !S.stations.length ? [] : [...S.stations, ...S.custom.map(c => makeStation({ ...c, custom: true })), ...S.shared];
  S.byId = new Map(S.all.map(s => [s.id, s]));
  RMAP.setStations(S.all);
  scheduleNativeStationsSync();
  try { tryNativePendingStation(); } catch {}
  setSubtitle();
  if ($('#mCustom')?.classList.contains('on')) renderCustomList();
  fillCountries();
  applyFilters();
  if ($('#mGlobalSearch')?.classList.contains('on') && norm($('#gSearchQ')?.value || '').length >= 2) renderGlobalSearch();
}
function fillCountries() {
  const cnt = new Map();
  for (const s of contextStations('country')) if (s.p) cnt.set(s.p, (cnt.get(s.p) || 0) + 1);
  const arr = [...cnt.entries()].sort((a, b) => countryDisplayName(a[0]).localeCompare(countryDisplayName(b[0]), I18N.loc));
  const cur = S.pais;
  const selectedOnly = S.tab === 'country';
  const selectedCount = selectedOnly ? contextStations().length : 0;
  const allLabel = selectedOnly ? `${countryFlag(S.country)} ${countryDisplayName(S.country) || S.country}` : S.pLabel;
  $('#fPais').innerHTML = `<option value="">${esc(allLabel)}${selectedOnly ? ` (${fmtN(selectedCount)})` : ''}</option>` + (selectedOnly ? '' : arr.map(([p, n]) => `<option value="${esc(p)}">${countryFlag(stationCountry({ p }))} ${esc(countryDisplayName(p))} (${fmtN(n)})</option>`).join(''));
  $('#fPais').value = selectedOnly ? '' : arr.some(a => a[0] === cur) ? cur : '';
  if (S.tab === 'top') $('#fPais').value = '';
  S.pais = $('#fPais').value; $('#fPais').classList.toggle('hidden', selectedOnly ? !arr.length : arr.length < 2 || S.tab === 'top');
}
const countryDisplayCache = new Map();
const countryNameCache = new Map();
function countryIso(value) {
  const code = countryCode(value).toUpperCase();
  return (code === 'UK' ? 'GB' : code === 'EL' ? 'GR' : code);
}
function countrySearchNames(value) {
  const iso = countryIso(value), key = `${value}|${iso}`;
  if (countryNameCache.has(key)) return countryNameCache.get(key);
  const aliases = new Set([value, iso]);
  if (/^[A-Z]{2}$/.test(iso)) for (const language of ['es', 'en', 'fr', 'de', 'it', 'pt']) { try { aliases.add(new Intl.DisplayNames([language], { type: 'region' }).of(iso)); } catch {} }
  const names = [...aliases].filter(Boolean);
  countryNameCache.set(key, names);
  return names;
}
function countryDisplayName(value) {
  const key = `${I18N.lang}|${value}`;
  if (countryDisplayCache.has(key)) return countryDisplayCache.get(key);
  const iso = countryIso(value);
  let name = String(value || '');
  if (/^[A-Z]{2}$/.test(iso)) { try { name = new Intl.DisplayNames([I18N.lang], { type: 'region' }).of(iso) || name; } catch {} }
  countryDisplayCache.set(key, name);
  return name;
}
function stationCountry(station) {
  const value = countryCode(station?.cc || station?.p).toUpperCase();
  return value === 'UK' ? 'GB' : value === 'EL' ? 'GR' : value;
}
function countryFlag(code) {
  const value = String(code || '').toUpperCase() === 'UK' ? 'GB' : String(code || '').toUpperCase();
  return /^[A-Z]{2}$/.test(value) ? String.fromCodePoint(...[...value].map(letter => 127397 + letter.charCodeAt(0))) : '🏳️';
}
function countryFlagIcon(code) {
  const value = String(code || '').toUpperCase() === 'UK' ? 'GB' : String(code || '').toUpperCase();
  return /^[A-Z]{2}$/.test(value) ? `<span class="fi fi-${value.toLowerCase()}"></span>` : '<span>🏳️</span>';
}
function countryEntries() {
  const groups = new Map();
  for (const station of S.all) {
    const code = stationCountry(station);
    if (!code) continue;
    const entry = groups.get(code) || { code, name: countryDisplayName(code), aliases: new Set(), count: 0 };
    if (station.p) entry.aliases.add(station.p);
    entry.count++;
    groups.set(code, entry);
  }
  return [...groups.values()].sort((a, b) => a.name.localeCompare(b.name, I18N.loc));
}
function countryRegions(code) {
  const target = String(code || '').toUpperCase();
  const groups = new Map();
  for (const station of S.all) {
    if (stationCountry(station) !== target) continue;
    const name = String(station.reg || '').trim();
    if (!name) continue;
    const key = norm(name);
    const entry = groups.get(key) || { key, name, count: 0 };
    entry.count++;
    groups.set(key, entry);
  }
  return [...groups.values()].sort((a, b) => (b.count - a.count) || a.name.localeCompare(b.name, I18N.loc));
}
function topStationsByCountry(stations) {
  const counts = new Map();
  return stations.slice().sort((a, b) => (b.votes || 0) - (a.votes || 0) || a.n.localeCompare(b.n, 'es')).filter(station => {
    const code = stationCountry(station) || '—';
    const count = counts.get(code) || 0;
    if (count >= 100) return false;
    counts.set(code, count + 1);
    return true;
  });
}
const RB_STATE_CACHE = new Map();
let RB_ALL_STATES = null;
async function radioBrowserStates(code) {
  const target = String(code || '').toUpperCase();
  if (!target) return [];
  if (RB_STATE_CACHE.has(target)) return RB_STATE_CACHE.get(target);
  let apiRows = [];
  try {
    if (!Array.isArray(RB_ALL_STATES)) RB_ALL_STATES = await rb('/json/states?hidebroken=true&limit=10000');
    if (Array.isArray(RB_ALL_STATES)) apiRows = RB_ALL_STATES.filter(row => String(row?.countrycode || '').toUpperCase() === target);
  } catch {}
  const local = countryRegions(target);
  const localCounts = new Map(local.map(region => [region.key, region.count]));
  const merged = new Map();
  for (const row of apiRows) {
    const name = String(row?.name || '').trim();
    if (!name) continue;
    const key = norm(name);
    const count = localCounts.get(key) || Math.max(0, Number(row?.stationcount) || 0);
    const prev = merged.get(key);
    if (!prev || count > prev.count) merged.set(key, { key, name, count });
  }
  for (const region of local) if (!merged.has(region.key)) merged.set(region.key, region);
  const rows = [...merged.values()].sort((a, b) => (b.count - a.count) || a.name.localeCompare(b.name, I18N.loc));
  RB_STATE_CACHE.set(target, rows);
  return rows;
}
const RB_STATE_STATION_CACHE = new Map();
async function radioBrowserStateStations(code, stateName) {
  const target = String(code || '').toUpperCase();
  const state = String(stateName || '').trim();
  const key = norm(state);
  if (!target || !key) return [];
  const cacheKey = `${S.ds?.id || ''}|${target}|${key}`;
  if (RB_STATE_STATION_CACHE.has(cacheKey)) return RB_STATE_STATION_CACHE.get(cacheKey);
  const local = S.all.filter(station => stationCountry(station) === target && (norm(station.reg) === key || norm(station.regCode) === key));
  let apiList = [];
  try {
    const base = { hidebroken: 'true', countrycode: target, state, order: 'votes', reverse: 'true', limit: '1000' };
    let data = await rb('/json/stations/search?' + new URLSearchParams({ ...base, stateExact: 'true' }).toString());
    let rows = (Array.isArray(data) ? data : []).filter(row => norm(row?.state) === key);
    if (!rows.length) {
      data = await rb('/json/stations/search?' + new URLSearchParams(base).toString());
      rows = (Array.isArray(data) ? data : []).filter(row => norm(row?.state) === key);
    }
    if (rows.length) {
      apiList = rowsToStations(rows.map(row => ({
        ...row,
        name: row.name || '',
        countrycode: row.countrycode || target,
        state: row.state || state,
        city: row.city || row.state || '',
        url_resolved: row.url_resolved || row.url || '',
        stationuuid: row.stationuuid || '',
        tags: Array.isArray(row.tags) ? row.tags.join(',') : (row.tags || ''),
      }))).map(makeStation);
      for (const station of apiList) registerLibraryStation(station);
    }
  } catch {}
  const merged = new Map();
  for (const station of [...apiList, ...local]) {
    if (!station || merged.has(station.id)) continue;
    merged.set(station.id, station);
  }
  const list = [...merged.values()].sort((a, b) => (b.votes || 0) - (a.votes || 0) || a.n.localeCompare(b.n, I18N.loc));
  RB_STATE_STATION_CACHE.set(cacheKey, list);
  return list;
}
const detectedCountryCode = () => String(userLocation.countryCode || userLocation.inferredCountry || '').toUpperCase();
const trendRatio = station => (Number(station.votes) || 0) / Math.max(1, Number(station.clicks) || 1);
const trendScore = (a, b) => trendRatio(b) - trendRatio(a) || (b.votes || 0) - (a.votes || 0) || (a.clicks || 0) - (b.clicks || 0) || a.n.localeCompare(b.n, I18N.loc);
function trendStations(stations = S.all) {
  const code = detectedCountryCode();
  let base = code ? stations.filter(station => stationCountry(station) === code) : [];
  if (userLocation.gps && userLocation.city) {
    const city = base.filter(station => norm(station.c) === norm(userLocation.city));
    if (city.length) base = city;
  }
  return base.slice().sort(trendScore);
}
function favoriteStationIds() {
  const ids = new Set(S.favs);
  for (const list of Object.values(allFavSets())) for (const id of list) ids.add(id);
  return ids;
}
function favoriteSuggestionStations(limit = 100) {
  const ids = favoriteStationIds();
  const favs = S.all.filter(station => ids.has(station.id));
  if (!favs.length) return [];
  const country = new Map(), genre = new Map(), tag = new Map();
  for (const station of favs) {
    const cc = stationCountry(station);
    if (cc) country.set(cc, (country.get(cc) || 0) + 1);
    for (const value of station.t) {
      const key = genreDetails(value).key;
      if (key) genre.set(key, (genre.get(key) || 0) + 1);
      if (value) tag.set(value, (tag.get(value) || 0) + 1);
    }
  }
  return S.all.filter(station => !ids.has(station.id)).map(station => {
    let score = (country.get(stationCountry(station)) || 0) * 1.5;
    for (const value of station.t) {
      const key = genreDetails(value).key;
      if (key) score += (genre.get(key) || 0) * 2;
      if (value) score += (tag.get(value) || 0);
    }
    return { station, score: score + Math.min(2, (station.votes || 0) / 50000) };
  }).filter(row => row.score > 0).sort((a, b) => b.score - a.score || (b.station.votes || 0) - (a.station.votes || 0))
    .slice(0, limit).map(row => row.station);
}
function localRegionStations(stations, regionKey) {
  const code = detectedCountryCode();
  let list = code ? stations.filter(station => stationCountry(station) === code) : [];
  if (regionKey) list = list.filter(station => norm(station.reg) === regionKey);
  return list.slice().sort((a, b) => (b.votes || 0) - (a.votes || 0) || a.n.localeCompare(b.n, I18N.loc));
}
function localStations(stations) {
  const gps = userLocation.gps;
  if (gps) {
    return stations.filter(station => station.lat !== null && station.lon !== null && (station.lat !== 0 || station.lon !== 0)).map(station => ({
      station, distance: distanceKm(gps.lat, gps.lon, station.lat, station.lon),
    })).sort((a, b) => a.distance - b.distance || (b.station.votes || 0) - (a.station.votes || 0)).map(({ station, distance }) => {
      station.localDistance = distance;
      return station;
    });
  }
  const code = userLocation.countryCode || userLocation.inferredCountry;
  return stations.filter(station => stationCountry(station) === code).sort((a, b) => (b.votes || 0) - (a.votes || 0));
}
const carouselTouchDrag = () => matchMedia('(any-pointer: coarse)').matches;
document.addEventListener('mousedown', event => {
  if (event.target instanceof Element && event.target.closest('.podCarView, .gsCarView')) event.stopImmediatePropagation();
}, true);
let popularEmbla = null, popularSig = '', popularSyncNav = null;
function renderPopularNow() {
  const section = $('#popularNow'); if (!section) return;
  if (!S.radioReady || S.tab !== 'top' || !S.stations.length) { section.classList.add('hidden'); return; }
  const items = topStationsByCountry(S.all).slice(0, 20);
  const visible = items.length > 0;
  const wasHidden = section.classList.contains('hidden');
  section.classList.toggle('hidden', !visible);
  if (!visible) return;
  const sig = `${I18N.lang}|${items.map(st => `${st.id}|${st.n}|${st.c || ''}|${st.cc || ''}|${st.p || ''}|${st.votes || 0}`).join('~')}`;
  const track = $('#popularTrack'), view = track?.parentElement;
  if (!track || !view) return;
  if (sig !== popularSig || !popularEmbla) {
    popularSig = sig;
    if (popularEmbla?.destroy) popularEmbla.destroy();
    track.innerHTML = items.map(st => `<div class="popularNowSlide">${cardHtml(st)}</div>`).join('');
    observeLogos(track);
    popularEmbla = EmblaCarousel(view, { align: 'start', containScroll: 'trimSnaps', dragFree: true, draggable: carouselTouchDrag() });
    const prev = $('#popularPrev'), next = $('#popularNext');
    popularSyncNav = () => { if (!popularEmbla) return; if (prev) prev.disabled = !popularEmbla.canScrollPrev(); if (next) next.disabled = !popularEmbla.canScrollNext(); };
    popularEmbla.on('select', popularSyncNav).on('reInit', popularSyncNav).on('scroll', popularSyncNav);
  }
  if (wasHidden) requestAnimationFrame(() => { popularEmbla?.reInit?.(); popularSyncNav?.(); });
  else popularSyncNav?.();
  nowLine();
}
/* ---------- 13.6 Carruseles adicionales de Inicio ---------- */
const HOME_CAR_DEFS = [
  { id: 'homeMostListened', group: 'top', see: 'podcastTop', icon: 'headphones' },
  { id: 'homeCountryPopular', group: 'top', see: 'country', icon: '' },
  { id: 'homeLocalStations', group: 'top', see: 'local', icon: 'map-pin' },
  { id: 'homeGenres', group: 'top', see: 'genres', icon: 'layout-grid' },
  { id: 'homeTrends', group: 'top', see: 'trends', icon: 'trending-up' },
  { id: 'homeRecentlyPlayed', group: 'bottom', see: 'history', icon: 'rotate-ccw-clock' },
  { id: 'homeFavoriteSuggestions', group: 'bottom', see: 'favSuggest', icon: 'heart' },
  { id: 'homePodcastRecommendations', group: 'bottom', see: 'podcastRecommend', icon: 'compass' },
  { id: 'homePopularArtists', group: 'top', see: 'popularArtists', icon: 'users' },
  { id: 'homePopularSongs', group: 'top', see: 'popularSongs', icon: 'music' },
];
const HOME_CAR_STATE = new Map();
const HOME_POD_ITEMS = new Map();
function ensureHomeCarousel(def) {
  let section = document.getElementById(def.id);
  if (section) return section;
  const host = def.group === 'top' ? $('#homeTopCarousels') : $('#homeBottomCarousels');
  if (!host) return null;
  section = document.createElement('section');
  section.id = def.id;
  section.className = 'popularNow homeCarousel hidden';
  section.setAttribute('aria-labelledby', def.id + 'Title');
  section.dataset.see = def.see || '';
  section.innerHTML = `<div class="popularNowHead">
      <h2 id="${def.id}Title" class="popularNowTitle">${def.icon ? `<span class="carouselTitleIcon" aria-hidden="true">${iconSvg(def.icon, { size: 20 })}</span>` : ''}<span class="popularNowTitleText"></span></h2>
      <div class="popularNowHeadActions">
        <button type="button" class="podCarNav" data-home-prev aria-label="Anterior">‹</button>
        <button type="button" class="podCarNav" data-home-next aria-label="Siguiente">›</button>
        <button type="button" class="podCarSeeAll" data-home-see aria-label="Ver todo">Ver todo</button>
      </div>
    </div>
    <div class="podCarRow popularNowRow"><div class="podCarView"><div class="podCarTrack" data-home-track></div></div></div>`;
  host.appendChild(section);
  return section;
}
function mountHomeCarousel(def, items, renderItem, titleHtml) {
  const section = ensureHomeCarousel(def);
  if (!section) return;
  const visible = items.length > 0;
  section.classList.toggle('hidden', !visible);
  if (!visible) return;
  const title = section.querySelector('.popularNowTitleText');
  if (title) title.innerHTML = titleHtml || '';
  const keys = items.map(item => item?.id ?? item?.key ?? item?.i ?? '').join('|');
  const sig = `${I18N.lang}|${titleHtml || ''}|${keys}`;
  const old = HOME_CAR_STATE.get(def.id) || {};
  const track = section.querySelector('[data-home-track]'), view = track?.parentElement;
  if (!track || !view) return;
  const wasHidden = old.hidden !== false;
  if (sig !== old.sig || !old.embla) {
    if (old.embla?.destroy) old.embla.destroy();
    track.innerHTML = items.map(renderItem).join('');
    observeLogos(track);
    const embla = EmblaCarousel(view, { align: 'start', containScroll: 'trimSnaps', dragFree: true, draggable: carouselTouchDrag() });
    const prev = section.querySelector('[data-home-prev]'), next = section.querySelector('[data-home-next]');
    const sync = () => { if (prev) prev.disabled = !embla.canScrollPrev(); if (next) next.disabled = !embla.canScrollNext(); };
    embla.on('select', sync).on('reInit', sync).on('scroll', sync);
    HOME_CAR_STATE.set(def.id, { sig, embla, sync, hidden: false });
  } else {
    old.hidden = false;
  }
  const state = HOME_CAR_STATE.get(def.id);
  if (wasHidden) requestAnimationFrame(() => { state.embla?.reInit?.(); state.sync?.(); });
  else state.sync?.();
  nowLine();
}
function setHomeCarouselHidden(id) {
  const section = document.getElementById(id);
  if (section) section.classList.add('hidden');
  const state = HOME_CAR_STATE.get(id);
  if (state) state.hidden = true;
}
function hideHomeCarouselsForLoading() {
  for (const def of HOME_CAR_DEFS) setHomeCarouselHidden(def.id);
  const section = document.getElementById('popularNow');
  if (section) section.classList.add('hidden');
}
const radioHomeSlide = station => `<div class="popularNowSlide">${cardHtml(station)}</div>`;
const genresHomeSlide = entry => `<div class="popularNowSlide"><button type="button" class="genreCard homeGenreCard" data-home-genre="${esc(entry.key)}"><span class="genreCardIcon" aria-hidden="true">${iconSvg(GENRE_SCREEN.iconName(entry.key), { size: 24 })}</span><span class="genreCardName">${esc(entry.label)}</span></button></div>`;
function musicHistoryRanking() {
  const artists = new Map(), songs = new Map();
  for (const x of S.hist) {
    if (!x || typeof x !== 'object') continue;
    const songText = String(x.song || '').trim();
    let artist = String(x.artist || '').trim();
    let title = String(x.title || '').trim();
    if (!artist && !title && songText) { const parsed = splitSong(songText); artist = parsed.artist; title = parsed.title; }
    else if (!title && songText) { const parsed = splitSong(songText, artist); if (!artist) artist = parsed.artist; title = parsed.title; }
    if (!title) title = songText;
    if (!title) continue;
    const station = String(x.st || '').trim();
    const stationKey = station ? norm(station) : '';
    const when = Number(x.t) || 0;
    const art = x.art ? String(x.art) : '';
    if (artist) {
      const key = norm(artist);
      if (key) {
        let row = artists.get(key);
        if (!row) {
          row = { id: 'artist:' + key, name: artist, query: artist, count: 0, stations: [], stationKeys: new Set(), latest: when, art: ARTIST_ART.get(key) || '' };
          artists.set(key, row);
        }
        row.count += 1;
        if (when > row.latest) row.latest = when;
        if (station && !row.stationKeys.has(stationKey)) { row.stationKeys.add(stationKey); row.stations.push(station); }
      }
    }
    const name = artist ? `${artist} - ${title}` : title;
    const songKey = norm(name);
    if (songKey) {
      let row = songs.get(songKey);
      if (!row) {
        row = { id: 'song:' + songKey, name: title, title, artist, song: name, query: name, count: 0, stations: [], stationKeys: new Set(), latest: when, art: '' };
        songs.set(songKey, row);
      }
      row.count += 1;
      if (when > row.latest) row.latest = when;
      if (art && !row.art) row.art = art;
      if (station && !row.stationKeys.has(stationKey)) { row.stationKeys.add(stationKey); row.stations.push(station); }
    }
  }
  const sortedRows = rows => [...rows].sort((a, b) => (b.count - a.count) || (b.latest - a.latest) || a.name.localeCompare(b.name, I18N.loc));
  return { artists: sortedRows(artists.values()), songs: sortedRows(songs.values()) };
}
function musicSearchLinks(item) {
  const query = encodeURIComponent(item.query || item.name || '');
  const label = item.name || '';
  return `<a class="ib sp" href="https://open.spotify.com/search/${query}" target="_blank" rel="noopener noreferrer" title="Spotify" aria-label="Buscar ${esc(label)} en Spotify">${SPOTIFY_ICON}</a><a class="ib yt" href="https://music.youtube.com/search?q=${query}" target="_blank" rel="noopener noreferrer" title="YouTube Music" aria-label="Buscar ${esc(label)} en YouTube Music">${YOUTUBE_ICON}</a>`;
}
function musicCardHtml(item, kind = 'artist') {
  const isSong = kind === 'song';
  const label = isSong ? item.title : item.name;
  const initial = esc((String(label || '').match(/[\p{L}\p{N}]/u) || ['♪'])[0].toUpperCase());
  const h = hash(item.id || label) % 360;
  const stations = item.stations.slice(0, 2).join(', ');
  const sub = isSong ? [item.artist, stations].filter(Boolean).join(' · ') : (stations || item.name);
  const artUrl = qualityImageUrl(item.art, 'art');
  const art = artUrl ? `<img class="musicArt" src="${esc(artUrl)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '';
  const artistKey = isSong ? '' : ` data-artist-key="${esc(norm(label))}"`;
  return `<article class="card musicCard" data-music-kind="${kind}"${artistKey} aria-label="${esc(label)}">
    <div class="cover musicCover" style="--h:${h}"><span>${initial}</span>${art}<span class="musicCount" aria-hidden="true">${item.count}×</span></div>
    <div class="cname" title="${esc(label)}">${esc(label)}</div>
    <div class="csub" title="${esc(sub)}">${esc(sub)}</div>
    <div class="cbtns musicLinks">${musicSearchLinks(item)}</div>
  </article>`;
}
function musicRowHtml(item, kind, index) {
  const isSong = kind === 'song';
  const label = isSong ? item.title : item.name;
  const stations = item.stations.join(' · ');
  const sub = [item.count + '×', isSong ? item.artist : '', stations].filter(Boolean).join(' · ');
  const artistKey = isSong ? '' : ` data-artist-key="${esc(norm(label))}"`;
  return `<div class="hrow musicRow"${artistKey}>
    <span class="musicRank" aria-hidden="true">${index + 1}</span>
    ${hartHtml({ song: label, art: item.art || '' })}
    <div class="hmeta"><div class="hs"><b title="${esc(label)}">${esc(label)}</b><span title="${esc(sub)}">${esc(sub)}</span></div></div>
    <div class="hactions">${musicSearchLinks(item)}</div>
  </div>`;
}
function renderHomeMusicCarousels() {
  if (!S.radioReady || S.tab !== 'top' || S.map) {
    setHomeCarouselHidden('homePopularArtists');
    setHomeCarouselHidden('homePopularSongs');
    return;
  }
  const music = musicHistoryRanking();
  const artistDef = HOME_CAR_DEFS.find(def => def.id === 'homePopularArtists');
  const songDef = HOME_CAR_DEFS.find(def => def.id === 'homePopularSongs');
  const artistItems = music.artists.slice(0, 10);
  mountHomeCarousel(artistDef, artistItems, item => `<div class="popularNowSlide">${musicCardHtml(item, 'artist')}</div>`, esc(I18N.tr('Artistas populares')));
  mountHomeCarousel(songDef, music.songs.slice(0, 10), item => `<div class="popularNowSlide">${musicCardHtml(item, 'song')}</div>`, esc(I18N.tr('Canciones populares')));
  hydrateArtistArt(document.getElementById('homePopularArtists'), artistItems);
}
async function renderHomePodcastCarousels(show) {
  const token = (renderHomePodcastCarousels.token || 0) + 1;
  renderHomePodcastCarousels.token = token;
  if (!show || !S.radioReady) {
    setHomeCarouselHidden('homeMostListened');
    setHomeCarouselHidden('homePodcastRecommendations');
    return;
  }
  try {
    const code = detectedCountryCode();
    const countryName = code ? countryDisplayName(code) : '';
    const language = userLocation.language || '';
    const [top, recs] = await Promise.all([
      PODCASTS.homeTop({ limit: 20, countryCode: code, countryName, language }),
      PODCASTS.recommendations(20),
    ]);
    if (token !== renderHomePodcastCarousels.token || S.tab !== 'top') return;
    HOME_POD_ITEMS.clear();
    for (const item of [...top, ...recs]) HOME_POD_ITEMS.set(String(item.id), item);
    const defTop = HOME_CAR_DEFS.find(def => def.id === 'homeMostListened');
    const defRec = HOME_CAR_DEFS.find(def => def.id === 'homePodcastRecommendations');
    mountHomeCarousel(defTop, top, item => `<div class="popularNowSlide">${PODCASTS.itemCard(item)}</div>`, esc(I18N.tr('Más escuchados')));
    mountHomeCarousel(defRec, recs, item => `<div class="popularNowSlide">${PODCASTS.itemCard(item)}</div>`, esc(I18N.tr('Podcasts recomendados')));
  } catch (error) {
    console.warn('Home podcasts:', error);
    setHomeCarouselHidden('homeMostListened');
    setHomeCarouselHidden('homePodcastRecommendations');
  }
}
function renderHomeCarousels() {
  const onHome = S.radioReady && S.tab === 'top' && !S.map;
  if (!onHome) {
    for (const def of HOME_CAR_DEFS) setHomeCarouselHidden(def.id);
    return;
  }
  const code = detectedCountryCode();
  const countryName = code ? countryDisplayName(code) : '';
  const countryItems = code ? S.all.filter(station => stationCountry(station) === code).sort((a, b) => (b.votes || 0) - (a.votes || 0) || a.n.localeCompare(b.n, I18N.loc)).slice(0, 20) : [];
  const countryTitle = code ? `${countryFlagIcon(code)} <span>${esc(I18N.tr('Popular en') + ' ' + countryName)}</span>` : '';
  mountHomeCarousel(HOME_CAR_DEFS[1], countryItems, radioHomeSlide, countryTitle);
  const localItems = localStations(S.all).slice(0, 20);
  mountHomeCarousel(HOME_CAR_DEFS[2], localItems, radioHomeSlide, esc(I18N.tr('Emisoras locales')));
  const genres = GENRE_SCREEN.catalog();
  mountHomeCarousel(HOME_CAR_DEFS[3], genres, genresHomeSlide, esc(I18N.tr('Géneros')));
  const trends = trendStations().slice(0, 20);
  mountHomeCarousel(HOME_CAR_DEFS[4], trends, radioHomeSlide, esc(I18N.tr('Tendencias cerca de ti')));
  const recent = S.recents.slice(0, 10).map(id => S.byId.get(id)).filter(Boolean);
  mountHomeCarousel(HOME_CAR_DEFS[5], recent, radioHomeSlide, esc(I18N.tr('Escuchadas recientemente')));
  const suggestions = favoriteSuggestionStations(20);
  mountHomeCarousel(HOME_CAR_DEFS[6], suggestions, radioHomeSlide, esc(I18N.tr('Sugerencias de tus favoritas')));
  renderHomeMusicCarousels();
  renderHomePodcastCarousels(true);
}
async function openHomeSeeAll(see) {
  if (see === 'podcastTop') return PODCAST_RANK.open({ mode: 'top' });
  if (see === 'podcastRecommend') return PODCAST_RANK.open({ mode: 'recommend' });
  if (see === 'genres') return GENRE_SCREEN.open('radio');
  if (see === 'history') return LIBRARY.open('history');
  if (see === 'popularArtists') return MUSIC_RANK.open('artists');
  if (see === 'popularSongs') return MUSIC_RANK.open('songs');
  const modes = { country: 'country', local: 'local', trends: 'trends', favSuggest: 'favSuggest' };
  if (modes[see]) return RADIO_SEE_ALL.open({ mode: modes[see] });
}
function handleHomeCarouselClick(event) {
  const section = event.target.closest('.homeCarousel');
  if (!section) return;
  const id = section.id;
  if (event.target.closest('[data-home-prev]')) {
    HOME_CAR_STATE.get(id)?.embla?.scrollPrev();
    return;
  }
  if (event.target.closest('[data-home-next]')) {
    HOME_CAR_STATE.get(id)?.embla?.scrollNext();
    return;
  }
  if (event.target.closest('[data-home-see]')) {
    openHomeSeeAll(section.dataset.see);
    return;
  }
  const genre = event.target.closest('[data-home-genre]');
  if (genre) { GENRE_SCREEN.openGenre(genre.dataset.homeGenre); return; }
  const podCard = event.target.closest('.podCard');
  if (podCard) {
    const item = HOME_POD_ITEMS.get(String(podCard.dataset.podId));
    if (!item) return;
    const action = event.target.closest('[data-pod-act]')?.dataset.podAct;
    if (action === 'fav') { PODCASTS.libraryToggleFavorite(item).then(renderHomeCarousels); return; }
    if (action === 'info') { PODCASTS.libraryOpenInfo(item); return; }
    if (action === 'episodes') { PODCASTS.libraryOpenEpisodes(item); return; }
    PODCASTS.libraryPlayPodcast(item);
    return;
  }
  const card = event.target.closest('.card[data-id]');
  if (!card) return;
  const radioId = card.dataset.id;
  const action = event.target.closest('[data-act]')?.dataset.act;
  if (action === 'fav') { toggleFav(radioId); renderHomeCarousels(); return; }
  if (action === 'info') { openInfo(radioId); return; }
  if (action === 'del') { removeCustomStations([radioId]); renderHomeCarousels(); return; }
  const station = S.byId.get(radioId); if (!station) return;
  if (S.current && S.current.id === station.id && station.s) { S.playerOpen = true; syncPlayer(); togglePlay(); }
  else play(station);
}
document.addEventListener('click', handleHomeCarouselClick);
I18N.hooks.push(() => { renderPopularNow(); renderHomeCarousels(); });
function applyFilters(keepPage) {
  const isMap = S.tab === 'map';
  const isHist = S.tab === 'historial' || S.tab === 'mis';
  if (!isHist) releaseHistoryArt();
  if (!isMap) fillCountries();
  renderPopularNow();
  renderHomeCarousels();
  document.body.classList.toggle('map-open', isMap);
  $('#radioMapView').classList.toggle('hidden', !isMap);
  if (!isMap) RMAP.hide();
  $('#filters').classList.remove('sg');
  const qInput = $('#q'); if (qInput) qInput.placeholder = I18N.tr('Buscar en toda la app…');
  if (isMap) {
    $('#hist').classList.add('hidden'); $('#grid').style.display = 'none'; $('#empty').className = 'hidden';
    $('#filters').classList.add('hidden'); $('#fRow').classList.add('hidden'); $('#btnOnAir').classList.add('hidden');
    S.view = S.all; renderPager(false); renderNav(); closeRadioMapSheet(); RMAP.open(); return;
  }
  $('#nLiked').textContent = S.liked.length ? `(${S.liked.length})` : '';
  $('#filters').classList.toggle('hidden', isHist); $('#fRow').classList.toggle('hidden', isHist);
  $('#filters').classList.toggle('homeFilters', S.tab === 'top');
  if (S.tab === 'top') $('#fPais')?.classList.add('hidden');
  $('#btnOnAir').classList.remove('hidden'); renderNav();
  $('#btnOnAir').classList.toggle('hidden', !(S.tab === 'favs' && S.favs.size));
  if (isHist) { renderHistory(); return; }
  $('#hist').classList.add('hidden');
  let base;
  if (S.tab === 'favs') base = S.all.filter(station => S.favs.has(station.id));
  else if (S.tab === 'recientes') base = S.recents.map(id => S.byId.get(id)).filter(Boolean);
  else base = S.all;
  const q = norm(S.q), hasReq = S.req.length > 0, pre = [];
  for (const station of base) {
    if (hasReq && !okReq(station)) continue;
    if (S.extra && !stationHasGenre(station, S.extra)) continue;
    if (S.pais && station.p !== S.pais) continue;
    if (['country', 'top'].includes(S.tab) && S.country && stationCountry(station) !== S.country) continue;
    if (q && !station._q.includes(q)) continue;
    pre.push(station);
  }
  renderCats();
  S.view = S.cat ? pre.filter(station => station.cat === S.cat) : pre;
  if (S.tab === 'top') S.view = topStationsByCountry(S.view);
  else if (S.tab === 'local') S.view = localStations(S.view);
  $('#count').textContent = '';
  const nFavs = $('#nFavs'); if (nFavs) nFavs.textContent = favLabel(); renderGrid(keepPage);
}

/* ---------- Tarjetas ---------- */
function coverInner(st, plain) {
  const h = hash(st.n) % 360, ini = esc((st.n.match(/[\p{L}\p{N}]/u) || ['📻'])[0].toUpperCase());
  return { h, html: `<span>${ini}</span><img class="lg" data-sid="${esc(st.id)}" alt="" referrerpolicy="no-referrer">` };
}
function cardHtml(st) {
  const c = coverInner(st), playing = isPlayingNow() && S.current && S.current.id === st.id;
  const countryAndGenre = [countryDisplayName(st.cc || st.p), primaryGenre(st)].filter(Boolean).join(' - ');
  const distance = S.tab === 'local' && Number.isFinite(st.localDistance) ? `${st.localDistance < 10 ? st.localDistance.toFixed(1).replace('.', ',') : fmtN(Math.round(st.localDistance))} km` : '';
  const sub = [distance, st.c, countryAndGenre].filter(Boolean).join(' · ') || 'Radio Browser';
  return `<div class="card${playing ? ' playing' : ''}" data-id="${esc(st.id)}" role="group" aria-label="${esc(st.n)}">
    <div class="cover" style="--h:${c.h}">${c.html}<div class="eq"><i></i><i></i><i></i></div></div>
    <div class="cname" title="${esc(st.n)}">${esc(st.n)}</div>
    <div class="csub" title="${esc(sub)}">${esc(sub)}</div>
    <div class="cbtns">
      <button type="button" class="ib" data-act="play" title="${playing ? 'Pausar' : 'Escuchar'}" aria-label="${playing ? 'Pausar' : 'Escuchar'} ${esc(st.n)}">${st.s ? (playing ? '⏸' : '▶') : (st.o || st.w) ? '↗' : '—'}</button>
      <button type="button" class="ib${S.favs.has(st.id) ? ' fav' : ''}" data-act="fav" title="Favorita" aria-label="Favorita ${esc(st.n)}" aria-pressed="${S.favs.has(st.id)}">${S.favs.has(st.id) ? '★' : '☆'}</button>
      <button type="button" class="ib" data-act="info" title="Más" aria-label="Más información sobre ${esc(st.n)}">⋯</button>
      ${st.custom ? `<button type="button" class="ib del" data-act="del" title="Eliminar emisora" aria-label="Eliminar ${esc(st.n)}">🗑</button>` : ''}
      ${S.tab === 'recientes' ? `<button type="button" class="ib del" data-act="del" title="Quitar de Emisoras recientes" aria-label="Quitar de Emisoras recientes ${esc(st.n)}">🗑</button>` : ''}
    </div></div>`;
}
function renderEmpty(extra) {
  const e = $('#empty');
  if (!S.stations.length) {
    e.className = 'drop';
    e.innerHTML = `<div class="text-4xl mb-2">📻</div>
      <div class="font-bold text-lg mb-1">Radio en línea no disponible</div>
      <div class="text-sm text-slate-400 mb-4">Comprueba tu conexión o carga una copia Parquet offline.</div>
      <div class="flex flex-wrap justify-center gap-2"><button class="btn primary" id="dropBtn">Reintentar Radio en línea</button><button class="btn" id="dropOffline">💾 Cargar radios offline</button></div>
      ${extra ? `<div class="text-sm text-red-300 mt-4">${esc(extra)}</div>` : ''}`;
    $('#dropBtn').onclick = () => startOnlineRadio(true);
    $('#dropOffline').onclick = () => openOfflineMenu();
  } else {
    e.className = 'drop';
    e.innerHTML = S.tab === 'favs' ? '<div class="text-3xl">☆</div><div class="mt-2">Aún no tienes favoritas. Pulsa ☆ en una tarjeta.</div>'
      : S.tab === 'recientes' ? '<div class="text-3xl">🕘</div><div class="mt-2">Todavía no has escuchado nada.</div>'
      : '<div class="text-3xl">🔎</div><div class="mt-2">Ninguna emisora coincide con los filtros.</div>';
  }
}
const pgSize = () => S.pageSize;
const nPages = () => Math.max(1, Math.ceil(S.view.length / pgSize()));
function renderGrid(keepPage) {
  const g = $('#grid'), progressive = matchMedia('(max-width:1023px)').matches;
  if (S.tab === 'top') {
    S.page = 1; g.innerHTML = ''; g.style.display = 'none';
    $('#radioListMore').classList.add('hidden'); $('#radioListMore').textContent = '';
    renderPager(false);
    if (!S.stations.length) renderEmpty(); else $('#empty').className = 'hidden';
    return;
  }
  if (!S.view.length) { S.page = 1; g.innerHTML = ''; g.style.display = 'none'; renderEmpty(); renderPager(false); $('#radioListMore').classList.add('hidden'); return; }
  $('#empty').className = 'hidden'; g.style.display = '';
  if (progressive) {
    if (!keepPage) S.progressCount = 40;
    const count = Math.min(S.progressCount || 40, S.view.length);
    g.innerHTML = S.view.slice(0, count).map(cardHtml).join('');
    $('#radioListMore').classList.toggle('hidden', count >= S.view.length);
    $('#radioListMore').textContent = count < S.view.length ? `Desliza para cargar más · ${fmtN(count)} de ${fmtN(S.view.length)}` : '';
    renderPager(false);
  } else {
    $('#radioListMore').classList.add('hidden');
    const pages = nPages();
    S.page = keepPage ? Math.min(Math.max(1, S.page), pages) : 1;
    const a = (S.page - 1) * pgSize();
    g.innerHTML = S.view.slice(a, a + pgSize()).map(cardHtml).join('');
    renderPager(true);
  }
  g.classList.remove('results-enter'); void g.offsetWidth; g.classList.add('results-enter');
  observeLogos(g); nowLine();
}
new IntersectionObserver(entries => {
  if (!entries[0].isIntersecting || !matchMedia('(max-width:1023px)').matches) return;
  if ($('#radioListMore').classList.contains('hidden') || $('#grid').style.display === 'none') return;
  S.progressCount = Math.min((S.progressCount || 40) + 40, S.view.length); renderGrid(true);
}, { rootMargin: '700px' }).observe($('#radioListMore'));
function renderPager(show) {
  const html = !show ? '' : (() => {
    const p = nPages();
    return `<button class="btn" data-pg="first" ${S.page <= 1 ? 'disabled' : ''}>«</button>
      <button class="btn" data-pg="prev" ${S.page <= 1 ? 'disabled' : ''}>‹ Anterior</button>
      <span class="text-sm text-slate-400">Página <input class="inp pgin" type="number" min="1" max="${p}" value="${S.page}" data-pgin> de ${fmtN(p)}</span>
      <button class="btn" data-pg="next" ${S.page >= p ? 'disabled' : ''}>Siguiente ›</button>
      <button class="btn" data-pg="last" ${S.page >= p ? 'disabled' : ''}>»</button>
      <select class="inp" data-pgsize style="width:auto">${[24, 48, 96, 200].map(n => `<option value="${n}" ${n === pgSize() ? 'selected' : ''}>${n} por página</option>`).join('')}</select>`;
  })();
  $('#pagerTop').innerHTML = html; $('#pagerBot').innerHTML = html;
  $('#pagerTop').style.display = show ? '' : 'none';
  $('#pagerBot').style.display = show ? '' : 'none';
}
function goPage(p) { S.page = Math.min(Math.max(1, p || 1), nPages()); renderGrid(true); scrollTo({ top: 0 }); }
document.addEventListener('click', e => {
  const b = e.target.closest('[data-pg]'); if (!b || b.disabled) return;
  const k = b.dataset.pg; goPage(k === 'first' ? 1 : k === 'prev' ? S.page - 1 : k === 'next' ? S.page + 1 : nPages());
});
document.addEventListener('change', e => {
  if (e.target.matches('[data-pgin]')) goPage(parseInt(e.target.value, 10));
  else if (e.target.matches('[data-pgsize]')) { S.pageSize = +e.target.value; LS.set('pageSize', S.pageSize); renderGrid(false); }
});
document.addEventListener('keydown', e => { if (e.target.matches?.('[data-pgin]') && e.key === 'Enter') e.target.blur(); });
const isPlayingNow = () => !!audio && !audio.paused && !audio.ended;
function markPlaying() {
  $$('.card.playing').forEach(c => c.classList.remove('playing'));
  $$('.card [data-act="play"]').forEach(b => { if (b.querySelector('svg[data-lucide="pause"]') || b.textContent === '⏸') { b.innerHTML = IC.play; b.title = 'Escuchar'; } });
  if (S.current && isPlayingNow()) $$(`.card[data-id="${S.current.id}"]`).forEach(c => { c.classList.add('playing'); const b = c.querySelector('[data-act="play"]'); if (b && (b.querySelector('svg[data-lucide="play"]') || b.textContent === '▶')) { b.innerHTML = IC.pause; b.title = 'Pausar'; } });
  nowLine();
}

/* ---------- Favoritas / recientes ---------- */
function toggleFav(id) {
  if (S.favs.has(id)) S.favs.delete(id); else S.favs.add(id);
  saveFavs(); updateFavBtn(); scheduleNativeStationsSync();
  if (S.tab === 'favs') applyFilters();
  else { $$(`.card[data-id="${id}"] [data-act="fav"]`).forEach(b => { const on = S.favs.has(id); b.classList.toggle('fav', on); b.textContent = on ? '★' : '☆'; }); const nFavs = $('#nFavs'); if (nFavs) nFavs.textContent = favLabel(); }
}
function pushRecent(id) { S.recents = [id, ...S.recents.filter(x => x !== id)].slice(0, 1000); IDB.set(rKey(), S.recents); scheduleNativeStationsSync(); syncPlayer(); }
function removeRecentStation(id) {
  const key = String(id);
  if (!S.recents.some(x => String(x) === key)) return false;
  S.recents = S.recents.filter(x => String(x) !== key);
  IDB.set(rKey(), S.recents);
  syncPlayer();
  return true;
}

/* ---------- Reproductor ---------- */
const EQ = { on: false, bypass: false, gains: [0, 0, 0, 0, 0], bad: new Set(), note: '', filters: null };
{ const e = LS.get('eq', {}); EQ.on = !!e.on; EQ.bypass = !!e.bypass; if (Array.isArray(e.gains) && e.gains.length === 5) EQ.gains = e.gains.map(Number); }
const eqProcessing = () => EQ.on && !EQ.bypass;
const EQ_BANDS = [[60, 'lowshelf'], [230, 'peaking'], [910, 'peaking'], [3600, 'peaking'], [14000, 'highshelf']];
const PLAYER_LOCKS = { sleep: false, recording: false };
const isNativeApp = () => { try { return !!window.AndroidRadio; } catch { return false; } };
function recordingProxyReady() { try { return isNativeApp() || proxyOn(); } catch { return false; } }
function syncPlayerLocks() {
  const sleep = PLAYER_LOCKS.sleep, recording = PLAYER_LOCKS.recording;
  const sleepBtn = $('#btnSleep'), recBtn = $('#btnRecord');
  if (sleepBtn) { sleepBtn.disabled = recording; sleepBtn.setAttribute('aria-disabled', String(recording)); }
  if (recBtn) {
    const locked = sleep || (!recording && !recordingProxyReady());
    recBtn.disabled = locked;
    recBtn.setAttribute('aria-disabled', String(locked));
  }
  for (const id of ['vol', 'gearVolume', 'mobileVolume']) {
    const slider = $('#' + id);
    if (slider) { slider.disabled = sleep; slider.setAttribute('aria-disabled', String(sleep)); }
  }
}
let ACTX = null, sinkId = LS.get('sink', ''), audio = null;
const storedVol = Number(LS.get('vol', 1));
let radioVolume = Number.isFinite(storedVol) ? Math.min(1, Math.max(0, storedVol)) : 1;
const SLEEP_FADE = { factor: 1 };
function applyRadioVolume() { if (audio) audio.volume = Math.max(0, Math.min(1, radioVolume * SLEEP_FADE.factor)); }
function setRadioBaseVolume(value, persist = true) {
  if (PLAYER_LOCKS.sleep) return;
  const next = Number(value);
  if (Number.isFinite(next)) radioVolume = Math.min(1, Math.max(0, next));
  if (persist) LS.set('vol', radioVolume);
  applyRadioVolume();
}
function ensureAudioContext() {
  if (!ACTX) {
    try { ACTX = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 48000, latencyHint: 'interactive' }); }
    catch { ACTX = new (window.AudioContext || window.webkitAudioContext)(); }
    EQ.filters = EQ_BANDS.map(([f, t], i) => { const n = ACTX.createBiquadFilter(); n.type = t; n.frequency.value = f; if (t === 'peaking') n.Q.value = 1; n.gain.value = EQ.gains[i]; return n; });
    EQ.filters.forEach((n, i) => n.connect(EQ.filters[i + 1] || ACTX.destination));
  }
  ACTX.resume?.().catch?.(() => {});
  return ACTX;
}
function connectEq(a) {
  const ctx = ensureAudioContext();
  let src = a._srcNode;
  if (!src) { src = ctx.createMediaElementSource(a); a._srcNode = src; }
  try { src.disconnect(); } catch {}
  if (eqProcessing()) src.connect(EQ.filters[0]); else src.connect(ctx.destination);
  return src;
}
function applyNoCrossOrigin(el) {
  if (!el) return el;
  let proxied = false;
  try { proxied = proxyOn(); } catch {}
  if (proxied) return el;
  try { el.removeAttribute('crossorigin'); } catch {}
  try { if ('crossOrigin' in el) el.crossOrigin = null; } catch {}
  return el;
}
function makeAudio(cors) {
  if (audio) { audio._dead = true; try { audio.pause(); audio.removeAttribute('src'); audio.load(); } catch {} }
  const useCors = !!cors;
  const a = new Audio(); a.preload = 'none'; a.volume = Math.max(0, Math.min(1, radioVolume * SLEEP_FADE.factor)); a.muted = !!S.muted; a._cors = useCors;
  if (useCors) a.crossOrigin = 'anonymous'; else applyNoCrossOrigin(a);
  if (sinkId && a.setSinkId) a.setSinkId(sinkId).catch(() => {});
  audio = a; bindAudio(a);
  if (useCors) { try { connectEq(a); } catch (e) { console.warn('EQ', e); } }
  return a;
}
function bindAudio(a) {
  const live = f => (...x) => { if (a === audio) f(...x); };
  a.addEventListener('playing', live(() => { streamOk(); setStatus('● EN DIRECTO'); setBtn(); try { if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'playing'; } catch {} syncNativeMedia(true); if (S.curUrl) startMeta(S.curUrl, playToken); }));
  a.addEventListener('pause', live(() => { if (!STREAMS.dead) setStatus('En pausa'); setBtn(); stopMeta(); try { if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'paused'; } catch {} syncNativeMedia(false); }));
  a.addEventListener('waiting', live(() => {
    setStatus('Cargando…');
    clearTimeout(STREAMS.waitT); const tok = playToken;
    STREAMS.waitT = setTimeout(() => { if (a === audio && tok === playToken && STREAMS.want && a.readyState < 3) streamLost(); }, 15000);
  }));
  a.addEventListener('ended', live(() => { if (STREAMS.want) streamLost(); }));
  a.addEventListener('stalled', live(() => setStatus('Conexión lenta…')));
  a.addEventListener('error', live(() => { if (a.getAttribute('src') && a.error) onFail(); }));   // un error retrasado de la URL anterior (a.error ya limpiado) no cuenta
}
makeAudio(false);
$('#vol').value = audio.volume;
let hls = null, playToken = 0, retried = false;
const STREAMS = { cands: [], i: 0, raw: '', attempt: 0, failedFor: -1, rbTried: false, ok: false, live: false, want: false, dead: false, tries: 0, auto: false,
  waitOnline: false, reconnecting: false, pausedAt: 0, stallT: null, rcT: null, waitT: null,
  viaPx: false, directTried: false, pxEq: false, recovering: false, deep: new Set(), tried: new Set(), px: new Set() };
const resetCand = () => Object.assign(STREAMS, { viaPx: false, directTried: false, pxEq: false, recovering: false, deep: new Set(), tried: new Set(), px: new Set() });
const GOOD = LS.get('good', {});
const MAX_RECONNECT = 8;
const RADIO_MODES = { random: false, zap: false, timer: 0, lastId: '', tried: new Set() };
function updateRadioModeButtons() {
  const random = $('#btnRandom'), zapping = $('#btnZapping');
  if (random) random.setAttribute('aria-pressed', String(RADIO_MODES.random));
  if (zapping) zapping.setAttribute('aria-pressed', String(RADIO_MODES.zap));
}
function clearRadioModeTimer() { clearInterval(RADIO_MODES.timer); RADIO_MODES.timer = 0; }
function stopRadioModes() {
  RADIO_MODES.random = false; RADIO_MODES.zap = false;
  clearRadioModeTimer(); RADIO_MODES.tried.clear();
  updateRadioModeButtons();
}
function radioModePool() {
  return topStationsByCountry(S.all || []).filter(station => station && station.s);
}
function pickRadioModeStation() {
  const currentId = S.current?.id || '';
  const candidates = radioModePool().filter(station => station.id !== currentId && station.id !== RADIO_MODES.lastId && !RADIO_MODES.tried.has(station.id));
  if (!candidates.length) return null;
  const station = candidates[Math.floor(Math.random() * candidates.length)];
  RADIO_MODES.lastId = station.id;
  return station;
}
function scheduleRadioZapping() {
  clearRadioModeTimer();
  if (!RADIO_MODES.zap) return;
  RADIO_MODES.timer = setInterval(() => { if (RADIO_MODES.zap) playRadioModeStation('zap'); }, 10000);
}
function playRadioModeStation(mode) {
  if (mode === 'zap' ? !RADIO_MODES.zap : !RADIO_MODES.random) return;
  const station = pickRadioModeStation();
  if (!station) { stopRadioModes(); return; }
  if (mode === 'zap') scheduleRadioZapping();
  play(station, false, true);
}
function toggleRadioMode(mode) {
  const key = mode === 'zap' ? 'zap' : 'random';
  if (RADIO_MODES[key]) { stopRadioModes(); return; }
  stopRadioModes();
  RADIO_MODES[key] = true;
  updateRadioModeButtons();
  playRadioModeStation(key);
}
function handleRadioModeFailure(station) {
  if (!station || (!RADIO_MODES.random && !RADIO_MODES.zap) || RADIO_MODES.lastId !== station.id) return;
  RADIO_MODES.tried.add(station.id);
  const mode = RADIO_MODES.zap ? 'zap' : 'random';
  clearRadioModeTimer();
  window.setTimeout(() => {
    if (mode === 'zap' ? RADIO_MODES.zap : RADIO_MODES.random) playRadioModeStation(mode);
  }, 0);
}
const wantsOn = () => (!!audio && !audio.paused && !audio.ended) || STREAMS.want;
function refreshStatus() {
  const raw = S.status || ''; let label, cls = '';
  if (/^⚠️/.test(raw)) { label = 'ERROR'; cls = 'err'; }
  else if (/DIRECTO/i.test(raw)) { label = 'EN DIRECTO'; cls = 'live'; }
  else if (/SONANDO/i.test(raw)) { label = 'SONANDO'; cls = 'live'; }
  else if (/pausa/i.test(raw)) { label = 'PAUSADO'; }
  else if (/Pulsa/i.test(raw)) { label = 'LISTA'; }
  else if (/Conect|Carg|lenta|Reintent|Prob|Busc/i.test(raw)) { label = raw.replace('…', '').toUpperCase(); cls = 'busy'; }
  else label = raw.replace(/^●\s*/, '').toUpperCase();
  $('#pPill').className = 'pill ' + cls; $('#pState').textContent = label;
  $('#pNote').textContent = '• ' + (cls === 'err' ? raw.replace(/^⚠️\s*/, '') : (META.note || EQ.note || (META.srcLabel ? 'Directo · ' + META.srcLabel : 'Directo')));
}
const setStatus = t => { S.status = t; refreshStatus(); };
function setBtn() { $('#btnPlay').innerHTML = wantsOn() ? IC.pause : IC.play; markPlaying(); }

const loadScript = ensureVendor;

async function attach(url, token, attempt, o = {}) {   // o.px: true = por el proxy, false = directo, sin indicar = según el modo del proxy
  if (hls) { hls.destroy(); hls = null; }
  const wantEq = eqProcessing() && !(S.current && EQ.bad.has(S.current.id));
  if (wantEq !== !!audio._cors) makeAudio(wantEq); else applyNoCrossOrigin(audio);
  const useP = proxyOn() && !isProxied(url) && o.px !== false && (o.px === true || PXV.mode === 'all' || pxHostGood(url)), src = useP ? proxify(url) : url;
  STREAMS.viaPx = useP; const seq = STREAMS.seq = (STREAMS.seq || 0) + 1;
  S.curUrl = url; startMeta(url, token);
  if (/\.m3u8(\?|#|$)/i.test(url) && !audio.canPlayType('application/vnd.apple.mpegurl')) {
    if (!window.Hls) await loadScript('https://cdn.jsdelivr.net/npm/hls.js@1.5.17/dist/hls.min.js');
    if (token !== playToken || (attempt !== undefined && attempt !== STREAMS.attempt)) return;
    if (window.Hls && Hls.isSupported()) {
      hls = new Hls({ lowLatencyMode: false }); hls.loadSource(src); hls.attachMedia(audio);
      hls.on(Hls.Events.ERROR, (_, d) => { if (d.fatal) onFail(); });
      hls.on(Hls.Events.FRAG_PARSING_METADATA, (_, data) => { for (const s of (data.samples || [])) { const t = parseId3(s.data); if (t) setSong(t, { src: 'ID3', rank: 2 }); } });
      hls.on(Hls.Events.LEVEL_PTS_UPDATED, () => hlsDateRange(hls));
    } else {
      /* Sin HLS nativo ni MSE no se asigna el manifiesto al <audio>: Firefox mostraría «no hay decodificadores». */
      STREAMS.failedFor = STREAMS.attempt;
      return nextCandidate(S.current, 'Este navegador no puede reproducir HLS: faltan HLS nativo y Media Source Extensions');
    }
  } else audio.src = src;
  audio.play().catch(e => { if (e.name === 'AbortError' || seq !== STREAMS.seq) return; if (e.name === 'NotAllowedError') return blocked(); onFail(); });   // seq: ignora el rechazo tardío de una carga ya sustituida
}
const candidatesFor = st => [...new Set([GOOD[st.id], st.s, ...(st.a || [])].map(u => cleanUrl(u)).filter(Boolean))];
function clearStream() { clearTimeout(STREAMS.stallT); clearTimeout(STREAMS.rcT); clearTimeout(STREAMS.waitT); }
function armStall(attempt, tok) {
  clearTimeout(STREAMS.stallT);
  STREAMS.stallT = setTimeout(() => { if (attempt === STREAMS.attempt && tok === playToken && !STREAMS.live) streamLost(); }, 12000);
}
async function startCandidate(st, i, tok) {
  STREAMS.i = i; STREAMS.live = false; STREAMS.reconnecting = false; retried = false; resetCand();
  const attempt = ++STREAMS.attempt;
  armStall(attempt, tok);
  if (STREAMS.tries) setStatus(`Reintentando (${STREAMS.tries}/${MAX_RECONNECT})…`);
  else setStatus(i ? 'Probando otra dirección…' : 'Conectando…');
  const raw = STREAMS.cands[i]; let url = raw;
  if (PL_EXT.test(url)) url = await resolveReal(url, st);                              // lista de reproducción → dirección real del stream
  else if (LIKELY_PAGE.test(url)) url = await resolveReal(url, st, { deep: true });    // .php/.asp/.html… → redirección o reproductor incrustado
  if (tok !== playToken || attempt !== STREAMS.attempt) return;
  STREAMS.raw = url !== raw ? url : raw;
  await attach(url, tok, attempt);
}
function streamOk() {
  clearTimeout(STREAMS.stallT); clearTimeout(STREAMS.waitT);
  if (STREAMS.tries > 0) toast('✅ Reconectado', 2200);
  if (STREAMS.viaPx && PXV.mode === 'fallback' && S.curUrl) pxLearn(S.curUrl);   // este servidor solo suena por el proxy: la próxima vez se usa directamente
  Object.assign(STREAMS, { ok: true, live: true, want: true, dead: false, tries: 0, reconnecting: false, waitOnline: false });
  const st = S.current; if (!st) return;
  LS.set('wasPlaying', st.id);
  if (STREAMS.raw && STREAMS.raw !== (GOOD[st.id] || st.s)) { GOOD[st.id] = STREAMS.raw; LS.set('good', GOOD); }
}
function streamLost() { const st = S.current; if (!st) return; if (STREAMS.ok) scheduleReconnect(st); else onFail(); }
function waitForNet() {
  clearStream(); STREAMS.reconnecting = false; STREAMS.waitOnline = true;
  setStatus('Reintentando · sin conexión…'); setBtn();
}
function giveUp(msg) {
  clearStream(); Object.assign(STREAMS, { want: false, dead: true, reconnecting: false, waitOnline: false });
  try { audio.pause(); } catch {}
  setStatus('⚠️ ' + msg); setBtn();
  handleRadioModeFailure(S.current);
}
function scheduleReconnect(st) {
  if (STREAMS.reconnecting) return;
  clearTimeout(STREAMS.rcT); clearTimeout(STREAMS.stallT);
  if (!navigator.onLine) return waitForNet();
  STREAMS.tries++; STREAMS.live = false; STREAMS.reconnecting = true;
  if (STREAMS.tries % 3 === 0 && STREAMS.cands.length > 1) STREAMS.i = (STREAMS.i + 1) % STREAMS.cands.length;
  const shown = Math.min(STREAMS.tries, MAX_RECONNECT);
  setStatus(`Reintentando (${shown}/${MAX_RECONNECT})…`); setBtn();
  const tok = playToken;
  STREAMS.rcT = setTimeout(() => { if (tok === playToken && STREAMS.want) startCandidate(st, STREAMS.i, tok); }, Math.min(2000 * STREAMS.tries, 30000));
}
async function rbStreams(st) {
  const j = await rb('/json/stations/search?hidebroken=true&limit=25&order=votes&reverse=true&name=' + encodeURIComponent(st.n));
  if (!Array.isArray(j)) return [];
  const nn = norm(st.n), out = [];
  for (const c of j) {
    const cn = norm(c.name);
    if (!(cn === nn || (Math.min(cn.length, nn.length) >= 4 && (cn.includes(nn) || nn.includes(cn))))) continue;
    if (st.p && !countryOk(c, st.p)) continue;
    if (c.lastcheckok !== 1) continue;
    for (const u of [c.url_resolved, c.url]) { const x = cleanUrl(u); if (x && !out.includes(x)) out.push(x); }
  }
  const ok = location.protocol === 'https:' ? out.filter(u => /^https:/i.test(u)) : out;
  return [...ok.filter(u => /^https:/i.test(u)), ...ok.filter(u => !/^https:/i.test(u))].slice(0, 5);
}
async function nextCandidate(st, reason = '') {
  const tok = playToken;
  if (STREAMS.i + 1 < STREAMS.cands.length) { startCandidate(st, STREAMS.i + 1, tok); return; }
  if (!STREAMS.rbTried) {
    STREAMS.rbTried = true; setStatus('Buscando otra dirección…');
    const extra = await rbStreams(st);
    if (tok !== playToken) return;
    const fresh = extra.filter(u => !STREAMS.cands.includes(u));
    if (fresh.length) { const from = STREAMS.cands.length; STREAMS.cands.push(...fresh); startCandidate(st, from, tok); return; }
  }
  if (!navigator.onLine) return waitForNet();
  giveUp(reason || 'No se pudo reproducir (stream caído, CORS o http en página https)' + (proxyOn() || isNativeApp() ? '' : ' · puedes configurar un proxy CORS en Opciones'));
}
/* Último recurso antes de pasar a la siguiente dirección: llegar al stream real (redirecciones, listas, páginas), variantes del servidor y proxy */
async function recoverStream(st, tok, att, cur) {
  const stale = () => tok !== playToken || att !== STREAMS.attempt;
  const go = (u, o) => { if (stale()) return true; armStall(att, tok); attach(u, tok, att, o); return true; };
  if (!STREAMS.deep.has(cur)) {
    STREAMS.deep.add(cur); setStatus('Buscando el stream real…');
    const real = await resolveReal(cur, st, { deep: true });
    if (stale()) return true;
    if (real && real !== cur && !STREAMS.tried.has(real)) { STREAMS.tried.add(real); STREAMS.raw = real; return go(real, {}); }
  }
  for (const v of streamVariants(cur)) if (!STREAMS.tried.has(v)) { STREAMS.tried.add(v); STREAMS.raw = v; return go(v, {}); }
  if (proxyOn() && !isProxied(cur) && !STREAMS.px.has(cur)) { STREAMS.px.add(cur); setStatus('Probando con el proxy…'); return go(cur, { px: true }); }
  return false;
}
function onFail() {
  const st = S.current; if (!st) return;
  if (STREAMS.ok) return scheduleReconnect(st);
  if (STREAMS.failedFor === STREAMS.attempt || STREAMS.recovering) return;
  if (!navigator.onLine) return waitForNet();
  const tok = playToken, att = STREAMS.attempt, cur = S.curUrl || STREAMS.raw;
  if (audio._cors) {   // ecualizador: antes de renunciar a él se prueba por el proxy (que añade CORS)
    if (proxyOn() && !STREAMS.viaPx && !STREAMS.pxEq && !isProxied(cur)) { STREAMS.pxEq = true; armStall(att, tok); attach(cur, tok, att, { px: true }); return; }
    EQ.bad.add(st.id); EQ.note = 'sin EQ (la emisora no lo permite)'; refreshStatus(); updateEqBtn();
    armStall(att, tok); attach(cur, tok, att, { px: false }); return;
  }
  if (STREAMS.viaPx && !STREAMS.directTried) { STREAMS.directTried = true; armStall(att, tok); attach(cur, tok, att, { px: false }); return; }   // el proxy falló: se prueba directo
  if (!retried && location.protocol === 'https:' && /^http:/i.test(cur || '') && !STREAMS.viaPx) {
    retried = true; setStatus('Reintentando por HTTPS…');
    armStall(att, tok); attach(cur.replace(/^http:/i, 'https:'), tok, att, { px: false }); return;
  }
  STREAMS.recovering = true;
  recoverStream(st, tok, att, cur).catch(() => false).then(started => {
    STREAMS.recovering = false;
    if (!started && tok === playToken && att === STREAMS.attempt) { STREAMS.failedFor = att; nextCandidate(st); }
  });
}
function blocked() {
  clearStream(); STREAMS.want = false; STREAMS.reconnecting = false;
  setStatus('Pulsa ▶ para escuchar'); setBtn();
  if (S.current) toast(`📻 ${S.current.n}: pulsa ▶ para escuchar`, 4500);
}
function userPause() {
  clearStream(); Object.assign(STREAMS, { want: false, reconnecting: false, waitOnline: false, pausedAt: Date.now() });
  LS.set('wasPlaying', '');
  try { audio.pause(); } catch {}
  setStatus('En pausa'); setBtn();
}
function resumePlay() {
  if (!S.current) return;
  STREAMS.want = true;
  if (!audio.getAttribute('src') || STREAMS.dead || Date.now() - STREAMS.pausedAt > 15000) play(S.current, false, true);
  else audio.play().catch(e => e.name === 'NotAllowedError' ? blocked() : onFail());
}
function retryRadioNow() {
  const st = S.current; if (!st || !STREAMS.want || STREAMS.live) return;
  if (!navigator.onLine) return waitForNet();
  Object.assign(STREAMS, { waitOnline: false, tries: 0, reconnecting: false, want: true });
  clearStream();
  if (STREAMS.cands.length) startCandidate(st, STREAMS.i, playToken); else play(st, false, true);
}
window.addEventListener('online', () => {
  const st = S.current; if (!st || !(STREAMS.waitOnline || (STREAMS.want && !STREAMS.live))) return;
  retryRadioNow();
});
window.addEventListener('offline', () => {
  if (STREAMS.want && !STREAMS.live) waitForNet();
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  if (STREAMS.want && !STREAMS.live && navigator.onLine) retryRadioNow();
});
async function play(st, auto, keepModes = false) {
  if (!keepModes) stopRadioModes();
  if (!st.s) { const u = cleanUrl(st.w || st.o); if (u && !auto) { window.open(u, '_blank', 'noopener,noreferrer'); toast('Sin stream directo: abro su página en otra pestaña'); } else toast('Esta emisora no tiene stream directo.'); return; }
  if (REC.session && REC.session.stationId !== st.id) stopRecording();
  S.current = st; S.playerOpen = true; S.npDismissed = false; retried = false; const token = ++playToken;
  clearStream();
  Object.assign(STREAMS, { cands: candidatesFor(st), i: 0, ok: false, live: false, want: true, dead: false, tries: 0, rbTried: false, auto: !!auto, waitOnline: false, reconnecting: false, failedFor: -1 });
  LS.set('last', { id: st.id, n: st.n, p: st.p, c: st.c, s: st.s, w: st.w, lat: st.lat, lon: st.lon });
  pushRecent(st.id); S.nowSong = ''; S.nowArt = ''; S.nowArtist = S.nowTitle = ''; S.liveProg = ''; META.note = ''; META.srcLabel = ''; EQ.note = ''; updatePlayerUI(); markPlaying(); setStatus('Conectando…'); setBtn();
  await startCandidate(st, 0, token);
}
function playerNeighbour(direction) {
  if (!S.current || !S.view.length) return null;
  let index = S.view.findIndex(station => station.id === S.current.id);
  for (let count = 0; count < S.view.length; count++) {
    index = (index + direction + S.view.length) % S.view.length;
    const station = S.view[index];
    if (station.s && station.id !== S.current.id) return station;
  }
  return null;
}
function playerStation(st) {
  if (!st) return null;
  if (LOGO.cache[st.id] === undefined) logoLookup(st).then(() => { if (S.current) syncPlayer(); }).catch(() => {});
  return { ...st, playerImage: LOGO.cache[st.id] || '' };
}
function syncPlayer() {
  window.dispatchEvent(new CustomEvent('radio:player-sync', { detail: {
    open: S.playerOpen && !!S.current,
    current: playerStation(S.current),
    previous: S.current ? playerStation(playerNeighbour(-1)) : null,
    next: S.current ? playerStation(playerNeighbour(1)) : null,
    recentStations: S.recents.map(id => S.byId.get(id)).filter(Boolean),
    songs: S.hist,
  } }));
}
function updatePlayerUI() {
  const st = S.current; if (!st) return;
  $('#pName').textContent = st.n; $('#pSub').textContent = S.nowSong ? '🎵 ' + S.nowSong : '🎙️ ' + (curProg() || [st.c, countryDisplayName(st.cc || st.p)].filter(Boolean).join(' · ') || 'Radio Browser');
  const c = coverInner(st); const pc = $('#pCover'); pc.style.setProperty('--h', c.h); pc.innerHTML = c.html; pc.querySelectorAll('img.lg').forEach(hydrateImg);
  if ('mediaSession' in navigator) navigator.mediaSession.metadata = new MediaMetadata({ title: S.nowTitle || S.nowSong || curProg() || st.n, artist: S.nowSong ? [S.nowArtist, st.n].filter(Boolean).join(' · ') : (curProg() ? st.n : [st.c, st.p].filter(Boolean).join(' · ')), album: st.n, artwork: S.nowSong && S.nowArt ? [{ src: new URL(qualityImageUrl(S.nowArt, 'art'), location.href).href, sizes: isDataSaver() ? '100x100' : '600x600' }] : [] });
  syncNativeMedia();
  updateFavBtn(); syncPlayer(); nowLine(); renderNp();
}
function step(d) {
  if (!S.view.length) { syncPlayer(); return; }
  let i = S.current ? S.view.findIndex(s => s.id === S.current.id) : -1;
  for (let k = 0; k < S.view.length; k++) { i = (i + d + S.view.length) % S.view.length; if (S.view[i].s) { play(S.view[i]); const pg = Math.floor(i / S.pageSize) + 1; if (pg !== S.page && S.tab !== 'historial') { S.page = pg; renderGrid(true); } return; } }
}
function togglePlay() {
  if (!S.current) { const f = S.view.find(s => s.s); if (f) play(f); return; }
  if (wantsOn()) userPause(); else resumePlay();
}
$('#btnPlay').onclick = togglePlay; $('#btnNext').onclick = () => step(1); $('#btnPrev').onclick = () => step(-1);
window.addEventListener('radio:player-step', event => step(event.detail?.direction === -1 ? -1 : 1));
window.addEventListener('radio:player-close', resetPlayer);
window.addEventListener('radio:player-history-play', event => {
  const station = S.byId.get(event.detail?.id);
  if (station) { S.playerOpen = true; play(station); }
});
window.addEventListener('radio:now-toggle', () => {
  if (!S.current) return;
  const open = document.body.classList.contains('np-on') || document.body.classList.contains('np-open');
  S.npOpen = !open; S.npDismissed = open; closeModals(); renderNp();
});
$('#vol').oninput = e => { if (!PLAYER_LOCKS.sleep) setRadioBaseVolume(e.target.value); };
function bindRadioMediaSession() {
  if (!('mediaSession' in navigator)) return;
  const set = (action, handler) => { try { navigator.mediaSession.setActionHandler(action, handler); } catch {} };
  set('play', () => resumePlay());
  set('pause', () => userPause());
  set('previoustrack', () => step(-1));
  set('nexttrack', () => step(1));
  set('stop', null);
  set('seekto', null);
  set('seekbackward', null);
  set('seekforward', null);
  set('enterpictureinpicture', null);
}
bindRadioMediaSession();
function syncNativeMedia(playing = wantsOn()) {
  try {
    const b = window.AndroidRadio; if (!b || !b.updateMedia) return;
    const st = S.current;
    if (!st) { b.updateMedia('', '', '', '', false); return; }
    const title = S.nowTitle || S.nowSong || curProg() || st.n;
    const artist = S.nowSong ? [S.nowArtist, st.n].filter(Boolean).join(' · ') : (curProg() ? st.n : [st.c, st.p].filter(Boolean).join(' · '));
    const art = S.nowArt ? new URL(qualityImageUrl(S.nowArt, 'art'), location.href).href : '';
    b.updateMedia(title, artist, st.n, art, !!playing);
  } catch {}
}
window.__miRadioMediaAction = action => {
  try { if (window.__miRadioPodcastAction && window.__miRadioPodcastAction(action)) return; } catch {}
  if (action === 'play') resumePlay();
  else if (action === 'toggle') togglePlay();
  else if (action === 'pause' || action === 'stop') userPause();
};
var nativePendingStationId = '';
var nativePendingRetryTimer = 0;
function findNativeStation(id) {
  const key = String(id ?? '').trim();
  if (!key) return null;
  return S.byId?.get(key) || (S.all || []).find(s => String(s.id) === key) || null;
}
function tryNativePendingStation() {
  if (!nativePendingStationId) return false;
  const st = findNativeStation(nativePendingStationId);
  if (!st || !st.s) return false;
  nativePendingStationId = '';
  if (nativePendingRetryTimer) { clearInterval(nativePendingRetryTimer); nativePendingRetryTimer = 0; }
  try { if (PODCASTS.abierto) PODCASTS.close(); } catch {}
  play(st, true);
  return true;
}
function armNativePendingRetry() {
  if (nativePendingRetryTimer) return;
  let tries = 0;
  nativePendingRetryTimer = setInterval(() => {
    tries += 1;
    if (tryNativePendingStation() || tries >= 40) {
      clearInterval(nativePendingRetryTimer);
      nativePendingRetryTimer = 0;
    }
  }, 500);
}
window.__miRadioPlayStation = id => {
  const key = String(id ?? '').trim();
  if (!key) return false;
  nativePendingStationId = key;
  if (tryNativePendingStation()) return true;
  // Android Auto puede arrancar la web antes de que termine de cargar el catálogo.
  // Dejamos la emisora pendiente y la reproducimos en cuanto esté disponible.
  armNativePendingRetry();
  return false;
};
function syncNativeStations() {
  try {
    const bridge = window.AndroidRadio;
    if (!bridge || typeof bridge.setStations !== 'function') return;
    const ids = new Set((S.all || []).map(s => String(s.id)));
    const list = (S.all || []).filter(s => s && s.s).map(s => {
      const cc = stationCountry(s);
      return {
        id: String(s.id), n: String(s.n || ''), c: String(s.c || ''),
        p: primaryGenre(s) || '',
        cn: countryDisplayName(cc || s.p || ''),
        cc: String(cc || s.cc || s.p || ''),
        logo: String(LOGO.cache[s.id] || ''),
      };
    });
    const favorites = [...favoriteStationIds()].map(String).filter(id => ids.has(id));
    const recents = (S.recents || []).map(String).filter(id => ids.has(id)).slice(0, 100);
    bridge.setStations(JSON.stringify({ v: 2, stations: list, favorites, recents }));
  } catch {}
}
function scheduleNativeStationsSync() {
  clearTimeout(scheduleNativeStationsSync.t);
  scheduleNativeStationsSync.t = setTimeout(syncNativeStations, 400);
}
window.__miRadioResume = () => {
  try { if (STREAMS.want && !STREAMS.live) retryRadioNow(); } catch {}
  try { checkAppUpdate?.(); } catch {}
  syncNativeStations();
  try { tryNativePendingStation(); } catch {}
  try { if (window.__miRadioPodcastResume) window.__miRadioPodcastResume(); } catch {}
};
window.__miRadioUpdateAvailable = (version, url) => {
  if (!version) return;
  const link = cleanUrl(url || '');
  const safeLink = /^https:\/\/github\.com\//i.test(link) ? link : '';
  const el = $('#gearUpdate');
  if (el && safeLink) {
    el.href = safeLink;
    el.textContent = `⬇️ ${I18N.tr('Descargar nueva versión')} (${version})`;
    el.classList.remove('hidden');
  }
  if (LS.get('updateSeen', '') !== String(version)) {
    LS.set('updateSeen', String(version));
    toast(`⬇️ ${I18N.tr('Nueva versión disponible')}: ${version}`, 6500);
  }
};
window.__miRadioSleepExpired = kind => {
  if (kind === 'pod') { try { if (window.__miRadioPodcastSleepExpired) return window.__miRadioPodcastSleepExpired(); } catch {} return; }
  const wasActive = !!(SLEEP.active || (Number(LS.get('sleepUntil', 0)) || 0) > 0);
  LS.set('sleepUntil', 0); LS.set('sleepTotal', 0); sleepTotal = 0;
  clearInterval(sleepTicker); sleepTicker = 0;
  SLEEP.cancel();
  userPause();
  stopSleepFade(true);
  if (wasActive) toast('🌙 Temporizador: sonido detenido', 5000);
};

/* ---------- Temporizador de apagado: solo radio ---------- */
let sleepTicker = 0, sleepTotal = 0;
function applySleepFade(remaining) {
  SLEEP_FADE.factor = sleepTotal > 0 && remaining > 0 ? Math.min(1, Math.max(0, remaining / sleepTotal)) : 1;
  applyRadioVolume();
}
function stopSleepFade(restore = true) {
  clearInterval(sleepTicker); sleepTicker = 0;
  if (restore) { SLEEP_FADE.factor = 1; applyRadioVolume(); }
}
function startSleepFadeTicker() {
  clearInterval(sleepTicker);
  if (!SLEEP.active) return;
  sleepTicker = setInterval(() => {
    if (!SLEEP.active) { stopSleepFade(false); return; }
    applySleepFade(SLEEP.remaining());
  }, 250);
}
function scheduleNativeSleep(kind, until) {
  try {
    const bridge = window.AndroidRadio;
    if (!bridge) return;
    if (until && until > Date.now()) bridge.scheduleSleep?.(Number(until), kind);
    else bridge.cancelSleep?.(kind);
  } catch {}
}
const SLEEP = createSleepTimer({
  onExpire: () => {
    LS.set('sleepUntil', 0); LS.set('sleepTotal', 0); sleepTotal = 0;
    scheduleNativeSleep('radio', 0);
    clearInterval(sleepTicker); sleepTicker = 0;
    SLEEP_FADE.factor = 0; applyRadioVolume();
    userPause();
    SLEEP_FADE.factor = 1; applyRadioVolume();
    toast('🌙 Temporizador: sonido detenido', 5000);
  },
  onChange: ({ remaining }) => {
    const active = remaining > 0, seconds = Math.ceil(remaining / 1000);
    if (PLAYER_LOCKS.sleep !== active) { PLAYER_LOCKS.sleep = active; syncPlayerLocks(); }
    const countdown = active ? Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0') : '';
    const button = $('#btnSleep');
    button.classList.toggle('sleep-on', active);
    button.setAttribute('aria-pressed', String(active));
    button.title = active ? `Apagado automático en ${countdown}` : 'Temporizador de apagado';
    button.setAttribute('aria-label', active ? `Temporizador activo: apagado en ${countdown}` : 'Temporizador de apagado');
    $('#sleepStatus').textContent = active ? `El volumen bajará gradualmente y se apagará en ${countdown}.` : 'Elige cuánto tiempo quieres que siga sonando.';
    $('#sleepCancel').classList.toggle('hidden', !active);
    if (active) applySleepFade(remaining);
  },
});
$('#btnSleep').onclick = () => { if (PLAYER_LOCKS.recording) return; openModal('mSleep'); };
function scheduleSleep(minutes, custom = false) {
  if (PLAYER_LOCKS.recording) return toast('Detén la grabación antes de usar el temporizador');
  try {
    if (custom) SLEEP.startCustom(minutes); else SLEEP.start(minutes);
    sleepTotal = Math.max(1, SLEEP.deadline - Date.now());
    LS.set('sleepUntil', SLEEP.deadline); LS.set('sleepTotal', sleepTotal);
    scheduleNativeSleep('radio', SLEEP.deadline);
    applySleepFade(SLEEP.remaining()); startSleepFadeTicker();
    closeModals();
    toast(`🌙 Apagado programado en ${Number(minutes)} minutos`);
  } catch (error) {
    toast(error.message || 'Introduce una duración válida', 4500);
    if (custom) $('#sleepCustomMinutes').focus();
  }
}
$$('#mSleep [data-sleep]').forEach(button => {
  button.onclick = () => scheduleSleep(Number(button.dataset.sleep));
});
$('#sleepCustomForm').onsubmit = event => {
  event.preventDefault();
  scheduleSleep($('#sleepCustomMinutes').value, true);
};
$('#sleepCancel').onclick = () => {
  SLEEP.cancel(); LS.set('sleepUntil', 0); LS.set('sleepTotal', 0); sleepTotal = 0;
  scheduleNativeSleep('radio', 0);
  stopSleepFade(true);
  toast('Temporizador cancelado');
};
const savedSleepTotal = Number(LS.get('sleepTotal', 0));
sleepTotal = Number.isFinite(savedSleepTotal) && savedSleepTotal > 0 ? savedSleepTotal : 0;
const savedSleepUntil = Number(LS.get('sleepUntil', 0)) || 0;
SLEEP.restore(savedSleepUntil);
if (SLEEP.active) {
  if (!sleepTotal || sleepTotal < SLEEP.remaining()) { sleepTotal = SLEEP.remaining(); LS.set('sleepTotal', sleepTotal); }
  scheduleNativeSleep('radio', SLEEP.deadline);
  applySleepFade(SLEEP.remaining()); startSleepFadeTicker();
} else {
  sleepTotal = 0; LS.set('sleepTotal', 0); scheduleNativeSleep('radio', 0); stopSleepFade(true);
  if (savedSleepUntil > 0 && savedSleepUntil <= Date.now()) LS.set('wasPlaying', '');
}

/* ---------- Parada y reinicio del reproductor de radio ---------- */
function resetPlayer() {
  radioStop();
  S.current = null; S.playerOpen = false; S.npOpen = false; S.curUrl = ''; S.nowSong = S.nowArt = S.nowArtist = S.nowTitle = S.liveProg = ''; META.note = META.srcLabel = ''; EQ.note = '';
  $('#pName').textContent = 'Selecciona una emisora'; $('#pSub').textContent = '🎙️ Radio Browser';
  const pc = $('#pCover'); pc.style.removeProperty('--h'); pc.textContent = '📻';
  if ('mediaSession' in navigator) { navigator.mediaSession.metadata = null; navigator.mediaSession.playbackState = 'none'; }
  syncNativeMedia(false);
  syncPlayer(); setStatus('En espera'); setBtn(); updateFavBtn(); renderNp();
}
function radioStop() {
  stopRadioModes();
  stopRecording();
  clearStream(); Object.assign(STREAMS, { want: false, ok: false, live: false, dead: false, reconnecting: false, waitOnline: false, tries: 0 });
  playToken++; stopMeta(); LS.set('wasPlaying', '');
  if (hls) { hls.destroy(); hls = null; }
  try { audio.pause(); audio.removeAttribute('src'); audio.load(); } catch {}
}

/* ---------- Modales: aislamiento, foco y restauración ---------- */
let dialogAnchor = null;
let lastDialog = null;
const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"]),[contenteditable="true"]';
const focusableIn = root => root ? $$(FOCUSABLE, root).filter(el => el.getClientRects().length && !el.closest('[inert]')) : [];
const currentDialog = () => $$('.modal-bg.on').at(-1) || ($('#dsMenu').classList.contains('on') ? $('#dsMenu') : null);
const privacyLocked = () => !!$('#mPrivacy')?.classList.contains('privacy-required');
function syncDialogAccessibility() {
  const active = currentDialog();
  const roots = active ? [active] : [];
  for (const dialog of [$('#dsMenu'), ...$$('.modal-bg')]) {
    const on = dialog.classList.contains('on');
    dialog.setAttribute('aria-hidden', on && dialog === active ? 'false' : 'true');
    dialog.inert = !on || dialog !== active;
    if (on) {
      dialog.setAttribute('role', 'dialog');
      dialog.setAttribute('aria-modal', 'true');
      const heading = dialog.querySelector('h1,h2,h3');
      if (heading) { if (!heading.id) heading.id = dialog.id + 'Title'; dialog.setAttribute('aria-labelledby', heading.id); }
      else if (!dialog.hasAttribute('aria-label')) dialog.setAttribute('aria-label', 'Diálogo');
    } else {
      dialog.removeAttribute('aria-modal');
      dialog.removeAttribute('aria-labelledby');
    }
  }
  const gate = $('.experienceGate:not(.hidden)');
  const layered = roots.length > 0 || !!gate;
  for (const region of $$('#app > .preact-region')) {
    const exposed = roots.some(root => region.contains(root)) || (!!gate && region.contains(gate));
    region.inert = layered && !exposed;
    if (layered && !exposed) region.setAttribute('aria-hidden', 'true'); else region.removeAttribute('aria-hidden');
  }
  if (active !== lastDialog) {
    if (active && !lastDialog && !dialogAnchor?.isConnected) dialogAnchor = document.activeElement;
    if (!active && lastDialog) {
      const target = dialogAnchor;
      dialogAnchor = null;
      if (target?.isConnected) target.focus({ preventScroll: true });
    }
    lastDialog = active;
  }
}
function focusDialog(id) {
  const dialog = $('#' + id);
  if (!dialog || currentDialog() !== dialog) return;
  const target = dialog.querySelector('[autofocus]') || focusableIn(dialog)[0] || dialog.querySelector('h1,h2,h3') || dialog;
  if (!target.matches(FOCUSABLE)) target.setAttribute('tabindex', '-1');
  target.focus({ preventScroll: true });
}
function animatePanel(element) {
  if (!element) return;
  element.classList.remove('panel-enter'); void element.offsetWidth; element.classList.add('panel-enter');
}
const openModal = id => {
  if (privacyLocked() && id !== 'mPrivacy') { focusDialog('mPrivacy'); return; }
  syncDialogAccessibility(); const dialog = $('#' + id); animatePanel(dialog); dialog.classList.add('on'); syncDialogAccessibility(); focusDialog(id); renderNav();
};
const closeModals = () => {
  if (privacyLocked()) { syncDialogAccessibility(); return; }
  $$('.modal-bg').forEach(m => m.classList.remove('on')); stopOnAir(); syncDialogAccessibility(); renderNav();
};
$$('.modal-bg').forEach(m => m.addEventListener('click', e => { if (e.target === m) closeModals(); }));
$$('[data-close]').forEach(b => b.onclick = closeModals);
document.addEventListener('keydown', e => {
  const active = currentDialog();
  if (e.key === 'Tab') {
    const roots = active ? [active] : [];
    const items = roots.flatMap(focusableIn);
    if (!items.length) return;
    const first = items[0], last = items.at(-1), index = items.indexOf(document.activeElement);
    if (e.shiftKey && (index <= 0)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && (index < 0 || document.activeElement === last)) { e.preventDefault(); first.focus(); }
    return;
  }
  if (e.key === 'Escape') {
    if ($('.modal-bg.on')) closeModals();
    else if (S.playerOpen) resetPlayer();
    else if ($('#dsMenu').classList.contains('on') && S.stations.length) closeMenu();
  }
});
new MutationObserver(() => syncDialogAccessibility()).observe($('#app'), { childList: true, subtree: true });

/* ---------- Playlist de canciones por emisora (Parquet de OnlineRadioBox) ---------- */
const PL = {
  listed: { at: 0, promise: null, files: [] },
  globalProbe: { at: 0, promise: null, files: [] },
  stationProbe: new Map(),
  resolve: new Map(),
  cache: new Map(),
  orb: new Map(),
  orbPending: new Map(),
  view: { token: 0, station: null }
};
const PL_GLOBAL_NAMES = [
  'playlists_onlineradiobox.parquet', 'playlist_onlineradiobox.parquet',
  'onlineradiobox_playlists.parquet', 'onlineradiobox_playlist.parquet',
  'onlineradiobox.parquet', 'onlineradiobox_canciones.parquet',
  'onlineradiobox_songs.parquet', 'canciones_onlineradiobox.parquet',
  'historial_onlineradiobox.parquet', 'playlists.parquet', 'playlist.parquet',
  'canciones.parquet', 'historial_canciones.parquet', 'songs.parquet',
  'playlists_onlineradiobox_5dias.parquet', 'playlist_onlineradiobox_5dias.parquet',
  'onlineradiobox_playlists_5dias.parquet', 'onlineradiobox_playlist_5dias.parquet',
  'onlineradiobox_5dias.parquet', 'playlists_5dias.parquet', 'playlist_5dias.parquet',
  'canciones_5dias.parquet', 'playlists_ultimos_5_dias.parquet',
  'playlist_ultimos_5_dias.parquet', 'canciones_ultimos_5_dias.parquet',
  'playlists_radiobrowser.parquet', 'playlist_radiobrowser.parquet',
  'radios_playlist.parquet', 'radio_playlist.parquet'
];
const PL_WORDS = /playlist|playlists|cancion|canciones|song|songs|track|tracks|historial|onlineradiobox|orb|tema|temas/i;
const PL_META_SKIP = /artist|artista|interprete|song|cancion|titulo|title|track|album|hora|time|fecha|date|portada|cover|artwork|image|imagen|caratula/;
const PL_STATION_HINT = /(station|radio|emisora|alias|^cs$|uuid|onlineradiobox|playlist|^url$|link|enlace)/;
const PL_STATION_ALIASES = [
  'cs', 'alias', 'stationuuid', 'station uuid', 'station_uuid', 'station_id', 'station id', 'station',
  'station name', 'station_name', 'radio', 'radio_id', 'radio id', 'radio name', 'radio_name',
  'emisora', 'estacion', 'estación', 'station_id', 'estacion_id', 'estacion id', 'emisora_nombre', 'nombre emisora', 'nombre de la emisora',
  'nombre radio', 'nombre de la radio', 'name', 'nombre', 'url onlineradiobox', 'enlace principal',
  'onlineradiobox', 'url playlist onlineradiobox', 'url playlist', 'url de la playlist', 'playlist',
  'url', 'link', 'enlace', 'url stream', 'stream', 'url radio'
];

const PL_ORB_RESERVED = new Set([
  'search', 'genre', 'genres', 'music', 'favorites', 'favorite', 'playlist', 'playlists',
  'frequency', 'frequencies', 'android', 'ios', 'office', 'widgets', 'terms', 'privacy',
  'feedback', 'countries', 'country', 'languages', 'language', 'styles', 'style', 'news',
  'radio', 'stations', 'station', 'listen', 'login', 'register'
]);
function playlistAlias(st) {
  for (const raw of [st && st.o, st && st.l]) {
    try {
      const u = new URL(raw); if (!/onlineradiobox\./i.test(u.hostname)) continue;
      const cs = u.searchParams.get('cs'); if (cs) return cs;
      const seg = u.pathname.split('/').filter(Boolean);
      if (seg.length >= 2) return seg[0] + '.' + seg[1];
    } catch {}
  }
  return '';
}
function plOrbUrl(raw) {
  try {
    const u = new URL(String(raw || ''), 'https://onlineradiobox.com');
    if (!/^onlineradiobox\.com$/i.test(u.hostname.replace(/^www\./i, '')) || !/^https?:$/i.test(u.protocol)) return '';
    const seg = u.pathname.split('/').filter(Boolean);
    if (seg.length < 2) return '';
    u.protocol = 'https:';
    return u.href;
  } catch { return ''; }
}
function plOrbSiteUrl(st) {
  if (!st) return '';
  for (const raw of [st.o, st.l]) {
    if (!raw) continue;
    try {
      const u = new URL(raw);
      if (!/^onlineradiobox\.com$/i.test(u.hostname.replace(/^www\./i, ''))) continue;
      const seg = u.pathname.split('/').filter(Boolean);
      if (seg.length < 2 || !/^[a-z]{2}$/i.test(seg[0]) || PL_ORB_RESERVED.has(seg[1].toLowerCase())) continue;
      return `https://onlineradiobox.com/${seg[0].toLowerCase()}/${seg[1]}/`;
    } catch {}
  }
  return '';
}
function plOrbPlaylistUrl(site, alias) {
  if (!site) return '';
  try {
    const u = new URL(site);
    if (!/^onlineradiobox\.com$/i.test(u.hostname.replace(/^www\./i, ''))) return '';
    const base = `${u.origin}${u.pathname.replace(/\/+$/, '')}`;
    return alias ? `${base}/playlist/?cs=${encodeURIComponent(alias)}` : `${base}/playlist/`;
  } catch { return ''; }
}
function playlistOrbUrl(st) {
  if (!st) return '';
  const explicit = plOrbUrl(st.l);
  if (explicit) return explicit;
  const site = plOrbSiteUrl(st);
  if (!site) return '';
  return plOrbPlaylistUrl(site, playlistAlias(st));
}
function plHeader(value) { return norm(value).replace(/[._-]+/g, ' ').replace(/\s+/g, ' ').trim(); }
function plColumnMap(keys) {
  const by = new Map();
  for (const k of keys) {
    const a = plHeader(k), c = a.replace(/ /g, '');
    if (a && !by.has(a)) by.set(a, k);
    if (c && !by.has(c)) by.set(c, k);
  }
  const find = list => {
    for (const alias of list) {
      const a = plHeader(alias), c = a.replace(/ /g, '');
      if (by.has(a)) return by.get(a);
      if (by.has(c)) return by.get(c);
    }
    return null;
  };
  return {
    date: find(['fecha', 'date', 'dia', 'day', 'fecha emision', 'fecha de emision', 'fecha cancion', 'fecha de la cancion', 'fecha reproduccion', 'fecha de reproduccion', 'fecha captura', 'fecha de captura', 'played date', 'played_date']),
    time: find(['hora', 'time', 'hour', 'hora emision', 'hora de emision', 'hora cancion', 'hora de la cancion', 'hora reproduccion', 'hora de reproduccion', 'hora captura', 'played time', 'played_time']),
    datetime: find(['fecha hora', 'fecha y hora', 'fecha_hora', 'datetime', 'date time', 'date_time', 'timestamp', 'played_at', 'played at', 'fecha emision hora', 'fecha reproduccion hora', 'fecha de reproduccion hora']),
    artist: find(['artista', 'artist', 'interprete', 'intérprete', 'nombre artista', 'nombre del artista', 'artista nombre', 'artist name', 'artist_name', 'band', 'grupo', 'cantante', 'nombre interprete', 'nombre del interprete']),
    title: find(['titulo', 'título', 'titulo cancion', 'titulo de la cancion', 'titulo del tema', 'titulo tema', 'nombre cancion', 'nombre de la cancion', 'nombre del tema', 'song title', 'song_title', 'track title', 'track_title', 'track name', 'track_name', 'title', 'song name', 'song_name']),
    song: find(['cancion', 'canción', 'song', 'track', 'tema', 'pista', 'titulo', 'título', 'title', 'cancion titulo', 'cancion nombre']),
    album: find(['album', 'álbum', 'disco', 'lp', 'ep']),
    art: find(['portada', 'portada url', 'url portada', 'caratula', 'carátula', 'caratula url', 'cover', 'cover url', 'album cover', 'album art', 'artwork', 'artwork url', 'art', 'image', 'image url', 'imagen', 'imagen url', 'img', 'thumbnail', 'foto']),
    station: find(PL_STATION_ALIASES),
    extracted: find(['fecha extraccion', 'fecha de extraccion', 'fecha actualizacion', 'fecha de actualizacion', 'extracted at', 'extracted_at', 'fecha extraccion datos', 'fecha extraccion parquet'])
  };
}
function plMissingColumns(cols) {
  if (!cols) return ['canción', 'fecha/hora'];
  const missing = [];
  if (!cols.song && !cols.title) missing.push('canción');
  if (!cols.date && !cols.time && !cols.datetime) missing.push('fecha/hora');
  return missing;
}
function plText(value) {
  if (value === null || value === undefined) return '';
  let s = String(value).replace(/\u0000/g, '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  if (!s || /^(nan|none|null|undefined|n\/a)$/i.test(s)) return '';
  if (/&(?:#\d+|#x[\da-f]+|[a-z]+);/i.test(s)) { try { s = unent(s); } catch {} }
  return s.replace(/\u0000/g, '').replace(/\s+/g, ' ').trim();
}
function plParseDate(value) {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return isNaN(value.getTime()) ? null : new Date(value.getTime());
  if (typeof value === 'number' || typeof value === 'bigint') {
    let n = Number(value); if (!Number.isFinite(n) || n <= 0) return null;
    if (n > 1e17) n = Math.floor(n / 1e6);
    else if (n > 1e14) n = Math.floor(n / 1e3);
    else if (n > 1e11) { /* milisegundos */ }
    else if (n > 1e8) n *= 1000;
    else if (n > 1000 && n < 100000) { const d = new Date(Date.UTC(1970, 0, 1) + n * 86400000); return isNaN(d.getTime()) ? null : d; }
    else return null;
    const d = new Date(n); return isNaN(d.getTime()) ? null : d;
  }
  let s = String(value).trim(); if (!s || /^(nan|none|null|undefined|n\/a)$/i.test(s)) return null;
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (m) { let y = +m[3]; if (y < 100) y += 2000; return new Date(y, +m[2] - 1, +m[1], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)); }
  const d = new Date(s.replace(/\s+UTC$/i, 'Z')); return isNaN(d.getTime()) ? null : d;
}
function plParseTime(value) {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return isNaN(value.getTime()) ? null : { h: value.getHours(), m: value.getMinutes(), s: value.getSeconds() };
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 24) {
    const h = Math.floor(value), m = Math.round((value - h) * 60);
    return { h: h % 24, m: Math.min(59, m), s: 0 };
  }
  if (typeof value === 'number' && Number.isFinite(value) && value > 24 && value <= 86400) {
    const total = Math.floor(value);
    return { h: Math.floor(total / 3600) % 24, m: Math.floor((total % 3600) / 60), s: total % 60 };
  }
  const s = String(value).trim(); if (!s) return null;
  const m = s.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (m) return { h: +m[1] % 24, m: +m[2], s: +(m[3] || 0) };
  const d = new Date(s); return isNaN(d.getTime()) ? null : { h: d.getHours(), m: d.getMinutes(), s: d.getSeconds() };
}
function plValueHasClock(raw, dt) {
  if (raw instanceof Date) return dt.getHours() !== 0 || dt.getMinutes() !== 0 || dt.getSeconds() !== 0 || dt.getMilliseconds() !== 0;
  if (typeof raw === 'number' || typeof raw === 'bigint') {
    const n = Number(raw); if (!Number.isFinite(n)) return false;
    return !(n > 1000 && n < 100000);
  }
  return /\d{1,2}:\d{2}/.test(String(raw));
}
function plWhenFromRow(row, cols) {
  let raw = cols.datetime ? row[cols.datetime] : null;
  let date = plParseDate(raw);
  let hasClock = date ? plValueHasClock(raw, date) : false;
  if (!date && cols.date) {
    raw = row[cols.date]; date = plParseDate(raw);
    hasClock = date ? plValueHasClock(raw, date) : false;
  }
  const tp = cols.time ? plParseTime(row[cols.time]) : null;
  if (date && tp) {
    date = new Date(date.getFullYear(), date.getMonth(), date.getDate(), tp.h, tp.m, tp.s);
    hasClock = true;
  } else if (!date && tp) hasClock = true;
  const hour = date && hasClock ? date.getHours() : tp ? tp.h : null;
  const minute = date && hasClock ? date.getMinutes() : tp ? tp.m : null;
  const ms = date ? date.getTime() : null;
  const clock = hasClock && hour != null ? hour * 3600 + (minute || 0) * 60 + (tp ? (tp.s || 0) : (date ? date.getSeconds() : 0)) : null;
  return { date, hasClock, hour, minute, ms, clock };
}
function plFormatWhen(record) {
  const p2 = value => String(value).padStart(2, '0');
  if (record.date) {
    const day = `${p2(record.date.getDate())}/${p2(record.date.getMonth() + 1)}`;
    return record.hasClock && record.hour != null ? `${day} ${p2(record.hour)}:${p2(record.minute)}` : day;
  }
  return record.hasClock && record.hour != null ? `${p2(record.hour)}:${p2(record.minute)}` : '';
}
function plFormatFullDate(date) {
  if (!(date instanceof Date) || isNaN(date.getTime())) return '';
  const p2 = value => String(value).padStart(2, '0');
  return `${p2(date.getDate())}/${p2(date.getMonth() + 1)}/${date.getFullYear()} ${p2(date.getHours())}:${p2(date.getMinutes())}`;
}
function plStationIdentity(st, alias) {
  const values = new Set(), compacts = new Set();
  const add = value => {
    const v = norm(value); if (!v) return;
    values.add(v);
    const c = v.replace(/[^a-z0-9]+/g, ''); if (c.length >= 3) compacts.add(c);
  };
  const a = norm(alias), parts = a.split('.').filter(Boolean);
  const slug = parts.length > 1 ? parts[parts.length - 1] : '';
  add(st.id); add(st.uuid); add(st.n); add(st.o); add(st.l); add(st.s); add(alias); add(slug);
  if (st.o) { try { const u = new URL(st.o); for (const seg of u.pathname.split('/').filter(Boolean)) add(seg); add(u.hostname); } catch {} }
  return {
    values, compacts, alias: a, path: parts.length >= 2 ? parts.join('/') : '', slug,
    uuid: norm(st.uuid), name: norm(st.n),
    urls: [st.o, st.l, st.s].map(v => norm(v)).filter(Boolean)
  };
}
function plMatchCell(value, ident, allowName) {
  const v = norm(value); if (!v) return false;
  if (ident.alias && ident.alias.length >= 3 && v.includes(ident.alias)) return true;
  if (ident.path && v.includes(ident.path)) return true;
  if (ident.slug && ident.slug.length >= 4) {
    const sc = ident.slug.replace(/[^a-z0-9]+/g, '');
    if (sc.length >= 4 && v.replace(/[^a-z0-9]+/g, '') === sc) return true;
  }
  if (ident.uuid && v === ident.uuid) return true;
  if (ident.urls.some(u => u && (v === u || v.includes(u)))) return true;
  if (allowName) {
    if (v === ident.name) return true;
    if (ident.compacts.has(v.replace(/[^a-z0-9]+/g, ''))) return true;
  }
  return false;
}
function plRowMatchesStation(row, cols, ident, keys) {
  if (cols.station && row[cols.station] != null && plMatchCell(row[cols.station], ident, true)) return true;
  for (const k of keys) {
    if (k === cols.station) continue;
    const h = plHeader(k); if (PL_META_SKIP.test(h)) continue;
    if (PL_STATION_HINT.test(h) && row[k] != null && plMatchCell(row[k], ident, true)) return true;
  }
  for (const k of keys) {
    if (k === cols.station) continue;
    const h = plHeader(k); if (PL_META_SKIP.test(h)) continue;
    if (row[k] != null && plMatchCell(row[k], ident, false)) return true;
  }
  return false;
}
function plRecord(row, cols, st, order) {
  const when = plWhenFromRow(row, cols);
  const rawTitle = cols.title ? plText(row[cols.title]) : '';
  const rawSong = cols.song && cols.song !== cols.title ? plText(row[cols.song]) : '';
  let rawArtist = cols.artist ? plText(row[cols.artist]) : '';
  let artist = rawArtist, title = rawTitle, songText = '';
  if (title) {
    if (!artist) {
      const sp = splitSong(title); artist = sp.artist; title = sp.title; songText = sp.text;
    } else {
      const sp = splitSong(title, artist); title = sp.title || title;
      songText = `${artist} - ${title}`;
    }
  } else if (rawSong) {
    const sp = splitSong(rawSong, artist || undefined);
    artist = sp.artist || artist; title = sp.title; songText = sp.text;
  } else if (artist) {
    title = ''; songText = artist;
  } else {
    const combined = rawSong || rawTitle;
    if (!combined) return null;
    const sp = splitSong(combined); artist = sp.artist; title = sp.title; songText = sp.text;
  }
  if (!songText) songText = artist && title ? `${artist} - ${title}` : (title || artist);
  if (!songText) return null;
  let art = '';
  if (cols.art && row[cols.art] != null) {
    let raw = String(row[cols.art]).trim();
    if (raw && !/^(nan|null|none|undefined)$/i.test(raw)) {
      if (raw.startsWith('//')) raw = 'https:' + raw;
      else if (raw.startsWith('/')) raw = location.origin + raw;
      art = cleanUrl(raw) || '';
      if (art) art = httpsUp(art);
    }
  }
  const album = cols.album ? plText(row[cols.album]) : '';
  return {
    order, song: songText, artist, title, album, art,
    station: st.n, date: when.date, hasClock: when.hasClock,
    hour: when.hour, minute: when.minute, ms: when.ms, clock: when.clock
  };
}
function plSortRecords(records) {
  records.sort((a, b) => {
    if (a.ms != null && b.ms != null && a.ms !== b.ms) return b.ms - a.ms;
    if (a.ms != null && b.ms == null) return -1;
    if (a.ms == null && b.ms != null) return 1;
    if (a.clock != null && b.clock != null && a.clock !== b.clock) return b.clock - a.clock;
    return a.order - b.order;
  });
  return records;
}
function plRecordsForStation(st, data, file) {
  if (!data || !Array.isArray(data.rows) || !data.rows.length || !data.cols) return [];
  const ident = plStationIdentity(st, playlistAlias(st));
  const perStation = !!(file && file.perStation);
  const hasStationInfo = !!data.cols.station || data.keys.some(k => {
    const h = plHeader(k);
    return !PL_META_SKIP.test(h) && PL_STATION_HINT.test(h);
  });
  const filter = !perStation && hasStationInfo;
  const records = [];
  let order = 0;
  for (const row of data.rows) {
    if (filter && !plRowMatchesStation(row, data.cols, ident, data.keys)) continue;
    const record = plRecord(row, data.cols, st, order++);
    if (record) records.push(record);
  }
  return plSortRecords(records);
}
function plBaseName(value) {
  return String(value || '').split(/[?#]/)[0].split('/').pop() || '';
}
function plFileAllowed(name) {
  const base = plBaseName(name).toLowerCase();
  if (!/\.parquet$/i.test(base)) return false;
  if (/^radios[_-]?radiobrowser/i.test(base)) return false;
  if (/^podcasts?(?:[._-]|$)/i.test(base)) return false;
  if (/^radios?[_-]/.test(base) && !PL_WORDS.test(base)) return false;
  if (S.ds && String(S.ds.fname || '').toLowerCase() === base) return false;
  return true;
}
function plNameMatchesStation(name, st, alias) {
  const base = norm(plBaseName(name)).replace(/[^a-z0-9]+/g, '');
  if (!base) return false;
  const candidates = [alias, alias && alias.includes('.') ? alias.split('.').pop() : '', st && st.n].filter(Boolean);
  return candidates.some(value => { const c = norm(value).replace(/[^a-z0-9]+/g, ''); return c.length >= 3 && base.includes(c); });
}
function plOrbTokens(value) {
  return norm(value).split(/[^a-z0-9]+/).filter(t => t && t.length > 1);
}
function plOrbNameScore(st, text, slug, cc) {
  const sn = norm(st && st.n), stText = norm(text), slugN = norm(slug);
  if (!sn || (!stText && !slugN)) return 0;
  const sc = value => String(value || '').replace(/[^a-z0-9]+/g, '');
  const snc = sc(sn), tc = sc(stText), slc = sc(slugN);
  let score = 0;
  if (stText === sn) score = 120;
  else if (stText.startsWith(sn + ' ') || stText.startsWith(sn + '(') || stText.startsWith(sn + ' -')) score = 105;
  else if (stText.includes(sn)) score = 88;
  else if (sn.includes(stText) && stText.length >= 4) score = 70;
  else if (snc && (tc === snc || slc === snc)) score = 95;
  else if (snc && tc.includes(snc)) score = 80;
  else if (snc && snc.includes(tc) && tc.length >= 4) score = 62;
  else if (snc && snc.includes(slc) && slc.length >= 4) score = 58;
  else {
    const a = plOrbTokens(sn), b = new Set([...plOrbTokens(text), ...plOrbTokens(slug)]);
    if (!a.length) return 0;
    const hits = a.filter(token => b.has(token)).length, ratio = hits / a.length;
    if (ratio >= 0.75 && hits >= 2) score = 45 + Math.round(ratio * 20);
    else if (a.length === 1 && hits === 1 && a[0].length >= 4 && (tc.includes(a[0]) || slc.includes(a[0]))) score = 50;
    else return 0;
  }
  if (snc && slc === snc) score += 14;
  if (snc && tc.startsWith(snc)) score += 4;
  const knownCc = String(st.cc || '').toLowerCase();
  if (knownCc && cc === knownCc) score += 9;
  if (knownCc && cc !== knownCc) score -= 3;
  const city = norm(st.c || '');
  if (city && city.length >= 3 && stText.includes(city)) score += 6;
  return score;
}
function plOrbSearchHit(html, st) {
  const source = String(html || '');
  const re = /<a\b[^>]*?href\s*=\s*(["'])([^"']+)\1[^>]*>([\s\S]*?)<\/a>/gi;
  let best = null;
  for (const m of source.matchAll(re)) {
    let u; try { u = new URL(m[2], 'https://onlineradiobox.com'); } catch { continue; }
    if (!/^onlineradiobox\.com$/i.test(u.hostname.replace(/^www\./i, ''))) continue;
    const seg = u.pathname.split('/').filter(Boolean);
    if (seg.length !== 2) continue;
    const cc = seg[0].toLowerCase(), slug = seg[1];
    if (!/^[a-z]{2}$/.test(cc) || !/^[a-z0-9][a-z0-9_-]*$/i.test(slug) || PL_ORB_RESERVED.has(slug.toLowerCase())) continue;
    let text = plText(m[3]);
    if (!text) { const tm = m[0].match(/\btitle\s*=\s*(["'])([^"']+)\1/i); if (tm) text = plText(tm[2]); }
    if (!text) continue;
    const score = plOrbNameScore(st, text, slug, cc);
    if (score >= 40 && (!best || score > best.score)) {
      best = { score, site: `https://onlineradiobox.com/${cc}/${slug}/`, cc, slug, name: text };
    }
  }
  return best;
}
async function plOrbCheck(st) {
  if (!st) return { exists: null, site: '', playlist: '', failed: false };
  const knownSite = plOrbSiteUrl(st);
  if (knownSite) {
    const knownList = playlistOrbUrl(st) || plOrbPlaylistUrl(knownSite, playlistAlias(st));
    return { exists: true, site: knownSite, playlist: knownList, failed: false, source: 'data' };
  }
  const key = st.id || st.n;
  const cached = PL.orb.get(key);
  if (cached && Date.now() - cached.at < 300000) return cached.value;
  if (PL.orbPending.has(key)) return PL.orbPending.get(key);
  const promise = (async () => {
    const q = String(st.n || '').trim();
    if (!q) return { exists: null, site: '', playlist: '', failed: true };
    const searchUrl = 'https://onlineradiobox.com/search/?q=' + encodeURIComponent(q);
    try {
      const r = await pfetch(searchUrl, { headers: { Accept: 'text/html' } }, 7000, 'api');
      if (!r.ok) throw new Error('http ' + r.status);
      const html = await r.text();
      const hit = plOrbSearchHit(html, st);
      if (!hit) return { exists: false, site: '', playlist: '', failed: false };
      const alias = `${hit.cc}.${hit.slug}`;
      const playlist = plOrbPlaylistUrl(hit.site, alias);
      return { exists: true, site: hit.site, playlist, failed: false, source: 'onlineradiobox', name: hit.name };
    } catch (error) {
      return { exists: null, site: '', playlist: '', failed: true, error };
    }
  })();
  PL.orbPending.set(key, promise);
  let result;
  try { result = await promise; } finally { PL.orbPending.delete(key); }
  if (result && !result.failed) {
    PL.orb.set(key, { at: Date.now(), value: result });
    if (PL.orb.size > 100) { const first = PL.orb.keys().next().value; if (first !== key) PL.orb.delete(first); }
  }
  return result;
}
async function plProbe(url, ms = 2800) {
  try {
    const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), ms);
    try {
      const r = await fetch(url, { method: 'HEAD', cache: 'no-store', signal: ctrl.signal });
      if (!r.ok || /text\/html/i.test(r.headers.get('content-type') || '')) return false;
      return true;
    } finally { clearTimeout(timer); }
  } catch { return false; }
}
async function plListedFiles() {
  if (PL.listed.at && Date.now() - PL.listed.at < 60000) return PL.listed.files;
  if (PL.listed.promise) return PL.listed.promise;
  PL.listed.promise = (async () => {
    const found = new Map();
    const add = (name, url, base = 'data/') => {
      const raw = String(name || '').trim(); if (!raw) return;
      const baseName = plBaseName(raw); if (!plFileAllowed(baseName)) return;
      let key = url;
      if (!key) {
        if (/^https?:\/\//i.test(raw)) key = raw;
        else {
          const rel = raw.replace(/^\.?\//, '');
          key = /^data\//i.test(rel) ? rel.split('/').map((part, i) => i === 0 ? 'data' : encodeURIComponent(part)).join('/')
            : base + rel.split('/').map(encodeURIComponent).join('/');
        }
      }
      if (!found.has(key)) found.set(key, { url: key, name: baseName });
    };
    for (const d of bundledParquetDatasets()) if (PL_WORDS.test(d.fname)) add(d.fname, d.url);
    const bust = () => '?_=' + Date.now();
    const base = 'data/';
    const getJson = async url => { try { const r = await fetch(url, { cache: 'no-store' }); if (r.ok && !/text\/html/i.test(r.headers.get('content-type') || '')) return await r.json(); } catch {} return null; };
    const j = await getJson(base + 'index.json' + bust());
    const arr = Array.isArray(j) ? j : (j && (j.files || j.datasets || j.data || j.conjuntos || j.sets)) || [];
    if (Array.isArray(arr)) {
      for (const x of arr) {
        const nm = typeof x === 'string' ? x : (x && (x.name || x.file || x.filename || x.path || x.url)) || '';
        if (nm) add(nm, /^https?:\/\//i.test(nm) ? nm : '', base);
      }
    }
    try {
      const r = await fetch(base + bust(), { cache: 'no-store' });
      if (r.ok && /text\/html/i.test(r.headers.get('content-type') || '')) {
        const txt = await r.text();
        for (const m of txt.matchAll(/href=["']([^"'?#]+\.parquet)["']/gi)) add(m[1], '', base);
      }
    } catch {}
    if (/\.github\.io$/i.test(location.hostname)) {
      try { for (const x of await githubList()) add(x.name, '', base); } catch {}
    }
    const list = [...found.values()].filter(f => plFileAllowed(f.name));
    const focused = list.filter(f => PL_WORDS.test(f.name));
    const out = focused.length ? focused : list;
    PL.listed.files = out; PL.listed.at = Date.now();
    return out;
  })().finally(() => { PL.listed.promise = null; });
  return PL.listed.promise;
}
async function plProbeGlobal() {
  if (PL.globalProbe.at && Date.now() - PL.globalProbe.at < 60000) return PL.globalProbe.files;
  if (PL.globalProbe.promise) return PL.globalProbe.promise;
  PL.globalProbe.promise = (async () => {
    const checks = await Promise.all(PL_GLOBAL_NAMES.map(async name => (await plProbe('data/' + name)) ? { url: 'data/' + name, name } : null));
    const files = checks.filter(Boolean);
    PL.globalProbe.files = files; PL.globalProbe.at = Date.now();
    return files;
  })().finally(() => { PL.globalProbe.promise = null; });
  return PL.globalProbe.promise;
}
async function plProbeStation(st, alias) {
  if (!alias) return [];
  const key = alias;
  const hit = PL.stationProbe.get(key);
  if (hit && Date.now() - hit.at < 60000) return hit.files;
  if (hit && hit.promise) return hit.promise;
  const promise = (async () => {
    const variants = [...new Set([alias, alias.replace(/\./g, '_'), alias.replace(/\./g, '-'), alias.includes('.') ? alias.split('.').pop() : ''].filter(Boolean))];
    const names = [];
    for (const v of variants) {
      names.push(`playlist_${v}.parquet`, `playlists_${v}.parquet`, `${v}_playlist.parquet`, `${v}.parquet`);
    }
    const short = variants.slice(0, 2);
    for (const v of short) names.push(`playlists/${v}.parquet`, `playlist/${v}.parquet`, `onlineradiobox/${v}.parquet`, `onlineradiobox/playlist_${v}.parquet`);
    const unique = [...new Set(names)];
    const checks = await Promise.all(unique.map(async name => (await plProbe('data/' + name)) ? { url: 'data/' + name, name } : null));
    const files = checks.filter(Boolean);
    PL.stationProbe.set(key, { at: Date.now(), files, promise: null });
    if (PL.stationProbe.size > 80) { const first = PL.stationProbe.keys().next().value; if (first !== key) PL.stationProbe.delete(first); }
    return files;
  })();
  PL.stationProbe.set(key, { at: 0, files: [], promise });
  const files = await promise;
  return files;
}
function pickPlaylistColumns(keys) {
  if (!Array.isArray(keys) || !keys.length) return keys;
  const cols = plColumnMap(keys);
  if (plMissingColumns(cols).length) return false;
  const mapped = new Set(Object.values(cols).filter(Boolean));
  const selected = keys.filter(key => mapped.has(key) || !PL_META_SKIP.test(plHeader(key)));
  return selected.length ? selected : keys;
}
async function plLoadFile(file) {
  if (!file || !file.url) return null;
  if (PL.cache.has(file.url)) return PL.cache.get(file.url);
  const promise = (async () => {
    try {
      const result = await readParquetRowsResult(file.url, {
        pickColumns: pickPlaylistColumns,
        timeoutMs: 45000,
        requestInit: { cache: 'no-store' }
      });
      const rows = Array.isArray(result.rows) ? result.rows : [];
      const keys = rows.length ? Object.keys(rows[0] || {}) : (Array.isArray(result.schema) ? result.schema : []);
      const cols = plColumnMap(keys);
      const missingColumns = plMissingColumns(cols);
      if (missingColumns.length) return { rows: [], keys, cols, missingColumns, updated: null };
      if (!rows.length) return { rows: [], keys: [], cols: null, missingColumns: [], updated: null };
      let updated = null;
      if (cols.extracted) {
        for (const row of rows) {
          const raw = row[cols.extracted]; if (raw == null || String(raw).trim() === '') continue;
          updated = plParseDate(raw); if (updated) break;
        }
      }
      return { rows, keys, cols, missingColumns, updated };
    } catch (error) {
      console.warn('No se pudo leer la playlist Parquet:', file.url, error);
      return null;
    }
  })();
  PL.cache.set(file.url, promise);
  const data = await promise;
  if (!data) PL.cache.delete(file.url);
  else if (PL.cache.size > 2) {
    for (const key of [...PL.cache.keys()]) if (key !== file.url && PL.cache.size > 2) PL.cache.delete(key);
  }
  return data;
}
async function plFindPlaylist(st) {
  const alias = playlistAlias(st), key = alias || st.id, now = Date.now();
  const attempted = new Set();
  let lastInfo = null;
  const absorb = result => {
    if (!result) return false;
    if (result.records && result.records.length) return true;
    if (!lastInfo) { lastInfo = result; return false; }
    lastInfo.missing = lastInfo.missing && result.missing;
    lastInfo.hadSource = lastInfo.hadSource || result.hadSource;
    lastInfo.hadValidSource = lastInfo.hadValidSource || result.hadValidSource;
    lastInfo.readFailed = lastInfo.readFailed || result.readFailed;
    if (!lastInfo.missingColumns && result.missingColumns) lastInfo.missingColumns = result.missingColumns;
    return false;
  };
  const attempt = async files => {
    const records = [];
    let fileHit = null, updated = null, missingColumns = null;
    let hadSource = false, hadValidSource = false, readFailed = false;
    for (const file of files) {
      if (!file || !file.url || attempted.has(file.url) || !plFileAllowed(file.name || file.url)) continue;
      attempted.add(file.url);
      const data = await plLoadFile(file);
      if (!data) { readFailed = true; continue; }
      hadSource = true;
      if (data.missingColumns && data.missingColumns.length) {
        if (!missingColumns) missingColumns = data.missingColumns;
        continue;
      }
      if (!data.rows || !data.rows.length) continue;
      hadValidSource = true;
      const found = plRecordsForStation(st, data, file);
      if (!found.length) continue;
      records.push(...found);
      if (!fileHit) fileHit = file;
      if (data.updated && (!updated || data.updated.getTime() > updated.getTime())) updated = data.updated;
    }
    if (records.length) return { records: plSortRecords(records), file: fileHit, updated, missingColumns };
    return {
      records: [], missing: attempted.size === 0, hadSource, hadValidSource,
      missingColumns, readFailed
    };
  };
  let cached = PL.resolve.get(key);
  if (cached && now - cached.at < 60000 && cached.files?.length) {
    const hit = await attempt(cached.files);
    if (absorb(hit)) return hit;
  }
  const listed = await plListedFiles();
  let candidates = listed.filter(f => plFileAllowed(f.name || f.url)).map(f => ({ ...f, perStation: plNameMatchesStation(f.name || f.url, st, alias) }));
  if (candidates.length) {
    let hit = await attempt(candidates);
    if (absorb(hit)) {
      PL.resolve.set(key, { at: now, files: cached?.files?.length ? cached.files : candidates });
      return hit;
    }
  }
  const [global, local] = await Promise.all([plProbeGlobal(), plProbeStation(st, alias)]);
  const probed = [];
  const seen = new Set();
  for (const f of [...local, ...global]) {
    if (!f || seen.has(f.url) || !plFileAllowed(f.name)) continue;
    seen.add(f.url);
    probed.push({ ...f, perStation: plNameMatchesStation(f.name, st, alias) });
  }
  if (probed.length) {
    const hit = await attempt(probed);
    if (absorb(hit)) {
      const allFiles = [...new Map([...candidates, ...probed].map(f => [f.url, f])).values()];
      PL.resolve.set(key, { at: now, files: allFiles });
      if (PL.resolve.size > 120) { const first = PL.resolve.keys().next().value; if (first !== key) PL.resolve.delete(first); }
      return hit;
    }
  }
  const allFiles = [...new Map([...candidates, ...probed].map(f => [f.url, f])).values()];
  PL.resolve.set(key, { at: now, files: allFiles });
  if (PL.resolve.size > 120) { const first = PL.resolve.keys().next().value; if (first !== key) PL.resolve.delete(first); }
  if (lastInfo) {
    lastInfo.missing = attempted.size === 0;
    lastInfo.hadSource = lastInfo.hadSource || attempted.size > 0;
    return lastInfo;
  }
  return { records: [], missing: attempted.size === 0, hadSource: attempted.size > 0, hadValidSource: false, missingColumns: null, readFailed: false };
}
function plBindClose() {
  const close = $('#mPlaylistBody [data-close]');
  if (close) close.onclick = closeModals;
}
function plShellHtml(st, orbUrl, meta, content) {
  return `<div class="flex items-start gap-2">
    <div class="min-w-0 flex-1">
      <h3 class="font-bold text-lg" id="playlistTitle">🎵 Playlist</h3>
      <p class="text-sm text-slate-400 truncate">${esc(st.n)}</p>
    </div>
    <button type="button" class="btn" data-close title="Cerrar" aria-label="Cerrar">✕</button>
  </div>
  <div class="playlistMeta">
    <span class="playlistCount">${meta}</span>
    ${orbUrl ? `<a class="btn playlistOrb" href="${esc(orbUrl)}" target="_blank" rel="noopener noreferrer" title="Abrir playlist en OnlineRadioBox" aria-label="Abrir playlist de ${esc(st.n)} en OnlineRadioBox">📻 Abrir playlist en OnlineRadioBox</a>` : '<span class="btn playlistOrb" aria-disabled="true" style="opacity:.55;cursor:default">📻 Sin enlace de OnlineRadioBox</span>'}
  </div>
  ${content}`;
}
function plOrbLinksHtml(st, orbInfo) {
  if (!orbInfo) return '';
  if (orbInfo.site) {
    const site = plOrbUrl(orbInfo.site) ? orbInfo.site : '';
    return `<div class="playlistOrbStatus">✅ ${esc('La emisora existe en OnlineRadioBox.')}</div>
      <div class="playlistOrbLinks">
        ${site ? `<a class="row playlistLink" href="${esc(site)}" target="_blank" rel="noopener noreferrer" title="Abrir OnlineRadioBox" aria-label="Abrir ${esc(st.n)} en OnlineRadioBox">📻 OnlineRadioBox</a>` : ''}
      </div>`;
  }
  if (orbInfo.exists === false) return `<div class="playlistOrbStatus">${esc('La emisora no se encontró en OnlineRadioBox.')}</div>`;
  if (orbInfo.failed) return `<div class="playlistOrbStatus">${esc('No se pudo comprobar en OnlineRadioBox.')}</div>`;
  return '';
}
function plRowHtml(record) {
  const when = plFormatWhen(record), title = record.song;
  return `<div class="hrow playlistRow" role="row">
    ${hartHtml({ song: title, art: record.art })}
    <div class="hmeta" role="cell">
      <div class="ht">${esc(when)}</div>
      <div class="hs"><b title="${esc(title)}">${esc(title)}</b><span>${esc(record.station || '')}</span></div>
    </div>
    <div class="hactions" role="cell">
      <button type="button" ${lyrAttrs(record)} title="Letra" aria-label="Buscar la letra de ${esc(title)}">🎤</button>
      <a href="https://open.spotify.com/search/${encodeURIComponent(title)}" target="_blank" rel="noopener noreferrer" title="Spotify" aria-label="Buscar ${esc(title)} en Spotify">${SPOTIFY_ICON}</a>
      <a href="https://music.youtube.com/search?q=${encodeURIComponent(title)}" target="_blank" rel="noopener noreferrer" title="YouTube Music" aria-label="Buscar ${esc(title)} en YouTube Music">${YOUTUBE_ICON}</a>
    </div>
  </div>`;
}
async function openPlaylist(idOrStation) {
  const st = typeof idOrStation === 'object' && idOrStation ? idOrStation : stationById(idOrStation); if (!st) return;
  registerLibraryStation(st);
  const id = st.id;
  const token = ++PL.view.token; PL.view.station = id;
  const body = $('#mPlaylistBody'); if (!body) return;
  const orbUrl = playlistOrbUrl(st);
  body.innerHTML = plShellHtml(st, orbUrl, 'Consultando archivo Parquet…', '<div class="playlistEmpty"><div class="text-3xl">⏳</div><div class="font-bold mt-2">Cargando playlist…</div></div>');
  plBindClose();
  openModal('mPlaylist');
  const checkedAt = new Date();
  let result;
  try { result = await plFindPlaylist(st); }
  catch (error) { console.warn('Playlist:', error); result = { records: [], missing: false, error }; }
  if (token !== PL.view.token) return;
  if (result.records && result.records.length) {
    const count = `${fmtN(result.records.length)} canciones · últimos 5 días`;
    const updated = result.updated ? ` · Actualizado: ${esc(plFormatFullDate(result.updated))}` : '';
    body.innerHTML = plShellHtml(st, orbUrl, `${esc(count)}${updated}`, `<div class="playlistList" role="table" aria-label="Playlist de ${esc(st.n)}">${result.records.map(plRowHtml).join('')}</div>`);
  } else {
    let reason;
    if (result.error) reason = 'No se pudo leer el archivo de playlist.';
    else if (result.missingColumns && result.missingColumns.length && !result.hadValidSource) reason = 'Faltan columnas requeridas en el archivo de playlist.';
    else if (result.missing) reason = 'No se encontró el archivo de playlist.';
    else if (result.readFailed && !result.hadValidSource) reason = 'No se pudo leer el archivo de playlist.';
    else reason = 'La playlist no contiene canciones para esta emisora.';
    const stationDate = plParseDate(st.fecha);
    const stationWhen = stationDate ? ` · Última extracción: ${esc(plFormatFullDate(stationDate))}` : '';
    body.innerHTML = plShellHtml(st, orbUrl, 'Sin playlist', `<div class="playlistEmpty">
      <div class="text-3xl">🎵</div>
      <div class="font-bold mt-2">No hay playlist disponible</div>
      <div class="text-sm text-slate-400 mt-1">${esc(reason)}</div>
      <div class="text-xs text-slate-500 mt-2">Comprobado: ${esc(plFormatFullDate(checkedAt))}${stationWhen}</div>
      <div class="text-xs text-slate-500 mt-2" id="playlistOrbCheck">${esc('Comprobando OnlineRadioBox…')}</div>
    </div>`);
    plBindClose();
    let orbInfo;
    try { orbInfo = await plOrbCheck(st); }
    catch (error) { console.warn('OnlineRadioBox:', error); orbInfo = { exists: null, site: '', playlist: '', failed: true }; }
    if (token !== PL.view.token) return;
    const check = $('#mPlaylistBody #playlistOrbCheck');
    if (check) check.remove();
    const finalPlaylistUrl = (orbInfo && orbInfo.playlist) || orbUrl;
    const extra = plOrbLinksHtml(st, orbInfo);
    const empty = body.querySelector('.playlistEmpty');
    if (empty) {
      if (extra) empty.insertAdjacentHTML('beforeend', extra);
      const topShell = body.querySelector('.playlistMeta');
      if (finalPlaylistUrl && finalPlaylistUrl !== orbUrl && topShell) {
        const oldBtn = topShell.querySelector('.playlistOrb');
        if (oldBtn) oldBtn.outerHTML = `<a class="btn playlistOrb" href="${esc(finalPlaylistUrl)}" target="_blank" rel="noopener noreferrer" title="Abrir playlist en OnlineRadioBox" aria-label="Abrir playlist de ${esc(st.n)} en OnlineRadioBox">📻 Abrir playlist en OnlineRadioBox</a>`;
      }
    } else {
      body.innerHTML = plShellHtml(st, finalPlaylistUrl, 'Sin playlist', `<div class="playlistEmpty">
        <div class="text-3xl">🎵</div>
        <div class="font-bold mt-2">No hay playlist disponible</div>
        <div class="text-sm text-slate-400 mt-1">${esc(reason)}</div>
        <div class="text-xs text-slate-500 mt-2">Comprobado: ${esc(plFormatFullDate(checkedAt))}${stationWhen}</div>
        ${extra}
      </div>`);
    }
  }
  plBindClose();
  if ($('#mPlaylist')?.classList.contains('on')) $('#mPlaylistBody [data-close]')?.focus({ preventScroll: true });
}

function openInfo(idOrStation) {
  const st = typeof idOrStation === 'object' && idOrStation ? idOrStation : stationById(idOrStation); if (!st) return;
  registerLibraryStation(st);
  const q = encodeURIComponent(st.n + (st.c ? ' ' + st.c : ''));
  const links = [
    st.w && ['🌐 Sitio web', st.w],
    ['🟢 Buscar playlist en Spotify', `https://open.spotify.com/search/${encodeURIComponent(st.n + ' playlist')}`],
    ['🟣 Buscar en Deezer', `https://www.deezer.com/search/${q}`]
  ].filter(Boolean);
  $('#mInfoBody').innerHTML = `
    <div class="flex items-center gap-2"><h3 class="font-bold text-lg flex-1 pr-2">${esc(st.n)}</h3><button class="btn" data-close aria-label="Cerrar">✕</button></div>
    <p class="text-sm text-slate-400 mt-1">${esc([st.c, countryDisplayName(st.cc || st.p)].filter(Boolean).join(' · ') || '—')}${st.custom ? ' · añadida por ti' : ''}</p>
    ${st.s ? `<p class="text-xs text-slate-500 mt-2 break-all">${esc(st.s)}</p>` : '<p class="text-xs text-amber-300 mt-2">Sin stream directo en los datos.</p>'}
    ${st.custom ? '<button class="row" id="iLoc">📍 Detectar ciudad y país de nuevo</button>' : ''}
    <button class="row infoSchedule" id="iSchedule">⏰ Programar Radio</button>
    <button class="row" id="iPlaylist">🎵 Playlist</button>
    ${st.s ? '<button class="row" id="iPlay">▶ Escuchar</button><button class="row" id="iShare">📤 Compartir</button>' : ''}
    <button class="row" id="iM3u">⬇ Exportar esta emisora a M3U</button>
    ${links.map(([t, u]) => `<a class="row" href="${esc(u)}" target="_blank" rel="noopener noreferrer">${t}</a>`).join('')}
    ${st.custom ? '<button class="row" id="iDel" style="color:var(--err)">🗑️ Eliminar mi emisora</button>' : ''}`;
  $('#mInfoBody [data-close]').onclick = closeModals;
  const sc = $('#iSchedule'); if (sc) sc.onclick = () => { closeModals(); EXPERIENCE.openSchedule(st.id); };
  const pl = $('#iPlaylist'); if (pl) pl.onclick = () => { closeModals(); openPlaylist(st.id); };
  const p = $('#iPlay'); if (p) p.onclick = () => { closeModals(); play(st); };
  const sh = $('#iShare'); if (sh) sh.onclick = () => shareName(st.n);
  $('#iM3u').onclick = () => exportStationM3u(st);
  const lc = $('#iLoc'); if (lc) lc.onclick = () => { closeModals(); toast('📍 Detectando ubicación…'); autoLocate(st.id); };
  const dl = $('#iDel'); if (dl) dl.onclick = () => { removeCustomStations([st.id]); closeModals(); toast('🗑️ Emisora eliminada'); };
  openModal('mInfo');
}

function removeCustomStations(ids) {
  const set = new Set(ids), n = S.custom.filter(c => set.has(c.id)).length;
  if (!n) return 0;
  const playingDeleted = S.current && set.has(S.current.id);
  S.custom = S.custom.filter(c => !set.has(c.id));
  LS.set('custom', S.custom);
  for (const id of set) S.favs.delete(id);
  saveFavs();
  S.recents = S.recents.filter(id => !set.has(id));
  IDB.set(rKey(), S.recents);
  if (playingDeleted) resetPlayer();
  rebuild();
  return n;
}

const CUSTOM_SEL = new Set();
function updateCustomActions() {
  const total = S.custom.length, selected = CUSTOM_SEL.size;
  const all = $('#customSelectAll'), delSel = $('#customDelSel'), delAll = $('#customDelAll');
  if (all) { all.disabled = !total; all.textContent = total && selected === total ? 'Quitar selección' : 'Seleccionar todas'; }
  if (delSel) { delSel.disabled = !selected; delSel.textContent = selected ? `🗑️ Eliminar seleccionadas (${fmtN(selected)})` : '🗑️ Eliminar seleccionadas'; }
  if (delAll) delAll.disabled = !total;
}
function renderCustomList() {
  const box = $('#customList'); if (!box) return;
  const ids = new Set(S.custom.map(c => c.id));
  for (const id of [...CUSTOM_SEL]) if (!ids.has(id)) CUSTOM_SEL.delete(id);
  box.innerHTML = S.custom.length ? S.custom.map(c => {
    const sub = [c.c, countryDisplayName(c.cc || c.p)].filter(Boolean).join(' · ') || 'Emisora añadida';
    return `<div class="customRow" data-custom-row="${esc(c.id)}">
      <input type="checkbox" data-custom-check="${esc(c.id)}"${CUSTOM_SEL.has(c.id) ? ' checked' : ''} aria-label="Seleccionar ${esc(c.n)}">
      <button type="button" class="customMain" data-custom-play="${esc(c.id)}" title="Escuchar ${esc(c.n)}"><strong>${esc(c.n)}</strong><small>${esc(sub)}</small></button>
      <button type="button" class="customDel" data-custom-del="${esc(c.id)}" title="Eliminar emisora" aria-label="Eliminar ${esc(c.n)}">🗑️</button>
    </div>`;
  }).join('') : '<p class="customEmpty">Todavía no has añadido emisoras. Usa «Añadir Emisoras» para añadir una.</p>';
  updateCustomActions();
}
function openCustom() {
  closeModals();
  CUSTOM_SEL.clear();
  renderCustomList();
  openModal('mCustom');
}
$('#customList')?.addEventListener('change', e => {
  const cb = e.target.closest('[data-custom-check]'); if (!cb) return;
  if (cb.checked) CUSTOM_SEL.add(cb.dataset.customCheck); else CUSTOM_SEL.delete(cb.dataset.customCheck);
  updateCustomActions();
});
$('#customList')?.addEventListener('click', e => {
  const del = e.target.closest('[data-custom-del]');
  if (del) { removeCustomStations([del.dataset.customDel]); toast('🗑️ Emisora eliminada'); return; }
  const playBtn = e.target.closest('[data-custom-play]'); if (!playBtn) return;
  const st = S.byId.get(playBtn.dataset.customPlay);
  if (!st) return toast('Abre un conjunto de radios para escuchar esta emisora');
  closeModals(); play(st);
});
$('#customSelectAll').onclick = () => {
  if (S.custom.length && CUSTOM_SEL.size === S.custom.length) CUSTOM_SEL.clear(); else S.custom.forEach(c => CUSTOM_SEL.add(c.id));
  renderCustomList();
};
$('#customDelSel').onclick = () => {
  const ids = [...CUSTOM_SEL]; if (!ids.length) return;
  if (!confirm(`¿Eliminar ${ids.length} emisora${ids.length === 1 ? '' : 's'} añadida${ids.length === 1 ? '' : 's'}?`)) return;
  const n = removeCustomStations(ids); CUSTOM_SEL.clear(); renderCustomList(); if (n) toast(`🗑️ ${n} emisora${n === 1 ? '' : 's'} eliminada${n === 1 ? '' : 's'}`);
};
$('#customDelAll').onclick = () => {
  if (!S.custom.length || !confirm('¿Eliminar todas tus emisoras añadidas?')) return;
  const n = removeCustomStations(S.custom.map(c => c.id)); CUSTOM_SEL.clear(); renderCustomList(); if (n) toast(`🗑️ ${n} emisora${n === 1 ? '' : 's'} eliminada${n === 1 ? '' : 's'}`);
};

/* ---------- Eventos de la rejilla y filtros ---------- */
$('#grid').addEventListener('click', e => {
  const card = e.target.closest('.card'); if (!card) return;
  const id = card.dataset.id, act = e.target.closest('[data-act]')?.dataset.act;
  if (act === 'fav') return toggleFav(id);
  if (act === 'info') return openInfo(id);
  if (act === 'del') {
    if (S.tab === 'recientes') { removeRecentStation(id); applyFilters(); return toast('Eliminada de Emisoras recientes'); }
    removeCustomStations([id]); return toast('🗑️ Emisora eliminada');
  }
  const st = S.byId.get(id); if (!st) return;
  if (S.current && S.current.id === st.id && st.s) { S.playerOpen = true; syncPlayer(); togglePlay(); }
  else play(st);
});
$('#popularNow').addEventListener('click', e => {
  if (e.target.closest('#popularSeeAll')) { RADIO_SEE_ALL.open(); return; }
  const card = e.target.closest('.card'); if (!card) return;
  const id = card.dataset.id, act = e.target.closest('[data-act]')?.dataset.act;
  if (act === 'fav') return toggleFav(id);
  if (act === 'info') return openInfo(id);
  if (act === 'del') { removeCustomStations([id]); return toast('🗑️ Emisora eliminada'); }
  const st = S.byId.get(id); if (!st) return;
  if (S.current && S.current.id === st.id && st.s) { S.playerOpen = true; syncPlayer(); togglePlay(); }
  else play(st);
});
$('#popularPrev').addEventListener('click', () => popularEmbla?.scrollPrev());
$('#popularNext').addEventListener('click', () => popularEmbla?.scrollNext());
const closeSide = () => { if (matchMedia('(max-width:1023px)').matches) document.body.classList.remove('side-on'); };
function openXfer() { $('#xOut').innerHTML = ''; openModal('mXfer'); }
$('#side').addEventListener('click', async e => {
  const toggle = e.target.closest('[data-explore-toggle]');
  if (toggle) {
    const expanded = toggle.getAttribute('aria-expanded') !== 'false';
    toggle.setAttribute('aria-expanded', String(!expanded));
    const children = $('#sideExplore'); if (children) children.hidden = expanded;
    return;
  }
  const libraryBtn = e.target.closest('[data-library]');
  if (libraryBtn) {
    closeSide();
    closeModals();
    LIST_SCREEN.close();
    COUNTRY_SCREEN.close();
    GENRE_SCREEN.close();
    RADIO_SEE_ALL.close();
    MUSIC_RANK.close();
    EXPERIENCE.closeDiscovery?.();
    if (libraryBtn.dataset.library === 'recordings') {
      if (LIBRARY.isOpen()) LIBRARY.close();
      EXPERIENCE.openRecordings();
    } else {
      LIBRARY.open(libraryBtn.dataset.library);
    }
    setSideActive(libraryBtn);
    return;
  }
  const b = e.target.closest('[data-nav], [data-explore-nav]'); if (!b) return;
  const k = b.dataset.exploreNav ? 'explore:' + b.dataset.exploreNav : b.dataset.nav;
  if (LIBRARY.isOpen()) LIBRARY.close();
  closeSide();
  if (k !== 'explore:lists') LIST_SCREEN.close();
  COUNTRY_SCREEN.close();
  RADIO_SEE_ALL.close();
  MUSIC_RANK.close();
  if (k !== 'explore:genres' && k !== 'explore:countries') GENRE_SCREEN.close();
  if (k !== 'explore:genres' && k !== 'explore:countries') EXPERIENCE.closeDiscovery?.();
  if (k === 'top') {
    ensureRadioView(); resetRadioBrowse('top'); setSideActive(b); return;
  }
  if (k === 'map') {
    ensureRadioView(); S.tab = 'map'; S.cat = ''; S.country = ''; applyFilters(); scrollTo({ top: 0 }); setSideActive(b); return;
  }
  if (k === 'explore:countries') {
    closeModals();
    if (PODCASTS.abierto) PODCASTS.close();
    GENRE_SCREEN.open('radio', 'countries');
    setSideActive(b); return;
  }
  if (k === 'explore:genres') {
    closeModals();
    EXPERIENCE.closeDiscovery?.();
    if (PODCASTS.abierto) PODCASTS.close();
    GENRE_SCREEN.open('radio');
    setSideActive(b); return;
  }
  if (k === 'explore:lists') {
    closeModals();
    EXPERIENCE.closeDiscovery?.();
    if (PODCASTS.abierto) PODCASTS.close();
    LIST_SCREEN.open();
    setSideActive(b); return;
  }
  if (k === 'explore:podcasts') {
    GENRE_SCREEN.close();
    if (!PODCASTS.abierto) await PODCASTS.open();
    if (PODCASTS.abierto && b.isConnected) setSideActive(b);
  }
});
function openRadioCountry(code) {
  if (!code) return;
  LIST_SCREEN.close();
  COUNTRY_SCREEN.open(code);
}
$('#hsub').addEventListener('click', e => {
  const b = e.target.closest('[data-hs]'); if (!b) return;
  S.tab = b.dataset.hs; S.cat = ''; applyFilters(); scrollTo({ top: 0 });
});
$('#burger').onclick = () => document.body.classList.toggle('side-on');
$('#sideBg').onclick = closeSide;
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSide(); });
$('#q')?.addEventListener('keydown', event => {
  if (event.key !== 'Enter') return;
  event.preventDefault();
  openGlobalResults(event.target.value);
});
$('#fPais').onchange = e => { S.pais = e.target.value; if (S.tab === 'top') S.country = ''; applyFilters(); };
$('#fToggles').addEventListener('change', e => { const k = e.target.dataset.k; if (!k) return; S.req = S.req.filter(x => x !== k); if (e.target.checked) S.req.push(k); applyFilters(); });

/* ---------- Añadir emisora ---------- */
function openAdd() { closeModals(); ['aName', 'aStream', 'aAlt', 'aWeb'].forEach(i => $('#' + i).value = ''); $('#aGenre').value = 'musica'; const dup = $('#aAllowDup'); if (dup) dup.checked = false; openModal('mAdd'); }
$('#oAdd').onclick = openAdd;
$('#aSave').onclick = () => {
  const n = $('#aName').value.trim(), s = fixUrl($('#aStream').value);
  if (!n || !s) { toast('Pon un nombre y una URL de stream válida (http/https)'); return; }
  const id = 'c' + hash(n + s + Date.now()).toString(36);
  S.custom.push({ id, n, s, a: $('#aAlt').value.split(/\s+/).map(fixUrl).filter(u => u && u !== s), c: '', p: '', w: fixUrl($('#aWeb').value), o: '', l: '', g: $('#aGenre').value });
  LS.set('custom', S.custom); closeModals(); rebuild(); toast('✅ Emisora añadida · detectando ciudad y país…', 4000);
  autoLocate(id);
};

/* ---------- Opciones, copia de seguridad, carga de archivos ---------- */
$('#btnOpts').onclick = () => openGear('app');
$('#btnRandom')?.addEventListener('click', () => toggleRadioMode('random'));
$('#btnZapping')?.addEventListener('click', () => toggleRadioMode('zap'));
updateRadioModeButtons();
$('#oLoad').onclick = () => openOfflineMenu();
$('#oExp').onclick = () => openExport();
$('#oExport').onclick = () => saveBackup();
$('#oImport').onclick = () => $('#fileBackup').click();
/* Importa: JSON de «Exportar» (emisoras), copia de seguridad completa o cualquier JSON de emisoras */
async function importAny(f) {
  let d = null; const txt = await f.text();
  try { d = JSON.parse(txt); } catch {}
  if (d && !Array.isArray(d) && typeof d === 'object') {
    if (d.ambito === 'favoritas' && Array.isArray(d.ids) && d.conjunto && allSets().some(x => x.id === d.conjunto)) { closeModals(); return await mergeState(cleanState({ favsSets: { [d.conjunto]: d.ids.map(String) } }), false); }
    if (d.tipo === 'conjunto' || d.emisoras || d.stations || d.radios) { closeModals(); return addLocalFiles([f]); }
    if (d.favs || d.custom || d.liked || d.eq || d.hist || d.podcasts) { try { return await mergeState(cleanState(d), true); } catch {} }
  }
  if (Array.isArray(d) || d === null) { closeModals(); return addLocalFiles([f]); }
  toast('❌ Archivo de copia no válido');
}
$('#fileBackup').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try { await importAny(f); } catch (err) { console.error(err); toast('❌ Archivo de copia no válido'); }
};
$('#oDsCacheClr').onclick = () => askDataClear({
  title: 'Vaciar caché e historiales',
  text: 'Se borrarán los catálogos descargados (incluido el de Podcasts), los episodios descargados de Podcasts, el historial de canciones, las emisoras recientes y las grabaciones. Antes podrás elegir qué grabaciones quieres descargar. ¿Quieres descargar además una copia de los dos historiales?',
  filename: 'mi-radio-historiales-y-cache',
  data: () => ({ canciones: S.hist, emisorasRecientes: S.recents.map(id => ({ id, emisora: S.byId.get(id) || null })) }),
  clear: async () => {
    await stopRecordingAndWait();
    try {
      const records = (await listRecordings()).filter(isPlayableRecording);
      if (records.length) {
        const choice = await EXPERIENCE.chooseRecordingsToDelete(records, {
          title: 'Vaciar caché · grabaciones',
          hint: 'Selecciona las grabaciones que quieres descargar a tu dispositivo antes de borrarlas. Las no seleccionadas se eliminarán sin descargar.',
          confirmLabel: 'Descargar seleccionadas y borrar todas',
          deleteLabel: 'Borrar todas sin descargar',
        });
        if (!choice?.confirmed) return false;
        await deleteAllRecordings();
        window.dispatchEvent(new CustomEvent('radio:recordings-changed'));
      }
    } catch {}
    S.hist = []; S.recents = [];
    LOGO.cache = {}; LOGO.ok.clear(); LYR.mem.clear(); LYR.disk = null;
    await Promise.all([IDB.del(hKey()), IDB.del(rKey()), IDB.clearDsCache(), IDB.del('logos'), IDB.del('lyrics'), IDB.del('rb:tags:v1'), clearImageCache()]);
    await PODCASTS.onCacheCleared();
    applyFilters(); renderNp(); syncPlayer(); renderNp();
  },
  done: 'Caché e historiales vaciados',
});
$('#oClear').onclick = async () => { const ids = ((await IDB.get('userSets')) || []).map(u => u.id); closeModals(); if (!ids.length) { toast('No hay conjuntos guardados'); return; } await removeImportedSets(ids); toast('Conjuntos guardados olvidados'); };

['dragenter', 'dragover'].forEach(ev => window.addEventListener(ev, e => { e.preventDefault(); $('#empty').classList.add('over'); }));
['dragleave', 'drop'].forEach(ev => window.addEventListener(ev, e => { e.preventDefault(); $('#empty').classList.remove('over'); }));
window.addEventListener('drop', async e => {
  const fs = [...(e.dataTransfer?.files || [])].filter(x => isPlaylistFile(x.name));
  if (fs.length) addLocalFiles(fs); else if (e.dataTransfer?.files.length) toast('Suelta una lista de radio compatible');
});

/* ---------- Títulos de las canciones en directo ---------- */
const META = { ctrl: null, on: LS.get('detect', true), note: '', key: '', timer: null, poll: null, adapter: null,
  rank: 0, rankAt: 0, svcT: null, progT: null, icyT: null, lastProg: '', srcLabel: '' };
/* CORS: por defecto se pide siempre directo (y por https en páginas https) y no se envía nada a servicios intermedios; solo si configuras
   un proxy en Opciones se usa como alternativa. Si un host falla por CORS/red se recuerda unos minutos para no repetir peticiones inútiles. */
const CORS_BAD = new Map();
const hostOf = u => { try { return new URL(u).host; } catch { return ''; } };
const corsBlocked = (u, k = 'api') => { const t = CORS_BAD.get(k + '|' + hostOf(u)); return !!t && Date.now() - t < 600000; };
const corsMark = (u, k = 'api') => CORS_BAD.set(k + '|' + hostOf(u), Date.now());
function httpsUp(u) { return location.protocol === 'https:' ? String(u).replace(/^http:/i, 'https:') : u; }
window.addEventListener('online', () => CORS_BAD.clear());

/* ---------- Proxy CORS local opcional (server.py) ----------
   Ajustes en Opciones: 'proxyUrl' (plantilla) y 'proxyMode': 'fallback' (solo si falla lo directo), 'always' (listas, APIs y metadatos)
   o 'all' (también el audio). Sin proxy configurado todo funciona como antes: peticiones directas, sin intermediarios. */
const PXV = { url: '', mode: 'fallback' };
const proxyValid = p => /^https:\/\/[^\s{}]+(\{url\}[^\s{}]*)?$/i.test(p) || (location.protocol === 'http:' && p.startsWith(location.origin + '/') && !/\s/.test(p)) || /^http:\/\/(localhost|127\.0\.0\.1|\[::1\]|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?(\/[^\s]*)?$/i.test(p);
function loadProxyCfg() { const u = String(LS.get('proxyUrl', '') || '').trim(), m = LS.get('proxyMode', 'fallback'); PXV.url = proxyValid(u) ? u : ''; PXV.mode = m === 'always' || m === 'all' ? m : 'fallback'; }
loadProxyCfg();
const proxyOn = () => !!PXV.url;
/* Servidor local (server.py): si la app se sirve por él, su proxy CORS se activa solo (salvo que hayas puesto otro a mano) */
(async () => {
  if (location.protocol !== 'http:' && location.protocol !== 'https:') return;
  try {
    const r = await fetch('__localproxy', { cache: 'no-store' }); if (!r.ok) return;
    const j = await r.json(); if (!j || j.ok !== true || typeof j.proxy !== 'string') return;
    const url = new URL(j.proxy, location.href).href, cur = String(LS.get('proxyUrl', '') || '').trim();
    if (cur && !LS.get('proxyAuto', false)) return;   // proxy elegido por ti: se respeta
    LS.set('proxyUrl', url); LS.set('proxyAuto', true); if (LS.get('proxyMode', '') === '') LS.set('proxyMode', 'always');
    loadProxyCfg(); try { CORS_BAD.clear(); } catch {}
    syncRecordUI();
    for (const prefix of ['o', 'ds']) {
      try { $('#' + prefix + 'Proxy').value = url; $('#' + prefix + 'ProxyMode').value = PXV.mode; $('#' + prefix + 'ProxyMsg').textContent = '✅ Proxy local activo (server.py)'; } catch {}
    }
  } catch {}
})();
const isProxied = (u, p = PXV.url) => !!p && String(u).startsWith(p.split('{url}')[0]);
function proxify(u, p = PXV.url) {
  u = String(u); if (!p || isProxied(u, p)) return u;
  if (p.includes('{url}')) return p.replace('{url}', encodeURIComponent(u));
  if (/=$/.test(p)) return p + encodeURIComponent(u);
  if (/[?&]$/.test(p)) return p + 'url=' + encodeURIComponent(u);
  return p.replace(/\/*$/, '/') + u;
}
/* hosts de audio que solo han sonado a través del proxy: la próxima vez se empieza por él */
const PXGOOD = new Set(LS.get('pxGood', []));
const pxHostGood = u => PXGOOD.has(hostOf(u));
function pxLearn(u) { const h = hostOf(u); if (!h || PXGOOD.has(h)) return; PXGOOD.add(h); LS.set('pxGood', [...PXGOOD].slice(-300)); }
const netErr = () => { const e = new Error('cors'); e.status = 0; return e; };
/* fetch con tiempo límite y proxy: directo primero (y por https en páginas https); si falla por red/CORS o responde 401/403/451 se repite por el proxy */
async function pfetch(orig, init = {}, ms = 8000, kind = 'api') {
  const direct = httpsUp(orig), canPx = proxyOn() && !isProxied(orig);
  const run = async url => {
    const c = new AbortController(), tm = setTimeout(() => c.abort(), ms), ext = init.signal;
    if (ext) { if (ext.aborted) c.abort(); else ext.addEventListener('abort', () => c.abort(), { once: true }); }
    try { return await fetch(url, { cache: 'no-store', ...init, signal: c.signal }); }
    catch (e) { e.net = !c.signal.aborted; throw e; }
    finally { clearTimeout(tm); }
  };
  if (canPx && PXV.mode !== 'fallback') return await run(proxify(orig));
  try {
    if (corsBlocked(direct, kind)) throw netErr();
    const r = await run(direct);
    if (canPx && (r.status === 401 || r.status === 403 || r.status === 451)) throw Object.assign(new Error('http ' + r.status), { status: r.status });
    return r;
  } catch (e) {
    if (e.net) corsMark(direct, kind);
    if (!canPx || e.net === false) throw e;
    return await run(proxify(orig));
  }
}

/* ---------- Llegar al stream real ----------
   Convierte enlaces que no son el audio en sí: listas .m3u/.pls/.asx/.xspf, páginas web con reproductor, redirecciones y servidores
   Shoutcast sin ruta. Se usa de forma proactiva con listas y enlaces tipo página, y, si una emisora no suena, en profundidad. */
const PL_EXT = /\.(m3u|pls|asx|xspf)(\?|#|$)/i, LIKELY_PAGE = /\.(php|aspx?|jsp|cgi|html?)(\?|#|$)/i, REAL = new Map();
function parseStreamPlaylist(txt, base) {
  txt = String(txt || ''); let m;
  const abs = x => { try { return cleanUrl(new URL(String(x).trim(), base).href); } catch { return ''; } };
  if (/^\s*#EXTM3U/i.test(txt) && /#EXT-X-(STREAM-INF|TARGETDURATION|MEDIA-SEQUENCE)/.test(txt)) return base;   // lista HLS: se reproduce tal cual
  if ((m = txt.match(/^\s*File\d+\s*=\s*(\S.*)$/im))) return abs(m[1]);
  if ((m = txt.match(/<location>\s*(?:<!\[CDATA\[)?([^<\]\s][^<\]]*)/i))) return abs(unent(m[1]));
  if ((m = txt.match(/<ref\b[^>]*\bhref\s*=\s*["']([^"']+)["']/i))) return abs(unent(m[1]));
  for (const l of txt.split(/\r?\n/)) { const s = l.trim(); if (s && !/^[#\[<]/.test(s)) { const u = abs(s); if (u) return u; } }
  return '';
}
function scanHtml(txt, base) {
  txt = String(txt || '').replace(/\\\//g, '/').replace(/&amp;/g, '&');
  const abs = x => { try { return cleanUrl(new URL(String(x).trim(), base).href); } catch { return ''; } };
  const pick = re => { for (const m of txt.matchAll(re)) { const u = abs(m[1]); if (u && !/\.(jpe?g|png|gif|svg|webp|ico|css|js)(\?|#|$)/i.test(u)) return u; } return ''; };
  let u = pick(/<(?:audio|source)\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/gi)
    || pick(/og:audio(?::url)?["'][^>]*content\s*=\s*["']([^"']+)["']/gi)
    || pick(/["'(=\s]((?:https?:)?\/\/[^"'\s<>)\\]+?\.(?:m3u8|pls|m3u|xspf|asx)(?:\?[^"'\s<>)\\]*)?)/gi)
    || pick(/["'(=\s]((?:https?:)?\/\/[^"'\s<>)\\]+?\.(?:mp3|aacp?|ogg|opus)(?:\?[^"'\s<>)\\]*)?)/gi);
  if (!u && /shoutcast/i.test(txt)) { try { u = new URL('/;stream.mp3', base).href; } catch {} }
  return u;
}
const TXT_HEAD = /^\s*(#EXTM3U|\[playlist\]|<\?xml|<!doctype|<html|<asx|<playlist|<head|<body)/i, TXT_TYPE = /^(text\/|application\/(xml|json|x-mpegurl|vnd\.apple\.mpegurl|x-scpls|xspf\+xml))/;
/* Abre el enlace, lee solo el principio y lo corta: no descarga un stream infinito */
async function peek(u) {
  const c = new AbortController(); let r;
  try { r = await pfetch(u, { signal: c.signal, headers: { Accept: '*/*' } }, 8000, 'res'); } catch { return null; }
  const out = { final: r.headers.get('x-final-url') || (r.url && !isProxied(r.url) ? r.url : u), type: (r.headers.get('content-type') || '').split(';')[0].trim().toLowerCase(), kind: 'audio', text: '' };
  if (!r.ok) { try { c.abort(); } catch {} return null; }
  if (!r.body || !r.body.getReader) { try { c.abort(); } catch {} return out; }
  const rd = r.body.getReader(), tm = setTimeout(() => c.abort(), 6000);
  try {
    let n = 0, first = true, txt = ''; const dec = new TextDecoder('utf-8');
    while (n < 200000) {
      const { value, done } = await rd.read(); if (done) break;
      n += value.length;
      if (first) { first = false; if (!TXT_HEAD.test(new TextDecoder('latin1').decode(value.subarray(0, 300))) && !TXT_TYPE.test(out.type)) break; }
      txt += dec.decode(value, { stream: true });
    }
    if (txt) {
      out.text = txt;
      if (/^\s*#EXTM3U/i.test(txt)) out.kind = /#EXT-X-(STREAM-INF|TARGETDURATION|MEDIA-SEQUENCE)/.test(txt) ? 'hls' : 'playlist';
      else if (/^\s*\[playlist\]/i.test(txt) || /<asx\b|<playlist\b|<location>/i.test(txt)) out.kind = 'playlist';
      else out.kind = 'html';
    }
  } catch {} finally { clearTimeout(tm); try { c.abort(); } catch {} }
  return out;
}
async function resolveReal(raw, st, { deep = false } = {}) {
  const key = (deep ? 'd|' : 'p|') + raw, hit = REAL.get(key);
  if (hit && Date.now() - hit.t < 6 * 3600e3) return hit.url;
  let url = raw;
  try {
    for (let d = 0; d < 4; d++) {
      if (!PL_EXT.test(url) && !deep) break;
      if (/\.m3u8(\?|#|$)/i.test(url)) break;
      const p = await peek(url); if (!p) break;
      if (p.kind === 'playlist') { const n = parseStreamPlaylist(p.text, p.final || url); if (n && n !== url) { url = n; continue; } break; }
      if (p.kind === 'html') { const n = deep ? scanHtml(p.text, p.final || url) : ''; if (n && n !== url) { url = n; continue; } break; }
      if (p.kind === 'hls') { url = cleanUrl(p.final) || url; break; }
      if (p.final && p.final !== url) url = cleanUrl(p.final) || url;
      break;
    }
  } catch {}
  if (url !== raw) REAL.set(key, { url, t: Date.now() });
  return url;
}
function streamVariants(u) {   // variantes habituales de un mismo servidor (Shoutcast v1/v2 sin ruta)
  const out = []; let x; try { x = new URL(u); } catch { return out; }
  if ((x.pathname === '/' || x.pathname === '') && !x.search) out.push(x.origin + '/;stream.mp3', x.origin + '/;');
  return out;
}

/* ---------- Ajustes del proxy (Opciones) ---------- */
(function proxyUi() {
  const forms = [
    { url: $('#oProxy'), mode: $('#oProxyMode'), msg: $('#oProxyMsg'), save: null, test: $('#oProxyTest'), clear: $('#oProxyClr') },
    { url: $('#dsProxy'), mode: $('#dsProxyMode'), msg: $('#dsProxyMsg'), save: $('#dsProxySave'), test: $('#dsProxyTest'), clear: $('#dsProxyClr') },
  ];
  const msg = (txt, cls) => { for (const f of forms) { f.msg.textContent = txt; f.msg.style.color = cls === 'ok' ? '#86efac' : cls === 'err' ? 'var(--err)' : 'var(--mut)'; } };
  const refresh = () => msg(proxyOn() ? '✅ Proxy activo' : 'Sin proxy: todo se pide directamente.', proxyOn() ? 'ok' : '');
  const sync = source => { for (const f of forms) { if (f !== source) f.url.value = source.url.value; if (f !== source) f.mode.value = source.mode.value; } };
  const save = source => {
    const v = source.url.value.trim();
    if (v && !proxyValid(v)) { msg('❌ Escribe una dirección https:// o la dirección local que muestra server.py, sin espacios', 'err'); return false; }
    LS.set('proxyUrl', v); LS.set('proxyMode', source.mode.value); LS.set('proxyAuto', false);
    loadProxyCfg(); CORS_BAD.clear(); sync(source); refresh(); syncRecordUI(); return true;
  };
  const test = async source => {
    const v = source.url.value.trim(); if (!proxyValid(v)) return msg('❌ Escribe primero la dirección local que muestra server.py', 'err');
    if (!save(source)) return; msg('Probando…'); const t0 = performance.now();
    try {
      const c = new AbortController(), tm = setTimeout(() => c.abort(), 10000);
      const r = await fetch(proxify('https://www.gstatic.com/generate_204', v), { cache: 'no-store', signal: c.signal }).finally(() => clearTimeout(tm));
      if (r.status >= 500) throw new Error('el proxy respondió ' + r.status);
      msg(`✅ El proxy funciona (${Math.round(performance.now() - t0)} ms)` + (r.headers.get('x-final-url') ? '' : ' · no envía X-Final-Url; algunas redirecciones pueden fallar'), 'ok');
    } catch (e) { msg('❌ No responde o no añade las cabeceras CORS (' + String((e && e.message) || e).slice(0, 80) + ')', 'err'); }
  };
  for (const f of forms) {
    f.url.value = LS.get('proxyUrl', '') || ''; f.mode.value = PXV.mode;
    f.url.onchange = () => save(f); f.mode.onchange = () => save(f);
    if (f.save) f.save.onclick = () => { if (save(f)) toast(proxyOn() ? '✅ Proxy guardado' : 'Proxy quitado'); };
    f.clear.onclick = () => { f.url.value = ''; save(f); toast('Proxy quitado'); };
    f.test.onclick = () => test(f);
  }
  refresh();
})();
function stopMeta() {
  if (META.ctrl) { META.ctrl.abort(); META.ctrl = null; }
  clearTimeout(META.timer); clearTimeout(META.poll);
  META.timer = META.poll = null; META.key = ''; META.adapter = null;
  clearTimeout(META.twj); clearTimeout(META.twjGuard); META.twj = META.twjGuard = null; META.local = false;
  clearTimeout(META.svcT); clearTimeout(META.progT); clearTimeout(META.icyT); META.svcT = META.progT = META.icyT = null; META.rank = 0;
}
function decodeTxt(b) { try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return new TextDecoder('windows-1252').decode(b); } }
function cleanSong(t) { t = String(t || '').replace(/\0/g, '').replace(/\s+/g, ' ').trim(); return (!t || /^(-|\.{1,3}|unknown|desconocido|n\/a|null|undefined)$/i.test(t)) ? '' : t; }
function parseIcyTitle(txt) { const m = txt.match(/StreamTitle='([\s\S]*?)'\s*;/) || txt.match(/StreamTitle='([\s\S]*)$/); return m ? m[1] : ''; }
function guessMetaint(buf) {
  for (const c of [16000, 8192, 32000, 4096, 16384]) {
    let pos = c;
    while (pos < buf.length) {
      const L = buf[pos] * 16;
      if (L > 0) { if (pos + 13 <= buf.length && decodeTxt(buf.subarray(pos + 1, pos + 13)) === 'StreamTitle=') return c; break; }
      pos += 1 + c;
    }
  }
  return 0;
}
const DASH = /\s+[-–—―‒]\s+/;
function unent(t) { if (!/&(?:#\d+|#x[\da-f]+|[a-z]+);/i.test(t)) return t; const d = document.createElement('textarea'); d.innerHTML = t; return d.value; }
function splitSong(raw, hint = '') {
  let s = cleanSong(unent(String(raw || ''))), artist = cleanSong(unent(String(hint || '')));
  if (!s) return { artist: '', title: artist, text: artist };
  s = s.replace(/^[-–—\s]+|[-–—\s]+$/g, '');
  let parts = s.split(DASH).map(x => x.trim()).filter(Boolean);
  parts = parts.filter((x, i) => i === 0 || norm(x) !== norm(parts[i - 1]));
  let title;
  if (artist) {
    const na = norm(artist);
    if (parts.length > 1 && norm(parts[0]) === na) title = parts.slice(1).join(' - ');
    else if (parts.length > 1 && norm(parts[parts.length - 1]) === na) title = parts.slice(0, -1).join(' - ');
    else title = parts.join(' - ');
    if (!title || norm(title) === na) { title = artist; artist = ''; }
  } else if (parts.length >= 2) { artist = parts[0]; title = parts.slice(1).join(' - '); }
  else title = parts[0] || s;
  return { artist, title, text: artist ? artist + ' - ' + title : title };
}
const joinSong = (a, t) => splitSong(t, a).text;
async function fetchT(u, ms = 6000, init = {}) {
  const r = await pfetch(u, init, ms);
  if (!r.ok) { const e = new Error('http ' + r.status); e.status = r.status; throw e; }
  return r;
}
function metaAdapters(url) {
  let u; try { u = new URL(url); } catch { return []; }
  const o = u.origin, path = u.pathname.replace(/\/+$/, '') || '/', list = [];
  let m;
  if ((m = url.match(/radiojar\.com\/([A-Za-z0-9]+)/))) {
    const id = m[1];
    list.push({ get: async () => { const j = await (await fetchT(`https://www.radiojar.com/api/stations/${id}/now_playing/`)).json(); return cleanSong(joinSong(j.artist, j.title)); } });
  }
  if ((m = url.match(/zeno\.fm\/(?:radio\/)?([A-Za-z0-9]+)/))) {
    const id = m[1];
    list.push({ get: async () => {
      const c = new AbortController(), tm = setTimeout(() => c.abort(), 7000);
      try {
        const r = await pfetch(`https://api.zeno.fm/mounts/metadata/subscribe/${id}`, { signal: c.signal, headers: { Accept: 'text/event-stream' } }, 7000);
        if (!r.ok || !r.body) return null;
        const rd = r.body.getReader(); let txt = '';
        while (true) {
          const { value, done } = await rd.read(); if (done) return null;
          txt += new TextDecoder().decode(value);
          const mm = txt.match(/"streamTitle"\s*:\s*"((?:[^"\\]|\\.)*)"/);
          if (mm) return cleanSong(JSON.parse('"' + mm[1] + '"'));
        }
      } finally { clearTimeout(tm); c.abort(); }
    } });
  }
  list.push({ get: async () => {
    const j = await (await fetchT(o + '/status-json.xsl')).json();
    const arr = [].concat(j?.icestats?.source || []); if (!arr.length) return null;
    const pick = arr.find(x => String(x.listenurl || '').split('?')[0].replace(/\/+$/, '').endsWith(path)) || (arr.length === 1 ? arr[0] : null);
    if (!pick) return null;
    return cleanSong(joinSong(pick.artist, pick.title || pick.yp_currently_playing));
  } });
  list.push({ get: async () => {
    const j = await (await fetchT(o + '/stats?sid=1&json=1')).json();
    const t = j.songtitle ?? j.streams?.[0]?.songtitle; if (t === undefined) return null;
    return cleanSong(t);
  } });
  list.push({ get: async () => {
    const t = await (await fetchT(o + '/7.html')).text();
    const b = t.match(/<body[^>]*>([\s\S]*?)<\/body>/i), f = (b ? b[1] : t).trim().split(',');
    if (f.length < 7) return null;
    return cleanSong(f.slice(6).join(',').replace(/<[^>]*>/g, ''));
  } });
  return list;
}
async function pollOnce(url) {
  const adapters = META.adapter ? [META.adapter] : metaAdapters(url);
  for (const a of adapters) {
    try { const t = await a.get(); if (t !== null && t !== undefined) { META.adapter = a; return t; } } catch {}
  }
  return META.adapter ? '' : null;
}
function startPoll(url, alive) {
  if (META.poll) return;
  const run = async () => {
    if (!alive()) return;
    let t = null; try { t = await pollOnce(url); } catch {}
    if (!alive()) return;
    if (t === null) { if (!S.nowSong) { META.note = 'esta emisora no envía títulos (o el servidor no deja leerlos desde el navegador)'; refreshStatus(); } META.poll = setTimeout(run, 60000); return; }   // se sigue intentando: muchas emisoras solo publican título al cambiar de canción

    if (t) setSong(t);
    META.poll = setTimeout(run, 15000);
  };
  META.poll = setTimeout(run, 0);
}
async function icyRead(url, alive, o = {}) {
  const ctrl = new AbortController(), emit = typeof o.onSong === 'function' ? o.onSong : setSong;
  if (o.control) o.control(ctrl); else META.ctrl = ctrl;
  let got = false, blocks = 0;
  try {
    if (corsBlocked(url, 'icy') && !proxyOn()) return 'fail';
    const r = await pfetch(url, { headers: { 'Icy-MetaData': '1' }, signal: ctrl.signal }, 10000, 'icy');
    if (!r.ok || !r.body) return 'fail';
    let metaint = parseInt(r.headers.get('icy-metaint'), 10) || 0;
    const reader = r.body.getReader(); let buf = new Uint8Array(0);
    while (alive()) {
      const { value, done } = await reader.read();
      if (done) break;
      const nb = new Uint8Array(buf.length + value.length); nb.set(buf); nb.set(value, buf.length); buf = nb;
      if (!metaint) {
        metaint = guessMetaint(buf);
        if (!metaint) { if (buf.length > 200000) return 'fail'; continue; }
      }
      while (buf.length > metaint) {
        const L = buf[metaint] * 16;
        if (buf.length < metaint + 1 + L) break;
        if (L > 0) { emit(parseIcyTitle(decodeTxt(buf.subarray(metaint + 1, metaint + 1 + L))), { src: 'ICY' }); got = true; }
        buf = buf.slice(metaint + 1 + L);
        if (o.once && (got || ++blocks >= 3)) return got ? 'ok' : 'fail';
      }
    }
    return 'ok';
  } catch { return ctrl.signal.aborted ? 'end' : 'fail'; }
  finally {
    try { ctrl.abort(); } catch {}
    if (o.control) o.control(null, ctrl); else if (META.ctrl === ctrl) META.ctrl = null;
  }
}
const TWJ_ENDPOINTS = ['https://api.twj.es/?url=', 'https://twj.es/get_stream_title/?url='];
async function getTxt(u, ms = 7000) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
  try { const r = await fetch(u, { cache: 'no-store', signal: c.signal }); if (!r.ok) throw new Error('http ' + r.status); return await r.text(); }
  finally { clearTimeout(t); }
}
function twjParse(txt) {
  let j; try { j = JSON.parse(txt); } catch { j = null; }
  if (j === null) { const t = String(txt || '').trim(); if (t && t.length < 300 && !/[<>{}]/.test(t)) return { raw: t, artist: '', art: '' }; throw new Error('respuesta no válida'); }
  if (typeof j !== 'object' || Array.isArray(j) || j.error) throw new Error('respuesta con error');
  const str = v => (typeof v === 'string' || typeof v === 'number') ? String(v).trim() : '';
  const rawT = str(j.songtitle) || str(j.streamTitle) || str(j.stream_title) || str(j.title) || str(j.now_playing_title);
  if (j.loading || /^carregando/i.test(rawT)) return { loading: true };
  const artist = str(j.artist), song = str(j.song) || str(j.track);
  const art = cleanUrl(str(j.albumArt) || str(j.cover) || str(j.cover_url) || str(j.image) || str(j.artwork));
  return { raw: (artist && song) ? song : (rawT || song), artist: (artist && song) ? artist : '', art: /^https:/i.test(art) ? art : '' };
}
async function twjFetch(url) {
  let err;
  for (const base of TWJ_ENDPOINTS) {
    try { return twjParse(await getTxt(base + encodeURIComponent(url))); } catch (e) { err = e; }
  }
  throw err || new Error('twj');
}
function startTwj(url, alive) {
  let fails = 0;
  const run = async () => {
    if (!alive()) return;
    let r = null;
    try { r = await twjFetch(url); fails = 0; } catch { fails++; }
    if (!alive()) return;
    if (r && !r.loading && r.raw) setSong(r.raw, { artist: r.artist, art: r.art });
    if (fails >= 2) { startLocalMeta(url, alive); return; }
    META.twj = setTimeout(run, 10000);
  };
  run();
}
function startLocalMeta(url, alive) {
  if (META.local || !alive()) return; META.local = true;
  icyRead(url, alive).then(r => { if (alive() && r === 'fail') startPoll(url, alive); });
  META.timer = setTimeout(() => { if (alive() && !S.nowSong) startPoll(url, alive); }, 9000);
}
function startMeta(url, token) {
  const key = token + '|' + url;
  if (META.key === key) return;
  stopMeta(); META.key = key;
  if (!META.on || !url) return;
  const alive = () => META.key === key && token === playToken;
  startProg(alive);
  const st = S.current, go = u => {
    startSvc(u, alive, st);
    if (/\.m3u8(\?|#|$)/i.test(u)) return;
    startTwj(u, alive);
    META.twjGuard = setTimeout(() => { if (alive() && !S.nowSong) startLocalMeta(u, alive); }, 12000);
  };
  go(url);
}
function parseId3(d) {
  if (!d || d.length < 10 || d[0] !== 0x49 || d[1] !== 0x44 || d[2] !== 0x33) return '';
  const v = d[3]; let pos = 10, title = '', artist = '';
  while (pos + 10 < d.length) {
    const id = String.fromCharCode(d[pos], d[pos + 1], d[pos + 2], d[pos + 3]); if (!/^[A-Z0-9]{4}$/.test(id)) break;
    const sz = v === 4 ? ((d[pos + 4] & 127) << 21) | ((d[pos + 5] & 127) << 14) | ((d[pos + 6] & 127) << 7) | (d[pos + 7] & 127) : (d[pos + 4] << 24) | (d[pos + 5] << 16) | (d[pos + 6] << 8) | d[pos + 7];
    const body = d.subarray(pos + 10, pos + 10 + sz); pos += 10 + sz;
    if (id === 'TIT2' || id === 'TPE1') {
      const enc = body[0], raw = body.subarray(1);
      const t = (enc === 1 || enc === 2) ? new TextDecoder(raw[0] === 0xFE && raw[1] === 0xFF || enc === 2 ? 'utf-16be' : 'utf-16le').decode(raw) : new TextDecoder(enc === 3 ? 'utf-8' : 'windows-1252').decode(raw);
      if (id === 'TIT2') title = t.replace(/\0/g, ''); else artist = t.replace(/\0/g, '');
    }
  }
  return artist && title ? artist + ' - ' + title : (title || artist);
}
function setSong(raw, o = {}) {
  const rank = o.rank || 1;
  if (rank < META.rank && Date.now() - META.rankAt < 60000) return;
  const p = splitSong(raw, o.artist); let t = p.text;
  if (t && S.current && schedKey(S.current) && norm(t) === norm(S.current.n)) t = '';
  if (t) { META.rank = rank; META.rankAt = Date.now(); if (o.src) META.srcLabel = o.src; }
  if (t === S.nowSong) {
    if (o.art && o.art !== S.nowArt) { S.nowArt = o.art; const h = S.hist.find(x => x.song === t && !x.art); if (h) { h.art = o.art; IDB.set(hKey(), S.hist); } updatePlayerUI(); }
    return;
  }
  S.nowSong = t; S.nowArtist = t ? p.artist : ''; S.nowTitle = t ? p.title : ''; S.nowArt = t ? (o.art || '') : ''; META.note = ''; updatePlayerUI(); refreshStatus();
  if (t && S.current && norm(t) !== norm(S.current.n)) { addHistory(t, p, S.nowArt); renderNp(); if (!S.nowArt) fetchArt(t); }
}

/* ---------- Historial de canciones ---------- */
const fmtT = t => { const d = new Date(t); return d.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit' }) + ' ' + d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }); };
const historyTrackLine = x => (x.artist && x.title) ? `${x.artist} - ${x.title}` : String(x.song || [x.artist, x.title].filter(Boolean).join(' - ') || '').trim();
function historyTxt(list) {
  const groups = new Map();
  for (const x of list) {
    const station = String(x.st || '').trim() || 'Sin emisora';
    if (!groups.has(station)) groups.set(station, []);
    const line = historyTrackLine(x); if (line) groups.get(station).push(line);
  }
  return [...groups].map(([station, lines]) => [`# ${station}`, ...lines].join('\n')).join('\n\n') + '\n';
}
function historyCsv(list) {
  const q = value => { value = String(value ?? ''); return /[",\n\r]/.test(value) ? '"' + value.replace(/"/g, '""') + '"' : value; };
  const rows = [['emisora', 'artista', 'cancion', 'fecha']];
  for (const x of list) rows.push([x.st || '', x.artist || '', x.title || x.song || '', Number.isFinite(+x.t) ? new Date(+x.t).toISOString() : '']);
  return '\ufeff' + rows.map(row => row.map(q).join(',')).join('\r\n') + '\r\n';
}
function exportHistory(list, format, automatic = false) {
  if (!list?.length) { if (!automatic) toast('No hay canciones que exportar'); return false; }
  const day = new Date().toISOString().slice(0, 10), base = `mi-radio-historial-${day}`;
  if (format === 'csv') download(`${base}.csv`, historyCsv(list), 'text/csv;charset=utf-8');
  else download(`${base}.txt`, historyTxt(list), 'text/plain;charset=utf-8');
  toast(automatic ? 'Historial completo: exportación automática TXT descargada' : `Historial exportado en ${format.toUpperCase()}`, 4000);
  return true;
}
let histAutoArmed = true;
function addHistory(song, p, art) {
  const l = S.hist[0];
  if (l && l.song === song && l.sid === S.current.id) return;
  S.hist.unshift({ t: Date.now(), song, artist: p?.artist || '', title: p?.title || '', st: S.current.n, sid: S.current.id, ...(art ? { art } : {}) });
  S.hist = S.hist.slice(0, RADIO_HISTORY_MAX); IDB.set(hKey(), S.hist);
  if (S.hist.length < RADIO_HISTORY_MAX) histAutoArmed = true;
  else if (histAutoArmed && histAutoExportEnabled()) {
    histAutoArmed = false;
    const snapshot = S.hist.slice();
    setTimeout(() => exportHistory(snapshot, 'txt', true), 0);
  }
  if (S.tab === 'historial') renderHistory();
  if (S.tab === 'top') renderHomeMusicCarousels();
  syncPlayer();
}
const HIST_ART = { active: false, epoch: 0, keys: new Set(), fetching: new Set() };
const artLetter = x => esc((String(x.song).match(/[\p{L}\p{N}]/u) || ['♪'])[0].toUpperCase());
const hartInner = x => { const art = qualityImageUrl(x.art, 'art'); return `<span>${artLetter(x)}</span>${art ? `<img data-album-art data-image-kind="song-history" loading="lazy" referrerpolicy="no-referrer" alt="" src="${esc(art)}">` : ''}`; };
const hartHtml = x => `<span class="hart" aria-hidden="true">${hartInner(x)}</span>`;
function releaseHistoryArt() {
  if (!HIST_ART.active) return;
  HIST_ART.active = false;
  HIST_ART.epoch++;
  for (const key of HIST_ART.keys) ART.delete(key);
  HIST_ART.keys.clear();
  HIST_ART.fetching.clear();
  releaseImageKind('song-history').catch(() => {});
}
function hydrateHistoryArt(el, arr, mis, epoch) {
  const pending = [];
  for (const x of arr) {
    if (!x.song || x.art) continue;
    const key = norm(x.song);
    if (!HIST_ART.fetching.has(key)) pending.push({ x, key });
  }
  if (!pending.length) return;
  for (const item of pending) HIST_ART.fetching.add(item.key);
  let cursor = 0;
  const worker = async () => {
    while (cursor < pending.length && epoch === HIST_ART.epoch) {
      const { x, key } = pending[cursor++];
      if (x.art) { HIST_ART.fetching.delete(key); continue; }
      let art = '';
      try { art = await songArt(x.song); } finally { HIST_ART.fetching.delete(key); }
      if (epoch !== HIST_ART.epoch) { if (!HIST_ART.active) ART.delete(key); continue; }
      if (!art) continue;
      x.art = art;
      if (mis) LS.set('liked', S.liked); else IDB.set(hKey(), S.hist);
      const target = el.querySelector(`.hrow[data-t="${x.t}"] .hart`);
      if (target) target.innerHTML = hartInner(x);
    }
  };
  Promise.all(pending.slice(0, Math.min(3, pending.length)).map(() => worker())).catch(() => {});
}
function historyRowHtml(x, kind = 'hist', legacy = false) {
  const delAttr = legacy ? 'data-h="del"' : `data-lib-del-song="${kind}"`;
  return `<div class="hrow" data-t="${x.t}" data-song-kind="${kind}">${hartHtml(x)}<div class="hmeta"><div class="ht">${fmtT(x.t)}</div><div class="hs"><b title="${esc(x.song)}">${esc(x.song)}</b><span>${esc(x.st)}</span></div></div>
    <div class="hactions"><button ${lyrAttrs(x)} title="Letra" aria-label="Buscar la letra de ${esc(x.song)}">🎤</button>
    <a href="https://open.spotify.com/search/${encodeURIComponent(x.song)}" target="_blank" rel="noopener noreferrer" title="Spotify" aria-label="Buscar ${esc(x.song)} en Spotify">${SPOTIFY_ICON}</a>
    <a href="https://music.youtube.com/search?q=${encodeURIComponent(x.song)}" target="_blank" rel="noopener noreferrer" title="YouTube Music" aria-label="Buscar ${esc(x.song)} en YouTube Music">${YOUTUBE_ICON}</a>
    <button ${delAttr} data-t="${x.t}" title="Quitar">✕</button></div></div>`;
}
function renderHistory() {
  const mis = S.tab === 'mis', arr = mis ? S.liked : S.hist;
  HIST_ART.active = true;
  const epoch = HIST_ART.epoch;
  for (const x of arr) HIST_ART.keys.add(norm(x.song));
  S.view = [];
  $('#grid').innerHTML = ''; $('#grid').style.display = 'none';
  $('#radioListMore').classList.add('hidden'); $('#radioListMore').textContent = '';
  $('#empty').className = 'hidden'; renderPager(false);
  const el = $('#hist'); el.classList.remove('hidden');
  $('#count').textContent = `${fmtN(arr.length)} canciones`;
  if (!arr.length) {
    el.innerHTML = mis
      ? `<div class="drop"><div class="text-3xl">❤️</div><div class="font-bold mt-2">Aún no tienes canciones guardadas</div><div class="text-sm text-slate-400 mt-1">Pulsa «Me gusta» en el panel «Ahora suena» cuando te guste lo que suena.</div></div>`
      : `<div class="drop"><div class="text-3xl">🎵</div><div class="font-bold mt-2">Aún no hay canciones</div>
      <div class="text-sm text-slate-400 mt-1">Las canciones que suenen en la emisora que escuches se irán guardando aquí. Solo funciona con emisoras que envían el título y permiten leerlo desde el navegador.</div></div>`;
    return;
  }
  const exportBtns = mis ? '' : `<button class="btn" data-h="exportTxt">📄 TXT</button><button class="btn" data-h="exportCsv">📊 CSV</button>`;
  el.innerHTML = `<div class="flex flex-wrap gap-2 mb-2"><button class="btn" data-h="copy">📋 Copiar lista</button>${exportBtns}<button class="btn" data-h="clear">🗑️ ${mis ? 'Borrar todas' : 'Borrar historial'}</button></div>` +
    arr.map(x => historyRowHtml(x, mis ? 'liked' : 'hist', true)).join('');
  hydrateHistoryArt(el, arr, mis, epoch);
}
$('#hist').addEventListener('error', e => { if (e.target instanceof HTMLImageElement && e.target.matches('.hart img')) e.target.remove(); }, true);
$('#hist').addEventListener('click', e => {
  const b = e.target.closest('[data-h]'); if (!b) return;
  const mis = S.tab === 'mis', key = mis ? 'liked' : 'hist', lsKey = mis ? 'liked' : hKey();
  if (b.dataset.h === 'exportTxt' || b.dataset.h === 'exportCsv') { exportHistory(S.hist, b.dataset.h === 'exportCsv' ? 'csv' : 'txt'); return; }
  else if (b.dataset.h === 'del') { S[key] = S[key].filter(x => String(x.t) !== b.dataset.t); }
  else if (b.dataset.h === 'clear') {
    if (mis) return askDataClear({ title: 'Borrar Mis canciones', filename: 'mi-radio-mis-canciones', data: () => S.liked, clear: () => { S.liked = []; LS.set('liked', []); applyFilters(); renderNp(); syncPlayer(); }, done: 'Mis canciones borradas' });
    return askDataClear({ title: 'Borrar historial de canciones', filename: 'mi-radio-historial-canciones', data: () => S.hist, clear: () => { S.hist = []; IDB.del(hKey()); applyFilters(); renderNp(); syncPlayer(); }, done: 'Historial de canciones borrado' });
  }
  else if (b.dataset.h === 'copy') { navigator.clipboard?.writeText(S[key].map(x => `${fmtT(x.t)} · ${x.song} (${x.st})`).join('\n')).then(() => toast('Lista copiada'), () => toast('No se pudo copiar')); return; }
  if (mis) LS.set(lsKey, S[key]); else { IDB.set(lsKey, S[key]); syncPlayer(); }
  applyFilters(); renderNp();
});
let deleteDataAction = null;
function downloadDataCopy(data, filename) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a'); a.href = url; a.download = `${filename}-${new Date().toISOString().slice(0, 10)}.json`; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
function askDataClear({ title, text = '¿Quieres descargar una copia de los datos existentes antes de borrarlos?', filename, data, clear, done = 'Datos borrados' }) {
  deleteDataAction = { filename, data, clear, done };
  $('#deleteDataTitle').textContent = title; $('#deleteDataText').textContent = text;
  openModal('mDeleteData');
}
async function finishDataClear(save) {
  const action = deleteDataAction; if (!action) return;
  deleteDataAction = null;
  closeModals();
  if (save) downloadDataCopy(action.data(), action.filename);
  const result = await action.clear();
  closeModals();
  if (result === false) return;
  toast(action.done);
}
$('#mDeleteSave').onclick = () => finishDataClear(true);
$('#mDeleteOnly').onclick = () => finishDataClear(false);
$('#mDeleteCancel').onclick = $('#mDeleteCancelX').onclick = () => { deleteDataAction = null; closeModals(); };
$('#clearRecentStations').onclick = () => askDataClear({
  title: 'Borrar emisoras recientes', filename: 'mi-radio-emisoras-recientes',
  data: () => S.recents.map(id => ({ id, emisora: S.byId.get(id) || null })),
  clear: () => { S.recents = []; IDB.del(rKey()); applyFilters(); syncPlayer(); }, done: 'Emisoras recientes borradas',
});
function askLibConfirm({ title = 'Quitar del historial', text = '', confirmLabel = 'Quitar' }) {
  const modal = $('#mLibConfirm'); if (!modal) return Promise.resolve(false);
  $('#libConfirmTitle').textContent = title;
  $('#libConfirmText').textContent = text;
  $('#libConfirmOk').textContent = confirmLabel;
  I18N.apply(modal);
  openModal('mLibConfirm');
  return new Promise(resolve => {
    let settled = false;
    const finish = value => {
      if (settled) return;
      settled = true;
      observer.disconnect();
      resolve(value);
    };
    const observer = new MutationObserver(() => { if (!modal.classList.contains('on')) finish(false); });
    observer.observe(modal, { attributes: true, attributeFilter: ['class'] });
    const close = value => { finish(value); closeModals(); };
    $('#libConfirmOk').onclick = () => close(true);
    $('#libConfirmX').onclick = () => close(false);
    $('#libConfirmCancel').onclick = () => close(false);
  });
}

/* ---------- Ajustes de detección ---------- */
$('#oDetect').checked = META.on;
$('#oAutoLast').checked = LS.get('autoLast', false);
$('#oAutoLast').onchange = event => { LS.set('autoLast', event.target.checked); EXPERIENCE.syncOptions(); };
$('#oDetect').onchange = e => { META.on = e.target.checked; LS.set('detect', META.on); if (META.on) { if (S.current && !audio.paused) startMeta(S.curUrl, playToken); } else { stopMeta(); META.note = ''; S.nowSong = ''; S.nowArtist = S.nowTitle = ''; updatePlayerUI(); refreshStatus(); } };

/* ---------- Favorita en la barra ---------- */
function updateFavBtn() {
  const b = $('#btnFav'), on = !!(S.current && S.favs.has(S.current.id));
  b.classList.toggle('fav', on); b.innerHTML = on ? IC.heartOn : IC.heart;
  b.title = on ? 'Quitar de favoritas' : 'Añadir a favoritas';
  b.setAttribute('aria-label', b.title); b.setAttribute('aria-pressed', String(on));
}
$('#btnFav').onclick = () => { if (!S.current) return toast('Elige una emisora primero'); toggleFav(S.current.id); toast(S.favs.has(S.current.id) ? '★ Añadida a favoritas' : 'Quitada de favoritas'); };

/* ---------- Ecualizador ---------- */
const EQ_PRESETS = { 'Plano': [0, 0, 0, 0, 0], 'Graves+': [7, 4, 0, -1, -2], 'Voz': [-3, -1, 4, 4, 1], 'Agudos+': [-2, -1, 0, 4, 7], 'Rock': [5, 3, -2, 3, 5], 'Pop': [-1, 3, 4, 2, -1], 'Loudness': [6, 2, -1, 2, 6] };
const saveEq = () => LS.set('eq', { on: EQ.on, bypass: EQ.bypass, gains: EQ.gains });
function applyGains() { if (EQ.filters) EQ.filters.forEach((n, i) => n.gain.value = EQ.gains[i]); }
function updateEqBtn() {
  const btn = $('#btnEq'); if (!btn) return;
  if (!btn.querySelector('svg')) btn.innerHTML = IC.eq;
  const active = eqProcessing();
  btn.classList.toggle('on', active);
  btn.setAttribute('aria-pressed', String(active));
}
function eqStateText() {
  if (!EQ.on) return 'Desactivado';
  if (EQ.bypass) return 'Bypass activado: el audio suena sin ecualizar';
  if (audio._cors) return '✅ Ecualizando esta emisora';
  if (S.current && EQ.bad.has(S.current.id)) return '⚠️ Esta emisora no permite procesar el audio: suena sin ecualizar';
  return 'Activado: se aplicará al reproducir una emisora';
}
const dbTxt = g => (g > 0 ? '+' : '') + g + ' dB';
function renderEq() {
  $('#eqOn').checked = EQ.on; $('#eqBypass').checked = EQ.bypass; $('#eqBypass').disabled = !EQ.on; $('#eqState').textContent = eqStateText();
  $('#eqPresets').innerHTML = Object.keys(EQ_PRESETS).map(k => `<button class="btn" data-preset="${k}">${k}</button>`).join('');
  $('#eqBands').innerHTML = EQ_BANDS.map(([f], i) => `<div class="flex items-center gap-3 mt-2"><span class="text-xs text-slate-400" style="width:56px">${f >= 1000 ? (f / 1000) + ' kHz' : f + ' Hz'}</span>
    <input type="range" min="-12" max="12" step="1" value="${EQ.gains[i]}" data-band="${i}" class="flex-1"><span class="text-xs text-right" style="width:52px" id="eqv${i}">${dbTxt(EQ.gains[i])}</span></div>`).join('');
}
function reapplyStream() { if (S.current && S.curUrl && !audio.paused) { EQ.note = ''; STREAMS.failedFor = -1; STREAMS.recovering = false; STREAMS.pxEq = false; attach(S.curUrl, ++playToken); } }
$('#btnEq')?.addEventListener('click', () => { renderEq(); openModal('mEq'); });
$('#eqOn').onchange = e => {
  EQ.on = e.target.checked; if (EQ.on) EQ.bypass = false;
  EQ.bad.clear(); EQ.note = ''; saveEq(); reapplyStream(); updateEqBtn(); renderEq();
  setTimeout(() => $('#eqState').textContent = eqStateText(), 600);
};
$('#eqBypass').onchange = e => {
  EQ.bypass = e.target.checked; EQ.bad.clear(); EQ.note = ''; saveEq(); reapplyStream(); updateEqBtn(); renderEq();
  setTimeout(() => $('#eqState').textContent = eqStateText(), 600);
};
$('#mEq').addEventListener('input', e => {
  const i = e.target.dataset?.band; if (i === undefined) return;
  EQ.gains[+i] = +e.target.value; $('#eqv' + i).textContent = dbTxt(EQ.gains[+i]); applyGains(); saveEq();
});
$('#mEq').addEventListener('click', e => {
  const k = e.target.dataset?.preset; if (!k) return;
  EQ.gains = [...EQ_PRESETS[k]]; applyGains(); saveEq(); renderEq();
});

/* ---------- Compartir (cualquier app en móvil/iPad; copiar en escritorio) ---------- */
const APP_BASE = (location.origin + (import.meta.env.BASE_URL || '/')).replace(/\/+$/, '');
const shareBase = () => APP_BASE;
const shareMessage = name => `Listen to ${name} on Radio Podcasts FM ${shareBase()}`;
const shareDevice = () => {
  try {
    return matchMedia('(pointer: coarse)').matches
      || /iPad|iPhone|iPod|Android/i.test(navigator.userAgent)
      || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));
  } catch { return false; }
};
function shareLink(st) {
  const b = shareBase(); if (!b || !st) return '';
  const p = new URLSearchParams({ e: st.id, n: st.n });
  if (st.s) p.set('s', st.s); if (st.c) p.set('c', st.c); if (st.p) p.set('p', st.p); if (st.w) p.set('w', st.w);
  if (Number.isFinite(st.lat) && Number.isFinite(st.lon)) { p.set('lat', String(st.lat)); p.set('lon', String(st.lon)); }
  return b + '/#' + p.toString();
}
function copyShareText(text) {
  const value = String(text ?? '');
  if (!value) return Promise.reject(new Error('copy'));
  const bridge = window.AndroidRadio;
  if (bridge && typeof bridge.copy === 'function') {
    try { bridge.copy(value); return Promise.resolve(); } catch {}
  }
  const fallback = () => new Promise((resolve, reject) => {
    const area = document.createElement('textarea');
    area.value = value; area.setAttribute('readonly', ''); area.style.position = 'fixed'; area.style.opacity = '0';
    document.body.appendChild(area); area.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch {}
    area.remove(); ok ? resolve() : reject(new Error('copy'));
  });
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(value).catch(fallback);
  return fallback();
}
function currentStreamUrl() {
  const st = S.current;
  if (!st) return '';
  return cleanUrl(S.curUrl) || cleanUrl(STREAMS.raw) || candidatesFor(st)[0] || cleanUrl(st.s) || '';
}
function copyRadioStream() {
  if (!S.current) return toast('Elige una emisora primero');
  const url = currentStreamUrl();
  if (!url) return toast('Esta emisora no tiene stream directo.');
  return copyShareText(url).then(() => toast('🔗 Dirección del stream copiada', 2600), () => toast('No se pudo copiar'));
}
window.addEventListener('radio:copy-stream', copyRadioStream);
async function shareName(name) {
  if (!name) return;
  const text = shareMessage(name);
  if (shareDevice() && navigator.share) {
    try { await navigator.share({ title: name, text }); return; }
    catch (error) { if (error?.name === 'AbortError') return; }
  }
  try { await copyShareText(text); toast('📋 Texto para compartir copiado'); }
  catch { toast('No se pudo copiar'); }
}
function shareCopy(target) {
  const name = typeof target === 'string' ? target : target?.n;
  if (!name) return;
  return copyShareText(shareMessage(name)).then(() => toast('📋 Texto para compartir copiado'), () => toast('No se pudo copiar'));
}
function openShare(st) {
  st = st || S.current; if (!st) return toast('Elige una emisora primero');
  S.shareSt = st; renderShare(); openModal('mShare');
}
function renderShare() {
  const st = S.shareSt, text = shareMessage(st?.n || '');
  $('#mShareBody').innerHTML = `
    <div class="flex items-center"><h3 class="font-bold text-lg flex-1" id="shareTitle">📤 Compartir</h3><button type="button" class="btn" data-close aria-label="Cerrar">✕</button></div>
    <p class="text-sm mt-2 break-words">${esc(text)}</p>
    <button type="button" class="row" id="shCopy">📋 Copiar texto</button>
    <button type="button" class="row" id="shCopyStream">🔗 Copiar dirección del stream</button>
    ${navigator.share ? '<button type="button" class="row" id="shNative">📤 Compartir con otra app…</button>' : ''}`;
  $('#mShareBody [data-close]').onclick = closeModals;
  $('#shCopy').onclick = () => shareCopy(st?.n);
  $('#shCopyStream').onclick = () => copyRadioStream();
  const n = $('#shNative'); if (n) n.onclick = () => navigator.share({ title: st?.n || 'Radio Podcasts FM', text }).catch(() => {});
}
$('#btnShare').onclick = () => { if (!S.current) return toast('Elige una emisora primero'); shareName(S.current.n); };

/* ---------- Pasar a otro dispositivo · copias de seguridad ---------- */
async function buildState(full) {
  const d = { app: 'Mi Radio FM', v: 4, favs: [...S.favs], favsDs: S.ds ? S.ds.id : '', favsSets: allFavSets(), custom: S.custom, cats: S.cats,
    liked: S.liked.map(x => full ? x : { t: x.t, song: x.song, artist: x.artist, title: x.title, st: x.st, sid: x.sid }),
    eq: { on: EQ.on, bypass: EQ.bypass, gains: EQ.gains }, football: LS.get('football', null), dataQuality: getDataQuality() };
  if (full) { d.recents = S.recents; d.hist = S.hist; d.logos = LOGO.cache; }
  try { d.podcasts = PODCASTS.exportState(); } catch (e) { console.warn('Podcasts export:', e); }
  return d;
}
function cleanState(d) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) throw new Error('bad');
  const str = (v, n = 300) => String(v ?? '').slice(0, n), arr = v => Array.isArray(v) ? v : [];
  const songs = v => arr(v).slice(0, 1000).map(x => ({ t: +x?.t || Date.now(), song: str(x?.song), artist: str(x?.artist), title: str(x?.title), st: str(x?.st), sid: str(x?.sid, 80), art: cleanUrl(x?.art) })).filter(x => x.song);
  const o = {};
  o.favs = arr(d.favs).slice(0, 20000).map(x => str(x, 80)).filter(Boolean);
  o.favsDs = str(d.favsDs, 200); o.favsSets = {};
  if (d.favsSets && typeof d.favsSets === 'object' && !Array.isArray(d.favsSets)) for (const [k, v] of Object.entries(d.favsSets).slice(0, 200)) { const a = arr(v).slice(0, 20000).map(x => str(x, 80)).filter(Boolean); if (k && a.length) o.favsSets[str(k, 200)] = a; }
  o.custom = arr(d.custom).slice(0, 2000).map(c => ({ id: str(c?.id, 80), n: str(c?.n, 120), s: fixUrl(c?.s), a: arr(c?.a).slice(0, 8).map(u => fixUrl(u)).filter(Boolean), c: str(c?.c, 80), p: str(c?.p, 80), w: fixUrl(c?.w), o: '', l: '', g: CATS[c?.g] ? c.g : '', lat: geoNumber(c?.lat, -90, 90), lon: geoNumber(c?.lon, -180, 180), geoApprox: !!c?.geoApprox })).filter(c => c.id && c.n && c.s);
  o.cats = {}; if (d.cats && typeof d.cats === 'object') for (const [k, v] of Object.entries(d.cats)) if (CATS[v]) o.cats[str(k, 80)] = v;
  o.liked = songs(d.liked); o.hist = songs(d.hist);
  if (d.dataQuality === 'low' || d.dataQuality === 'normal') o.dataQuality = d.dataQuality;
  o.recents = arr(d.recents).slice(0, 1000).map(x => str(x, 80)).filter(Boolean);
  if (d.eq && Array.isArray(d.eq.gains) && d.eq.gains.length === 5) o.eq = { on: !!d.eq.on, bypass: !!d.eq.bypass, gains: d.eq.gains.map(g => Math.max(-12, Math.min(12, +g || 0))) };
  if (d.football !== undefined && d.football !== null) o.football = d.football;
  o.logos = {}; if (d.logos && typeof d.logos === 'object') for (const [k, v] of Object.entries(d.logos)) if (typeof v === 'string' && (v === '' || /^https?:\/\//i.test(v))) o.logos[str(k, 80)] = v;
  if (d.podcasts && typeof d.podcasts === 'object') o.podcasts = { favs: arr(d.podcasts.favs).slice(0, 1000), history: arr(d.podcasts.history).slice(0, 100) };
  return o;
}
async function mergeState(d, full) {
  let nF = 0, podInfo = null;
  const addFavs = (id, arr) => {   // suma favoritos a los de ese conjunto (aunque no sea el abierto)
    if (!id || !arr.length) return; const k = favKey(id), cur = new Set((PERSIST.favs[k] || []).filter(Boolean)), antes = cur.size;
    arr.forEach(x => cur.add(x)); nF += cur.size - antes; PERSIST.favs[k] = [...cur]; IDB.set('radio:favorites', PERSIST.favs);
    if (S.ds && S.ds.id === id) S.favs = new Set(cur);
  };
  const setsIn = Object.keys(d.favsSets || {});
  for (const id of setsIn) addFavs(id, d.favsSets[id]);
  if (d.favs.length && !setsIn.length) {
    if (d.favsDs) addFavs(d.favsDs, d.favs);
    else {   // copia antigua (favoritos globales): se guardan como reserva y se aplican a los del conjunto abierto
      const old = new Set(PERSIST.legacyFavs); d.favs.forEach(x => old.add(x)); PERSIST.legacyFavs = [...old]; IDB.set('radio:favoritesLegacy', PERSIST.legacyFavs);
      if (S.ds) { const ids = new Set(S.all.map(s => s.id)), antes = S.favs.size; d.favs.filter(x => ids.has(x)).forEach(x => S.favs.add(x)); nF += S.favs.size - antes; saveFavs(); }
    }
  }
  const ids = new Set(S.custom.map(c => c.id)), nC = d.custom.filter(c => !ids.has(c.id)).length;
  S.custom = [...S.custom, ...d.custom.filter(c => !ids.has(c.id))]; LS.set('custom', S.custom);
  S.cats = { ...S.cats, ...d.cats }; LS.set('cats', S.cats); recat();
  const union = (a, b) => { const m = new Map(); for (const x of [...b, ...a]) m.set(x.t + '|' + x.song, x); return [...m.values()].sort((p, q) => q.t - p.t); };
  const nL = union(S.liked, d.liked).length - S.liked.length;
  S.liked = union(S.liked, d.liked); LS.set('liked', S.liked);
  const mergeH = (key, add) => { if (!add || !add.length) return; const cur = key === hKey() ? S.hist : LS.get(key, []), m = union(cur, add).slice(0, RADIO_HISTORY_MAX); if (key === hKey()) { S.hist = m; IDB.set(hKey(), m); } else LS.set(key, m); };
  mergeH(hKey(), d.hist);
  const mergeR = (key, add) => { if (!add || !add.length) return; const cur = key === rKey() ? S.recents : LS.get(key, []), m = [...cur, ...add.filter(x => !cur.includes(x))].slice(0, 1000); if (key === rKey()) { S.recents = m; IDB.set(rKey(), m); } else LS.set(key, m); };
  mergeR(rKey(), d.recents);
  if (d.eq) { EQ.on = d.eq.on; EQ.bypass = !!d.eq.bypass; EQ.gains = d.eq.gains; saveEq(); applyGains(); updateEqBtn(); }
  if (d.football !== undefined) LS.set('football', d.football);
  if (d.dataQuality) { setDataQuality(d.dataQuality); applyDataQuality(); }
  if (Object.keys(d.logos).length) { LOGO.cache = { ...d.logos, ...LOGO.cache }; IDB.set('logos', LOGO.cache); LOGO.ok.clear(); }
  if (d.podcasts) { try { podInfo = PODCASTS.importState(d.podcasts); } catch (e) { console.warn('Podcasts import:', e); } }
  closeModals(); rebuild(); renderNp();
  const extra = [];
  if (podInfo) extra.push(`Podcasts: ${podInfo.favs} favoritos, ${podInfo.history} escuchados`);
  toast(`✅ Cargado: ${nF} favoritas, ${nC} emisoras, ${nL} canciones nuevas${extra.length ? ' · ' + extra.join(' · ') : ''}`, 5200);
}
const b64u = u8 => { let b = ''; for (let i = 0; i < u8.length; i += 8192) b += String.fromCharCode(...u8.subarray(i, i + 8192)); return btoa(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64u = t => { t = t.replace(/-/g, '+').replace(/_/g, '/'); const b = atob(t + '==='.slice((t.length + 3) % 4)); return Uint8Array.from(b, c => c.charCodeAt(0)); };
const MAX_PACK = 12 * 1024 * 1024;   // límite de tamaño descomprimido (anti «zip bomb»)
async function streamBytes(u8, T) {
  const rd = new Blob([u8]).stream().pipeThrough(new T('deflate-raw')).getReader(), parts = []; let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; n += value.length; if (n > MAX_PACK) { try { await rd.cancel(); } catch {} throw new Error('demasiado grande'); } parts.push(value); }
  const out = new Uint8Array(n); let o = 0; for (const x of parts) { out.set(x, o); o += x.length; } return out;
}
async function packState(obj) {
  const raw = new TextEncoder().encode(JSON.stringify(obj));
  if (window.CompressionStream) { try { return 'z' + b64u(await streamBytes(raw, CompressionStream)); } catch {} }
  return 'j' + b64u(raw);
}
async function unpackState(t) {
  if (typeof t !== 'string' || t.length > 4 * 1024 * 1024) throw new Error('demasiado grande');
  let u8 = unb64u(t.slice(1));
  if (t[0] === 'z') u8 = await streamBytes(u8, DecompressionStream); else if (t[0] !== 'j') throw new Error('formato');
  return JSON.parse(new TextDecoder().decode(u8));
}
async function transferLink() { const b = shareBase(); return b + '#t=' + await packState(await buildState(false)); }
async function importTransfer(t) {
  try { await mergeState(cleanState(await unpackState(t)), false); } catch { toast('❌ El enlace de transferencia no es válido o está incompleto', 5000); }
}
async function saveBackup() {
  const data = await buildState(true);
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }));
  a.download = 'mi-radio-fm-copia-completa_' + new Date().toISOString().slice(0, 10) + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); closeModals(); toast('💾 Copia guardada');
}
$('#xPass').onclick = async () => {
  const o = $('#xOut'); o.innerHTML = '<p class="text-xs text-slate-400 mt-3">Generando enlace y código QR…</p>';
  let link; try { link = await transferLink(); } catch { o.innerHTML = '<p class="text-xs text-amber-300 mt-3">No se pudo generar el enlace.</p>'; return; }
  let qr = '';
  if (link.length > 2800) qr = '<p class="text-xs text-amber-300 mt-3">Tienes tantos datos que no caben en un QR. Usa «Copiar enlace» o «Guardar copia».</p>';
  else try {
    if (!window.qrcode) { let ok = false; for (const u of ['https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js']) { try { await loadScript(u); ok = true; break; } catch {} } if (!ok) throw 0; }
    const c = qrcode(0, 'L'); c.addData(link); c.make();
    qr = `<img alt="QR" src="${c.createDataURL(4, 8)}" style="background:#fff;border-radius:12px;margin:12px auto 4px;display:block;max-width:100%"><p class="text-xs text-slate-400 text-center">Escanéalo con el otro dispositivo: se cargará todo y se combinará con lo que ya tenga.</p>`;
  } catch { qr = '<p class="text-xs text-amber-300 mt-3">No se pudo generar el QR (sin conexión). Usa el enlace.</p>'; }
  o.innerHTML = qr + `<button class="row" id="xCopy">📋 Copiar enlace</button>${navigator.share ? '<button class="row" id="xNative">📤 Compartir enlace…</button>' : ''}<p class="text-[length:calc(11px_*_var(--font-scale))] text-slate-500 mt-2 break-all">${esc(link.length > 160 ? link.slice(0, 160) + '…' : link)}</p>`;
  $('#xCopy').onclick = () => copyShareText(link).then(() => toast('🔗 Enlace copiado'), () => toast('No se pudo copiar'));
  const n = $('#xNative'); if (n) n.onclick = () => navigator.share({ title: 'Radio Podcasts FM', text: 'Mis emisoras de Radio Podcasts FM', url: link }).catch(() => {});
};
$('#xSave').onclick = () => openExport();
$('#xLoad').onclick = () => $('#fileBackup').click();
let resetArmed = 0;
$('#xReset').onclick = async () => {
  if (Date.now() - resetArmed > 4000) { resetArmed = Date.now(); return toast('⚠️ Pulsa otra vez «Restaurar lista original» para confirmar (se borrará todo lo tuyo)', 4500); }
  resetArmed = 0;
  S.favs = new Set(); S.custom = []; S.cats = {}; S.liked = []; S.hist = []; S.recents = []; S.cat = ''; S.tab = 'top';
  PERSIST.favs = {}; PERSIST.legacyFavs = []; await IDB.set('radio:favorites', {}); await IDB.set('radio:favoritesLegacy', []);
  try { for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i); if (k && k.startsWith('favs@')) localStorage.removeItem(k); } } catch {}
  ['favs', 'custom', 'cats', 'liked', 'hist', 'recents', 'eq', 'football', 'last', 'wasPlaying', 'good', 'dataQuality'].forEach(k => { try { localStorage.removeItem(k); } catch {} });
  Object.keys(GOOD).forEach(k => delete GOOD[k]);
  EQ.on = false; EQ.bypass = false; EQ.gains = [0, 0, 0, 0, 0]; applyGains(); updateEqBtn(); LOGO.cache = {}; LOGO.ok.clear(); await IDB.del('logos'); await clearImageCache(); await Promise.all([IDB.del(hKey()), IDB.del(rKey()), IDB.clearDsCache(), IDB.del('rb:tags:v1')]);
  setDataQuality('normal'); applyDataQuality(); syncGearControls();
  recat(); closeModals(); rebuild(); renderNp(); toast('♻️ Lista original restaurada');
};

function openFromHash() {
  const p = new URLSearchParams(location.hash.slice(1)), e = p.get('e'), s = cleanUrl(p.get('s') || ''), tr = p.get('t');
  if (tr) { history.replaceState(null, '', location.pathname + location.search); importTransfer(tr); return false; }
  if (!e && !s) return false;
  const safeId = String(e ?? '').replace(/[<>"'&=]/g, '');
  let st = safeId && S.byId.get(safeId);
  if (!st && s) {
    st = makeStation({ id: safeId || 'x' + hash(s).toString(36), n: p.get('n') || 'Radio compartida', p: p.get('p') || '', c: p.get('c') || '', s, w: cleanUrl(p.get('w') || ''), o: '', l: '', lat: p.get('lat'), lon: p.get('lon') });
    S.shared = S.shared.filter(x => x.id !== st.id); S.shared.push(st); rebuild();
  }
  if (!st) return false;
  history.replaceState(null, '', location.pathname + location.search);
  toast(`📻 Abriendo ${st.n}…`, 3000);
  play(st, true);
  return true;
}
function restoreLast() {
  const playingId = LS.get('wasPlaying', '');
  if (!LS.get('autoLast', false) && !playingId) return;
  const l = LS.get('last', null); if (!l || !l.id) return;
  let st = S.byId.get(l.id);
  if (!st && cleanUrl(l.s)) {
    st = makeStation({ id: l.id, n: l.n || 'Radio', p: l.p || '', c: l.c || '', s: cleanUrl(l.s), w: cleanUrl(l.w), o: '', l: '', lat: l.lat, lon: l.lon });
    S.shared = S.shared.filter(x => x.id !== st.id); S.shared.push(st); rebuild();
  }
  if (!st || !st.s) return;
  S.current = st; S.playerOpen = true; S.nowSong = ''; S.nowArtist = S.nowTitle = '';
  if (playingId && playingId === st.id) {
    updatePlayerUI();
    play(st, true);
    return;
  }
  updatePlayerUI(); setStatus('Pulsa ▶ para escuchar'); setBtn();
}
window.addEventListener('hashchange', openFromHash);

/* ---------- Enviar a Chromecast / altavoz / teléfono ---------- */
$('#btnCast').onclick = () => { if (!S.current) return toast('Elige una emisora primero'); $('#castOut').innerHTML = ''; $('#castQr').innerHTML = ''; openModal('mCast'); };
$('#cTv').onclick = async () => {
  if (!audio.getAttribute('src') || audio.paused) return toast('Pulsa ▶ para empezar a escuchar y vuelve a intentarlo');
  try {
    if (audio.remote && audio.remote.prompt) await audio.remote.prompt();
    else if (audio.webkitShowPlaybackTargetPicker) audio.webkitShowPlaybackTargetPicker();
    else toast('Este navegador no puede enviar a Chromecast: usa Chrome/Edge, o AirPlay en Safari', 5000);
  } catch (e) {
    if (e.name === 'NotSupportedError') toast('Este stream no se puede enviar (HLS o formato no compatible)', 5000);
    else if (e.name === 'NotFoundError') toast('No se encontraron dispositivos en tu red', 5000);
    else if (e.name !== 'NotAllowedError') toast('No se pudo abrir el selector de dispositivos', 5000);
  }
};
async function setOutput(id, label) {
  try { await audio.setSinkId(id); sinkId = id; LS.set('sink', id); toast('🔊 Salida: ' + (label || 'predeterminada')); closeModals(); }
  catch { toast('No se pudo usar esa salida'); }
}
$('#cOut').onclick = async () => {
  if (!audio.setSinkId) return toast('Tu navegador no permite elegir salida. En móvil usa el selector de Bluetooth / AirPlay del sistema', 6000);
  try {
    if (navigator.mediaDevices?.selectAudioOutput) { const d = await navigator.mediaDevices.selectAudioOutput(); return setOutput(d.deviceId, d.label); }
    const devs = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audiooutput');
    if (!devs.length) return toast('No se encontraron salidas de audio');
    $('#castOut').innerHTML = devs.map((d, i) => `<button class="row" data-sink="${esc(d.deviceId)}" data-label="${esc(d.label || 'Dispositivo ' + (i + 1))}">🔈 ${esc(d.label || 'Dispositivo ' + (i + 1))}</button>`).join('');
  } catch (e) { if (e.name !== 'NotAllowedError') toast('No se pudieron leer las salidas de audio'); }
};
$('#castOut').addEventListener('click', e => { const b = e.target.closest('[data-sink]'); if (b) setOutput(b.dataset.sink, b.dataset.label); });
$('#cPhone').onclick = async () => {
  const st = S.current, link = shareLink(st); if (!link) { closeModals(); return openShare(st); }
  const q = $('#castQr'); q.innerHTML = '<p class="text-xs text-slate-400 mt-3">Generando código QR…</p>';
  try {
    if (!window.qrcode) { let ok = false; for (const u of ['https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js']) { try { await loadScript(u); ok = true; break; } catch {} } if (!ok) throw 0; }
    const c = qrcode(0, 'L'); c.addData(link); c.make();
    q.innerHTML = `<img alt="QR" src="${c.createDataURL(5, 10)}" style="background:#fff;border-radius:12px;margin:12px auto 4px;display:block"><p class="text-xs text-slate-400 text-center">Escanéalo con la cámara de tu teléfono y pulsa ▶</p><button class="row" id="qrCopy">📋 Copiar texto para compartir</button>`;
    $('#qrCopy').onclick = () => shareCopy(st.n);
  } catch { q.innerHTML = '<p class="text-xs text-amber-300 mt-3">No se pudo generar el QR (sin conexión o enlace demasiado largo). Usa «Compartir».</p>'; }
};

/* ---------- Iconos y volumen de la barra ---------- */
const IC = {
  play: iconSvg('play', { fill: true }), pause: iconSvg('pause', { fill: true }),
  prev: iconSvg('skip-back', { fill: true }), next: iconSvg('skip-forward', { fill: true }),
  eq: iconSvg('audio-lines'),
  heart: iconSvg('heart'),
  heartOn: iconSvg('heart', { fill: true }),
  share: iconSvg('share-2'),
  whatsapp: iconSvg('message-circle'),
  cast: iconSvg('cast'),
  record: iconSvg('circle-dot'),
  stop: iconSvg('square', { fill: true }),
  vol: iconSvg('volume-2'),
  mute: iconSvg('volume-x'),
  seq: iconSvg('list-ordered'),
  shuffle: iconSvg('shuffle'),
  repeat: iconSvg('repeat')
};
function updateVol() { const v = audio.muted ? 0 : audio.volume; $('#volPct').textContent = Math.round(v * 100) + '%'; $('#btnMute').innerHTML = (audio.muted || v === 0) ? IC.mute : IC.vol; $('#vol').style.background = `linear-gradient(90deg,#22d3ee ${v * 100}%,#24334a ${v * 100}%)`; }
$('#btnPrev').innerHTML = IC.prev; $('#btnNext').innerHTML = IC.next; $('#btnShare').innerHTML = IC.share; $('#btnCast').innerHTML = IC.cast;
const eqBtnInit = $('#btnEq'); if (eqBtnInit) eqBtnInit.innerHTML = IC.eq; updateEqBtn();
$('#vol').addEventListener('input', () => { if (audio.muted && audio.volume > 0) { audio.muted = false; S.muted = false; } updateVol(); });
$('#btnMute').onclick = () => { audio.muted = !audio.muted; S.muted = audio.muted; updateVol(); };

/* ---------- Grabación de la emisora actual ---------- */
const REC = { session: null, timer: 0 };
const REC_MIN_FREE = 5 * 1024 * 1024;
const REC_CHUNK_MS = 5000;
function recordElapsed(session) {
  if (session.preparing) return 0;
  const now = session.paused ? session.pausedAt : Date.now();
  return Math.max(0, now - session.startedAt - session.pausedTotal);
}
function recordClock(ms) {
  const total = Math.floor(ms / 1000), h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), sec = total % 60;
  const mm = String(m).padStart(2, '0'), ss = String(sec).padStart(2, '0');
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}
function syncRecordUI() {
  PLAYER_LOCKS.recording = !!REC.session;
  syncPlayerLocks();
  const btn = $('#btnRecord'); if (!btn) return;
  const session = REC.session, active = !!session;
  const preparing = active && session.preparing;
  const processing = active && (session.stopping || session.finishing || session.cancelled);
  const paused = active && !preparing && !processing && session.paused;
  btn.innerHTML = IC.record;
  btn.classList.toggle('recording', active);
  btn.setAttribute('aria-pressed', String(active));
  const canRecord = recordingProxyReady();
  btn.title = active ? (preparing ? 'Cancelar grabación' : 'Detener y guardar') : canRecord ? 'Iniciar grabación' : 'Grabación desactivada: configura un proxy CORS en Opciones';
  btn.setAttribute('aria-label', btn.title);
  const hint = $('#pRecordHint');
  if (hint) hint.hidden = active || canRecord;
  const bar = $('#pRecord');
  if (!bar) return;
  bar.hidden = !active;
  bar.classList.toggle('paused', paused || processing || preparing);
  const stateEl = $('#pRecordState');
  if (stateEl) stateEl.textContent = preparing ? 'Preparando…' : processing ? 'Guardando…' : paused ? 'Grabación en pausa' : 'Grabando';
  const timeEl = $('#pRecordTime');
  if (timeEl && session) timeEl.textContent = recordClock(recordElapsed(session));
  const pauseBtn = $('#btnRecordPause');
  if (pauseBtn) {
    pauseBtn.innerHTML = paused ? IC.play : IC.pause;
    pauseBtn.title = paused ? 'Reanudar grabación' : 'Pausar grabación';
    pauseBtn.setAttribute('aria-label', pauseBtn.title);
    pauseBtn.disabled = preparing || processing;
  }
  const stopBtn = $('#btnRecordStop');
  if (stopBtn) { stopBtn.innerHTML = IC.stop; stopBtn.disabled = processing; }
}
function tickRecordClock() {
  const session = REC.session; if (!session) return;
  const timeEl = $('#pRecordTime'); if (timeEl) timeEl.textContent = recordClock(recordElapsed(session));
}
function captureCandidates() {
  const out = [];
  const add = value => {
    const cleaned = cleanUrl(value); if (!cleaned) return;
    const variants = location.protocol === 'https:' && !isNativeApp() ? [httpsUp(cleaned), cleaned] : [cleaned];
    for (const url of variants) if (/^https?:\/\//i.test(url) && !out.includes(url)) out.push(url);
  };
  add(S.curUrl); add(STREAMS.raw); if (S.current) add(GOOD[S.current.id]);
  for (const url of (STREAMS.cands || [])) add(url);
  return out;
}
function nativeCaptureProxyBase() {
  try {
    if (!isNativeApp() || proxyOn()) return '';
    const base = String(window.AndroidRadio.captureProxy?.() || '');
    return /^http:\/\/127\.0\.0\.1:\d+\/[^\s]+$/.test(base) ? base : '';
  } catch { return ''; }
}
function captureAttemptUrls(url) {
  const out = [];
  const add = value => { if (value && !out.includes(value)) out.push(value); };
  const nativeProxy = nativeCaptureProxyBase();
  if (nativeProxy && /^https?:\/\//i.test(url)) {
    // En la APK el proxy local añade CORS: sin él WebAudio grabaría silencio.
    add(nativeProxy + encodeURIComponent(url));
    return out;
  }
  const canProxy = proxyOn() && !isProxied(url);
  const preferProxy = canProxy && (PXV.mode === 'all' || pxHostGood(url));
  if (preferProxy) { add(proxify(url)); add(url); }
  else { add(url); if (canProxy) add(proxify(url)); }
  return out;
}
async function openHiddenCapture(session, src) {
  if (session.cancelled) throw new Error('cancelled');
  const ctx = ensureAudioContext();
  const el = new Audio();
  const captureProxy = nativeCaptureProxyBase();
  if (proxyOn() || (captureProxy && String(src).startsWith(captureProxy))) el.crossOrigin = 'anonymous'; else applyNoCrossOrigin(el);
  el.preload = 'auto';
  el.setAttribute('playsinline', ''); el.style.display = 'none'; el.setAttribute('aria-hidden', 'true');
  document.body.appendChild(el);
  let srcNode = null, hlsInst = null;
  let settleWait = null;
  const wait = new Promise((resolveWait, rejectWait) => {
    let settled = false, timer = 0;
    const settle = error => {
      if (settled) return; settled = true;
      clearTimeout(timer);
      el.removeEventListener('playing', onPlaying);
      el.removeEventListener('error', onError);
      if (session._cancelAttempt === cancel) session._cancelAttempt = null;
      if (error) rejectWait(error); else resolveWait();
    };
    const onPlaying = () => settle();
    const onError = () => settle(new Error('signal'));
    const cancel = () => settle(new Error('cancelled'));
    timer = setTimeout(() => settle(new Error('timeout')), 12000);
    el.addEventListener('playing', onPlaying);
    el.addEventListener('error', onError);
    session._cancelAttempt = cancel;
    settleWait = () => settle(new Error('cancelled'));
  });
  wait.catch(() => {});
  const cleanupFail = () => {
    try { hlsInst?.destroy(); } catch {}
    try { srcNode?.disconnect(); } catch {}
    try { el.pause(); el.removeAttribute('src'); el.load(); } catch {}
    try { el.remove(); } catch {}
    try { settleWait?.(); } catch {}
  };
  try {
    try { srcNode = ctx.createMediaElementSource(el); } catch { throw new Error('audio'); }
    if (/\.m3u8(\?|#|$)/i.test(src)) {
      if (el.canPlayType('application/vnd.apple.mpegurl')) el.src = src;
      else {
        if (!window.Hls) await loadScript('https://cdn.jsdelivr.net/npm/hls.js@1.5.17/dist/hls.min.js');
        if (session.cancelled) throw new Error('cancelled');
        if (!window.Hls || !Hls.isSupported()) throw new Error('hls');
        hlsInst = new Hls({ lowLatencyMode: false });
        hlsInst.on(Hls.Events.ERROR, (_, data) => { if (data.fatal) { try { el.dispatchEvent(new Event('error')); } catch {} } });
        hlsInst.loadSource(src); hlsInst.attachMedia(el);
      }
    } else el.src = src;
    let playPromise = null;
    try { playPromise = el.play(); } catch { throw new Error('signal'); }
    if (playPromise?.catch) playPromise.catch(error => {
      if (error?.name !== 'AbortError') { try { el.dispatchEvent(new Event('error')); } catch {} }
    });
    await wait;
    if (session.cancelled) throw new Error('cancelled');
    const cleanup = () => {
      try { hlsInst?.destroy(); } catch {}
      try { srcNode?.disconnect(); } catch {}
      try { el.pause(); el.removeAttribute('src'); el.load(); } catch {}
      try { el.remove(); } catch {}
    };
    return { audio: el, srcNode, hls: hlsInst, hidden: true, cleanup };
  } catch (error) {
    cleanupFail();
    throw error;
  }
}
async function acquireCaptureSource(session) {
  ensureAudioContext();
  if (audio && audio._cors) {
    try {
      const srcNode = audio._srcNode || connectEq(audio);
      return { audio, srcNode, hls: null, hidden: false, cleanup: () => {} };
    } catch (error) { console.warn('Captura directa', error); }
  }
  for (const url of captureCandidates()) {
    if (session.cancelled) throw new Error('cancelled');
    for (const src of captureAttemptUrls(url)) {
      if (session.cancelled) throw new Error('cancelled');
      try {
        const source = await openHiddenCapture(session, src);
        if (session.cancelled) { source.cleanup(); throw new Error('cancelled'); }
        return source;
      } catch (error) {
        if (error?.message === 'cancelled' || session.cancelled) throw new Error('cancelled');
      }
    }
  }
  if (audio && !audio.paused) {
    try {
      const stream = (typeof audio.captureStream === 'function' ? audio.captureStream() : typeof audio.mozCaptureStream === 'function' ? audio.mozCaptureStream() : null);
      const tracks = stream?.getAudioTracks?.() || [];
      if (tracks.length) {
        const srcNode = ensureAudioContext().createMediaStreamSource(stream);
        return {
          audio: null, srcNode, hls: null, hidden: false,
          cleanup: () => {
            try { srcNode.disconnect(); } catch {}
            try { tracks.forEach(track => track.stop()); } catch {}
          },
        };
      }
    } catch {}
  }
  return null;
}
async function setupCaptureTap(session, ctx, srcNode) {
  const mute = ctx.createGain(); mute.gain.value = 0; mute.connect(ctx.destination);
  const forward = (left, right) => {
    if (REC.session !== session || session.paused || session.stopping || session.finishing || session.cancelled) return;
    const worker = session.worker; if (!worker) return;
    try { worker.postMessage({ type: 'pcm', left, right }, [left.buffer, right.buffer]); } catch {}
  };
  if (ctx.audioWorklet && typeof window.AudioWorkletNode !== 'undefined') {
    try {
      const workletUrl = new URL('../workers/pcm-capture.worklet.js', import.meta.url).href;
      if (!ctx._recWorkletPromise) ctx._recWorkletPromise = ctx.audioWorklet.addModule(workletUrl);
      await ctx._recWorkletPromise;
      const node = new window.AudioWorkletNode(ctx, 'pcm-capture', {
        numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1],
        channelCount: 2, channelCountMode: 'explicit', channelInterpretation: 'speakers',
      });
      node.port.onmessage = event => {
        const data = event.data;
        if (!data || data.type !== 'pcm' || !data.left) return;
        forward(data.left, data.right || data.left);
      };
      node.port.postMessage({ type: 'active', value: !session.paused });
      srcNode.connect(node); node.connect(mute);
      return { node, mute, worklet: true };
    } catch (error) {
      console.warn('AudioWorklet de grabación', error);
      ctx._recWorkletPromise = null;
    }
  }
  const processor = ctx.createScriptProcessor(4096, 2, 2);
  processor.onaudioprocess = event => {
    if (REC.session !== session || session.paused || session.stopping || session.finishing || session.cancelled) return;
    const input = event.inputBuffer; if (!input || !input.length) return;
    const l = input.getChannelData(0), r = input.numberOfChannels > 1 ? input.getChannelData(1) : l;
    const left = new Float32Array(l.length), right = new Float32Array(r.length);
    left.set(l); right.set(r);
    forward(left, right);
  };
  srcNode.connect(processor); processor.connect(mute);
  return { node: processor, mute, worklet: false };
}
function cleanupCaptureResources(session) {
  try { session._cancelAttempt?.(); } catch {}
  if (session._sourceListeners && session.source?.audio) {
    for (const [name, handler] of session._sourceListeners) { try { session.source.audio.removeEventListener(name, handler); } catch {} }
    session._sourceListeners = null;
  }
  if (session.tap) {
    const { node, mute, worklet } = session.tap;
    try { if (worklet) node.port.postMessage({ type: 'active', value: false }); } catch {}
    try { node.disconnect(); } catch {}
    try { mute.disconnect(); } catch {}
    session.tap = null;
  }
  if (session.source) {
    try { session.source.cleanup?.(); } catch {}
    session.source = null;
  }
}
function recordWorkerFailure(session, message) {
  if (session.cancelled) return;
  if (session.preparing) { try { session._readyReject?.(new Error(message || 'worker')); } catch {} return; }
  if (session.stopping || session.finishing) return;
  toast('La grabación se ha interrumpido.', 4500);
  finishRecording(session, { error: true });
}
function onRecordWorkerMessage(session, message) {
  if (!message) return;
  if (message.type === 'ready') { session._resolveReady?.(message); return; }
  if (message.type === 'chunk') { onRecordChunk(session, message.chunk); return; }
  if (message.type === 'done') { session._resolveDone?.(); return; }
  if (message.type === 'error') recordWorkerFailure(session, message.message);
}
function createRecordingWorker(session) {
  const worker = new Worker(new URL('../workers/recording.worker.js', import.meta.url), { type: 'module' });
  worker.onmessage = event => onRecordWorkerMessage(session, event.data);
  worker.onerror = event => { try { event.preventDefault?.(); } catch {} recordWorkerFailure(session, event.message); };
  return worker;
}
function initRecordingWorker(session, worker, sampleRate) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { session._resolveReady = null; session._readyReject = null; reject(new Error('worker-timeout')); }, 10000);
    session._resolveReady = message => { clearTimeout(timer); session._resolveReady = null; session._readyReject = null; resolve(message); };
    session._readyReject = error => { clearTimeout(timer); session._resolveReady = null; session._readyReject = null; reject(error); };
    worker.postMessage({ type: 'init', sampleRate: sampleRate || 48000, channels: 2, chunkMs: REC_CHUNK_MS });
  });
}
function onRecordChunk(session, chunk) {
  if (!chunk || !chunk.data) return;
  const seq = session.nextSeq++;
  const bytes = chunk.data.byteLength || 0;
  session.chunkSeq = seq + 1;
  session.totalSize += bytes;
  const startMs = Number(chunk.startMs) || 0;
  const durationMs = Number(chunk.durationMs) || 0;
  session.durationMs = Math.max(session.durationMs, startMs + durationMs);
  const chunkMime = chunk.mime || session.mime || 'audio/webm';
  session.chunkMime = chunkMime;
  session.writeChain = session.writeChain.then(async () => {
    if (session.storageFailed) return;
    await IDB.put(chunkKey(session.id, seq), chunk);
    const record = {
      id: session.id, name: session.station, created: session.createdAt || session.startedAt,
      durationMs: session.durationMs, size: session.totalSize, chunks: session.chunkSeq,
      mime: chunkMime, extension: chunkMime === 'audio/wav' ? 'wav' : 'webm',
      sampleRate: session.sampleRate, channels: session.channels, complete: false,
    };
    session.record = record;
    await upsertRecording(record);
    if (!session.pruned) {
      session.pruned = true;
      try { await pruneRecordings(); } catch {}
    }
  }).catch(error => {
    if (session.storageFailed) return;
    session.storageFailed = true;
    session.storageError = error;
    toast('No hay espacio suficiente para guardar esta grabación. Borra alguna o descárgala antes.', 6000);
    if (REC.session === session && !session.stopping && !session.finishing && !session.preparing) {
      try { stopRecording(); } catch {}
    }
  });
}
function cleanupCaptureSession(session) {
  session._resolveReady = null;
  session._readyReject = null;
  session._resolveDone = null;
  try { session._cancelAttempt?.(); } catch {}
  try { session.worker?.postMessage({ type: 'abort' }); } catch {}
  try { session.worker?.terminate(); } catch {}
  session.worker = null;
  cleanupCaptureResources(session);
  if (REC.session === session) { clearInterval(REC.timer); REC.timer = 0; REC.session = null; }
  syncRecordUI();
}
function abortPreparingSession(session) {
  session.cancelled = true;
  session.preparing = false;
  session.stopping = false;
  cleanupCaptureSession(session);
  session.finishing = true;
  session.finishPromise = Promise.resolve();
}
function finishRecording(session, options = {}) {
  if (session.finishPromise) return session.finishPromise;
  if (session.preparing) { stopRecording(); return Promise.resolve(); }
  session.stopping = true;
  session.finishing = true;
  syncRecordUI();
  const failed = !!options.error;
  session.finishPromise = (async () => {
    const worker = session.worker;
    if (worker && !failed) {
      await new Promise(resolve => {
        let settled = false;
        const finish = () => { if (settled) return; settled = true; session._resolveDone = null; clearTimeout(timer); resolve(); };
        const timer = setTimeout(finish, 5000);
        session._resolveDone = finish;
        try { worker.postMessage({ type: 'stop' }); } catch { finish(); }
      });
    }
    try { worker?.terminate(); } catch {}
    session.worker = null;
    await session.writeChain.catch(() => {});
    cleanupCaptureResources(session);
    if (REC.session === session) { clearInterval(REC.timer); REC.timer = 0; REC.session = null; }
    if (session.storageFailed) {
      for (let i = 0; i < session.chunkSeq; i++) { try { await IDB.del(chunkKey(session.id, i)); } catch {} }
      try { await deleteRecordingRecord(session.id); } catch {}
    } else if (session.chunkSeq > 0) {
      const mime = session.chunkMime || session.mime || 'audio/webm';
      const record = {
        ...(session.record || {}),
        id: session.id, name: session.station, created: session.createdAt || session.startedAt,
        durationMs: session.durationMs, size: session.totalSize, chunks: session.chunkSeq,
        mime, extension: mime === 'audio/wav' ? 'wav' : 'webm',
        sampleRate: session.sampleRate, channels: session.channels, complete: true,
      };
      try {
        await upsertRecording(record);
        await pruneRecordings();
        window.dispatchEvent(new CustomEvent('radio:recordings-changed'));
        if (!failed) toast('Grabación guardada en este dispositivo.');
        else toast('Se ha guardado la parte grabada.', 4500);
      } catch {
        try { await deleteRecordingRecord(session.id); } catch {}
        toast('No hay espacio suficiente para guardar esta grabación. Borra alguna o descárgala antes.', 5500);
      }
    } else if (!failed && !session.cancelled) {
      toast('No se pudo capturar audio de esta señal.', 4500);
    }
    syncRecordUI();
  })();
  return session.finishPromise;
}
async function startRecording() {
  if (REC.session) return;
  if (PLAYER_LOCKS.sleep) return toast('Cancela el temporizador antes de grabar');
  if (!recordingProxyReady()) return toast('Configura un proxy CORS en Opciones para activar la grabación');
  if (!S.current) return toast('Elige una emisora primero');
  if (!audio || audio.paused) return toast('Pulsa ▶ para empezar a escuchar y vuelve a intentarlo');
  const ctx = ensureAudioContext();
  const session = {
    id: crypto.randomUUID?.() || String(Date.now()) + '-' + Math.random().toString(36).slice(2, 8),
    station: S.current.n, stationId: S.current.id, createdAt: Date.now(), startedAt: Date.now(),
    pausedAt: 0, pausedTotal: 0, paused: false, preparing: true, stopping: false, finishing: false,
    cancelled: false, worker: null, tap: null, source: null, nextSeq: 0, chunkSeq: 0, totalSize: 0,
    durationMs: 0, mime: '', chunkMime: '', extension: '', sampleRate: ctx.sampleRate || 48000, channels: 2,
    writeChain: Promise.resolve(), storageFailed: false, storageError: null, record: null,
  };
  REC.session = session;
  clearInterval(REC.timer);
  REC.timer = setInterval(tickRecordClock, 500);
  syncRecordUI();
  const acquisition = acquireCaptureSource(session);
  acquisition.catch(() => {});
  try {
    const info = await getStorageInfo();
    if (session.cancelled || REC.session !== session) return;
    if (info) {
      toast(`💾 Espacio libre: ${formatBytes(info.free)}`);
      if (info.free < REC_MIN_FREE) {
        session.cancelled = true;
        try { session._cancelAttempt?.(); } catch {}
        abortPreparingSession(session);
        return toast('No hay espacio suficiente para grabar. Borra alguna grabación o descárgala antes.', 5500);
      }
    }
  } catch {}
  if (session.cancelled || REC.session !== session) return;
  if (!S.current || !audio || audio.paused) {
    abortPreparingSession(session);
    return toast('Pulsa ▶ para empezar a escuchar y vuelve a intentarlo');
  }
  try {
    const source = await acquisition;
    if (session.cancelled || REC.session !== session) { source?.cleanup?.(); throw new Error('cancelled'); }
    if (!source) throw new Error('no-capture');
    session.source = source;
    const worker = createRecordingWorker(session);
    session.worker = worker;
    const info = await initRecordingWorker(session, worker, ctx.sampleRate || 48000);
    if (session.cancelled || REC.session !== session) throw new Error('cancelled');
    session.mime = info.mime || 'audio/webm';
    session.chunkMime = session.mime;
    session.extension = session.mime === 'audio/wav' ? 'wav' : 'webm';
    session.sampleRate = info.sampleRate || ctx.sampleRate || 48000;
    session.channels = info.channels || 2;
    session.tap = await setupCaptureTap(session, ctx, source.srcNode);
    if (session.cancelled || REC.session !== session) throw new Error('cancelled');
    if (source.hidden && source.audio) {
      const interrupted = () => {
        if (REC.session !== session || session.stopping || session.finishing || session.cancelled) return;
        toast('La grabación se ha interrumpido.', 4500);
        finishRecording(session, { error: true });
      };
      source.audio.addEventListener('ended', interrupted);
      source.audio.addEventListener('error', interrupted);
      session._sourceListeners = [['ended', interrupted], ['error', interrupted]];
    }
    try { await ctx.resume?.(); } catch {}
    if (session.cancelled || REC.session !== session) throw new Error('cancelled');
    session.startedAt = Date.now();
    session.createdAt = session.startedAt;
    session.preparing = false;
    syncRecordUI();
  } catch (error) {
    if (session.cancelled || error?.message === 'cancelled') { abortPreparingSession(session); return; }
    abortPreparingSession(session);
    if (['no-capture', 'signal', 'timeout', 'audio', 'hls', 'worker-timeout', 'worker'].includes(error?.message)) toast('No se pudo capturar el audio de esta emisora. Prueba con otra o configura el proxy local en Opciones.', 6000);
    else toast('No se pudo iniciar la grabación. Inténtalo de nuevo.', 5000);
  }
}
function stopRecording() {
  const session = REC.session; if (!session) return;
  if (session.preparing) {
    session.cancelled = true;
    try { session._cancelAttempt?.(); } catch {}
    try { session._readyReject?.(new Error('cancelled')); } catch {}
    abortPreparingSession(session);
    return;
  }
  return finishRecording(session);
}
async function stopRecordingAndWait() {
  const session = REC.session; if (!session) return;
  if (session.preparing) {
    stopRecording();
    for (let i = 0; i < 80 && REC.session === session; i++) await new Promise(resolve => setTimeout(resolve, 50));
    return;
  }
  await finishRecording(session);
}
function toggleRecordPause() {
  const session = REC.session; if (!session || session.preparing || session.stopping || session.finishing) return;
  if (!session.paused) {
    session.paused = true; session.pausedAt = Date.now();
    try { if (session.tap?.worklet) session.tap.node.port.postMessage({ type: 'active', value: false }); } catch {}
    try { session.worker?.postMessage({ type: 'flush' }); } catch {}
  } else {
    session.paused = false;
    session.pausedTotal += Date.now() - session.pausedAt; session.pausedAt = 0;
    try { if (session.tap?.worklet) session.tap.node.port.postMessage({ type: 'active', value: true }); } catch {}
  }
  syncRecordUI();
}
$('#btnRecord').onclick = () => { if (PLAYER_LOCKS.sleep) return; if (REC.session) stopRecording(); else startRecording(); };
$('#btnRecordPause').onclick = toggleRecordPause;
$('#btnRecordStop').onclick = stopRecording;
syncRecordUI();

setBtn(); updateFavBtn(); updateVol(); refreshStatus();

let swReg = null, swReloadPending = false, swReloading = false;
function audioBusyNow() {
  try {
    if (wantsOn()) return true;
    const pod = document.getElementById('podAudio');
    return !!(pod && !pod.paused && !pod.ended);
  } catch { return false; }
}
function swReloadIfIdle() {
  if (!swReloadPending || swReloading || audioBusyNow()) return;
  swReloading = true;
  location.reload();
}
async function checkAppUpdate() {
  try { if (swReg) await swReg.update(); } catch {}
  swReloadIfIdle();
  try {
    if (window.AndroidRadio?.checkUpdate) window.AndroidRadio.checkUpdate();
  } catch {}
}
window.__miRadioCheckUpdate = checkAppUpdate;
if ('serviceWorker' in navigator && import.meta.env.PROD && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  const base = import.meta.env.BASE_URL || '/';
  window.addEventListener('load', () => {
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register(`${base}sw.js`, { scope: base, updateViaCache: 'none' }).then(reg => {
      swReg = reg;
      const activateWaiting = worker => { try { if (worker) worker.postMessage('SKIP_WAITING'); } catch {} };
      activateWaiting(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const worker = reg.installing;
        if (!worker) return;
        worker.addEventListener('statechange', () => {
          if (worker.state === 'installed' && navigator.serviceWorker.controller) activateWaiting(worker);
        });
      });
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!hadController) return;
        swReloadPending = true;
        swReloadIfIdle();
      });
      const check = () => reg.update().catch(() => {});
      setInterval(check, 15 * 60e3);
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { checkAppUpdate(); } });
      window.addEventListener('focus', checkAppUpdate);
      window.addEventListener('pageshow', checkAppUpdate);
      window.addEventListener('online', checkAppUpdate);
      document.addEventListener('pause', () => setTimeout(swReloadIfIdle, 3000), true);
      document.addEventListener('ended', () => setTimeout(swReloadIfIdle, 1000), true);
    }).catch(() => {});
  }, { once: true });
}

function nowLine() {
  $$('.card .csong').forEach(e => e.remove());
  const line = S.nowSong ? '🎵 ' + S.nowSong : (curProg() ? '🎙️ ' + curProg() : '');
  if (!S.current || !line) return;
  $$(`.card[data-id="${S.current.id}"]`).forEach(c => {
    const sub = c.querySelector('.csub'); if (!sub) return;
    const d = document.createElement('div'); d.className = 'csong'; d.textContent = line;
    sub.after(d);
  });
}

/* ---------- Radio Browser (logos, país, región) ---------- */
const RB_BASES = ['https://de1.api.radio-browser.info', 'https://de2.api.radio-browser.info', 'https://fi1.api.radio-browser.info', 'https://nl1.api.radio-browser.info'];
let rbBase = null;
async function fj(url, ms = 7000) {
  const r = await pfetch(url, { headers: { Accept: 'application/json, text/plain, */*' } }, ms, 'api');
  if (!r.ok) throw new Error('http ' + r.status);
  return await r.json();
}
async function rb(path) {
  const order = (rbBase ? [rbBase, ...RB_BASES.filter(b => b !== rbBase)] : RB_BASES).slice(0, 3);
  for (const b of order) { try { const j = await fj(b + path, 6000); rbBase = b; return j; } catch {} }
  return null;
}
function knownCountries() { const m = new Map(); for (const s of S.all) if (s.p) m.set(norm(s.p), s.p); return m; }
function countryName(cc) {
  cc = String(cc || '').toUpperCase(); if (cc.length !== 2) return '';
  let es = '', en = '';
  try { es = new Intl.DisplayNames(['es'], { type: 'region' }).of(cc); } catch {}
  try { en = new Intl.DisplayNames(['en'], { type: 'region' }).of(cc); } catch {}
  const have = knownCountries();
  for (const x of [es, en]) { const hit = x && have.get(norm(x)); if (hit) return hit; }
  return es || en || '';
}
const mapKnownCountry = name => knownCountries().get(norm(name)) || name || '';
const countryOk = (c, p) => { const np = norm(p); return norm(c.country) === np || norm(countryName(c.countrycode)) === np; };

async function rbCandidates({ n, s, p }) {
  let net = false; const out = [];
  if (s) {
    const j = await rb('/json/stations/byurl?url=' + encodeURIComponent(s));
    if (Array.isArray(j)) { net = true; out.push(...j.map(c => ({ ...c, _sc: 20 }))); }
  }
  if (!out.length || !out.some(c => c.favicon)) {
    const j = await rb('/json/stations/search?hidebroken=true&limit=15&order=votes&reverse=true&name=' + encodeURIComponent(n));
    if (Array.isArray(j)) {
      net = true; const nn = norm(n);
      for (const c of j) {
        const cn = norm(c.name); let sc;
        if (cn === nn) sc = 10; else if (Math.min(cn.length, nn.length) >= 4 && (cn.includes(nn) || nn.includes(cn))) sc = 5; else continue;
        if (c.favicon) sc += 2; if (p && countryOk(c, p)) sc += 3;
        out.push({ ...c, _sc: sc + Math.min(2, Math.log10(1 + (c.votes || 0)) / 2) });
      }
    }
  }
  return net ? out.sort((a, b) => b._sc - a._sc) : null;
}
async function rbLogo(st) {
  const c = await rbCandidates(st); if (c === null) return null;
  const f = c.find(x => x.favicon); if (!f) return '';
  let u = String(f.favicon).trim(); if (u.startsWith('http://')) u = 'https://' + u.slice(7);
  return /^https?:\/\//i.test(u) ? u : '';
}

/* ---------- Logos de las emisoras ---------- */
const LOGO = { cache: {}, ok: new Map(), pend: new Map(), q: [], run: 0, saveT: null, io: null, cancel: false };
async function loadLogoCache() { LOGO.cache = (await IDB.get('logos')) || {}; }
function saveLogosSoon() { clearTimeout(LOGO.saveT); LOGO.saveT = setTimeout(() => IDB.set('logos', LOGO.cache), 2000); }
function pumpLogos() {
  while (LOGO.run < 3 && LOGO.q.length) {
    const { st, res, stale } = LOGO.q.shift();
    if (stale && stale()) { res(null); continue; }
    LOGO.run++;
    rbLogo(st).then(u => { if (u !== null) { LOGO.cache[st.id] = u; saveLogosSoon(); } res(u); })
      .catch(() => res(null)).finally(() => { LOGO.run--; pumpLogos(); });
  }
}
function logoLookup(st, stale) {
  if (st.yt) return Promise.resolve('');
  if (LOGO.cache[st.id] !== undefined) return Promise.resolve(LOGO.cache[st.id]);
  if (LOGO.pend.has(st.id)) return LOGO.pend.get(st.id);
  const p = new Promise(res => { LOGO.q.push({ st, res, stale }); pumpLogos(); }).then(u => { LOGO.pend.delete(st.id); return u; });
  LOGO.pend.set(st.id, p); return p;
}
function tryImgRaw(src, min = 16, ms = 7000) {
  return new Promise(res => {
    const i = new Image(); i.referrerPolicy = 'no-referrer';
    const t = setTimeout(() => { i.onload = i.onerror = null; res(null); }, ms);
    i.onload = () => { clearTimeout(t); const w = i.naturalWidth; res((w >= min || (w === 0 && /\.svg(\?|$)/i.test(src))) ? { u: src, big: w >= 100 } : null); };
    i.onerror = () => { clearTimeout(t); res(null); };
    i.src = src;
  });
}
async function tryImg(u, min = 16, ms = 7000) {
  const raw = String(u || '').trim(); if (!raw) return null;
  const src = qualityImageUrl(raw, 'logo');
  let h = await tryImgRaw(src, min, ms);
  if (!h && src !== raw) h = await tryImgRaw(raw, min, ms);
  return h ? { ...h, raw } : null;
}
async function firstLoadable(cands) { for (const c of cands) { const h = await tryImg(c.u, c.min); if (h) return h; } return null; }
function siteIcons(st, low = false) {
  const hs = host(st.w); if (!hs || /onlineradiobox\./i.test(hs)) return [];
  if (low) return [
    { u: `https://t1.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&url=${encodeURIComponent('https://' + hs)}&size=32`, min: 16 },
    { u: `https://icons.duckduckgo.com/ip3/${hs}.ico`, min: 16 }
  ];
  return [
    { u: `https://${hs}/apple-touch-icon.png`, min: 57 },
    { u: `https://t1.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&url=${encodeURIComponent('https://' + hs)}&size=256`, min: 32 },
    { u: `https://icons.duckduckgo.com/ip3/${hs}.ico`, min: 16 }
  ];
}
function showLogo(img, h) { img.src = h.u; img.classList.toggle('big', !!h.big); img.classList.add('ok'); }
async function hydrateImg(img) {
  const id = img.dataset.sid, st = stationById(id); if (!st) return;
  const mem = LOGO.ok.get(id); if (mem) { showLogo(img, mem); if (mem.rb) return; }
  const tok = img._tok = {}, alive = () => img._tok === tok && img.isConnected;
  const low = isDataSaver();
  const cached = low ? undefined : LOGO.cache[id];
  if (!mem) {
    const cands = []; if (cached) cands.push({ u: cached, min: 24 });
    cands.push(...siteIcons(st, low));
    const hit = await firstLoadable(cands);
    if (hit) { if (cached && hit.raw === cached) hit.rb = true; LOGO.ok.set(id, hit); if (alive()) showLogo(img, hit); if (hit.rb) return; }
  }
  if (cached === undefined && !low) {
    const u = await logoLookup(st, () => !alive());
    if (u) { const h = await tryImg(u, 24); if (h) { h.rb = true; LOGO.ok.set(id, h); if (alive()) showLogo(img, h); } }
  }
}
function observeLogos(root) {
  const imgs = [...root.querySelectorAll('img.lg')];
  if (!imgs.length) return;
  if (!('IntersectionObserver' in window)) { imgs.forEach(hydrateImg); return; }
  if (!LOGO.io) LOGO.io = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return; LOGO.io.unobserve(e.target);
    if (e.target.matches?.('img.lg')) hydrateImg(e.target);
  }), { root: null, rootMargin: '400px' });
  const h = window.innerHeight || document.documentElement.clientHeight || 0;
  imgs.forEach(img => {
    LOGO.io.observe(img);
    const r = img.getBoundingClientRect();
    if (r.bottom < -400 || r.top > h + 400) return;
    LOGO.io.unobserve(img);
    hydrateImg(img);
  });
}
let batchRun = false;
async function batchLogos() {
  if (batchRun) { LOGO.cancel = true; return toast('Deteniendo…'); }
  const list = S.view.filter(s => LOGO.cache[s.id] === undefined);
  closeModals();
  if (!list.length) return toast('Todas las emisoras de esta lista ya tienen su logo buscado');
  batchRun = true; LOGO.cancel = false; let i = 0, done = 0, found = 0;
  toast(`🖼️ Buscando ${fmtN(list.length)} logos en segundo plano…`, 3500);
  const tick = () => { $('#subtitle').textContent = `🖼️ Buscando logos… ${fmtN(done)}/${fmtN(list.length)} · ${fmtN(found)} encontrados`; };
  const worker = async () => {
    while (!LOGO.cancel && i < list.length) {
      const st = list[i++]; const u = await logoLookup(st); done++; if (u) found++; if (done % 10 === 0) tick();
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  batchRun = false; setSubtitle(); renderGrid(true);
  toast(LOGO.cancel ? `Búsqueda detenida · ${fmtN(found)} logos encontrados` : `✅ Logos listos: ${fmtN(found)} encontrados de ${fmtN(list.length)}`, 5000);
}
$('#oLogos').onclick = batchLogos;
$('#oLogosClr').onclick = () => { LOGO.cache = {}; LOGO.ok.clear(); IDB.del('logos'); closeModals(); renderGrid(true); toast('Logos guardados olvidados'); };

/* ---------- Detectar ciudad y país de una emisora nueva ---------- */
async function reversePlace(lat, lon) {
  const j = await fj(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=14&addressdetails=1&accept-language=es&lat=${lat}&lon=${lon}`, 10000);
  const a = j?.address || {};
  return {
    city: a.city || a.town || a.village || a.municipality || a.hamlet || a.city_district || a.suburb || a.borough || a.county || '',
    countryCode: String(a.country_code || '').toUpperCase(),
  };
}
async function reverseCity(lat, lon) {
  return (await reversePlace(lat, lon)).city;
}
async function persistUserPosition(position) {
  userLocation = saveGpsPosition(position);
  if (S.tab === 'local') applyFilters(true);
  toast('📍 Ubicación GPS guardada. Buscando el nombre de tu ciudad…', 4000);
  try {
    const place = await reversePlace(position.coords.latitude, position.coords.longitude);
    userLocation = saveGpsPosition(position, place);
    if (S.tab === 'local') applyFilters(true);
    toast(`📍 ${[userLocation.city, countryDisplayName(userLocation.countryCode)].filter(Boolean).join(' · ') || 'Ubicación GPS guardada'}`, 4500);
  } catch {
    toast('📍 Coordenadas guardadas. No se pudo consultar el nombre de la ciudad; las radios cercanas ya están ordenadas por distancia.', 6000);
  }
  return userLocation;
}
async function refreshUserGps() {
  const button = $('#localLocate');
  if (button) button.disabled = true;
  try {
    const position = await requestUserPosition();
    await persistUserPosition(position);
  } catch (error) {
    toast(geolocationErrorMessage(error), 6500);
  } finally {
    if (button) button.disabled = false;
  }
}
const NOT_CC = new Set(['fm', 'am', 'tv', 'io', 'co', 'me', 'cc', 'ws', 'to', 'ly', 'ai', 'gg', 'sh', 'nu', 'tk', 'ml', 'cf', 'ga', 'gq', 'vc', 'sx', 'cx']);
function tldCountry(u) {
  const h = host(u); if (!h) return ''; const t = h.split('.').pop().toLowerCase();
  if (t.length !== 2 || NOT_CC.has(t)) return '';
  return countryName(t === 'uk' ? 'GB' : t);
}
async function ipPlace(streamUrl) {
  const h = host(streamUrl); if (!h) return null;
  let ip = /^\d+\.\d+\.\d+\.\d+$/.test(h) ? h : '';
  if (!ip) { const d = await fj('https://dns.google/resolve?name=' + encodeURIComponent(h) + '&type=A', 6000); ip = (d.Answer || []).find(a => a.type === 1)?.data || ''; }
  if (!ip) return null;
  const g = await fj('https://ipwho.is/' + ip, 6000); if (!g || g.success === false) return null;
  return { c: g.city || '', p: (g.country_code && countryName(g.country_code)) || mapKnownCountry(g.country) };
}
async function detectPlace({ n, s, w }) {
  const out = { c: '', p: '', approx: false, lat: null, lon: null };
  const rbc = await rbCandidates({ n, s, p: '' }).catch(() => null), top = rbc && rbc[0];
  if (top) {
    out.lat = geoNumber(top.geo_lat, -90, 90); out.lon = geoNumber(top.geo_long, -180, 180);
    const solid = top._sc >= 20;
    if (top.countrycode) { out.p = countryName(top.countrycode) || top.country || ''; if (out.p && !solid) out.approx = true; }
    if (!out.c && out.lat !== null && out.lon !== null) { out.c = await reverseCity(out.lat, out.lon).catch(() => ''); if (out.c && !solid) out.approx = true; }
  }
  if (!out.p) out.p = tldCountry(w) || tldCountry(s);
  if (!out.c && top?.state) out.c = top.state;
  if (!out.c || !out.p) {
    const ip = await ipPlace(s).catch(() => null);
    if (ip) { if (!out.c && ip.c) { out.c = ip.c; out.approx = true; } if (!out.p && ip.p) { out.p = ip.p; out.approx = true; } }
  }
  return out;
}
async function autoLocate(id) {
  const c = S.custom.find(x => x.id === id); if (!c) return;
  const r = await detectPlace(c);
  const cc = S.custom.find(x => x.id === id); if (!cc) return;
  if (r.c) cc.c = r.c; if (r.p) { cc.p = r.p; cc.cc = countryCode(r.p).toUpperCase(); }
  if (r.lat !== null && r.lon !== null) { cc.lat = r.lat; cc.lon = r.lon; }
  LS.set('custom', S.custom); rebuild();
  toast(r.c || r.p ? `📍 ${[r.c, r.p].filter(Boolean).join(' · ')}${r.approx ? ' (aprox.)' : ''}` : '📍 No he podido detectar la ubicación', 5000);
}

/* ---------- Panel "Ahora suena" ---------- */
const ART = new Map();
/* Imágenes de artistas: Wikipedia/Wikimedia (API libre con CORS) y respaldos de catálogos abiertos. */
const ARTIST_ART = new Map();
const ARTIST_PENDING = new Map();
let artistArtDisk, artistArtSaveT;
async function artistArtStore() {
  if (!artistArtDisk) {
    try { artistArtDisk = (await IDB.get('artistArt')) || {}; } catch { artistArtDisk = {}; }
  }
  return artistArtDisk;
}
function saveArtistArtSoon() {
  clearTimeout(artistArtSaveT);
  artistArtSaveT = setTimeout(() => { if (artistArtDisk) IDB.set('artistArt', artistArtDisk).catch(() => {}); }, 800);
}
function pickWikiArtistImage(payload, key) {
  const pages = Object.values(payload?.query?.pages || {}).sort((a, b) => (a.index || 0) - (b.index || 0));
  const bad = /\b(album|song|single|film|tv series|television series|disambiguation|discography|soundtrack)\b/i;
  for (const page of pages) {
    const url = page?.thumbnail?.source;
    if (!url) continue;
    const title = norm(page.title || '');
    const base = title.replace(/\s*\(.*?\)\s*/g, '').trim();
    if (bad.test(page.title || '') && !base.includes(key)) continue;
    if (title.includes(key) || (base && key.includes(base))) return url;
  }
  return '';
}
async function artistImage(name) {
  const key = norm(name);
  if (!key || key.length < 2) return '';
  if (ARTIST_ART.has(key)) return ARTIST_ART.get(key);
  if (ARTIST_PENDING.has(key)) return ARTIST_PENDING.get(key);
  const low = isDataSaver();
  const task = (async () => {
    const store = await artistArtStore();
    let art = String(store[key] || '');
    if (!art) {
      try {
        const wikiUrl = 'https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrnamespace=0&gsrlimit=6&gsrsearch='
          + encodeURIComponent(name) + `&prop=pageimages&piprop=thumbnail&pithumbsize=${low ? 240 : 600}&pilimit=6`;
        art = pickWikiArtistImage(await fj(wikiUrl, 7000), key);
      } catch {}
    }
    if (!art) {
      try {
        const j = await fj('https://itunes.apple.com/search?media=music&entity=album&limit=5&term=' + encodeURIComponent(name), 6000);
        const results = Array.isArray(j.results) ? j.results : [];
        const pick = results.find(row => norm(row.artistName || '') === key) || results[0];
        if (pick?.artworkUrl100) art = low ? pick.artworkUrl100 : pick.artworkUrl100.replace('100x100', '600x600');
      } catch {}
    }
    if (!art) {
      try {
        const j = await fj('https://api.deezer.com/search/artist?limit=4&q=' + encodeURIComponent(name), 5000);
        const results = Array.isArray(j.data) ? j.data : [];
        const pick = results.find(row => norm(row.name || '') === key) || results[0];
        art = low
          ? (pick?.picture_small || pick?.picture_medium || '')
          : (pick?.picture_xl || pick?.picture_big || pick?.picture_medium || '');
      } catch {}
    }
    if (art) {
      store[key] = art;
      saveArtistArtSoon();
    }
    art = qualityImageUrl(art, 'artist');
    ARTIST_ART.set(key, art);
    return art;
  })().finally(() => ARTIST_PENDING.delete(key));
  ARTIST_PENDING.set(key, task);
  return task;
}
function hydrateArtistArt(root, items) {
  if (!root || !Array.isArray(items) || !items.length) return;
  for (const item of items) {
    if (!item || item.art) continue;
    const name = item.name || item.query || '';
    const key = norm(name);
    if (!key) continue;
    artistImage(name).then(url => {
      if (!url) return;
      item.art = url;
      root.querySelectorAll('[data-artist-key]').forEach(el => {
        if (el.dataset.artistKey !== key) return;
        if (el.classList.contains('musicCard')) {
          const cover = el.querySelector('.musicCover');
          if (cover && !cover.querySelector('img.musicArt')) {
            cover.insertAdjacentHTML('beforeend', `<img class="musicArt" src="${esc(url)}" alt="" loading="lazy" referrerpolicy="no-referrer">`);
          }
        } else {
          const hart = el.querySelector('.hart');
          if (hart) hart.innerHTML = hartInner({ song: name, art: url });
        }
      });
    }).catch(() => {});
  }
}
async function songArt(song) {
  const key = norm(song); if (ART.has(key)) return ART.get(key);
  let art = '';
  const low = isDataSaver();
  try {
    const term = song.replace(/\(.*?\)|\[.*?\]/g, ' ').replace(/\s+/g, ' ').trim();
    const j = await fj('https://itunes.apple.com/search?media=music&entity=song&limit=5&term=' + encodeURIComponent(term), 6000);
    const sn = norm(song).replace(/[^a-z0-9 ]/g, ' ');
    for (const r of (j.results || [])) {
      const tn = norm(r.trackName || '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
      if (tn.length >= 3 && sn.includes(tn) && r.artworkUrl100) { art = low ? r.artworkUrl100 : r.artworkUrl100.replace('100x100', '600x600'); break; }
    }
  } catch { ART.delete(key); return ''; }
  ART.set(key, art); return art;
}
async function fetchArt(t) {
  const a = await songArt(t); if (!a) return;
  const h = S.hist.find(x => x.song === t && !x.art); if (h) { h.art = a; IDB.set(hKey(), S.hist); }
  if (S.nowSong === t) { if (!S.nowArt) { S.nowArt = a; updatePlayerUI(); } } else renderNp();
}

const lyrAttrs = x => {
  const p = (x.title || x.artist) ? { artist: x.artist || '', title: x.title || '' } : splitSong(x.song);
  return `data-lyr data-a="${esc(p.artist)}" data-t="${esc(p.title)}"`;
};
const LYR = { mem: new Map(), pend: new Map(), disk: null, saveT: null, tok: 0 };
const LYR_MAX = 200;
async function lyrDisk() { if (!LYR.disk) LYR.disk = (await IDB.get('lyrics')) || {}; return LYR.disk; }
function lyrSaveSoon() { clearTimeout(LYR.saveT); LYR.saveT = setTimeout(() => { const d = LYR.disk; if (!d) return; const ks = Object.keys(d); if (ks.length > LYR_MAX) ks.sort((a, b) => d[a].t - d[b].t).slice(0, ks.length - LYR_MAX).forEach(k => delete d[k]); IDB.set('lyrics', d); }, 1500); }
const lyrClean = t => String(t || '').replace(/\(.*?\)|\[.*?\]/g, ' ').replace(/\s+(?:feat\.?|ft\.?|featuring)\s+.*$/i, '').replace(/\s+/g, ' ').trim();
const lyrMainArtist = a => String(a || '').split(/\s+(?:feat\.?|ft\.?|featuring|con|with|x)\s+|\s*[,;\/]\s*/i)[0].trim();
const lyrTidy = t => String(t || '').replace(/\r\n?/g, '\n').replace(/\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\]/g, '').replace(/\n{3,}/g, '\n\n').trim();
async function jget(u, ms) { return JSON.parse(await getTxt(u, ms)); }
async function lyrOvh(a, t) {
  if (!a || !t) return '';
  const j = await jget(`https://api.lyrics.ovh/v1/${encodeURIComponent(a)}/${encodeURIComponent(t)}`, 8000);
  return lyrTidy(j.lyrics);
}
function lrcPick(it) { if (!it) return ''; if (it.instrumental) return '♪ Instrumental'; return lyrTidy(it.plainLyrics) || lyrTidy(it.syncedLyrics); }
async function lyrLrclib(a, t) {
  if (a) { try { const x = lrcPick(await jget(`https://lrclib.net/api/get?artist_name=${encodeURIComponent(a)}&track_name=${encodeURIComponent(t)}`, 8000)); if (x) return x; } catch {} }
  const arr = await jget('https://lrclib.net/api/search?q=' + encodeURIComponent((a ? a + ' ' : '') + t), 8000);
  const nt = norm(t), na = norm(a);
  for (const it of (Array.isArray(arr) ? arr : [])) {
    const tn = norm(it.trackName || ''), an = norm(it.artistName || '');
    if (!tn || !(tn.includes(nt) || nt.includes(tn))) continue;
    if (na && an && !(an.includes(na) || na.includes(an))) continue;
    const x = lrcPick(it); if (x) return x;
  }
  return '';
}
async function findLyrics(artist, title) {
  const t = lyrClean(title) || title, arts = [...new Set([artist, lyrMainArtist(artist)].filter(Boolean))];
  if (!arts.length) arts.push('');
  for (const a of arts) {
    try { const x = await lyrOvh(a, t); if (x) return { text: x, src: 'lyrics.ovh' }; } catch {}
    try { const x = await lyrLrclib(a, t); if (x) return { text: x, src: 'LRCLIB' }; } catch {}
  }
  return null;
}
async function getLyrics(artist, title) {
  const key = norm(artist) + '|' + norm(title);
  if (LYR.mem.has(key)) return LYR.mem.get(key);
  const d = await lyrDisk();
  if (d[key]) { d[key].t = Date.now(); LYR.mem.set(key, d[key]); return d[key]; }
  if (LYR.pend.has(key)) return LYR.pend.get(key);
  const pr = findLyrics(artist, title).then(r => {
    LYR.pend.delete(key); LYR.mem.set(key, r);
    if (r) { d[key] = { text: r.text, src: r.src, t: Date.now() }; lyrSaveSoon(); }
    return r;
  });
  LYR.pend.set(key, pr); return pr;
}
async function openLyrics(artist, title) {
  if (!title && !artist) return;
  const my = ++LYR.tok, q = encodeURIComponent((artist ? artist + ' ' : '') + title + ' letra');
  $('#lyrTitle').textContent = title || artist; $('#lyrArtist').textContent = title ? artist : '';
  $('#lyrBody').innerHTML = '<p class="text-sm text-slate-400 mt-4">🎤 Buscando la letra…</p>';
  openModal('mLyr');
  const r = await getLyrics(artist, title);
  if (my !== LYR.tok) return;
  $('#lyrBody').innerHTML = r
    ? `<div class="flex gap-2 mt-3"><button class="btn" id="lyrCopy">📋 Copiar</button><a class="btn" href="https://www.google.com/search?q=${q}" target="_blank" rel="noopener noreferrer">🔎 Google</a></div>
       <pre class="lyr">${esc(r.text)}</pre><p class="text-[length:calc(11px_*_var(--font-scale))] text-slate-500 mt-3">Fuente: ${esc(r.src)}</p>`
    : `<p class="text-sm text-slate-300 mt-4">No se ha encontrado la letra de esta canción en lyrics.ovh ni en LRCLIB.</p>
       <a class="row" href="https://www.google.com/search?q=${q}" target="_blank" rel="noopener noreferrer">🔎 Buscarla en Google</a>`;
  const c = $('#lyrCopy'); if (c) c.onclick = () => navigator.clipboard?.writeText(`${title}${artist ? ' - ' + artist : ''}\n\n${r.text}`).then(() => toast('Letra copiada'), () => toast('No se pudo copiar'));
}
document.addEventListener('click', e => { const l = e.target.closest('[data-lyr]'); if (l) openLyrics(l.dataset.a || '', l.dataset.t || ''); });
const isLiked = song => S.liked.some(x => x.song === song);
function toggleLike() {
  const song = S.nowSong; if (!song || !S.current) return;
  const i = S.liked.findIndex(x => x.song === song);
  if (i >= 0) S.liked.splice(i, 1); else S.liked.unshift({ t: Date.now(), song, artist: S.nowArtist || '', title: S.nowTitle || '', st: S.current.n, sid: S.current.id, art: S.nowArt || '' });
  LS.set('liked', S.liked); $('#nLiked').textContent = S.liked.length ? `(${S.liked.length})` : '';
  renderNp(); if (S.tab === 'mis') renderHistory();
  toast(i >= 0 ? 'Quitada de Mis canciones' : '❤️ Guardada en Mis canciones');
}
function npHtml(modal) {
  const st = S.current;
  if (!st) return `${modal ? '<div class="flex"><button class="btn ml-auto" data-npclose>✕</button></div>' : ''}<div class="text-center text-slate-400 py-10"><div class="text-5xl mb-2">📻</div>Elige una emisora</div>`;
  const c = coverInner(st), song = S.nowSong, q = encodeURIComponent(song || '');
  const cover = (song && S.nowArt) ? `<img class="npart" src="${esc(qualityImageUrl(S.nowArt, 'art'))}" referrerpolicy="no-referrer" alt="">` : `<div class="cover npcover" style="--h:${c.h}">${c.html}</div>`;
  const liked = song && isLiked(song);
  const btns = song ? `<div class="npbtns">
      <button class="npb" data-np="like">${liked ? '❤️ Te gusta' : '♡ Me gusta'}</button>
      <button class="npb letra" ${lyrAttrs({ song, artist: S.nowArtist, title: S.nowTitle })}>🎤 Letra</button>
      <a class="npb sp" href="https://open.spotify.com/search/${q}" target="_blank" rel="noopener noreferrer" aria-label="Buscar ${esc(song)} en Spotify">${SPOTIFY_ICON}<span>Spotify</span></a>
      <a class="npb yt" href="https://music.youtube.com/search?q=${q}" target="_blank" rel="noopener noreferrer" aria-label="Buscar ${esc(song)} en YouTube Music">${YOUTUBE_ICON}<span>YouTube Music</span></a>
      </div>` : '';
  const rows = S.hist.slice(0, 14).map(x => `<div class="nprow">
      ${x.art ? `<img class="npth" src="${esc(qualityImageUrl(x.art, 'art'))}" referrerpolicy="no-referrer" alt="">` : `<div class="npth">${esc((x.song.match(/[\p{L}\p{N}]/u) || ['♪'])[0].toUpperCase())}</div>`}
      <div class="min-w-0 flex-1"><div class="text-sm font-semibold truncate" title="${esc(x.song)}">${esc(x.song)}</div>
      <div class="text-xs text-slate-400 truncate">${esc(x.st)} · ${new Date(x.t).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}</div></div>
      <button ${lyrAttrs(x)} title="Letra">🎤</button>
      <a href="https://open.spotify.com/search/${encodeURIComponent(x.song)}" target="_blank" rel="noopener noreferrer" title="Spotify" aria-label="Buscar ${esc(x.song)} en Spotify">${SPOTIFY_ICON}</a>
      <a href="https://music.youtube.com/search?q=${encodeURIComponent(x.song)}" target="_blank" rel="noopener noreferrer" title="YouTube Music" aria-label="Buscar ${esc(x.song)} en YouTube Music">${YOUTUBE_ICON}</a></div>`).join('');
  return `<div class="flex items-center"><div class="font-bold truncate flex-1">${esc(st.n)}</div>${modal ? '<button class="btn" data-npclose>✕</button>' : ''}</div>
    <div class="mt-3">${cover}</div>
    <div class="nptitle">${esc(song ? (S.nowTitle || song) : st.n)}</div>
    <div class="npst">${esc(song ? (S.nowArtist || st.n) : ([st.c, countryDisplayName(st.cc || st.p)].filter(Boolean).join(' · ') || 'Radio'))}</div>
    ${btns}
    ${rows ? `<div class="nplist"><div class="nph">HA SONADO</div>${rows}</div>` : ''}`;
}
const npWide = () => matchMedia('(min-width:1200px)').matches;
function fitNpRows(el) {
  const l = el.querySelector('.nplist'); if (!l) return;
  const rows = [...l.querySelectorAll('.nprow')], h = l.querySelector('.nph');
  rows.forEach(r => r.style.display = ''); if (h) h.style.display = '';
  const lim = l.clientHeight; let shown = 0;
  rows.forEach(r => { if (r.offsetTop + r.offsetHeight > lim) r.style.display = 'none'; else shown++; });
  if (h && !shown) h.style.display = 'none';
}
function renderNp() {
  const a = $('#np'), b = $('#npBody'); if (!a || !b) return;
  const on = !!S.current && (S.npOpen || (npWide() && !!S.nowSong && !S.npDismissed));
  const wasOn = document.body.classList.contains('np-on') || document.body.classList.contains('np-open');
  document.body.classList.toggle('np-on', on && npWide());
  document.body.classList.toggle('np-open', on && !npWide());
  if (on && !wasOn) animatePanel(a);
  $('#btnNow')?.setAttribute('aria-expanded', String(on));
  if (on) { b.innerHTML = npHtml(false); b.querySelectorAll('img.lg').forEach(hydrateImg); requestAnimationFrame(() => fitNpRows(a)); }
  else b.innerHTML = '';
}
document.addEventListener('click', e => {
  if (e.target.closest('[data-npclose]')) return closeModals();
  if (e.target.closest('[data-np="like"]')) toggleLike();
});
$('#npClose').onclick = () => { S.npOpen = false; S.npDismissed = true; renderNp(); };
window.addEventListener('resize', renderNp);
{ const h = document.querySelector('.hdr'); if (h) { const setH = () => document.documentElement.style.setProperty('--hh', h.offsetHeight + 'px'); setH(); if (window.ResizeObserver) new ResizeObserver(setH).observe(h); else addEventListener('resize', setH); } }

/* ---------- Programas por horario (hora de Madrid) ---------- */
const SCHEDULES = {
  rac1: {
    LV: [['00:00', '02:00', 'Tu diràs (redifusió)'], ['02:00', '03:00', 'Vostè primer (redifusió)'], ['03:00', '04:00', 'Tot és possible (redifusió)'], ['04:00', '06:00', 'Tu diràs (redifusió)'],
      ['06:00', '12:00', 'El món a RAC1 · Jordi Basté'], ['12:00', '13:00', 'La competència · Òscar Andreu i Òscar Dalmau'], ['13:00', '14:00', 'Vostè primer · Marc Giró'],
      ['14:00', '14:30', '14/15 · Mònica Fulquet'], ['14:30', '15:00', 'Primer toc · Aleix Parisé'], ['15:00', '16:00', 'Tot és possible · Elisenda Camps'], ['16:00', '19:00', 'Versió RAC1 · Toni Clapés'],
      ['19:00', '20:30', 'Islàndia · Albert Om'], ['20:30', '22:30', 'No ho sé · Agnès Marquès'], ['22:30', '24:00', 'Tu diràs · Roger Saperas']],
    S: [['01:00', '03:15', 'Misteris · Sebastià d\'Arbó'], ['04:00', '06:00', 'Tu diràs (redifusió)'], ['06:00', '07:00', 'La primera pedra · Noemi Polls'], ['07:00', '11:45', 'Via lliure · Xavi Bundó'],
      ['14:45', '15:00', '14/15 · Mònica Fulquet'], ['15:00', '23:00', 'Superesports · Xavi Puig']]
  },
  cadenaser: {
    LV: [['04:30', '06:00', 'De buenas a primeras'], ['06:00', '12:20', 'Hoy por Hoy · Àngels Barceló'], ['12:20', '14:00', 'Programación local'], ['14:00', '15:00', 'Hora 14 · José Antonio Marcos'],
      ['15:00', '16:00', 'SER Deportivos'], ['16:00', '20:00', 'La Ventana · Carles Francino'], ['20:00', '23:30', 'Hora 25 · Pepa Bueno'], ['23:30', '24:00', 'El Larguero'], ['00:00', '01:30', 'El Larguero']],
    S: [['15:00', '24:00', 'Carrusel Deportivo · Dani Garrido']]
  },
  catradio: {
    LV: [['06:00', '13:00', 'El matí de Catalunya Ràdio · Ricard Ustrell'], ['21:00', '23:00', 'Catalunya nit · Manel Alías i Agnès Marquès'], ['23:00', '24:00', 'Les dones i els dies · Montse Virgili'],
      ['00:00', '02:00', 'La nit dels ignorants · Marta Romagosa']],
    S: [['06:00', '11:45', 'El suplement · Roger Escapa'], ['15:00', '16:00', 'En guàrdia! · Enric Calpena'], ['19:00', '20:00', 'Tot gira · David Clupés'], ['21:00', '22:00', 'Crims · Carles Porta'],
      ['22:00', '23:00', 'El divan · Sílvia Cóppulo'], ['23:00', '24:00', 'Revolució 4.0 · Xantal Llavina']]
  },
  rne3: {
    LV: [['00:00', '01:00', 'La cuarta parte'], ['01:00', '02:00', 'A lo loco y con patines'], ['02:00', '02:30', 'Los conciertos de Radio 3'], ['02:30', '03:00', 'La libélula'], ['03:00', '04:00', 'Todos somos sospechosos'],
      ['04:00', '05:00', 'Sateli 3'], ['05:00', '06:00', 'UNED - Radio 3'], ['06:00', '07:00', 'Músicas posibles'], ['07:00', '09:00', 'Hoy empieza todo · Ángel Carmona'], ['09:00', '11:00', 'Hoy empieza todo · Marta Echeverría'],
      ['11:00', '12:00', '180 grados'], ['12:00', '13:00', 'Siglo 21'], ['13:00', '14:00', 'Como lo oyes'], ['14:00', '15:00', 'Discópolis'], ['15:00', '16:00', 'Cuando los elefantes sueñan con la música'],
      ['16:00', '17:00', 'Saltamontes'], ['17:00', '18:00', 'Disco grande · Julio Ruiz'], ['18:00', '19:00', 'Turbo 3'], ['19:00', '20:00', 'El sótano'], ['20:00', '21:00', 'Capitán Demo'],
      ['21:00', '22:00', 'Efecto Doppler'], ['22:00', '23:00', 'Na Na Na'], ['23:00', '24:00', 'El vuelo del Fénix']],
    S: [['00:00', '02:00', 'El rimadero'], ['02:00', '05:00', 'Atmósfera'], ['05:00', '06:00', 'UNED - Radio 3'], ['06:00', '07:00', 'Tarataña'], ['07:00', '08:00', 'Peligrosamente juntos'], ['08:00', '09:00', 'Café del sur'],
      ['09:00', '10:00', 'Mediterráneo'], ['10:00', '11:00', 'Equilibristas'], ['11:00', '12:00', 'El bosque habitado'], ['12:00', '13:00', 'Fallo de sistema'], ['13:00', '14:00', 'Toma uno'], ['14:00', '15:00', 'Discópolis Jazz'],
      ['15:00', '16:00', 'Videodrome'], ['16:00', '17:00', 'Turbo 3'], ['17:00', '18:00', 'Na Na Na'], ['18:00', '19:00', 'Duendeando'], ['19:00', '23:00', 'Sonideros'], ['23:00', '24:00', 'Alma de león']]
  }
};
SCHEDULES.cadenaser.D = SCHEDULES.cadenaser.S; SCHEDULES.catradio.D = SCHEDULES.catradio.S; SCHEDULES.rac1.D = SCHEDULES.rac1.S; SCHEDULES.rne3.D = SCHEDULES.rne3.S;
const SCHED_KEY = new Map();
function schedKey(st) {
  if (!st) return '';
  if (SCHED_KEY.has(st.id)) return SCHED_KEY.get(st.id);
  const t = norm(st.n).replace(/[^a-z0-9]+/g, ' ').trim(); let k = '';
  if (/\brac ?1\b/.test(t)) k = 'rac1';
  else if (/^cadena ser\b/.test(t) || t === 'ser') k = 'cadenaser';
  else if (/^catalunya radio\b/.test(t) && !/informacio|musica/.test(t)) k = 'catradio';
  else if (/\bradio 3\b/.test(t) && !/extra/.test(t) && (/rne|rtve/.test(t) || t === 'radio 3')) k = 'rne3';
  SCHED_KEY.set(st.id, k); return k;
}
function getMadridNow() {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Madrid', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date());
  const get = t => parts.find(p => p.type === t)?.value || '';
  const wd = get('weekday');
  return { dayKey: wd === 'Sat' ? 'S' : wd === 'Sun' ? 'D' : 'LV', minutes: (parseInt(get('hour'), 10) % 24) * 60 + parseInt(get('minute'), 10) };
}
function getScheduledProgram(st) {
  const sched = SCHEDULES[schedKey(st)]; if (!sched) return '';
  const { dayKey, minutes } = getMadridNow();
  const toMin = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
  const hit = (sched[dayKey] || []).find(([a, b]) => minutes >= toMin(a) && minutes < toMin(b));
  return hit ? hit[2] : '';
}
function curProg() {
  const st = S.current; return (st && !S.nowSong) ? (S.liveProg || getScheduledProgram(st) || '') : '';
}
function setLiveProg(p, src) {
  p = String(p || ''); if (p === (S.liveProg || '')) return;
  S.liveProg = p; if (p && src) META.srcLabel = src;
  if (!S.nowSong) { META.lastProg = curProg(); updatePlayerUI(); refreshStatus(); }
}
function startProg(alive) {
  META.lastProg = curProg();
  const tick = () => { if (!alive()) return; const p = curProg(); if (p !== META.lastProg) { META.lastProg = p; updatePlayerUI(); } META.progT = setTimeout(tick, 30000); };
  META.progT = setTimeout(tick, 30000);
}
function clearSong() {
  S.nowSong = ''; S.nowArtist = S.nowTitle = ''; S.nowArt = ''; META.rank = 0; updatePlayerUI(); refreshStatus();
}

const tritonMount = u => { const m = String(u).match(/streamtheworld\.com\/(?:api\/livestream-redirect\/|)([A-Z0-9_]+?)(?:_SC)?(?:\.(?:mp3|aac|m3u8)|$|\?)/i); return m ? m[1].toUpperCase() : ''; };
const toHttps = u => cleanUrl(String(u || '').replace(/^http:\/\//i, 'https://'));
const tms = v => { const n = Number(v); if (n > 1e11) return n; if (n > 1e9) return n * 1000; const d = Date.parse(v); return isNaN(d) ? 0 : d; };
function orbAlias(st) {
  try {
    const u = new URL(st && st.o); if (!/onlineradiobox\./i.test(u.hostname)) return '';
    const cs = u.searchParams.get('cs'); if (cs) return cs;
    const seg = u.pathname.split('/').filter(Boolean); return seg.length >= 2 ? seg[0] + '.' + seg[1] : '';
  } catch { return ''; }
}
function ccmaKeys(st) {
  const t = norm(st.n).replace(/[^a-z0-9]/g, '');
  return /icat/.test(t) ? ['icat'] : /informacio/.test(t) ? ['catinfo', 'catalunyainformacio'] : /musica/.test(t) ? ['catmusica', 'catalunyamusica'] : ['catradio', 'catalunyaradio'];
}
function svcSources(url, st) {
  const urls = [...new Set([url, st && st.s, ...((st && st.a) || [])].filter(Boolean))], list = [];
  let m = null; for (const u of urls) { m = String(u).match(/^(https?:\/\/[^\/]+)\/listen\/([^\/?#]+)/i); if (m) break; }
  if (m) {
    const [, host, slug] = m;
    list.push({ n: 'AzuraCast', get: async () => {
      let j = await (await fetchT(`${host}/api/nowplaying/${slug}`)).json(); if (Array.isArray(j)) j = j[0];
      const sg = j?.now_playing?.song; if (!sg) return { none: true };
      const title = cleanSong(sg.title), artist = cleanSong(sg.artist), text = cleanSong(sg.text);
      const art = /generic_song|default/i.test(sg.art || '') ? '' : toHttps(sg.art);
      if (title) return { song: title, artist, art };
      return text ? { song: text, artist: '', art } : { none: true };
    } });
  }
  const mount = urls.map(tritonMount).find(Boolean);
  if (mount) {
    list.push({ n: 'Triton', get: async () => {
      for (const mt of [mount, mount.endsWith('AAC') ? mount.slice(0, -3) : mount + 'AAC']) {
        let xml; try { xml = await (await fetchT(`https://np.tritondigital.com/public/nowplaying?mountName=${mt}&numberToFetch=1&eventType=track&_=${Date.now()}`)).text(); } catch { continue; }
        const info = new DOMParser().parseFromString(xml, 'text/xml').querySelector('nowplaying-info'); if (!info) continue;
        const pr = {}; info.querySelectorAll('property').forEach(p => { pr[p.getAttribute('name')] = (p.textContent || '').trim(); });
        const title = cleanSong(pr.cue_title), artist = cleanSong(pr.track_artist_name); if (!title && !artist) continue;
        const start = tms(pr.cue_time_start) || tms(info.getAttribute('timestamp')), dur = parseInt(pr.cue_time_duration || '0', 10) || 300000;
        if (start && Date.now() - start > dur + 120000) return { none: true };
        return { song: title || artist, artist: title ? artist : '', art: toHttps(pr.track_cover_url) };
      }
      return null;
    } });
  }
  const t = st ? norm(st.n).replace(/[^a-z0-9]+/g, ' ') : '';
  if (st && (schedKey(st) === 'catradio' || (urls.some(u => /ccma\.cat|3catdirectes|3cat\.cat/i.test(u)) && /catalunya|icat/.test(t)))) {
    const keys = ccmaKeys(st);
    list.push({ n: '3Cat', get: async () => {
      for (const ep of ['https://api.3cat.cat/directes?items_pagina=20&format=json', 'https://api.ccma.cat/directes?items_pagina=20&format=json']) {
        let j; try { j = await (await fetchT(ep)).json(); } catch { continue; }
        const items = j?.resposta?.items?.item || j?.items || []; if (!Array.isArray(items)) continue;
        const it = items.find(x => { const z = norm(JSON.stringify(x)).replace(/\s+/g, ''); return keys.some(k => z.includes(k)); }); if (!it) continue;
        const prog = it.titol_programa || it.programa?.titol || it.titol || it.nom, sub = it.titol_capitol || it.descripcio_curta || '';
        const text = cleanSong(sub && sub !== prog ? `${prog} — ${sub}` : prog);
        return text ? { prog: text } : null;
      }
      return null;
    } });
  }
  const alias = orbAlias(st);
  if (alias) {
    list.push({ n: 'OnlineRadioBox', get: async () => {
      const d = JSON.parse(await (await fetchT(`https://scraper2.onlineradiobox.com/${alias}?l=0&_=${Date.now()}`)).text());
      if (!d.title || !d.updated || Date.now() / 1000 - d.updated > 480) return { none: true };
      return { song: d.title, artist: '', art: toHttps(d.iImg) };
    } });
  }
  return list;
}
function startSvc(url, alive, st) {
  const list = svcSources(url, st); if (!list.length) return;
  const run = async () => {
    if (!alive()) return;
    let song = false, none = false, prog = '', progSrc = '';
    for (const a of list) {
      let r = null; try { r = await a.get(); } catch {}
      if (!alive()) return;
      if (!r) continue;
      if (r.song) { setSong(r.song, { artist: r.artist, art: r.art, rank: 2, src: a.n }); song = true; break; }
      if (r.prog && !prog) { prog = r.prog; progSrc = a.n; }
      if (r.none) none = true;
    }
    if (!song && none && S.nowSong && META.rank >= 2) clearSong();
    if (!song) setLiveProg(prog, progSrc); else setLiveProg('');
    META.svcT = setTimeout(run, 20000);
  };
  META.svcT = setTimeout(run, 0);
}
function hlsDateRange(h) {
  try {
    const dr = h && h.levels && h.levels[h.currentLevel]?.details?.dateRanges; if (!dr) return;
    const keys = Object.keys(dr); if (!keys.length) return;
    const a = dr[keys[keys.length - 1]]?.attr || {};
    const title = cleanSong(a['TITLE'] || a['X-TITLE']), artist = cleanSong(a['ARTIST'] || a['X-ARTIST']);
    if (title.length > 2) setSong(title, { artist, art: toHttps(a['X-IMAGE'] || a['IMAGE'] || a['X-ARTWORK']), src: 'HLS', rank: 2 });
  } catch {}
}

/* ---------- Ahora en antena ---------- */
const ONAIR = { info: {}, timer: null, busy: false };
async function nowInfo(st) {
  const cur = S.current && S.current.id === st.id;
  if (cur && S.nowSong && STREAMS.live) return { t: S.nowSong, p: '' };
  const url = GOOD[st.id] || st.s; let prog = cur ? (S.liveProg || '') : '';
  const ok = t => t && norm(t) !== norm(st.n) ? t : '';
  if (url) {
    for (const a of svcSources(url, st)) {
      try {
        const r = await a.get();
        if (r && r.song) { const t = ok(splitSong(r.song, r.artist).text); if (t) return { t, p: '' }; }
        else if (r && r.prog && !prog) prog = r.prog;
      } catch {}
    }
    if (!/\.m3u8(\?|#|$)|\.(m3u|pls)(\?|#|$)/i.test(url)) {
      try { const r = await twjFetch(url); if (r && !r.loading && r.raw) { const t = ok(splitSong(r.raw, r.artist).text); if (t) return { t, p: '' }; } } catch {}
      for (const a of metaAdapters(url)) { try { const t = await a.get(); if (t) return { t: ok(t), p: ok(t) ? '' : (prog || getScheduledProgram(st) || '') }; if (t === '') break; } catch {} }
    }
  }
  return { t: '', p: prog || getScheduledProgram(st) || '' };
}
function oaLine(st) {
  const x = ONAIR.info[st.id];
  if (!x) return '<span class="text-slate-500">Consultando…</span>';
  if (x.t) return `<span style="color:var(--acc)">🎵 ${esc(x.t)}</span>`;
  if (x.p) return `<span style="color:var(--warm)">🎙️ ${esc(x.p)}</span>`;
  return `<span class="text-slate-400">${esc([st.c, st.p].filter(Boolean).join(' · ') || 'En directo')}</span>`;
}
const oaFavs = () => [...S.favs].map(id => S.byId.get(id)).filter(Boolean);
function renderOnAir() {
  const favs = oaFavs(), box = $('#onairList');
  if (!favs.length) { box.innerHTML = '<p class="text-xs text-slate-500 text-center p-4">Marca alguna emisora como favorita ★ para verla aquí.</p>'; return; }
  box.innerHTML = favs.map(st => {
    const c = coverInner(st), cur = S.current && S.current.id === st.id;
    return `<button class="row" data-oa="${esc(st.id)}"${cur ? ' style="border-color:var(--acc)"' : ''}>
      <div class="cover oacov" style="--h:${c.h}">${c.html}</div>
      <span style="min-width:0;flex:1"><b class="block truncate">${esc(st.n)}</b><span class="text-xs block truncate" data-oa-line="${esc(st.id)}">${oaLine(st)}</span></span></button>`;
  }).join('');
  box.querySelectorAll('img.lg').forEach(hydrateImg);
}
async function refreshOnAir() {
  if (document.hidden || ONAIR.busy) return;
  ONAIR.busy = true;
  const favs = oaFavs(); let i = 0;
  const worker = async () => {
    while (i < favs.length) {
      const st = favs[i++]; let r = { t: '', p: '' };
      try { r = await Promise.race([nowInfo(st), new Promise(res => setTimeout(() => res({ t: '', p: getScheduledProgram(st) || '' }), 14000))]); } catch {}
      ONAIR.info[st.id] = { ...r, at: Date.now() };
      const el = document.querySelector(`[data-oa-line="${CSS.escape(st.id)}"]`); if (el) el.innerHTML = oaLine(st);
    }
  };
  try { await Promise.all([worker(), worker(), worker(), worker()]); } finally { ONAIR.busy = false; }
}
function openOnAir() {
  closeModals(); renderOnAir(); openModal('mOnAir'); refreshOnAir();
  clearInterval(ONAIR.timer); ONAIR.timer = setInterval(refreshOnAir, 30000);
}
function stopOnAir() { clearInterval(ONAIR.timer); ONAIR.timer = null; }
$('#btnOnAir').onclick = openOnAir;
$('#onairList').addEventListener('click', e => {
  const b = e.target.closest('[data-oa]'); if (!b) return;
  const st = S.byId.get(b.dataset.oa); closeModals();
  if (!st || (S.current && S.current.id === st.id && wantsOn())) return;
  play(st);
});

/* ---------- Conjuntos de radios: detección en /data, caché IDB, JSON propio y exportación ---------- */
const DS = { det: [], local: [], users: [], online: [] };
let datasetLoadToken = 0;
const allSets = () => [...DS.det, ...DS.local, ...DS.users, ...DS.online];
/* ---------- Listas importadas: caché, unión sin duplicados y recarga de la base principal ---------- */
const IMP_NAME_STOP = new Set(['radio', 'emisora', 'estacion', 'station', 'fm', 'am', 'la', 'el', 'los', 'las', 'de', 'del', 'en', 'y', 'and', 'the', 'online', 'live', 'vivo', 'directo', 'digital', 'canal', 'stream']);
const impWords = value => norm(value).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const impCoreName = value => {
  const words = impWords(value).split(' ').filter(Boolean);
  const core = words.filter(word => !IMP_NAME_STOP.has(word));
  return (core.length ? core : words).join(' ');
};
const impUrlKey = value => {
  const clean = cleanUrl(value);
  if (!clean) return '';
  try {
    const url = new URL(clean);
    return `${url.hostname.toLowerCase().replace(/^www\./, '')}${url.pathname.replace(/\/+$/, '').toLowerCase()}${url.search.toLowerCase()}`;
  } catch {
    return clean.toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/\/+$/, '');
  }
};
const impCountryKey = station => {
  const cc = String(station.cc || countryCode(station.cc || station.p || '') || '').toUpperCase();
  return /^[A-Z]{2}$/.test(cc) ? cc : norm(station.p || '');
};
const impUrlsOf = station => [station.s, station.o, ...(Array.isArray(station.a) ? station.a : [])].map(impUrlKey).filter(Boolean);
const impIndex = () => ({ urls: new Set(), names: new Map(), tokens: new Map(), refs: new Map() });
function impAddToIndex(index, station) {
  for (const key of impUrlsOf(station)) { index.urls.add(key); index.refs.set(key, station); }
  const name = impCoreName(station.n);
  if (!name) return;
  const item = { name, compact: name.replace(/ /g, ''), country: impCountryKey(station), station };
  const exact = index.names.get(item.compact);
  if (exact) exact.push(item); else index.names.set(item.compact, [item]);
  for (const token of new Set(name.split(' ').filter(Boolean))) {
    const list = index.tokens.get(token);
    if (list) list.push(item); else index.tokens.set(token, [item]);
  }
}
const impSameCountry = (a, b) => !a || !b || a === b;
function impSimilarNames(a, b) {
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.length >= 4 && b.length >= 4 && (a.includes(b) || b.includes(a))) return true;
  const aw = a.split(' ').filter(Boolean), bw = b.split(' ').filter(Boolean);
  if (aw.length < 2 || bw.length < 2) return false;
  const aset = new Set(aw), bset = new Set(bw);
  let inter = 0;
  for (const word of aset) if (bset.has(word)) inter++;
  const union = new Set([...aset, ...bset]).size;
  return !!union && inter / union >= 0.75;
}
function impIsDuplicate(index, station) {
  for (const key of impUrlsOf(station)) if (key && index.urls.has(key)) return true;
  const name = impCoreName(station.n);
  if (!name) return false;
  const country = impCountryKey(station), compact = name.replace(/ /g, '');
  const exact = index.names.get(compact);
  if (exact && exact.some(item => impSameCountry(item.country, country))) return true;
  const checked = new Set();
  for (const token of new Set(name.split(' ').filter(Boolean))) {
    const list = index.tokens.get(token);
    if (!list) continue;
    for (const item of list) {
      if (checked.has(item)) continue;
      checked.add(item);
      if (impSameCountry(item.country, country) && impSimilarNames(name, item.name)) return true;
    }
  }
  return false;
}
const impUniqueStation = (station, setId, position) => ({
  ...station,
  id: 'i' + hash(String(station.id || '') + '|' + setId + '|' + position).toString(36) + position.toString(36),
  a: Array.isArray(station.a) ? [...station.a] : [],
  t: Array.isArray(station.t) ? [...station.t] : []
});
function impDuplicateRef(index, station) {
  for (const key of impUrlsOf(station)) if (key && index.urls.has(key)) return index.refs.get(key) || null;
  const name = impCoreName(station.n);
  if (!name) return null;
  const country = impCountryKey(station), compact = name.replace(/ /g, '');
  const exact = index.names.get(compact);
  if (exact) { const hit = exact.find(item => impSameCountry(item.country, country)); if (hit) return hit.station || null; }
  const checked = new Set();
  for (const token of new Set(name.split(' ').filter(Boolean))) {
    const list = index.tokens.get(token);
    if (!list) continue;
    for (const item of list) {
      if (checked.has(item)) continue;
      checked.add(item);
      if (impSameCountry(item.country, country) && impSimilarNames(name, item.name)) return item.station || null;
    }
  }
  return null;
}
function impTagSet(station, setId) {
  if (!station) return;
  if (!Array.isArray(station.setIds)) station.setIds = [];
  if (!station.setIds.includes(setId)) station.setIds.push(setId);
}
async function applyImportedOverlay(baseList) {
  const sets = ((await IDB.get('userSets')) || []).filter(u => u && u.list && Array.isArray(u.list) && u.list.length && !u.pq);
  if (!sets.length) return { list: baseList, added: 0, skipped: 0 };
  const index = impIndex();
  for (const station of baseList) impAddToIndex(index, station);
  const out = [...baseList];
  let skipped = 0;
  for (const set of sets) {
    const allow = !!set.allowDuplicates;
    set.list.forEach((station, position) => {
      if (!allow) {
        const duplicate = impDuplicateRef(index, station);
        if (duplicate) { impTagSet(duplicate, set.id); skipped++; return; }
      }
      const item = impUniqueStation(station, 'overlay:' + set.id, position);
      impTagSet(item, set.id);
      out.push(item);
      impAddToIndex(index, item);
    });
  }
  return { list: out, added: out.length - baseList.length, skipped };
}
function mainDatasetTarget() {
  if (S.ds && S.ds.kind !== 'user' && allSets().some(d => d.id === S.ds.id)) return S.ds;
  const lastMain = String(LS.get('lastMainDs', '') || '');
  let target = allSets().find(d => d.id === lastMain && d.kind !== 'user');
  if (target) return target;
  const last = String(LS.get('lastDs', '') || '');
  target = allSets().find(d => d.id === last && d.kind !== 'user');
  if (target) return target;
  return DS.online[0] || DS.det[0] || DS.local[0] || null;
}
async function reloadMainDatabase() {
  const target = mainDatasetTarget();
  if (!target) { resetApp(); return; }
  await openDataset(target);
}
const TOP_NEWS = ['вести', 'новост', 'news', 'информ', 'спорт', 'sport', 'говорит', 'talk', 'бизнес', 'business', 'эхо', 'коммерсант', 'россии', 'маяк', 'info'];
const REGN = (() => { try { return new Intl.DisplayNames(['es'], { type: 'region' }); } catch { return null; } })(), REGC = new Map();
const PROFILES = [
  { id: 'rb', pLabel: 'Todos los países', det: k => k.includes('stationuuid') && k.includes('url_resolved'),
    pre: rows => rows.slice().sort((a, b) => (Number(b.votes) || 0) - (Number(a.votes) || 0)),
    post: (r, o) => {
      o.n = o.n.replace(/\s+/g, ' ').trim();
      const cc = String(r.countrycode || '').toUpperCase();
      if (/^[A-Z]{2}$/.test(cc)) { o.cc = countryCode(cc).toUpperCase(); if (!REGC.has(cc)) { let v = ''; try { v = (REGN && REGN.of(cc)) || ''; } catch {} REGC.set(cc, v); } if (REGC.get(cc)) o.p = REGC.get(cc); }
      if (!o.s) o.s = cleanUrl(String(r.url ?? '').trim());
      o.k = ['1', 'true'].includes(String(r.lastcheckok).toLowerCase()) ? 1 : '';
      o.votes = Math.max(0, Number(r.votes) || 0);
      o.g = o.t.some(x => /^(news|talk|sport|politic|information|business|education)/.test(x)) ? 'general' : 'musica';
    } },
  { id: 'top', pLabel: '', det: k => k.length === 1 && /^nombre radio;/i.test(k[0]),
    pre: rows => rows.map(r => { const p = String(Object.values(r)[0] ?? '').split(';'), l = p.pop(), w = p.pop(); return { nombre: p.join(';'), 'sitio web': w, playlist: l }; }),
    post: (r, o) => { const t = norm(o.n); o.g = TOP_NEWS.some(x => t.includes(x)) ? 'general' : 'musica'; } },
  { id: 'mundo', pLabel: 'Todos los portales', det: k => k.some(x => norm(x) === 'url de la playlist') },
  { id: 'orb', pLabel: 'Todos los países', det: k => k.some(x => /^genero_\d+$/i.test(x)),
    post: (r, o) => {
      o.t = [...new Set(Object.keys(r).filter(k => /^genero_\d+$/i.test(k)).map(k => norm(r[k])).filter(Boolean))];
      if (/^[a-z]{2}$/i.test(o.p)) { const cc = o.p.toUpperCase(); if (!REGC.has(cc)) { let v = cc; try { v = (REGN && REGN.of(cc)) || cc; } catch {} REGC.set(cc, v); } o.p = REGC.get(cc); }
      if (/^desconocid/i.test(o.c)) o.c = '';
      o.g = o.t.some(x => /^(news|talk|sport|politic|information|business|education)/.test(x)) ? 'general' : 'musica';
    } },
  { id: 'generic', det: () => true }
];
function jsonToRows(t) {
  let d; try { d = JSON.parse(t); } catch { d = t.split(/\r?\n/).filter(x => x.trim()).map(x => JSON.parse(x)); }
  if (!Array.isArray(d) && d && typeof d === 'object') d = d.emisoras || d.stations || d.radios || d.data || d.items || d.rows || Object.values(d).find(a => Array.isArray(a) && a.some(x => x && typeof x === 'object'));
  if (!Array.isArray(d)) throw new Error('El JSON no contiene una lista de emisoras');
  return d.filter(x => x && typeof x === 'object').map(x => ({ ...x }));
}
const okReq = s => S.req.every(k => s[k]);
function buildFilters() {
  const n = S.stations.length, cnt = { s: 0, k: 0 };
  for (const s of S.stations) { if (s.s) cnt.s++; if (s.k) cnt.k++; }
  const defs = [['s', 'Con stream directo'], ['k', 'Solo verificadas (online)']].filter(([k]) => cnt[k] > 0 && cnt[k] < n);
  S.req = defs.map(d => d[0]).filter(k => k === 's' || k === 'k');
  $('#fToggles').innerHTML = defs.map(([k, t]) => `<label class="flex items-center gap-1.5"><input type="checkbox" data-k="${k}" ${S.req.includes(k) ? 'checked' : ''}> ${t} <span class="text-slate-500" data-filter-count>(${fmtN(cnt[k])})</span></label>`).join('');
  S.extra = '';
}
const DS_HINT = [[/radio.?browser/i, '🔎', 'Radio Browser · streams verificados, géneros y país'], [/mundo/i, '🌍', 'Emisoras de todo el mundo · stream y playlist']];
const dsLabel = n => { const t = n.replace(/\.(parquet|csv|xml|json|m3u8?|pls|txt|xspf|ttl)$/i, '').replace(/[_-]radios(?=[_-]|$)/gi, '').replace(/^radios?[_-]/i, '').replace(/[_-]+/g, ' ').trim(); return t.charAt(0).toUpperCase() + t.slice(1); };
const dsMeta = n => { const h = DS_HINT.find(x => x[0].test(n)); return { icon: h ? h[1] : /\.json$/i.test(n) ? '🧾' : '🗂️', desc: h ? h[2] : 'Conjunto de emisoras de Radio Browser' }; };
const fmtSize = b => b > 1048576 ? (b / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';
const skipJson = /^(index|manifest|package|tsconfig|files|datasets)\.json$/i;
const skipDs = { test: n => /radio.?garden|youtube|yt.?music|ok[ ._-]?ru|pel[ií]culas?|series?|movies?|films?|top[ ._-]?radio|onlineradiobox|(?:^|[._-])playlists?(?:[._-]|$)|(?:^|[._-])(?:canciones|songs)(?:[._-]|$)|(?:^|[._-])podcasts?(?:[._-]|$)/i.test(n) || (/yt.?music|musica/i.test(n) && !/radios?/i.test(n)) };

/* ---------- Datos en línea: Radio Browser (Parquet como copia local) ---------- */
const DSO = { cancel: false, ttl: { rb: 24 * 3600e3 } };
DS.online = [{ id: 'online:rb', kind: 'online', src: 'rb', fname: '', size: 0, label: 'Radio Browser · en línea', icon: '🌐', desc: 'Radio Browser en directo · streams verificados, géneros y país (se renueva cada 24 h)' }];
const dsTw = d => d.kind === 'online' ? 'rb' : /radio.?browser/i.test(d.fname || '') ? 'rb' : '';
const dsCat = () => 'radios';
const DS_SOURCE = { d: null, offline: false };
const menuSets = () => allSets().filter(d => !DS_SOURCE.offline || d.kind !== 'online').sort((a, b) => (b.kind === 'online') - (a.kind === 'online'));
function dsProgress(msg, cancelable) {
  setBootSplashMessage(msg);
  const e = $('#empty'); e.className = 'drop';
  e.innerHTML = `<div class="text-3xl mb-2">⏳</div><div>${esc(msg)}</div>` + (cancelable ? '<button class="btn mt-3" id="dsCancel">Usar lo descargado hasta ahora</button>' : '');
  $('#grid').innerHTML = ''; const b = $('#dsCancel'); if (b) b.onclick = () => { DSO.cancel = true; b.disabled = true; b.textContent = 'Cancelando…'; };
}
async function rbPage(path) {
  const order = rbBase ? [rbBase, ...RB_BASES.filter(x => x !== rbBase)] : [...RB_BASES];
  return new Promise((resolve, reject) => {
    let next = 0, active = 0, settled = false, lastError = null, hedge = 0;
    const finish = (ok, value) => {
      if (settled) return;
      settled = true; clearTimeout(hedge); hedge = 0;
      if (ok) resolve(value); else reject(value);
    };
    const launch = () => {
      clearTimeout(hedge); hedge = 0;
      if (settled || next >= order.length) {
        if (!settled && active === 0) finish(false, lastError || new Error('Radio Browser no responde'));
        return;
      }
      const base = order[next++]; active++;
      fj(base + path, 10000).then(json => {
        active--; if (settled) return;
        rbBase = base; finish(true, json);
      }, error => {
        active--; lastError = error; if (settled) return;
        if (next < order.length) launch();
        else if (active === 0) finish(false, lastError || new Error('Radio Browser no responde'));
      });
      if (!settled && next < order.length) hedge = setTimeout(launch, 2500);
    };
    launch();
  });
}
const rbRow = r => ({ stationuuid: r.stationuuid, name: r.name, url_resolved: r.url_resolved || '', url: r.url || '', homepage: r.homepage || '', countrycode: r.countrycode || '', country: r.country || '', city: r.state || '', state: r.state || '', iso_3166_2: r.iso_3166_2 || '', tags: r.tags || '', votes: r.votes || 0, clickcount: r.clickcount || 0, clicktrend: r.clicktrend || 0, lastcheckok: r.lastcheckok, geo_lat: r.geo_lat ?? null, geo_long: r.geo_long ?? null });
async function fetchRBRequest(request, onBatch) {
  const out = [];
  for (let off = 0; off < 120000; off += request.limit) {
    if (DSO.cancel) break;
    const params = new URLSearchParams({ ...request.params, limit: String(request.limit), offset: String(off) });
    const j = await rbPage('/json/stations/search?' + params.toString());
    if (!Array.isArray(j) || !j.length) break;
    const batch = j.map(rbRow);
    out.push(...batch);
    onBatch?.(batch);
    if (!request.paginate || j.length < request.limit) break;
  }
  return out;
}
async function fetchRB(selection = { all: true }) {
  const requests = radioBrowserRequests(selection), out = new Map();
  if (!requests.length) throw new Error('Elige al menos un país o filtro');
  let index = 0;
  const report = current => dsProgress(`Descargando Radio Browser… selección ${fmtN(current + 1)} de ${fmtN(requests.length)} · ${fmtN(out.size)} emisoras`, true);
  const worker = async () => {
    while (!DSO.cancel) {
      const current = index++;
      if (current >= requests.length) return;
      report(current);
      await fetchRBRequest(requests[current], batch => {
        for (const row of batch) out.set(row.stationuuid || row.name + '|' + row.url_resolved, row);
        if (!DSO.cancel) report(current);
      });
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, requests.length) }, worker));
  let rows = [...out.values()];
  if (normalizeRadioSelection(selection).filters.includes('top100')) rows = rows.sort((a, b) => (Number(b.votes) || 0) - (Number(a.votes) || 0)).slice(0, 100);
  if (!rows.length) throw new Error('Radio Browser no encontró emisoras con esa selección');
  return rows;
}
/* Enlaces ORB: solo se añaden al conjunto online si hay algún Parquet de radios detectado. */
const ORB = { sig: '', index: null, pending: null, pendingSig: '' };
const orbParquetCopies = () => (typeof offlineCopies === 'function' ? offlineCopies() : [])
  .filter(d => /\.parquet$/i.test(d.fname || '') && !/playlist|cancion|song|track|historial/i.test(d.fname || ''));
const orbStreamKey = u => {
  try { const x = new URL(String(u || '')); return (x.hostname + x.pathname).replace(/\/+$/, '').toLowerCase(); }
  catch { return String(u || '').toLowerCase().split(/[?#]/)[0].replace(/\/+$/, ''); }
};
function orbIndexFromEntries(entries) {
  const byUuid = new Map(), byStream = new Map(), byWeb = new Map(), byCity = new Map();
  for (const e of entries) {
    if (!Array.isArray(e) || (!e[6] && !e[7])) continue;
    const uuid = String(e[0] || '').trim().toLowerCase(), name = norm(e[1] || '');
    if (uuid) byUuid.set(uuid, e);
    if (!name) continue;
    const sk = name + '|' + orbStreamKey(e[2]); if (e[2] && !byStream.has(sk)) byStream.set(sk, e);
    const wk = name + '|' + orbStreamKey(e[3]); if (e[3] && !byWeb.has(wk)) byWeb.set(wk, e);
    const ck = name + '|' + norm(e[4] || '') + '|' + String(e[5] || '').toLowerCase();
    if (e[4] && !byCity.has(ck)) byCity.set(ck, e);
  }
  return { byUuid, byStream, byWeb, byCity };
}
async function orbEntriesFor(d) {
  const cacheKey = 'orbIdx:' + hash(`${d.id || ''}|${d.size || 0}|${d.url || ''}`).toString(36);
  try { const cached = await IDB.get(cacheKey); if (cached && cached.v === 1 && Array.isArray(cached.rows)) return cached.rows; } catch {}
  try {
    const list = await parseParquet(d.blob || d.url, { byteLength: d.size });
    const rows = list.filter(st => st.o || st.l).map(st => [st.uuid || '', st.n || '', st.s || '', st.w || '', st.c || '', st.cc || '', st.o || '', st.l || '']);
    try { await IDB.set(cacheKey, { v: 1, t: Date.now(), rows }); } catch {}
    return rows;
  } catch (e) { console.warn('ORB Parquet:', d.fname, e); return []; }
}
async function prepareOrbLinks() {
  const copies = orbParquetCopies(); if (!copies.length) return null;
  const sig = copies.map(d => (d.id || '') + ':' + (d.size || 0) + ':' + (d.url || '')).join('|');
  if (ORB.index && ORB.sig === sig) return ORB.index;
  if (!ORB.pending || ORB.pendingSig !== sig) {
    ORB.pendingSig = sig;
    ORB.pending = (async () => {
      const rows = [];
      for (const d of copies) { try { rows.push(...await orbEntriesFor(d)); } catch {} }
      return orbIndexFromEntries(rows);
    })().finally(() => { if (ORB.pendingSig === sig) ORB.pending = null; });
  }
  const index = await ORB.pending;
  ORB.sig = sig; ORB.index = index;
  return index;
}
async function enrichOnlineOrb(list, pendingOrb) {
  const copies = orbParquetCopies();
  if (!copies.length) {
    for (const st of list) { if (st.o) st.o = ''; if (st.l) st.l = ''; }
    return list;
  }
  const index = await (pendingOrb || prepareOrbLinks()).catch(() => null);
  if (!index) return list;
  for (const st of list) {
    if (st.o) continue;
    const uuid = String(st.uuid || '').trim().toLowerCase(), name = norm(st.n || '');
    const hit = (uuid && index.byUuid.get(uuid))
      || (st.s && index.byStream.get(name + '|' + orbStreamKey(st.s)))
      || (st.w && index.byWeb.get(name + '|' + orbStreamKey(st.w)))
      || (st.c && index.byCity.get(name + '|' + norm(st.c) + '|' + String(st.cc || st.p || '').toLowerCase()));
    if (hit) { const orb = hit[6], playlist = hit[7]; if (orb) st.o = orb; if (playlist) st.l = playlist; }
  }
  return list;
}
async function loadOnline(d, force) {
  const selection = normalizeRadioSelection(d.selection || { all: true }), suffix = selection.all ? '' : ':' + hash(radioSelectionKey(selection)).toString(36);
  const key = 'dsCache:online:' + d.src + suffix, orbP = prepareOrbLinks().catch(() => null), c = await IDB.get(key);
  if (c && c.list && c.list.length && !force && !c.partial && Date.now() - c.t < DSO.ttl[d.src]) {
    const list = await enrichOnlineOrb(c.list.map(st => ({ ...st })), orbP);
    return { list, fromCache: true };
  }
  try {
    DSO.cancel = false;
    let rows = null;
    try {
      rows = await RADIO_CATALOG.stations(selection);
      if (DSO.cancel) rows = null;
    } catch (catalogError) {
      console.warn('Catálogo Parquet de radio no disponible; usando Radio Browser en línea', catalogError);
    }
    if (!rows || !rows.length) rows = await fetchRB(selection);
    S.pLabel = 'Todos los países';
    const list = rowsToStations(rows); if (!list.length) throw new Error('sin emisoras válidas');
    await IDB.set(key, { t: Date.now(), list: list.map(st => ({ ...st })), partial: DSO.cancel });
    return { list: await enrichOnlineOrb(list, orbP), fromCache: false };
  } catch (e) {
    console.error(e);
    const err = new Error(`No se pudo conectar con ${d.label} (${(e && e.message) || e})`);
    err.offlineFallback = true;
    err.cachedList = c && c.list && c.list.length && !c.partial ? await enrichOnlineOrb(c.list.map(st => ({ ...st })), orbP).catch(() => c.list) : null;
    throw err;
  }
}

/* Selector previo: primero metadatos de países; las emisoras solo se descargan al confirmar. */
async function onlineCountries(src) {
  DSO.countryLists ||= {};
  const cached = DSO.countryLists[src];
  if (cached && Date.now() - cached.t < 10 * 60e3) return cached.list;
  const rows = await rbPage('/json/countrycodes?hidebroken=true&order=stationcount&reverse=true');
  const list = (Array.isArray(rows) ? rows : []).map(row => {
    const id = String(row.name || '').toUpperCase(); if (!/^[A-Z]{2}$/.test(id)) return null;
    let name = id; try { name = (REGN && REGN.of(id)) || id; } catch {}
    return { id, name, count: Number(row.stationcount) || 0 };
  }).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name, 'es'));
  if (!list.length) throw new Error('No se encontraron países');
  DSO.countryLists[src] = { t: Date.now(), list };
  return list;
}
const DS_PICK = { d: null, selection: emptyRadioSelection(), countries: [], token: 0 };
function setDatasetBusy(label) {
  const active = !!label;
  $('#dsBusy').classList.toggle('hidden', !active);
  $('#dsMenu').classList.toggle('ds-loading', active);
  $('#dsMenu').setAttribute('aria-busy', String(active));
  if (active) $('#dsBusyText').textContent = `Cargando ${label}…`;
}
function hideOnlinePicker() {
  DS_PICK.token++; DS_PICK.d = null; DS_SOURCE.d = null;
  $('#dsMenu').classList.remove('ds-picking');
  $('#dsPicker').classList.add('hidden');
  $('#dsSourcePicker').classList.add('hidden');
  $('#dsSourceOfflineNote').classList.add('hidden');
}
function showRadioSourcePicker(d) {
  DS_SOURCE.d = d; DS_SOURCE.offline = false;
  $('#dsSourceOfflineNote').classList.add('hidden');
  openDatasetMenu();
  $('#dsMenu').classList.add('ds-picking');
  $('#dsSourcePicker').classList.remove('hidden');
  $('#dsSourceOnline').focus({ preventScroll: true });
}
function renderOnlineCountries() {
  $('#dsPickCountries').innerHTML = DS_PICK.countries.length ? DS_PICK.countries.map(country => `<label class="dsOption" data-search="${esc(norm(country.name))}"><input type="checkbox" data-country="${esc(country.id)}"><span class="min-w-0 flex-1"><strong>${esc(country.name)}</strong></span><span class="dsCountryCount">${fmtN(country.count)} emisoras</span></label>`).join('') : '<p class="dsPickHint">No hay países disponibles.</p>';
}
function syncOnlinePicker() {
  const selection = DS_PICK.selection;
  $('#dsPickAll').checked = selection.all;
  $('#dsPickSearch').disabled = selection.all;
  $$('#dsPickCountries [data-country]').forEach(input => { input.checked = selection.countries.includes(input.dataset.country); input.disabled = selection.all; });
  $$('#dsPickFilters [data-filter]').forEach(input => { input.checked = selection.filters.includes(input.dataset.filter); input.disabled = selection.all; });
  $('#dsPickCountryN').textContent = selection.countries.length ? `(${selection.countries.length} seleccionados)` : '';
  const valid = selection.all || selection.countries.length > 0 || selection.filters.length > 0;
  $('#dsPickApply').disabled = !valid;
  $('#dsPickApply').textContent = selection.all ? 'Cargar conjunto completo' : 'Cargar selección';
  const parts = [];
  if (selection.countries.length) parts.push(`${selection.countries.length} ${selection.countries.length === 1 ? 'país' : 'países'}`);
  if (selection.filters.length) parts.push(`${selection.filters.length} ${selection.filters.length === 1 ? 'filtro' : 'filtros'}`);
  $('#dsPickSummary').textContent = selection.all ? 'Se cargará el catálogo completo; los demás filtros están desactivados.' : valid ? `Se cargarán ${parts.join(' y ')}${selection.filters.length && !selection.countries.length ? ' en todos los países' : ''}.` : 'Elige uno o varios países o filtros, o marca «Conjunto completo».';
}
async function showOnlinePicker(d) {
  await PERSIST_READY;
  hideOnlinePicker();
  const token = ++DS_PICK.token;
  DS_PICK.d = d;
  DS_PICK.selection = normalizeRadioSelection(PERSIST.online[d.src] || emptyRadioSelection());
  DS_PICK.countries = [];
  $('#dsPickSource').textContent = 'Radio Browser · elige países y colecciones antes de descargar.';
  $('#dsPickSearch').value = '';
  $('#dsPickLoading').classList.remove('hidden'); $('#dsPickLoading').textContent = 'Buscando países disponibles…';
  $('#dsPickCountries').innerHTML = '';
  $('#dsPickFilters').innerHTML = RADIO_FILTERS.map(filter => `<label class="dsOption"><input type="checkbox" data-filter="${filter.id}"><span class="min-w-0 flex-1"><strong>${esc(filter.label)}</strong><small>${esc(filter.description)}</small></span></label>`).join('');
  $('#dsPickFilterNote').classList.add('hidden');
  openDatasetMenu(); $('#dsMenu').classList.add('ds-picking'); $('#dsPicker').classList.remove('hidden');
  syncOnlinePicker();
  try {
    const countries = await onlineCountries(d.src);
    if (token !== DS_PICK.token || DS_PICK.d !== d) return;
    DS_PICK.countries = countries; renderOnlineCountries(); syncOnlinePicker();
    $('#dsPickLoading').classList.add('hidden');
    $('#dsPickSearch').dispatchEvent(new Event('input'));
  } catch (error) {
    if (token !== DS_PICK.token) return;
    $('#dsPickLoading').textContent = `No se pudo cargar la lista de países (${error.message || error}). Puedes probar de nuevo al volver a entrar o usar los filtros mundiales.`;
  }
}
$('#dsPicker').addEventListener('change', event => {
  const input = event.target;
  if (input.id === 'dsPickAll') DS_PICK.selection = toggleRadioSelection(DS_PICK.selection, 'all', '', input.checked);
  else if (input.dataset.country) DS_PICK.selection = toggleRadioSelection(DS_PICK.selection, 'countries', input.dataset.country, input.checked);
  else if (input.dataset.filter) DS_PICK.selection = toggleRadioSelection(DS_PICK.selection, 'filters', input.dataset.filter, input.checked);
  else return;
  syncOnlinePicker();
});
$('#dsPickSearch').addEventListener('input', event => {
  const query = norm(event.target.value);
  $$('#dsPickCountries [data-search]').forEach(label => label.classList.toggle('hidden', !!query && !label.dataset.search.includes(query)));
});
$('#dsPickBack').onclick = () => { hideOnlinePicker(); closeMenu(); };
$('#dsSourceBack').onclick = () => { hideOnlinePicker(); closeMenu(); };
$('#dsSourceOnline').onclick = () => { const d = DS_SOURCE.d; if (d) openDataset(d, { choose: true }); };
$('#dsSourceOffline').onclick = () => {
  if (!DS_SOURCE.d) return;
  const copies = allSets().filter(d => d.kind !== 'online');
  if (!copies.length) {
    const note = $('#dsSourceOfflineNote');
    note.textContent = 'No hay copias offline disponibles. Añade un archivo Parquet desde una carpeta o elige la copia online.';
    note.classList.remove('hidden');
    return;
  }
  hideOnlinePicker(); openOfflineMenu();
  if (copies.length === 1) openDataset(copies[0]);
};
$('#dsPickApply').onclick = () => {
  const d = DS_PICK.d; if (!d) return;
  d.selection = normalizeRadioSelection(DS_PICK.selection);
  PERSIST.online[d.src] = d.selection; IDB.set('online:selections', PERSIST.online);
  hideOnlinePicker(); openDataset(d);
};
$('#dsBusyCancel').onclick = () => { DSO.cancel = true; resetApp(); toast('Carga cancelada: no hay ningún conjunto activo'); };

/* Lista /data/ en GitHub Pages (no hay listado de carpetas): la API pública de GitHub, con caché de 10 min por sesión */
async function githubList() {
  const h = location.hostname; if (!/\.github\.io$/i.test(h)) return [];
  try { const c = JSON.parse(sessionStorage.getItem('ghData') || 'null'); if (c && Date.now() - c.t < 600000) return c.list; } catch {}
  const user = h.split('.')[0], seg = location.pathname.split('/').filter(Boolean)[0] || '', repos = [...new Set([seg && !/\./.test(seg) ? seg : '', user + '.github.io'].filter(Boolean))];
  for (const repo of repos) {
    try {
      const r = await fetch(`https://api.github.com/repos/${user}/${repo}/contents/data`, { headers: { Accept: 'application/vnd.github+json' } });
      if (!r.ok) continue; const j = await r.json(); if (!Array.isArray(j)) continue;
      const list = j.filter(x => x.type === 'file').map(x => ({ name: x.name, size: x.size || 0 }));
      try { sessionStorage.setItem('ghData', JSON.stringify({ t: Date.now(), list })); } catch {}
      return list;
    } catch {}
  }
  return [];
}
const DETECT_CACHE_KEY = 'detectData:v1';
function restoreDetectedData() {
  try {
    const c = JSON.parse(sessionStorage.getItem(DETECT_CACHE_KEY) || 'null');
    if (c && Date.now() - c.t < 120000 && Array.isArray(c.list)) { DS.det = c.list; DS.detAt = c.t; return true; }
  } catch {}
  return false;
}
async function detectData(force = false) {
  if (!force && restoreDetectedData()) return;
  const found = new Map();
  const add = (name, base, size = 0, abs = '') => {
    name = String(name || '').split(/[?#]/)[0].split('/').pop();
    try { name = decodeURIComponent(name); } catch {}
    if (/\.(parquet|json)$/i.test(name) && !skipJson.test(name) && !skipDs.test(name)) {
      const prev = found.get(name);
      found.set(name, { url: abs || base + encodeURIComponent(name), size: size || prev?.size || 0 });
    }
  };
  const bust = () => '?_=' + Date.now();   // evita que el navegador o el service worker devuelvan un listado antiguo
  const getJson = async u => { try { const r = await fetch(u, { cache: 'no-store' }); if (r.ok && !/text\/html/i.test(r.headers.get('content-type') || '')) return await r.json(); } catch {} return null; };
  const fromList = (j, base) => {
    const arr = Array.isArray(j) ? j : (j && (j.files || j.datasets || j.data || j.conjuntos || j.sets)) || [];
    if (!Array.isArray(arr)) return;
    for (const x of arr) {
      const nm = typeof x === 'string' ? x : (x && (x.name || x.file || x.filename || x.path || x.url)) || '';
      if (nm) add(nm, base, typeof x === 'object' ? Number(x.size || x.bytes || 0) : 0, /^https?:\/\//i.test(nm) ? nm : '');
    }
  };
  const known = ['radios_radiobrowser.parquet'];

  for (const base of [new URL('data/', document.baseURI).pathname, '/data/']) {
    // Se suman TODAS las fuentes: un index.json antiguo ya no oculta los archivos nuevos que pongas en /data
    fromList(await getJson(base + 'index.json' + bust()), base);
    try {   // listado HTML de la carpeta (python -m http.server, nginx, Apache…)
      const r = await fetch(base + bust(), { cache: 'no-store' });
      if (r.ok && /text\/html/i.test(r.headers.get('content-type') || '')) {
        const txt = await r.text();
        for (const m of txt.matchAll(/href=["']([^"'?#]+\.(?:parquet|json))["']/gi)) add(m[1], base);
      }
    } catch {}
    if (base === 'data/') for (const x of await githubList()) add(x.name, base, x.size);
    if (!found.size) for (const nm of ['manifest.json', 'files.json', 'datasets.json']) fromList(await getJson(base + nm + bust()), base);
    if (!found.size) {
      for (const nm of known) {
        try {
          const r = await fetch(base + nm, { method: 'HEAD', cache: 'no-store' });
          if (r.ok && !/text\/html/i.test(r.headers.get('content-type') || '')) add(nm, base, +(r.headers.get('content-length') || 0));
        } catch {}
      }
    }
    if (found.size) break;
  }
  // Lo que falte en data/ se toma de Hugging Face (dataset Sercadi/podcastsindex)
  for (const x of await hfList()) {
    if (!found.has(x.name)) add(x.name, 'data/', x.size, hfFileUrl(x.name));
  }

  const arr = [...found].sort((a, b) => a[0].localeCompare(b[0]));
  const sizes = await Promise.all(arr.map(async ([, info]) => {
    if (info.size > 0) return info.size;
    try { return +(await fetch(info.url, { method: 'HEAD', cache: 'no-store' })).headers.get('content-length') || 0; }
    catch { return 0; }
  }));

  DS.det = arr.map(([n, info], i) => ({
    id: 'url:' + n,
    kind: 'url',
    fname: n,
    url: info.url,
    size: sizes[i],
    label: dsLabel(n),
    ...dsMeta(n)
  }));
  for (const d of bundledParquetDatasets()) {
    if (!DS.det.some(x => x.id === d.id)) DS.det.push({ ...d, label: dsLabel(d.fname), ...dsMeta(d.fname), desc: `${dsMeta(d.fname).desc} · incluido desde /assets al compilar` });
  }
  DS.detAt = Date.now();
  try { sessionStorage.setItem(DETECT_CACHE_KEY, JSON.stringify({ t: DS.detAt, list: DS.det })); } catch {}
}
/* Vuelve la app a su estado inicial (sin conjunto): para el sonido, vacía listas y filtros y deja solo la invitación a elegir un conjunto */
function resetApp() {
  releaseHistoryArt();
  datasetLoadToken++;
  mapPodcastToken++;
  const podcastMapToggle = $('#radioMapVerification input[value="podcasts"]');
  if (podcastMapToggle) podcastMapToggle.checked = false;
  RMAP.reset();
  setDatasetBusy(''); hideOnlinePicker(); DS_SOURCE.offline = false;
  try { resetPlayer(); } catch (e) { console.error(e); }
  S.stations = []; S.ds = null; S.radioReady = false; loadFavs(); S.shared = []; S.shareSt = null; S.view = []; S.current = null;
  S.tab = 'top'; S.cat = ''; S.q = ''; S.pais = ''; S.extra = ''; S.req = []; S.page = 1; $('#q').value = '';
  hideHomeCarouselsForLoading();
  LS.set('lastDs', ''); LS.set('last', null); LS.set('wasPlaying', ''); try { sessionStorage.removeItem('dsOpen'); sessionStorage.removeItem('microapp'); } catch {}
  document.body.classList.remove('np-open', 'np-on'); closeSide();
  buildFilters(); rebuild(); renderEmpty();
}
const isActiveUserSet = uid => !!(S.ds && S.ds.kind === 'user' && S.ds.uid === uid);
async function loadUsers() {
  DS.users = ((await IDB.get('userSets')) || []).filter(u => u.list && Array.isArray(u.list) && !u.pq).map(u => ({
    id: 'user:' + u.id, uid: u.id, kind: 'user', fname: '', label: u.label, icon: '🧾',
    desc: `Lista propia · ${fmtN(u.list.length)} emisoras`, size: 0, list: u.list, pq: false
  }));
}
/* Tipo de archivo por extensión y, si no la tiene, por contenido (en móvil / iPad el selector deja elegir cualquier archivo) */
async function sniffKind(f) {
  try {
    const bytes = new Uint8Array(await f.slice(0, 256).arrayBuffer());
    const text = new TextDecoder().decode(bytes).replace(/^﻿/, '');
    if (bytes[0] === 0x50 && bytes[1] === 0x41 && bytes[2] === 0x52 && bytes[3] === 0x31) return 'parquet';
    if (/^\s*#EXTM3U/i.test(text)) return 'playlist';
    if (/^\s*[\[{]/.test(text)) return 'json';
  } catch {}
  if (/\.parquet$/i.test(f.name)) return 'parquet';
  if (/\.json$/i.test(f.name)) return 'json';
  if (isPlaylistFile(f.name)) return 'playlist';
  return '';
}
async function addLocalFiles(files, allowParquet = false) {
  const cand = [];
  for (const f of [...files]) {
    if (skipJson.test(f.name) || skipDs.test(f.name)) continue;
    const k = await sniffKind(f); if (k && (k !== 'parquet' || allowParquet)) cand.push([f, k]);
  }
  if (!cand.length) return toast(allowParquet ? 'No hay listas ni copias Parquet de Radio Browser compatibles' : 'No hay listas de radio compatibles');
  const allowDuplicates = !!$('#mAdd')?.classList.contains('on') && !!$('#aAllowDup')?.checked;
  let last, ok = 0, imported = 0, index = null;
  const importIndex = async () => {
    if (index) return index;
    index = impIndex();
    for (const station of S.stations) impAddToIndex(index, station);
    for (const item of S.custom) impAddToIndex(index, makeStation({ ...item, custom: true }));
    for (const set of ((await IDB.get('userSets')) || [])) if (set.list) for (const station of set.list) impAddToIndex(index, station);
    return index;
  };
  for (const [f, k] of cand) {
    try {
      S.pLabel = 'Todos los países';
      if ($('#dsMenu').classList.contains('on')) $('#dsList').innerHTML = `<div class="p-3 text-sm text-slate-400">⏳ Leyendo ${esc(f.name)}…</div>`; else toast(`⏳ Leyendo ${f.name}…`, 4000);
      const id = 'u' + Date.now().toString(36) + (ok++).toString(36), label = dsLabel(f.name) || f.name;
      if (k === 'parquet') {
        const d = { id: 'file:' + f.name, kind: 'local', blob: f, fname: f.name, size: f.size, label, ...dsMeta(f.name) };
        DS.local = [...DS.local.filter(x => x.id !== d.id), d]; last = d;
      } else {
        let list = rowsToStations(k === 'json' ? jsonToRows(await f.text()) : parsePlaylist(await f.text(), f.name));
        if (!list.length) throw new Error('no tiene emisoras');
        const idx = await importIndex();
        let skipped = 0;
        if (!allowDuplicates) {
          const merged = [];
          list.forEach((station, position) => {
            if (impIsDuplicate(idx, station)) { skipped++; return; }
            const item = impUniqueStation(station, id, position);
            merged.push(item); impAddToIndex(idx, item);
          });
          if (!merged.length) {
            toast(`⏭️ ${f.name}: todas las emisoras ya están añadidas (${fmtN(skipped)} omitidas)`, 5500);
            continue;
          }
          list = merged;
        } else {
          list = list.map((station, position) => {
            const item = impUniqueStation(station, id, position);
            impAddToIndex(idx, item);
            return item;
          });
        }
        const u = (await IDB.get('userSets')) || [];
        u.push({ id, label, fname: f.name, addedAt: Date.now(), allowDuplicates, skipped, total: list.length + skipped, list });
        await IDB.set('userSets', u);
        await loadUsers(); last = DS.users.find(d => d.uid === id); imported++;
      }
    } catch (e) { console.error(e); toast('❌ ' + f.name + ': ' + (e && e.message ? e.message : e), 7000); }
  }
  if (!last) { if ($('#dsMenu').classList.contains('on')) renderMenu(); return; }
  LS.set('dsMode', 'offline'); LS.set('dsCat', 'radios');
  if (imported) {
    if ($('#mAdd')?.classList.contains('on')) closeModals();
    await reloadMainDatabase();
    return;
  }
  if (cand.length === 1) openDataset(last); else openOfflineMenu();
}
function installDatasetStations(d, list, fromCache = false) {
  S.ds = d; S.stations = list.map(makeStation); loadFavs(); S.tab = 'top'; S.cat = ''; S.q = ''; $('#q').value = ''; S.pais = '';
  S.radioReady = true;
  LS.set('lastDs', d.id); if (d.kind !== 'user') LS.set('lastMainDs', d.id); try { sessionStorage.setItem('dsOpen', d.id); sessionStorage.setItem('microapp', 'radio'); } catch {} buildFilters(); rebuild(); closeMenu();
  if (typeof LIST_SCREEN !== 'undefined' && LIST_SCREEN.isOpen()) LIST_SCREEN.refresh();
  toast(`✅ ${d.label}: ${fmtN(list.length)} emisoras${fromCache ? ' (caché)' : ''}`);
}
async function openDataset(d, { choose = false } = {}) {
  if (!bootActive) await EXPERIENCE.requestConsent();
  if (document.querySelector('#experienceDenied:not(.hidden)')) return;
  await PERSIST_READY;
  if (d.kind === 'user') {
    const main = mainDatasetTarget();
    if (main && main.id !== d.id) return openDataset(main, { choose });
  }
  LS.set('dsCat', dsCat(d));
  if (choose && d.kind === 'online') { resetApp(); return showOnlinePicker(d); }
  if (d.kind === 'online' && !d.selection) { await PERSIST_READY; d.selection = normalizeRadioSelection(PERSIST.online[d.src] || { all: true }); }
  resetApp();
  closeMenu();
  const token = ++datasetLoadToken;
  showLoading(`Cargando ${d.label}…`);
  try {
    let list, fromCache = false;
    S.pLabel = 'Todos los países';
    const cacheKey = d.size ? `dsCache:${d.id}:${d.size}` : d.id.startsWith('asset:') && d.url ? `dsCache:${d.id}:${d.url}` : '';

    if (d.kind === 'user') {
      list = d.list;
      if (!list) throw new Error('No se encontró el contenido de este conjunto: añádelo de nuevo');
    } else if (d.kind === 'online') {
      const r = await loadOnline(d, !!d.force); d.force = false;
      if (token !== datasetLoadToken) return;
      list = r.list; fromCache = r.fromCache;
    } else if (cacheKey && (list = await IDB.get(cacheKey))) {
      fromCache = true;
    } else if (/\.json$/i.test(d.fname)) {
      list = rowsToStations(jsonToRows(d.blob ? await d.blob.text() : await (await fetch(d.url)).text()));
      if (cacheKey && Array.isArray(list) && list.length) IDB.set(cacheKey, list);
    } else {
      list = await parseParquet(d.blob || d.url, { byteLength: d.size });
      if (cacheKey && Array.isArray(list) && list.length) IDB.set(cacheKey, list);
    }

    if (token !== datasetLoadToken) return;
    if (d.kind !== 'user') {
      const overlay = await applyImportedOverlay(list);
      if (token !== datasetLoadToken) return;
      list = overlay.list;
    }
    if (!list.length) throw new Error('El conjunto no tiene emisoras');
    installDatasetStations(d, list, fromCache);
  } catch (e) {
    if (token !== datasetLoadToken) return;
    console.error(e); S.stations = []; S.ds = null; loadFavs(); rebuild(); renderEmpty(e.message); setDatasetBusy('');
    if (e.offlineFallback) { if (bootActive) bootPendingOffline = { d, e }; else showOfflinePrompt(d, e); return; }
    toast('❌ ' + e.message, 6000);
  }
}

async function startOnlineRadio(force = false) {
  const d = DS.online[0]; if (!d) return;
  if (force) d.force = true;
  try { await openDataset(d); } catch (e) { console.error(e); }
}
const offlineCopies = () => [...DS.det, ...DS.local].filter(d => d.kind === 'local' || /\.parquet$/i.test(d.fname || ''));
const OFFLINE_PROMPT = { d: null, cached: null };
function showOfflinePrompt(d, err) {
  const copies = offlineCopies();
  OFFLINE_PROMPT.d = d; OFFLINE_PROMPT.cached = err?.cachedList && err.cachedList.length ? err.cachedList : null;
  $('#offlinePromptText').textContent = copies.length
    ? 'No se pudo conectar con el servidor de Radio Browser. ¿Quieres cargar una copia Parquet offline? Los enlaces ORB solo se cargan desde el Parquet.'
    : 'No se pudo conectar con el servidor de Radio Browser y no se detectó ninguna copia Parquet. Puedes elegir un archivo Parquet, reintentar o continuar sin radios. Sin Parquet no se cargan enlaces ORB.';
  const parquet = $('#offlinePromptParquet');
  parquet.classList.toggle('hidden', !copies.length);
  if (copies.length) parquet.textContent = copies.length === 1 ? `📂 Cargar copia Parquet offline · ${copies[0].label}` : `📂 Elegir copia Parquet offline (${copies.length})`;
  $('#offlinePromptCache').classList.toggle('hidden', !OFFLINE_PROMPT.cached);
  openModal('mOfflinePrompt');
}
function openDatasetMenu() {
  releaseHistoryArt();
  closeModals();
  animatePanel($('#dsMenu'));
  $('#dsMenu').classList.add('on');
  syncDialogAccessibility();
  renderMenu();
  focusDialog('dsMenu');
}
function openOfflineMenu() {
  DS_SOURCE.offline = true; LS.set('dsMode', 'offline');
  openDatasetMenu();
  if (!DS.detAt || Date.now() - DS.detAt > 20000) detectData(true).then(() => { if ($('#dsMenu').classList.contains('on')) renderMenu(); }).catch(() => {});
}
const closeMenu = () => { setDatasetBusy(''); hideOnlinePicker(); DS_SOURCE.offline = false; $('#dsMenu').classList.remove('on'); syncDialogAccessibility(); };
function renderMenu() {
  const offline = DS_SOURCE.offline, L = offline ? menuSets() : [], last = LS.get('lastDs', '');
  $('#dsTitle').textContent = offline ? 'Radio offline' : 'Cargar radios';
  $('#dsSubtitle').textContent = offline ? 'Copias Parquet y listas guardadas en este dispositivo.' : 'Radio Browser en línea.';
  $('#dsNameHint').textContent = offline
    ? 'Las copias offline y tus listas guardadas se abren sin descargar Radio Browser.'
    : 'Radio Browser en línea.';
  $('#dsOfflineHead').classList.toggle('hidden', !offline);
  $('#dsList').classList.toggle('hidden', !offline);
  $('#dsList').innerHTML = L.length ? L.map(d => {
      const orb = /\.parquet$/i.test(d.fname || '');
      return `<div class="dsCard${d.id === last ? ' last' : ''}">
      <button type="button" class="dsCardMain" data-ds="${esc(d.id)}" aria-label="Abrir ${esc(d.label)}">
      <span class="dsIc" aria-hidden="true">${d.icon}</span>
      <span class="min-w-0 flex-1"><span class="font-bold truncate block">${esc(d.label)}${S.ds && S.ds.id === d.id ? '<span class="dsTag">activo</span>' : d.id === last ? '<span class="dsTag">último</span>' : ''}</span>
      <span class="text-xs text-slate-400 block">${esc(d.desc)}${orb ? ' · incluye enlaces ORB' : ''}</span><span class="text-[length:calc(11px_*_var(--font-scale))] text-slate-500 mt-1 truncate block">${esc(d.id.startsWith('asset:') ? 'incluido en la compilación · ' + d.fname : d.fname || 'guardado en este navegador')}${d.size ? ' · ' + fmtSize(d.size) : ''}</span></span></button>
      ${d.kind === 'user' ? `<button type="button" class="btn" data-delds="${esc(d.uid)}" title="Quitar esta lista" aria-label="Quitar ${esc(d.label)}">🗑️</button>` : ''}</div>`;
    }).join('')
    : '<div class="text-sm text-amber-300 mt-4">No hay copias offline disponibles. Añade un archivo Parquet o una lista guardada. Sin Parquet no se cargan enlaces ORB.</div>';
  const close = $('#dsClose'); if (close) close.classList.remove('hidden');
}
$('#dsList').addEventListener('click', async e => {
  const del = e.target.closest('[data-delds]');
  if (del) { await removeImportedSets([del.dataset.delds]); return; }
  const c = e.target.closest('[data-ds]'); if (c) { const d = allSets().find(x => x.id === c.dataset.ds); if (d) { if (d.kind === 'online') openDataset(d, { choose: true }); else openDataset(d); } }
});
/* ---------- Gestión de listas importadas (solo las añadidas por el usuario) ---------- */
const IMPORTED_SEL = new Set();
let IMPORTED_SETS = [];
function updateImportedActions() {
  const total = IMPORTED_SETS.length, selected = IMPORTED_SEL.size;
  const all = $('#listSetsSelectAll'), delSel = $('#listSetsDelSel'), delAll = $('#listSetsDelAll');
  if (all) { all.disabled = !total; all.textContent = I18N.tr(total && selected === total ? 'Quitar selección' : 'Seleccionar todas'); }
  if (delSel) { delSel.disabled = !selected; delSel.textContent = selected ? `🗑️ ${I18N.tr('Eliminar seleccionadas')} (${fmtN(selected)})` : `🗑️ ${I18N.tr('Eliminar seleccionadas')}`; }
  if (delAll) delAll.disabled = !total;
}
function renderImportedSets() {
  const box = $('#listSetsList'); if (!box) return;
  const ids = new Set(IMPORTED_SETS.map(set => set.id));
  for (const id of [...IMPORTED_SEL]) if (!ids.has(id)) IMPORTED_SEL.delete(id);
  box.innerHTML = IMPORTED_SETS.length ? IMPORTED_SETS.map(set => {
    const count = Array.isArray(set.list) ? set.list.length : 0;
    const date = set.addedAt ? new Date(set.addedAt).toLocaleDateString(I18N.loc) : '';
    const bits = [set.pq ? 'Parquet' : `${fmtN(count)} ${I18N.tr('emisoras')}`, set.allowDuplicates ? I18N.tr('Permitir duplicados activado') : '', date].filter(Boolean);
    const skipped = set.skipped ? ` · ${fmtN(set.skipped)} ${I18N.tr('duplicadas omitidas')}` : '';
    return `<div class="customRow" data-list-set-row="${esc(set.id)}">
      <input type="checkbox" data-list-set-check="${esc(set.id)}"${IMPORTED_SEL.has(set.id) ? ' checked' : ''} aria-label="${esc(I18N.tr('Seleccionar lista'))} ${esc(set.label || '')}">
      <div class="customMain" style="cursor:default"><strong>${esc(set.label || I18N.tr('Lista importada'))}</strong><small>${esc(bits.join(' · '))}${esc(skipped)}</small></div>
      <button type="button" class="customDel" data-list-set-del="${esc(set.id)}" title="${esc(I18N.tr('Eliminar lista'))}" aria-label="${esc(I18N.tr('Eliminar lista'))} ${esc(set.label || '')}">🗑️</button>
    </div>`;
  }).join('') : `<p class="customEmpty">${esc(I18N.tr('No has importado ninguna lista de radio. Usa «Añadir Emisoras» para importar archivos de listas.'))}</p>`;
  updateImportedActions();
}
async function refreshImportedSets() {
  IMPORTED_SETS = ((await IDB.get('userSets')) || []).filter(set => set && set.id).slice().reverse();
  const ids = new Set(IMPORTED_SETS.map(set => set.id));
  for (const id of [...IMPORTED_SEL]) if (!ids.has(id)) IMPORTED_SEL.delete(id);
  renderImportedSets();
}
async function openImportedSets() {
  IMPORTED_SEL.clear();
  await refreshImportedSets();
  openModal('mListSets');
}
async function removeImportedSets(ids) {
  const remove = new Set(ids);
  if (!remove.size) return 0;
  const all = (await IDB.get('userSets')) || [];
  for (const set of all) if (remove.has(set.id) && set.pq) await IDB.del('userSetData:' + set.id);
  const rest = all.filter(set => !remove.has(set.id));
  if (rest.length) await IDB.set('userSets', rest); else await IDB.del('userSets');
  await loadUsers();
  const last = String(LS.get('lastDs', '') || '');
  if (last.startsWith('user:') && remove.has(last.slice(5))) LS.set('lastDs', '');
  await reloadMainDatabase();
  await refreshImportedSets();
  return all.length - rest.length;
}
$('#listSetsList')?.addEventListener('change', e => {
  const cb = e.target.closest('[data-list-set-check]'); if (!cb) return;
  if (cb.checked) IMPORTED_SEL.add(cb.dataset.listSetCheck); else IMPORTED_SEL.delete(cb.dataset.listSetCheck);
  updateImportedActions();
});
$('#listSetsList')?.addEventListener('click', async e => {
  const del = e.target.closest('[data-list-set-del]'); if (!del) return;
  if (!confirm(I18N.tr('¿Eliminar esta lista importada?'))) return;
  const id = del.dataset.listSetDel;
  IMPORTED_SEL.delete(id);
  await removeImportedSets([id]);
  toast(I18N.tr('🗑️ Lista eliminada · base principal recargada'), 3200);
});
$('#listSetsSelectAll').onclick = () => {
  if (IMPORTED_SETS.length && IMPORTED_SEL.size === IMPORTED_SETS.length) IMPORTED_SEL.clear();
  else IMPORTED_SETS.forEach(set => IMPORTED_SEL.add(set.id));
  renderImportedSets();
};
$('#listSetsDelSel').onclick = async () => {
  const ids = [...IMPORTED_SEL]; if (!ids.length) return;
  if (!confirm(I18N.tr('¿Eliminar las listas seleccionadas?'))) return;
  IMPORTED_SEL.clear();
  await removeImportedSets(ids);
  toast(I18N.tr('🗑️ Listas eliminadas · base principal recargada'), 3200);
};
$('#listSetsDelAll').onclick = async () => {
  if (!IMPORTED_SETS.length) return;
  if (!confirm(I18N.tr('¿Eliminar todas las listas importadas?'))) return;
  const ids = IMPORTED_SETS.map(set => set.id);
  IMPORTED_SEL.clear();
  await removeImportedSets(ids);
  toast(I18N.tr('🗑️ Listas eliminadas · base principal recargada'), 3200);
};
/* ---------- Directorios de listas M3U (GitHub, webs y enlaces directos) ---------- */
const M3U = { editing: '', sources: [], importing: '', selected: new Map(), collapsed: new Set() };
const M3U_EXT = /\.(m3u8?|pls)(\?|#|$)/i;
const m3uUid = () => 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const m3uNameFromUrl = raw => {
  try {
    const u = new URL(raw), seg = u.pathname.split('/').filter(Boolean).map(decodeURIComponent);
    if (/github\.com$/i.test(u.hostname) && seg.length >= 2) {
      const tail = seg[2] === 'tree' ? seg.slice(4).join('/') : '';
      return `${seg[0]}/${seg[1]}${tail ? ' · ' + tail : ''}`;
    }
    return seg.length ? (seg.slice(-2).join(' · ')) : u.hostname;
  } catch { return raw; }
};
const m3uGithub = raw => {
  let u; try { u = new URL(raw); } catch { return null; }
  const host = u.hostname.toLowerCase(), seg = u.pathname.split('/').filter(Boolean).map(decodeURIComponent);
  if (host === 'raw.githubusercontent.com' && seg.length >= 4) return { kind: 'file', url: u.href };
  if (host !== 'github.com' || seg.length < 2) return null;
  const [owner, repo, ...rest] = seg;
  if (rest[0] === 'blob' && rest.length >= 4) return { kind: 'file', url: `https://raw.githubusercontent.com/${owner}/${repo}/${encodeURIComponent(rest[1])}/${rest.slice(2).map(encodeURIComponent).join('/')}` };
  const branch = rest[0] === 'tree' ? (rest[1] || '') : '';
  const path = rest[0] === 'tree' ? rest.slice(2).join('/') : '';
  return { kind: 'tree', owner, repo, branch, path };
};
async function m3uGithubTree(gh) {
  let branch = gh.branch;
  if (!branch) {
    try {
      const meta = await (await fetchT(`https://api.github.com/repos/${gh.owner}/${gh.repo}`, 12000, { headers: { Accept: 'application/vnd.github+json' } })).json();
      if (meta && meta.default_branch) branch = String(meta.default_branch);
    } catch {}
  }
  const branches = [...new Set([branch, 'main', 'master'].filter(Boolean))];
  let lastErr = null;
  for (const b of branches) {
    try {
      const r = await fetchT(`https://api.github.com/repos/${gh.owner}/${gh.repo}/git/trees/${encodeURIComponent(b)}?recursive=1`, 18000, { headers: { Accept: 'application/vnd.github+json' } });
      const data = await r.json();
      if (!data || !Array.isArray(data.tree)) throw new Error('Respuesta de GitHub no válida');
      const prefix = gh.path ? gh.path.replace(/^\/+|\/+$/g, '') + '/' : '';
      const out = [];
      for (const item of data.tree) {
        if (!item || item.type !== 'blob') continue;
        const full = String(item.path || '');
        if (!M3U_EXT.test(full) || (prefix && !full.startsWith(prefix))) continue;
        const rel = prefix ? full.slice(prefix.length) : full;
        const base = rel.split('/').pop() || rel;
        const label = dsLabel(base) || base;
        const folder = rel.includes('/') ? rel.split('/').slice(0, -1).join('/') : '';
        out.push({
          name: folder ? `${label} · ${folder}` : label,
          label, folder, path: rel,
          url: `https://raw.githubusercontent.com/${gh.owner}/${gh.repo}/${encodeURIComponent(b)}/${full.split('/').map(encodeURIComponent).join('/')}`
        });
      }
      return out;
    } catch (e) { lastErr = e; }
  }
  throw lastErr || new Error('No se pudo leer el repositorio');
}
async function m3uResolveSource(source) {
  const raw = String(source.url || '').trim();
  const gh = m3uGithub(raw);
  if (gh && gh.kind === 'file') {
    if (!M3U_EXT.test(gh.url)) return [];
    let filename = 'Lista M3U';
    try { filename = decodeURIComponent(new URL(gh.url).pathname.split('/').pop() || filename); } catch {}
    const label = dsLabel(filename) || filename;
    return [{ name: label, label, folder: '', path: filename, url: gh.url }];
  }
  if (gh && gh.kind === 'tree') return m3uGithubTree(gh);
  if (M3U_EXT.test(raw)) {
    let filename = 'Lista M3U';
    try { filename = decodeURIComponent(new URL(raw).pathname.split('/').pop() || filename); } catch {}
    const label = dsLabel(filename) || filename;
    return [{ name: label, label, folder: '', path: filename, url: raw }];
  }
  const r = await fetchT(raw, 15000);
  const text = await r.text();
  if (/^\s*#EXTM3U/i.test(text) || /^\s*\[playlist\]/i.test(text)) {
    let filename = 'Lista M3U';
    try { filename = decodeURIComponent(new URL(raw).pathname.split('/').pop() || filename); } catch {}
    const label = dsLabel(filename) || filename;
    return [{ name: label, label, folder: '', path: filename, url: raw }];
  }
  const out = [], seen = new Set();
  for (const match of text.matchAll(/<a\b[^>]*\bhref\s*=\s*["']([^"']+)["']/gi)) {
    const href = unent(match[1]).trim();
    if (!href || href.startsWith('#') || /^(javascript|mailto):/i.test(href)) continue;
    let abs; try { abs = new URL(href, raw).href; } catch { continue; }
    if (!/^https?:\/\//i.test(abs)) continue;
    let pathname; try { pathname = new URL(abs).pathname; } catch { continue; }
    if (!M3U_EXT.test(pathname) || seen.has(abs)) continue;
    seen.add(abs);
    const filename = decodeURIComponent(pathname.split('/').pop() || '') || 'Lista M3U';
    const label = dsLabel(filename) || filename;
    let rel = '';
    try {
      const baseUrl = new URL(raw), absUrl = new URL(abs);
      if (baseUrl.origin === absUrl.origin) {
        const baseDir = baseUrl.pathname.replace(/[^/]*$/, '');
        if (absUrl.pathname.startsWith(baseDir)) rel = decodeURIComponent(absUrl.pathname.slice(baseDir.length));
      }
    } catch {}
    rel = rel.replace(/^\/+/, '') || filename;
    const folder = rel.includes('/') ? rel.split('/').slice(0, -1).join('/') : '';
    out.push({ name: folder ? `${label} · ${folder}` : label, label, folder, path: rel, url: abs });
  }
  return out;
}
const m3uSaveSources = () => IDB.set('m3uDirs', M3U.sources);
const m3uPathOf = entry => {
  if (entry?.path) return String(entry.path).replace(/^\/+|\/+$/g, '');
  const name = String(entry?.label || entry?.name || '').trim();
  const sep = name.indexOf(' · ');
  if (sep >= 0) {
    const label = name.slice(0, sep), folder = name.slice(sep + 3);
    return folder ? `${folder}/${label}` : label;
  }
  return name || String(entry?.url || 'Lista M3U');
};
const m3uBuildTree = entries => {
  const root = { folders: new Map(), files: [] };
  entries.forEach((entry, index) => {
    const rel = m3uPathOf(entry);
    const parts = rel.split('/').filter(Boolean);
    const fileName = parts.pop() || entry.label || entry.name || entry.url || 'Lista M3U';
    let node = root;
    for (const part of parts) {
      if (!node.folders.has(part)) node.folders.set(part, { name: part, folders: new Map(), files: [] });
      node = node.folders.get(part);
    }
    node.files.push({ entry, index, label: entry.label || fileName });
  });
  return root;
};
const m3uFolderEntries = (node, out = []) => {
  for (const folder of node.folders.values()) m3uFolderEntries(folder, out);
  for (const file of node.files) out.push(file.entry);
  return out;
};
const m3uSelectedUrls = sourceId => {
  if (!M3U.selected.has(sourceId)) M3U.selected.set(sourceId, new Set());
  return M3U.selected.get(sourceId);
};
const m3uSelectedEntries = source => {
  if (!source) return [];
  const selected = M3U.selected.get(source.id);
  const entries = Array.isArray(source.entries) ? source.entries : [];
  if (!selected || !selected.size) return [];
  return entries.filter(entry => selected.has(entry.url));
};
const m3uRender = () => {
  const box = $('#m3uDirsList'); if (!box) return;
  const scrollTop = box.scrollTop;
  const list = M3U.sources.slice().sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
  const renderTreeFiles = (node, sourceId, pathPrefix, depth, selected) => {
    const folders = [...node.folders.entries()].sort((a, b) => a[0].localeCompare(b[0], I18N.loc, { sensitivity: 'base' }));
    const files = node.files.slice().sort((a, b) => a.label.localeCompare(b.label, I18N.loc, { sensitivity: 'base' }));
    let html = '';
    for (const [name, folder] of folders) {
      const folderPath = pathPrefix ? `${pathPrefix}/${name}` : name;
      const urls = m3uFolderEntries(folder).map(entry => entry.url).filter(Boolean);
      const picked = urls.filter(url => selected.has(url)).length;
      const collapsed = M3U.collapsed.has(`${sourceId}|${folderPath}`);
      const indeterminate = picked > 0 && picked < urls.length;
      html += `<div class="m3uFolder" style="--m3u-depth:${depth}">
        <div class="m3uFolderRow">
          <button type="button" class="m3uTreeToggle" data-m3u-toggle-folder="${esc(folderPath)}" data-m3u-source="${esc(sourceId)}" aria-expanded="${collapsed ? 'false' : 'true'}" aria-label="${esc(I18N.tr(collapsed ? 'Expandir carpeta' : 'Contraer carpeta'))}">${collapsed ? '▸' : '▾'}</button>
          <label class="m3uCheck"><input type="checkbox" data-m3u-folder-pick="${esc(folderPath)}" data-m3u-source="${esc(sourceId)}" ${picked === urls.length && urls.length ? 'checked' : ''} ${indeterminate ? 'data-m3u-indeterminate="1"' : ''} aria-label="${esc(I18N.tr('Seleccionar carpeta'))} ${esc(name)}"></label>
          <span class="m3uFolderName">📁 ${esc(name)}</span>
          <span class="m3uFolderCount">${esc(fmtN(urls.length))}</span>
        </div>
        <div class="m3uFolderChildren${collapsed ? ' hidden' : ''}">${renderTreeFiles(folder, sourceId, folderPath, depth + 1, selected)}</div>
      </div>`;
    }
    for (const file of files) {
      const entry = file.entry;
      const checked = selected.has(entry.url);
      html += `<div class="m3uFileRow" style="--m3u-depth:${depth}">
        <span class="m3uTreeSpacer" aria-hidden="true"></span>
        <label class="m3uCheck"><input type="checkbox" data-m3u-entry="${esc(entry.url)}" data-m3u-source="${esc(sourceId)}" ${checked ? 'checked' : ''} aria-label="${esc(I18N.tr('Seleccionar enlace'))} ${esc(file.label)}"></label>
        <span class="m3uFileName" title="${esc(entry.url)}">🎵 ${esc(file.label)}</span>
      </div>`;
    }
    return html;
  };
  box.innerHTML = list.length ? list.map(source => {
    const entries = Array.isArray(source.entries) ? source.entries : [];
    const count = entries.length;
    const selected = m3uSelectedUrls(source.id);
    const validUrls = new Set(entries.map(entry => entry.url).filter(Boolean));
    for (const url of [...selected]) if (!validUrls.has(url)) selected.delete(url);
    const selectedCount = selected.size;
    const allPicked = count > 0 && selectedCount === count;
    const date = source.updatedAt ? new Date(source.updatedAt).toLocaleDateString(I18N.loc) : '';
    const busy = !!source.loading, importing = M3U.importing === source.id, locked = !!M3U.importing;
    let meta = busy ? I18N.tr('Cargando directorio…') : importing ? I18N.tr('Cargando listas M3U…') : `${fmtN(count)} ${I18N.tr('listas M3U')}${selectedCount ? ` · ${fmtN(selectedCount)} ${I18N.tr('seleccionadas')}` : ''}${date ? ' · ' + date : ''}`;
    if (source.error === 'empty') meta = I18N.tr('No se encontraron listas M3U en este directorio.');
    if (source.error === 'error') meta = I18N.tr('No se pudo leer el directorio. Comprueba el enlace o inténtalo de nuevo.');
    const tree = count ? m3uBuildTree(entries) : null;
    const loadLabel = importing ? I18N.tr('Cargando listas M3U…') : selectedCount ? `${I18N.tr('Cargar seleccionadas')} (${fmtN(selectedCount)})` : I18N.tr('Cargar');
    const treeHtml = tree ? `<div class="m3uTreeWrap">
      <div class="m3uTreeTools">
        <label class="m3uCheck"><input type="checkbox" data-m3u-source-all="${esc(source.id)}" data-m3u-source="${esc(source.id)}" ${allPicked ? 'checked' : ''} ${selectedCount > 0 && !allPicked ? 'data-m3u-indeterminate="1"' : ''}> <span>${esc(I18N.tr('Seleccionar todo'))}</span></label>
        <span class="m3uSelInfo">${esc(fmtN(selectedCount))} / ${esc(fmtN(count))}</span>
        <button type="button" class="btn m3uBtn" data-m3u-clear-sel="${esc(source.id)}" ${selectedCount ? '' : 'disabled'}>${esc(I18N.tr('Quitar selección'))}</button>
      </div>
      <div class="m3uTree" role="tree" aria-label="${esc(source.name || source.url)}">${renderTreeFiles(tree, source.id, '', 0, selected)}</div>
    </div>` : '';
    return `<div class="customRow m3uDirRow" data-m3u-row="${esc(source.id)}">
      <div class="m3uDirHead">
        <div class="customMain" style="cursor:default"><strong>${esc(source.name || source.url)}</strong><small>${esc(meta)}</small><small class="m3uDirUrl">${esc(source.url)}</small></div>
        <div class="m3uDirActions">
          <button type="button" class="btn m3uBtn" data-m3u-load="${esc(source.id)}" ${(!count || busy || locked) ? 'disabled' : ''}>${esc(loadLabel)}</button>
          <button type="button" class="btn m3uBtn" data-m3u-refresh="${esc(source.id)}" ${(busy || locked) ? 'disabled' : ''} title="${esc(I18N.tr('Actualizar'))}" aria-label="${esc(I18N.tr('Actualizar'))} ${esc(source.name || '')}">⟳</button>
          <button type="button" class="btn m3uBtn" data-m3u-edit="${esc(source.id)}" ${locked ? 'disabled' : ''} title="${esc(I18N.tr('Editar'))}" aria-label="${esc(I18N.tr('Editar'))} ${esc(source.name || '')}">✎</button>
          <button type="button" class="customDel" data-m3u-del="${esc(source.id)}" ${locked ? 'disabled' : ''} title="${esc(I18N.tr('Eliminar'))}" aria-label="${esc(I18N.tr('Eliminar'))} ${esc(source.name || '')}">🗑️</button>
        </div>
      </div>
      ${treeHtml}
    </div>`;
  }).join('') : `<p class="customEmpty">${esc(I18N.tr('No hay directorios guardados. Añade un enlace de GitHub o de una web con listas M3U.'))}</p>`;
  box.querySelectorAll('[data-m3u-indeterminate="1"]').forEach(input => { input.indeterminate = true; });
  box.scrollTop = scrollTop;
};
const m3uResetForm = () => {
  M3U.editing = '';
  const name = $('#m3uDirName'), url = $('#m3uDirUrl'), save = $('#m3uDirSave'), cancel = $('#m3uDirCancel');
  if (name) name.value = ''; if (url) url.value = '';
  if (save) save.textContent = I18N.tr('Añadir directorio');
  if (cancel) cancel.hidden = true;
};
async function m3uFetchSource(source) {
  M3U.selected.delete(source.id);
  source.loading = true; source.error = ''; m3uRender();
  try {
    const entries = await m3uResolveSource(source);
    source.entries = entries;
    source.updatedAt = Date.now();
    source.error = entries.length ? '' : 'empty';
  } catch (e) {
    console.error(e);
    if (!Array.isArray(source.entries)) source.entries = [];
    source.error = 'error';
  } finally {
    source.loading = false;
    m3uRender();
  }
}
async function m3uClearTextCache(entries) {
  await Promise.all((entries || []).map(entry => IDB.del('m3uText:' + hash(entry.url).toString(36)).catch(() => {})));
}
async function m3uRefreshAll() {
  if (!M3U.sources.length) return;
  await Promise.all(M3U.sources.map(async source => { await m3uClearTextCache(source.entries); return m3uFetchSource(source); }));
  await m3uSaveSources();
  m3uRender();
}
async function importPlaylistTexts(files) {
  const index = impIndex();
  for (const station of S.stations) impAddToIndex(index, station);
  for (const item of S.custom) impAddToIndex(index, makeStation({ ...item, custom: true }));
  const sets = ((await IDB.get('userSets')) || []);
  for (const set of sets) if (set && Array.isArray(set.list)) for (const station of set.list) impAddToIndex(index, station);
  let imported = 0, skipped = 0, failed = 0;
  for (const file of files) {
    try {
      let list = rowsToStations(parsePlaylist(file.text, file.name));
      if (!list.length) throw new Error('sin emisoras');
      const id = 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
      const label = dsLabel(file.name) || file.name || 'Lista M3U';
      let kept = [], dropped = 0;
      list.forEach((station, position) => {
        if (impIsDuplicate(index, station)) { dropped++; return; }
        const item = impUniqueStation(station, id, position);
        kept.push(item); impAddToIndex(index, item);
      });
      skipped += dropped;
      if (!kept.length) continue;
      sets.push({ id, label, fname: file.name || label, addedAt: Date.now(), allowDuplicates: false, skipped: dropped, total: kept.length + dropped, list: kept });
      imported++;
    } catch (e) { console.error(e); failed++; }
  }
  if (imported) { await IDB.set('userSets', sets); await loadUsers(); }
  return { imported, skipped, failed };
}
async function m3uImportSource(source, selected = null) {
  if (!source || M3U.importing) return;
  const entries = Array.isArray(selected) ? selected : (Array.isArray(source.entries) ? source.entries : []);
  if (!entries.length) { toast(I18N.tr('No hay listas M3U para cargar')); return; }
  M3U.importing = source.id; m3uRender();
  let result = { imported: 0, skipped: 0, failed: 0 }, fetchFailed = 0;
  const filesByIndex = new Array(entries.length);
  const pending = [];
  let next = 0;
  try {
    const worker = async () => {
      while (next < entries.length) {
        const index = next++;
        const entry = entries[index];
        try {
          const cacheKey = 'm3uText:' + hash(entry.url).toString(36);
          let text = await IDB.get(cacheKey);
          if (!text) {
            const r = await fetchT(entry.url, 15000);
            text = await r.text();
            if (!text || !text.trim()) throw new Error('vacío');
            pending.push(IDB.set(cacheKey, text).catch(() => {}));
            if (pending.length >= 20) await Promise.all(pending.splice(0));
          }
          filesByIndex[index] = { name: entry.name || dsLabel(entry.url) || 'Lista M3U', text };
        } catch (e) { console.warn(e); fetchFailed++; }
      }
    };
    await Promise.all(Array.from({ length: Math.min(12, entries.length) }, worker));
    if (pending.length) await Promise.all(pending);
    const files = filesByIndex.filter(Boolean);
    if (files.length) result = await importPlaylistTexts(files);
  } finally {
    M3U.importing = ''; m3uRender();
  }
  if (result.imported) {
    await reloadMainDatabase();
    toast(I18N.tr('✅ Listas añadidas · base principal recargada'), 4200);
    if ($('#mM3uDirs')?.classList.contains('on')) m3uRender();
    return;
  }
  if (result.skipped) toast(I18N.tr('Todas las emisoras de estas listas ya están añadidas'), 4500);
  else if (fetchFailed || !files.length) toast(I18N.tr('No se pudo cargar la lista'), 5000);
  else toast(I18N.tr('No se pudo cargar ninguna lista'), 5000);
}
async function openM3uDirs() {
  closeModals();
  M3U.sources = ((await IDB.get('m3uDirs')) || []).filter(source => source && source.id).map(source => ({ ...source, entries: Array.isArray(source.entries) ? source.entries : [], loading: false }));
  M3U.selected.clear();
  m3uResetForm();
  m3uRender();
  openModal('mM3uDirs');
}
$('#m3uDirForm')?.addEventListener('submit', async event => {
  event.preventDefault();
  const urlInput = $('#m3uDirUrl'), nameInput = $('#m3uDirName');
  const rawUrl = String(urlInput?.value || '').trim();
  let parsed; try { parsed = new URL(rawUrl); } catch { parsed = null; }
  if (!parsed || !/^https?:$/i.test(parsed.protocol)) { toast(I18N.tr('Escribe un enlace http(s) válido')); return; }
  const url = parsed.href;
  const name = String(nameInput?.value || '').trim() || m3uNameFromUrl(url);
  let source;
  const wasEditing = !!M3U.editing;
  if (wasEditing) {
    source = M3U.sources.find(item => item.id === M3U.editing);
    if (!source) { m3uResetForm(); return; }
    source.name = name; source.url = url; source.entries = []; source.error = ''; source.updatedAt = 0;
    M3U.selected.delete(source.id);
  } else {
    source = { id: m3uUid(), name, url, addedAt: Date.now(), updatedAt: 0, entries: [], error: '' };
    M3U.sources.unshift(source);
  }
  m3uResetForm();
  await m3uSaveSources();
  await m3uFetchSource(source);
  await m3uSaveSources();
  toast(I18N.tr(wasEditing ? 'Directorio actualizado' : 'Directorio añadido'), 2600);
});
$('#m3uDirCancel')?.addEventListener('click', () => m3uResetForm());
$('#m3uDirsRefresh')?.addEventListener('click', () => m3uRefreshAll());
$('#m3uDirsList')?.addEventListener('click', async event => {
  const toggleBtn = event.target.closest('[data-m3u-toggle-folder]');
  if (toggleBtn) {
    const key = `${toggleBtn.dataset.m3uSource}|${toggleBtn.dataset.m3uToggleFolder}`;
    if (M3U.collapsed.has(key)) M3U.collapsed.delete(key); else M3U.collapsed.add(key);
    m3uRender();
    return;
  }
  const clearSelBtn = event.target.closest('[data-m3u-clear-sel]');
  if (clearSelBtn) {
    M3U.selected.delete(clearSelBtn.dataset.m3uClearSel);
    m3uRender();
    return;
  }
  const loadBtn = event.target.closest('[data-m3u-load]');
  if (loadBtn) {
    const source = M3U.sources.find(item => item.id === loadBtn.dataset.m3uLoad);
    if (source) { const picked = m3uSelectedEntries(source); await m3uImportSource(source, picked.length ? picked : null); }
    return;
  }
  const refreshBtn = event.target.closest('[data-m3u-refresh]');
  if (refreshBtn) {
    const source = M3U.sources.find(item => item.id === refreshBtn.dataset.m3uRefresh); if (!source || source.loading) return;
    M3U.selected.delete(source.id);
    await m3uClearTextCache(source.entries);
    await m3uFetchSource(source); await m3uSaveSources(); m3uRender();
    if (source.error !== 'error' && source.error !== 'empty') toast(I18N.tr('Directorio actualizado'), 2400);
    return;
  }
  const editBtn = event.target.closest('[data-m3u-edit]');
  if (editBtn) {
    const source = M3U.sources.find(item => item.id === editBtn.dataset.m3uEdit); if (!source) return;
    M3U.editing = source.id;
    const name = $('#m3uDirName'), url = $('#m3uDirUrl'), save = $('#m3uDirSave'), cancel = $('#m3uDirCancel');
    if (name) name.value = source.name || '';
    if (url) url.value = source.url || '';
    if (save) save.textContent = I18N.tr('Guardar cambios');
    if (cancel) cancel.hidden = false;
    $('#mM3uDirs .modal')?.scrollTo({ top: 0, behavior: 'smooth' });
    name?.focus();
    return;
  }
  const delBtn = event.target.closest('[data-m3u-del]');
  if (delBtn) {
    if (!confirm(I18N.tr('¿Eliminar este directorio?'))) return;
    const id = delBtn.dataset.m3uDel;
    M3U.sources = M3U.sources.filter(item => item.id !== id);
    M3U.selected.delete(id);
    if (M3U.editing === id) m3uResetForm();
    await m3uSaveSources(); m3uRender(); toast(I18N.tr('Directorio eliminado'), 2400);
  }
});
$('#m3uDirsList')?.addEventListener('change', event => {
  const input = event.target.closest('input[type="checkbox"]');
  if (!input) return;
  const sourceId = input.dataset.m3uSource;
  const source = M3U.sources.find(item => item.id === sourceId);
  if (!source) return;
  const selected = m3uSelectedUrls(sourceId);
  const entries = Array.isArray(source.entries) ? source.entries : [];
  if (input.dataset.m3uEntry) {
    if (input.checked) selected.add(input.dataset.m3uEntry); else selected.delete(input.dataset.m3uEntry);
  } else if (input.dataset.m3uFolderPick) {
    const prefix = input.dataset.m3uFolderPick.replace(/\/+$/, '') + '/';
    for (const entry of entries) {
      if (!entry.url || !m3uPathOf(entry).startsWith(prefix)) continue;
      if (input.checked) selected.add(entry.url); else selected.delete(entry.url);
    }
  } else if (input.dataset.m3uSourceAll) {
    if (input.checked) for (const entry of entries) { if (entry.url) selected.add(entry.url); }
    else selected.clear();
  }
  m3uRender();
});
$('#aListFiles').onclick = () => $('#fileParquet').click();
$('#aListFolder').onclick = () => $('#fileDir').click();
$('#dsRescan').onclick = async () => { $('#dsList').innerHTML = '<div class="p-3 text-sm text-slate-400">Buscando…</div>'; await detectData(true); renderMenu(); };
$('#dsAddParquet').onclick = () => $('#fileParquetOffline').click();
$('#dsClose').onclick = closeMenu;
$('#fileParquet').onchange = e => { const f = [...e.target.files]; e.target.value = ''; addLocalFiles(f); };
$('#fileDir').onchange = e => { const f = [...e.target.files]; e.target.value = ''; addLocalFiles(f, true); };
$('#fileParquetOffline').onchange = e => { const f = [...e.target.files]; e.target.value = ''; if (f.length) addLocalFiles(f, true); };
$('#offlinePromptParquet').onclick = () => {
  const copies = offlineCopies(); if (!copies.length) return;
  closeModals();
  if (copies.length === 1) openDataset(copies[0]); else openOfflineMenu();
};
$('#offlinePromptCache').onclick = async () => {
  const d = OFFLINE_PROMPT.d, cached = OFFLINE_PROMPT.cached; if (!d || !cached) return;
  closeModals(); resetApp();
  const overlay = await applyImportedOverlay(cached);
  installDatasetStations(d, overlay.list, true);
};
$('#offlinePromptFile').onclick = () => { closeModals(); $('#fileParquetOffline').click(); };
$('#offlinePromptRetry').onclick = () => { closeModals(); startOnlineRadio(true); };
$('#offlinePromptCancel').onclick = () => closeModals();

/* ---------- Exportación ---------- */
function openExport() {
  closeModals();
  const cnt = { view: S.view.length, all: S.all.length, favs: S.all.filter(station => S.favs.has(station.id)).length, custom: S.custom.length };
  const opts = [['view', 'Lista filtrada actual'], ['all', 'Todo el conjunto (y mis emisoras)'], ['favs', 'Mis favoritas'], ['custom', 'Emisoras añadidas por mí']].map(([k, t]) => `<option value="${k}" ${cnt[k] ? '' : 'disabled'}>${t} (${fmtN(cnt[k])})</option>`);
  $('#eScope').innerHTML = opts.join('');
  const first = [...$('#eScope').options].find(o => !o.disabled); if (first) $('#eScope').value = first.value;
  $('#eOnlyRow').style.display = ''; $('#eTitle').textContent = '📤 Exportar emisoras'; openModal('mExp');
}
const stRec = station => ({ nombre: station.n, pais: station.p, countrycode: station.cc || countryCode(station.p).toUpperCase(), ciudad: station.c, stream: station.s, web: station.w, onlineradiobox: station.o, playlist: station.l, votes: station.votes || 0, latitud: station.lat ?? '', longitud: station.lon ?? '', geoApprox: !!station.geoApprox, categoria: station.cat, generos: station.t });
function download(name, data, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 3000); }
function exportStationM3u(station) {
  if (!station?.s) return toast('Esta emisora no tiene un stream directo para exportar', 4500);
  try {
    const entry = { ...stRec(station), grupo: CATS[station.cat] || station.cat || '', logo: station.logo || '' };
    const out = serializePlaylist([entry], 'm3u', station.n);
    const filename = norm(station.n).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'emisora';
    download(`${filename}.${out.extension}`, out.content, out.mime);
    toast(`📤 ${station.n} exportada a M3U`);
  } catch (error) { console.error(error); toast('❌ No se pudo exportar la emisora: ' + error.message, 5000); }
}
async function doExport() {
  const sc = $('#eScope').value, fmt = $('#eFmt').value, day = new Date().toISOString().slice(0, 10);
  let L = sc === 'view' ? S.view : sc === 'favs' ? S.all.filter(station => S.favs.has(station.id)) : sc === 'custom' ? S.all.filter(station => station.custom) : S.all;
  if ($('#eOnlyS').checked) L = L.filter(station => station.s);
  const R = L.map(stRec); if (!R.length) return toast('No hay emisoras que exportar con esa selección');
  const slug = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const TIPO = { view: 'lista-filtrada', all: 'conjunto-completo', favs: 'favoritas', custom: 'mis-emisoras' };
  const setNom = S.ds ? S.ds.label : '', global = sc === 'custom';
  const nombreFichero = [TIPO[sc] || sc, global ? '' : setNom, day].map(slug).filter(Boolean).join('_');
  const nombre = sc === 'favs' ? 'Favoritas · ' + setNom : sc === 'custom' ? 'Mis emisoras' : sc === 'view' ? 'Lista filtrada · ' + setNom : setNom || 'Radio Browser';
  const K = Object.keys(R[0]), name = nombreFichero || 'emisoras'; let total = R.length;
  const flat = value => Array.isArray(value) ? value.join('|') : String(value ?? '');
  if (fmt === 'json') {
    const o = { app: 'Mi Radio FM', tipo: 'conjunto', v: 1, ambito: sc, nombre, ...(sc === 'favs' ? { ambito: 'favoritas', conjunto: S.ds ? S.ds.id : '', conjuntoNombre: setNom, ids: L.map(station => station.id) } : {}), creado: new Date().toISOString(), total: R.length, emisoras: R };
    download(name + '.json', JSON.stringify(o, null, 1), 'application/json');
  } else if (fmt === 'csv') {
    const q = value => { value = flat(value); return /[",\n\r]/.test(value) ? '"' + value.replace(/"/g, '""') + '"' : value; };
    download(name + '.csv', '﻿' + K.join(',') + '\r\n' + R.map(row => K.map(k => q(row[k])).join(',')).join('\r\n'), 'text/csv;charset=utf-8');
  } else if (fmt !== 'parquet') {
    const entries = L.map(station => ({ ...stRec(station), grupo: CATS[station.cat] || station.cat || '', logo: station.logo || '' }));
    if (!entries.length) return toast('Ninguna de estas emisoras tiene stream directo', 5000);
    try { const out = serializePlaylist(entries, fmt, nombre); total = entries.length; download(`${name}.${out.extension}`, out.content, out.mime); }
    catch (e) { console.error(e); return toast('❌ ' + e.message, 5000); }
  } else {
    try { const { parquetWriteBuffer } = await import('hyparquet-writer'); download(name + '.parquet', await parquetWriteBuffer({ columnData: K.map(k => ({ name: k, type: 'STRING', data: R.map(row => flat(row[k])) })) }), 'application/octet-stream'); }
    catch (e) { console.error(e); return toast('❌ No se pudo crear el parquet (¿sin conexión?). Prueba con JSON o CSV', 6000); }
  }
  closeModals(); toast(`📤 ${fmtN(total)} emisoras exportadas`);
}
$('#eGo').onclick = doExport;

/* ---------- Caché con caducidad: si no se usa la app en unos días, se borra sola ---------- */
const CACHE_DIAS = [0, 3, 7, 14, 30], cacheDias = () => { const v = LS.get('cacheDias', 7); return CACHE_DIAS.includes(v) ? v : 7; };
const CACHE_PURGA = (() => {
  const ahora = Date.now(), ult = +LS.get('lastUse', 0) || 0, dias = cacheDias(), r = { hecho: false, dias: 0, p: Promise.resolve() };
  const caduca = dias > 0 && ult > 0 && ahora - ult > dias * 864e5 && navigator.onLine !== false;
  LS.set('lastUse', ahora);
  if (!caduca) return r;
  r.hecho = true; r.dias = Math.round((ahora - ult) / 864e5);
  const esCache = k => /^(dsCache:|podcasts:|image-cache:)/.test(k) || k === 'logos' || k === 'lyrics';
  r.p = (async () => {
    await PERSIST_READY;
    try {
      const db = await IDB.open();
      await new Promise((res, rej) => {
        const tx = db.transaction('kv', 'readwrite'), cur = tx.objectStore('kv').openCursor();
        cur.onsuccess = () => {
          const c = cur.result;
          if (!c) return;
          if (typeof c.key === 'string' && esCache(c.key)) c.delete();
          c.continue();
        };
        tx.oncomplete = res; tx.onerror = () => rej(tx.error);
      });
    } catch {}
    try { if ('caches' in window) for (const k of await caches.keys()) await caches.delete(k); } catch {}
    try { await OPFS.clear(); } catch {}
  })();
  return r;
})();
const marcarUso = () => LS.set('lastUse', Date.now());
setInterval(marcarUso, 10 * 60e3);
window.addEventListener('pagehide', marcarUso);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') marcarUso(); });
{
  const sel = $('#oCacheDias');
  if (sel) {
    sel.value = String(cacheDias());
    sel.onchange = () => {
      LS.set('cacheDias', +sel.value);
      toast(+sel.value ? `🧹 La caché se borrará tras ${sel.options[sel.selectedIndex].text} sin usar la app` : 'La caché no se borrará sola');
    };
  }
}

/* ---------- 13.11 Pantalla de géneros y países (Radio / Podcasts) ---------- */
const GENRE_SCREEN = (() => {
  const G = {
    open: false, section: 'genres', media: 'radio', view: 'list', detail: '', viewMode: 'cards',
    perPage: 24, page: 1, pages: 1, sort: 'popular', filter: 'all',
    podCats: null, podCatsLoading: false, podLangs: null, podLangsLoading: false, podLangTotal: 0, podKind: '',
    podCountryCounts: null, podTotalCount: null, podCountryLoading: false,
    radioTags: null, radioTagsLoading: false, radioTagsPending: null,
    podItems: [], podItemMap: new Map(), podLoading: false, podLoadedKey: '', podToken: 0,
    podLoader: null, podTotal: null, podQuery: '', radioQuery: '', podDone: false, langLabel: ''
  };
  let podSearchTimer = 0;
  const PAGE_SIZES = [24, 48, 96, 200];
  const GENRE_FILTERS = ['all', 'music', 'news', 'sports', 'debates'];
  const RADIO_TAGS_KEY = 'rb:tags:v1';
  const RADIO_TAGS_TTL = 24 * 3600e3;
  const genreCategory = key => key === 'news' ? 'news' : key === 'sport' ? 'sports' : key === 'talk' ? 'debates' : 'music';
  const iconName = key => {
    const k = norm(key);
    if (k === 'talk' || k === 'debates') return 'message-circle';
    if (k === 'news' || k === 'noticias') return 'newspaper';
    if (k === 'deportes' || k === 'sport') return 'trophy';
    return 'music';
  };
  const svgCache = new Map();
  const cachedIconSvg = name => {
    if (!svgCache.has(name)) svgCache.set(name, iconSvg(name, { size: 24 }));
    return svgCache.get(name);
  };
  const tagLabel = name => {
    const value = String(name || '').trim();
    return value ? value.charAt(0).toLocaleUpperCase(I18N.loc) + value.slice(1) : '';
  };
  const countLabel = n => G.media === 'podcasts'
    ? `${fmtN(n)} ${I18N.tr(n === 1 ? 'podcast' : 'podcasts')}`
    : I18N.tr(`${fmtN(n)} emisoras`);
  const radioCatalog = () => {
    const counts = new Map(GENRE_PRESETS.map(preset => [preset.keys[0], 0]));
    for (const st of S.all) {
      const keys = new Set(st.t.map(tag => genreDetails(tag).key).filter(Boolean));
      for (const key of keys) if (counts.has(key)) counts.set(key, counts.get(key) + 1);
    }
    const entries = new Map();
    for (const preset of GENRE_PRESETS) {
      const key = preset.keys[0];
      entries.set(norm(key), { key, label: I18N.tr(preset.label), count: counts.get(key) || 0, category: genreCategory(key) });
    }
    if (G.radioTags?.length) {
      const exact = new Map();
      for (const st of S.all) {
        const tags = new Set(st.t.map(norm).filter(Boolean));
        for (const tagKey of tags) exact.set(tagKey, (exact.get(tagKey) || 0) + 1);
      }
      for (const row of G.radioTags) {
        const key = norm(row.name);
        if (!key || entries.has(key)) continue;
        const canonical = genreDetails(row.name).key;
        entries.set(key, { key, label: tagLabel(row.name), count: exact.get(key) || 0, category: canonical ? genreCategory(canonical) : 'music' });
      }
    }
    return [...entries.values()];
  };
  const rerenderRadioGenres = () => {
    if (!G.open || G.media !== 'radio' || G.section !== 'genres') return;
    if (G.view === 'detail') { if (catalog().some(entry => entry.key === G.detail)) renderDetail(); }
    else renderList();
  };
  const ensureRadioTags = () => {
    if (G.radioTags) return Promise.resolve();
    if (G.radioTagsPending) return G.radioTagsPending;
    G.radioTagsLoading = true;
    G.radioTagsPending = (async () => {
      let cached = null;
      try { cached = await IDB.get(RADIO_TAGS_KEY); } catch {}
      const cachedTags = Array.isArray(cached?.tags) ? cached.tags.filter(row => row && row.name) : [];
      const fresh = cachedTags.length && Date.now() - Number(cached?.at || 0) < RADIO_TAGS_TTL;
      if (cachedTags.length) {
        G.radioTags = cachedTags;
        G.radioTagsLoading = false;
        rerenderRadioGenres();
        if (fresh) { G.radioTagsPending = null; return; }
      }
      try {
        const rows = await rbPage('/json/tags?hidebroken=true&order=stationcount&reverse=true&limit=100000');
        const map = new Map();
        for (const row of (Array.isArray(rows) ? rows : [])) {
          const name = String(row?.name || '').trim();
          const key = norm(name);
          if (!name || !key || map.has(key)) continue;
          map.set(key, { name, count: Math.max(0, Number(row?.stationcount) || 0) });
        }
        const list = [...map.values()];
        if (list.length) {
          G.radioTags = list;
          IDB.set(RADIO_TAGS_KEY, { at: Date.now(), tags: list }).catch(() => {});
        } else if (!G.radioTags) G.radioTags = [];
      } catch {
        if (!G.radioTags) G.radioTags = [];
      }
      G.radioTagsLoading = false; G.radioTagsPending = null;
      rerenderRadioGenres();
    })();
    return G.radioTagsPending;
  };
  const podcastCatalog = () => (G.podCats || []).map(row => ({
    key: String(row.category || ''), label: row.label || String(row.category || ''),
    count: Number(row.count) || 0, icon: row.icon || '🎙️', category: row.category || ''
  })).filter(row => row.key);
  const podcastLanguageCatalog = () => (G.podLangs || []).map(row => ({
    key: String(row.code || '').toLowerCase(), code: String(row.code || '').toLowerCase(),
    label: row.label || String(row.code || '').toUpperCase(), count: Number(row.count) || 0, flag: row.flag || 'gb'
  })).filter(row => row.key);
  const allLanguageEntry = () => ({
    key: '', code: '', label: I18N.tr('Todos los idiomas'), all: true,
    count: G.podLangTotal || podcastLanguageCatalog().reduce((sum, row) => sum + row.count, 0)
  });
  const countryCatalog = () => {
    const entries = countryEntries();
    const counts = G.media === 'podcasts' ? (G.podCountryCounts || {}) : null;
    const list = entries.map(entry => ({
      key: entry.code, code: entry.code, label: entry.name, aliases: [...(entry.aliases || [])],
      count: counts ? (Number(counts[entry.code]) || 0) : entry.count
    }));
    if (counts) {
      const seen = new Set(list.map(row => row.key));
      for (const [code, count] of Object.entries(counts)) {
        if (seen.has(code) || !count) continue;
        list.push({ key: code, code, label: countryDisplayName(code), aliases: [], count: Number(count) || 0 });
      }
    }
    return list;
  };
  const allCountryEntry = () => ({
    key: '', code: '', label: I18N.tr(G.media === 'podcasts' ? 'Todos' : 'Todas'),
    aliases: ['all', 'todas', 'todos', 'todas las emisoras', 'todos los podcasts'],
    count: G.media === 'podcasts'
      ? (G.podTotalCount != null ? G.podTotalCount : Object.values(G.podCountryCounts || {}).reduce((sum, value) => sum + (Number(value) || 0), 0))
      : S.all.length,
    all: true
  });
  let podcastCatsPending = null;
  const ensurePodcastCategories = () => {
    if (G.podCats) return Promise.resolve();
    if (podcastCatsPending) return podcastCatsPending;
    G.podCatsLoading = true;
    podcastCatsPending = (async () => {
      try { G.podCats = (await PODCASTS.categories()) || []; } catch { G.podCats = []; }
      G.podCatsLoading = false; podcastCatsPending = null;
      if (G.open && G.media === 'podcasts' && G.section === 'genres') {
        if (G.view === 'detail') renderDetail(); else renderList();
      }
    })();
    return podcastCatsPending;
  };
  let podcastLangsPending = null;
  const ensurePodcastLanguages = () => {
    if (G.podLangs) return Promise.resolve();
    if (podcastLangsPending) return podcastLangsPending;
    G.podLangsLoading = true;
    podcastLangsPending = (async () => {
      try {
        const [langs, total] = await Promise.all([PODCASTS.languages().catch(() => []), PODCASTS.totalCount().catch(() => 0)]);
        G.podLangs = Array.isArray(langs) ? langs : [];
        G.podLangTotal = Number(total) || 0;
      } catch { G.podLangs = []; }
      G.podLangsLoading = false; podcastLangsPending = null;
      if (G.open && G.media === 'podcasts') {
        if (G.view === 'detail') renderPodcastDetail(); else renderList();
      }
    })();
    return podcastLangsPending;
  };
  let podcastCountsPending = null;
  const ensurePodcastCountryCounts = () => {
    if (G.podCountryCounts) return Promise.resolve();
    if (podcastCountsPending) return podcastCountsPending;
    G.podCountryLoading = true;
    podcastCountsPending = (async () => {
      try {
        const [counts, total] = await Promise.all([
          PODCASTS.countryCounts().catch(() => ({})),
          PODCASTS.totalCount().catch(() => 0),
        ]);
        G.podCountryCounts = counts || {};
        G.podTotalCount = Number(total) || 0;
      } catch { G.podCountryCounts = {}; }
      G.podCountryLoading = false; podcastCountsPending = null;
      if (G.open && G.media === 'podcasts' && G.section === 'countries' && G.view === 'list') renderList();
    })();
    return podcastCountsPending;
  };
  const syncFilters = () => {
    $$('#genreCategoryChips [data-genre-filter]').forEach(button => {
      const active = button.dataset.genreFilter === G.filter;
      button.classList.toggle('on', active);
      button.setAttribute('aria-pressed', String(active));
    });
  };
  const syncMediaChips = () => {
    $$('#genresScreen [data-genre-media]').forEach(button => {
      const active = button.dataset.genreMedia === G.media;
      button.classList.toggle('on', active);
      button.setAttribute('aria-selected', String(active));
    });
  };
  const syncHeader = () => {
    const podcasts = G.media === 'podcasts';
    const languageList = podcasts && (G.section === 'countries' || G.section === 'languages');
    const countries = G.section === 'countries' && !languageList;
    const description = languageList
      ? 'Explora podcasts por idioma'
      : countries
        ? 'Explora emisoras de radio por país'
        : (podcasts ? 'Descubre podcasts por categorías' : 'Descubre emisoras de radio según tus géneros musicales favoritos');
    const desc = $('#genresDescription');
    if (desc) desc.textContent = I18N.tr(description);
    const search = $('#genreSearch');
    if (search) {
      const placeholder = languageList ? 'Buscar idiomas...' : countries ? 'Buscar países...' : podcasts ? 'Buscar categorías...' : 'Buscar géneros...';
      search.placeholder = I18N.tr(placeholder);
      search.setAttribute('aria-label', I18N.tr(placeholder));
    }
    const popTitle = $('#genrePopularTitle');
    if (popTitle) popTitle.textContent = I18N.tr(languageList ? 'Idiomas populares' : countries ? 'Países populares' : podcasts ? 'Categorías populares' : 'Géneros populares');
    const allTitle = $('#genreAllTitle');
    if (allTitle) allTitle.textContent = I18N.tr(languageList ? 'Todos los idiomas' : countries ? 'Todos los países' : podcasts ? 'Todas las categorías' : 'Todos los géneros');
    const chips = $('#genreCategoryChips');
    if (chips) chips.classList.toggle('hidden', countries || podcasts || languageList);
    syncMediaChips();
  };
  const cardIcon = entry => entry.all
    ? iconSvg('globe', { size: 24 })
    : countryFlagIcon(entry.key);
  const renderList = () => {
    syncHeader();
    const query = norm($('#genreSearch')?.value || '');
    const gridCard = (entry, mode = '') => {
      const icon = mode === 'country'
        ? cardIcon(entry)
        : mode === 'language'
          ? (entry.all ? iconSvg('globe', { size: 24 }) : `<span class="fi fi-${esc(languageFlagCode(entry.key))}"></span>`)
          : G.media === 'podcasts'
            ? `<span class="genreCardEmoji" aria-hidden="true">${esc(entry.icon || '🎙️')}</span>`
            : cachedIconSvg(iconName(entry.key));
      const attr = mode === 'country' ? `data-country-key="${esc(entry.key)}"` : mode === 'language' ? `data-language-key="${esc(entry.key)}"` : `data-genre-key="${esc(entry.key)}"`;
      return `<button type="button" class="genreCard${entry.all ? ' genreCardAll' : ''}" ${attr}><span class="genreCardIcon" aria-hidden="true">${icon}</span><span class="genreCardName">${esc(entry.label)}</span><span class="genreCardCount">${esc(countLabel(entry.count))}</span></button>`;
    };
    let popular = [], sorted = [], filteredCount = 0, loading = false;
    if (G.media === 'podcasts' && (G.section === 'countries' || G.section === 'languages')) {
      ensurePodcastLanguages();
      loading = G.podLangsLoading;
      const all = podcastLanguageCatalog();
      const matches = entry => !query || norm(`${entry.label} ${entry.key}`).includes(query);
      const filtered = all.filter(matches);
      popular = all.slice().sort((a, b) => (b.count - a.count) || a.label.localeCompare(b.label, I18N.loc)).slice(0, 8).filter(matches);
      sorted = filtered.slice().sort((a, b) => a.label.localeCompare(b.label, I18N.loc));
      const allEntry = allLanguageEntry();
      const allMatches = !query || norm(`${allEntry.label} ${allEntry.key}`).includes(query);
      if (allMatches) sorted.unshift(allEntry);
      filteredCount = sorted.length;
      $('#genrePopularGrid').innerHTML = popular.map(entry => gridCard(entry, 'language')).join('');
      $('#genreAllGrid').innerHTML = sorted.map(entry => gridCard(entry, 'language')).join('');
    } else if (G.section === 'countries') {
      const entries = countryCatalog();
      const matchCountry = entry => {
        if (!query) return true;
        const names = [entry.label, entry.key, ...(entry.aliases || [])];
        if (entry.code) { try { for (const name of countrySearchNames(entry.code)) names.push(name); } catch {} }
        return norm(names.join(' ')).includes(query);
      };
      const allEntry = allCountryEntry();
      const allMatches = matchCountry(allEntry);
      const filtered = entries.filter(matchCountry);
      popular = entries.slice().sort((a, b) => (b.count - a.count) || a.label.localeCompare(b.label, I18N.loc)).slice(0, 8).filter(matchCountry);
      sorted = filtered.slice().sort((a, b) => a.label.localeCompare(b.label, I18N.loc));
      if (allMatches) sorted.unshift(allEntry);
      filteredCount = sorted.length;
      if (G.media === 'podcasts') ensurePodcastCountryCounts();
      $('#genrePopularGrid').innerHTML = popular.map(entry => gridCard(entry, 'country')).join('');
      $('#genreAllGrid').innerHTML = sorted.map(entry => gridCard(entry, 'country')).join('');
    } else if (G.media === 'podcasts') {
      ensurePodcastCategories();
      loading = G.podCatsLoading;
      const all = podcastCatalog();
      const matches = entry => !query || norm(`${entry.label} ${entry.key}`).includes(query);
      const filtered = all.filter(matches);
      popular = all.slice().sort((a, b) => (b.count - a.count) || a.label.localeCompare(b.label, I18N.loc)).slice(0, 8).filter(matches);
      sorted = filtered.slice().sort((a, b) => a.label.localeCompare(b.label, I18N.loc));
      filteredCount = filtered.length;
      $('#genrePopularGrid').innerHTML = popular.map(entry => gridCard(entry)).join('');
      $('#genreAllGrid').innerHTML = sorted.map(entry => gridCard(entry)).join('');
    } else {
      ensureRadioTags();
      loading = G.radioTagsLoading && !G.radioTags?.length;
      const fullCatalog = radioCatalog();
      const all = fullCatalog.filter(entry => G.filter === 'all' || entry.category === G.filter);
      const matches = entry => !query || norm(`${entry.label} ${entry.key}`).includes(query);
      const filtered = all.filter(matches);
      const presetKeys = new Set(GENRE_PRESETS.map(preset => preset.keys[0]));
      popular = all.filter(entry => presetKeys.has(entry.key)).sort((a, b) => (b.count - a.count) || a.label.localeCompare(b.label, I18N.loc, { sensitivity: 'base' })).slice(0, 8).filter(matches);
      sorted = filtered.slice().sort((a, b) => a.label.localeCompare(b.label, I18N.loc, { sensitivity: 'base' }));
      filteredCount = filtered.length;
      $('#genrePopularGrid').innerHTML = popular.map(entry => gridCard(entry)).join('');
      $('#genreAllGrid').innerHTML = sorted.map(entry => gridCard(entry)).join('');
    }
    $('#genrePopularSection').classList.toggle('hidden', !popular.length);
    $('#genreAllSection').classList.toggle('hidden', !sorted.length);
    const empty = $('#genreListEmpty');
    empty.textContent = I18N.tr(loading ? 'Cargando…' : 'Sin resultados');
    empty.classList.toggle('hidden', !!filteredCount || loading);
    syncFilters();
  };
  const radioRowHtml = st => {
    const c = coverInner(st), playing = isPlayingNow() && S.current && S.current.id === st.id;
    const sub = [countryDisplayName(st.cc || st.p), primaryGenre(st)].filter(Boolean).join(' · ');
    const fav = S.favs.has(st.id);
    return `<div class="hrow" data-genre-radio-id="${esc(st.id)}">
      <div class="hart" style="--h:${c.h}">${c.html}</div>
      <div class="hmeta"><div class="hs"><b>${esc(st.n)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}</div></div>
      <div class="hactions">
        <button type="button" class="ib" data-act="play" title="${playing ? 'Pausar' : 'Escuchar'}" aria-label="${playing ? 'Pausar' : 'Escuchar'} ${esc(st.n)}">${st.s ? (playing ? '⏸' : '▶') : (st.o || st.w) ? '↗' : '—'}</button>
        <button type="button" class="ib${fav ? ' fav' : ''}" data-act="fav" title="Favorita" aria-label="Favorita ${esc(st.n)}" aria-pressed="${fav}">${fav ? '★' : '☆'}</button>
        <button type="button" class="ib" data-act="info" title="Más" aria-label="Más información sobre ${esc(st.n)}">⋯</button>
        ${st.custom ? `<button type="button" class="ib del" data-act="del" title="Eliminar emisora" aria-label="Eliminar ${esc(st.n)}">🗑</button>` : ''}
      </div></div>`;
  };
  const podcastRowHtml = item => {
    const fav = PODCASTS.libraryIsFavorite(item);
    const sub = [item.author, item.cats.slice(0, 2).join(', '), item.episodes ? `${fmtN(item.episodes)} episodios` : ''].filter(Boolean).join(' · ');
    const initial = (String(item.title || '').match(/[\p{L}\p{N}]/u) || ['🎙'])[0].toUpperCase();
    const image = qualityImageUrl(item.image, 'podcast') ? `<img src="${esc(qualityImageUrl(item.image, 'podcast'))}" alt="" loading="eager" decoding="async" referrerpolicy="no-referrer">` : '';
    return `<div class="hrow podcastRankRow" data-pod-id="${esc(item.id)}">
      <div class="hart" style="--h:${hash(item.title) % 360}"><span>${esc(initial)}</span>${image}</div>
      <div class="hmeta"><div class="hs"><b>${esc(item.title)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}</div></div>
      <div class="hactions">
        <button type="button" class="ib" data-pod-act="play" title="Reproducir" aria-label="Reproducir ${esc(item.title)}">▶</button>
        <button type="button" class="ib${fav ? ' fav' : ''}" data-pod-act="fav" title="Favorito" aria-label="Favorito ${esc(item.title)}" aria-pressed="${fav}">${fav ? '★' : '☆'}</button>
        <button type="button" class="ib" data-pod-act="episodes" title="Episodios" aria-label="Episodios de ${esc(item.title)}">🎧</button>
        <button type="button" class="ib" data-pod-act="info" title="Más información" aria-label="Más información sobre ${esc(item.title)}">⋯</button>
      </div></div>`;
  };
  const renderPager = (pages, canMore = false, busy = false) => {
    const pager = $('#genrePager');
    if (pages <= 1 && !canMore) { pager.hidden = true; pager.innerHTML = ''; return; }
    pager.hidden = false;
    const prevDisabled = G.page <= 1 || busy;
    const nextDisabled = busy || (G.page >= pages && !canMore);
    pager.innerHTML = `<button type="button" class="btn" data-genre-page="prev" ${prevDisabled ? 'disabled' : ''}>${esc(I18N.tr('Anterior'))}</button><span class="podPagerInfo">${esc(I18N.tr(`Página ${G.page} de ${pages}`))}</span><button type="button" class="btn" data-genre-page="next" ${nextDisabled ? 'disabled' : ''}>${esc(I18N.tr('Siguiente'))}</button>`;
  };
  const syncDetailViewButtons = () => {
    $$('#genreDetailView [data-genre-view]').forEach(button => {
      const active = button.dataset.genreView === G.viewMode;
      button.classList.toggle('on', active);
      button.setAttribute('aria-pressed', String(active));
    });
  };
  const renderDetailStations = () => {
    const key = G.detail;
    const all = catalog();
    const entry = all.find(item => item.key === key);
    if (!entry) { backToList(); return; }
    const box = $('#genreStations');
    const q = norm(G.radioQuery);
    const list = S.all.filter(st => stationHasGenre(st, key) && (!q || st._q.includes(q)));
    list.sort((a, b) => (b.votes || 0) - (a.votes || 0) || a.n.localeCompare(b.n, 'es'));
    const total = list.length, pages = Math.max(1, Math.ceil(total / G.perPage));
    G.pages = pages;
    G.page = Math.min(Math.max(1, G.page), pages);
    const slice = list.slice((G.page - 1) * G.perPage, G.page * G.perPage);
    $('#genreResultCount').textContent = countLabel(total);
    box.className = `genreStations ${G.viewMode === 'cards' ? 'genreCards grid-cards' : 'genreRows'}`;
    if (!slice.length) box.innerHTML = `<p class="genreEmpty">${esc(I18N.tr('Sin resultados'))}</p>`;
    else if (G.viewMode === 'cards') { box.innerHTML = slice.map(cardHtml).join(''); observeLogos(box); }
    else { box.innerHTML = slice.map(radioRowHtml).join(''); observeLogos(box); }
    renderPager(pages);
  };
  const renderDetail = () => {
    if (G.media === 'podcasts') { renderPodcastDetail(); return; }
    const all = catalog();
    const entry = all.find(item => item.key === G.detail);
    if (!entry) { backToList(); return; }
    $('#genresHeaderBand').classList.add('hidden');
    $('#genreListView').classList.add('hidden');
    $('#genreDetailView').classList.remove('hidden');
    const searchWrap = $('#genreDetailSearchWrap');
    const searchInput = $('#genreDetailSearch');
    if (searchWrap) searchWrap.classList.remove('hidden');
    if (searchInput) {
      const placeholder = I18N.tr('Buscar emisora…');
      searchInput.placeholder = placeholder;
      searchInput.setAttribute('aria-label', placeholder);
      if (searchInput.value !== (G.radioQuery || '')) searchInput.value = G.radioQuery || '';
    }
    $('#genreDetailIcon').innerHTML = iconSvg(iconName(entry.key), { size: 32 });
    $('#genreDetailTitle').textContent = I18N.tr(`Emisoras de radio de ${entry.label}`);
    $('#genreDetailCount').textContent = countLabel(entry.count);
    const sort = $('#genreSort');
    sort.innerHTML = `<option value="popular">${esc(I18N.tr('Más populares'))}</option>`;
    sort.value = G.sort;
    const size = $('#genrePageSize');
    size.innerHTML = PAGE_SIZES.map(n => `<option value="${n}">${esc(I18N.tr(`${n} por página`))}</option>`).join('');
    size.value = String(G.perPage);
    syncDetailViewButtons();
    renderDetailStations();
  };
  const catalog = () => radioCatalog();
  const podcastKind = () => {
    if (G.section === 'languages') return 'language';
    if (G.section === 'countries') return G.podKind === 'country' ? 'country' : 'language';
    return 'category';
  };
  const podcastDetailKey = () => podcastKind() + ':' + (G.detail || '') + '|q:' + (G.podQuery || '');
  const languageFlagCode = code => ({ en: 'gb', 'en-us': 'us', es: 'es', 'es-es': 'es', pt: 'pt', 'pt-br': 'br', fr: 'fr', de: 'de', it: 'it', hi: 'in', id: 'id', ar: 'sa', ja: 'jp', 'zh-cn': 'cn', ru: 'ru' }[String(code || '').toLowerCase()] || 'gb');
  const renderPodcastItems = () => {
    let list = (G.podItems || []).slice();
    if (G.sort === 'name') list.sort((a, b) => a.title.localeCompare(b.title, I18N.loc, { sensitivity: 'base' }));
    else list.sort((a, b) => (b.popularity || 0) - (a.popularity || 0) || (b.newest || 0) - (a.newest || 0) || a.title.localeCompare(b.title, I18N.loc, { sensitivity: 'base' }));
    const total = G.podTotal != null ? Math.max(G.podTotal, list.length) : list.length;
    const pages = Math.max(1, Math.ceil(total / G.perPage), G.podDone ? 1 : G.page);
    G.pages = pages;
    if (G.podDone) G.page = Math.min(Math.max(1, G.page), pages);
    const slice = list.slice((G.page - 1) * G.perPage, G.page * G.perPage);
    G.podItemMap = new Map(slice.map(item => [String(item.id), item]));
    const box = $('#genreStations');
    box.className = `genreStations ${G.viewMode === 'cards' ? 'genreCards grid-cards' : 'genreRows'}`;
    const loadingEmpty = !slice.length && G.podLoading;
    $('#genreResultCount').textContent = loadingEmpty ? I18N.tr('Cargando…') : countLabel(total);
    $('#genreDetailCount').textContent = loadingEmpty ? I18N.tr('Cargando…') : countLabel(total);
    if (!slice.length) box.innerHTML = `<p class="genreEmpty">${esc(I18N.tr(G.podLoading ? 'Cargando…' : 'Sin resultados'))}</p>`;
    else if (G.viewMode === 'cards') box.innerHTML = slice.map(item => PODCASTS.itemCard(item, true)).join('');
    else box.innerHTML = slice.map(podcastRowHtml).join('');
    syncDetailViewButtons();
    renderPager(pages, !!G.podLoader && !G.podDone, G.podLoading);
  };
  const syncPodcastItems = () => {
    const loader = G.podLoader;
    if (!loader) return;
    G.podItems = loader.items;
    G.podTotal = loader.total;
    G.podDone = loader.done;
  };
  const loadPodcastDetail = async expected => {
    const token = ++G.podToken;
    if (G.podLoader) { G.podLoader.cancel(); G.podLoader = null; }
    G.podLoading = true;
    G.podLoadedKey = '';
    G.podItems = [];
    G.podItemMap = new Map();
    G.podTotal = null;
    G.podDone = false;
    renderPodcastItems();
    try {
      const kind = podcastKind();
      const loader = await PODCASTS.openCollection({
        section: kind === 'country' ? 'countries' : kind === 'language' ? 'languages' : 'genres',
        key: G.detail || '',
        query: G.podQuery || ''
      });
      if (token !== G.podToken || !G.open || podcastDetailKey() !== expected) { loader.cancel(); return; }
      G.podLoader = loader;
      await loader.loadMore(G.perPage);
      if (token !== G.podToken || G.podLoader !== loader || podcastDetailKey() !== expected) return;
      syncPodcastItems();
      G.podLoadedKey = expected;
    } catch {
      if (token === G.podToken) { G.podItems = []; G.podLoadedKey = expected; }
    } finally {
      if (token !== G.podToken) return;
      G.podLoading = false;
      if (G.open && G.media === 'podcasts' && G.view === 'detail') renderPodcastItems();
    }
  };
  const ensurePodcastItems = async minItems => {
    const loader = G.podLoader;
    if (!loader || loader.done || loader.items.length >= minItems || G.podLoading) return;
    G.podLoading = true;
    if (G.open && G.media === 'podcasts' && G.view === 'detail') renderPodcastItems();
    try { await loader.loadMore(minItems); } catch {}
    if (G.podLoader !== loader) return;
    syncPodcastItems();
    G.podLoading = false;
    if (G.open && G.media === 'podcasts' && G.view === 'detail') renderPodcastItems();
  };
  const renderPodcastDetail = () => {
    const kind = podcastKind();
    const countries = kind === 'country';
    const languages = kind === 'language';
    const key = G.detail || '';
    if (languages && !G.podLangs) ensurePodcastLanguages();
    let label = '', iconHtml = '';
    if (countries) {
      if (key) {
        const entry = countryEntries().find(item => item.code === key);
        label = entry?.name || countryDisplayName(key);
        iconHtml = countryFlagIcon(key);
      } else {
        label = I18N.tr('Todos los países');
        iconHtml = '<span>🌍</span>';
      }
    } else if (languages) {
      const row = podcastLanguageCatalog().find(item => item.key === String(key || '').toLowerCase());
      label = key ? (row?.label || G.langLabel || key.toUpperCase()) : '';
      iconHtml = key ? `<span class="fi fi-${languageFlagCode(key)}"></span>` : '<span>🌍</span>';
    } else {
      const row = (G.podCats || []).find(item => String(item.category) === key);
      label = row?.label || key;
      iconHtml = `<span class="genreCardEmoji" aria-hidden="true">${esc(row?.icon || '🎙️')}</span>`;
    }
    $('#genresHeaderBand').classList.add('hidden');
    $('#genreListView').classList.add('hidden');
    $('#genreDetailView').classList.remove('hidden');
    $('#genreDetailIcon').innerHTML = iconHtml;
    $('#genreDetailIcon').classList.toggle('is-all', !key && (countries || languages));
    $('#genreDetailTitle').textContent = languages
      ? (key ? I18N.tr(`Podcasts en ${label}`) : I18N.tr('Todos los podcasts'))
      : countries && !key
        ? I18N.tr('Todos los podcasts')
        : I18N.tr(`Podcasts de ${label}`);
    const searchWrap = $('#genreDetailSearchWrap');
    const searchInput = $('#genreDetailSearch');
    if (searchWrap) searchWrap.classList.remove('hidden');
    if (searchInput) {
      const placeholder = I18N.tr('Buscar podcast, autor o tema…');
      searchInput.placeholder = placeholder;
      searchInput.setAttribute('aria-label', placeholder);
      if (searchInput.value !== (G.podQuery || '')) searchInput.value = G.podQuery || '';
    }
    const sort = $('#genreSort');
    sort.innerHTML = `<option value="popular">${esc(I18N.tr('Más populares'))}</option><option value="name">A – Z</option>`;
    sort.value = G.sort === 'name' ? 'name' : 'popular';
    const size = $('#genrePageSize');
    size.innerHTML = PAGE_SIZES.map(n => `<option value="${n}">${esc(I18N.tr(`${n} por página`))}</option>`).join('');
    size.value = String(G.perPage);
    syncDetailViewButtons();
    const expected = podcastDetailKey();
    if (G.podLoadedKey !== expected && !G.podLoading) loadPodcastDetail(expected);
    renderPodcastItems();
  };
  const showList = () => {
    clearTimeout(podSearchTimer);
    if (G.section === 'languages' || (G.media === 'podcasts' && G.section === 'countries' && G.podKind === 'country')) { close(); return; }
    G.view = 'list'; G.detail = ''; G.page = 1; G.podToken++;
    if (G.podLoader) { G.podLoader.cancel(); G.podLoader = null; }
    G.podQuery = ''; G.radioQuery = ''; G.podLoading = false; G.podItems = []; G.podItemMap = new Map(); G.podTotal = null; G.podDone = false;
    const detailSearch = $('#genreDetailSearch'); if (detailSearch) detailSearch.value = '';
    $('#genresHeaderBand').classList.remove('hidden');
    $('#genreDetailView').classList.add('hidden');
    $('#genreListView').classList.remove('hidden');
    renderList();
  };
  function backToList() { showList(); }
  const syncScreenState = () => {
    const el = $('#genresScreen');
    if (el) { el.dataset.section = G.section; el.dataset.media = G.media; }
  };
  const setMedia = (media = G.media, section = G.section) => {
    G.section = section === 'countries' ? 'countries' : 'genres';
    G.media = media === 'podcasts' ? 'podcasts' : 'radio';
    syncScreenState();
    G.podKind = '';
    G.langLabel = '';
    G.sort = 'popular';
    G.page = 1; G.detail = ''; G.filter = 'all'; G.view = 'list';
    G.podToken++; if (G.podLoader) { G.podLoader.cancel(); G.podLoader = null; }
    G.podItems = []; G.podItemMap = new Map(); G.podLoading = false; G.podLoadedKey = '';
    G.podTotal = null; G.podQuery = ''; G.radioQuery = ''; G.podDone = false;
    const search = $('#genreSearch'); if (search) search.value = '';
    syncMediaChips();
    syncHeader();
    showList();
  };
  const open = (media = 'radio', section = 'genres') => {
    G.open = true;
    $('#genresScreen').classList.remove('hidden');
    $('#genresScreen').scrollTop = 0;
    setMedia(media, section);
    renderNav();
  };
  const openCountries = media => open(media || 'radio', 'countries');
  const close = () => {
    if (!G.open) return;
    G.open = false;
    G.podToken++;
    if (G.podLoader) { G.podLoader.cancel(); G.podLoader = null; }
    clearTimeout(podSearchTimer);
    $('#genresScreen').classList.add('hidden');
    renderNav();
  };
  const refresh = () => {
    if (!G.open) return;
    syncHeader();
    if (G.view === 'detail') renderDetail(); else renderList();
  };
  const openDetail = key => {
    G.detail = key; G.view = 'detail'; G.page = 1; G.viewMode = 'cards'; G.radioQuery = '';
    const detailSearch = $('#genreDetailSearch'); if (detailSearch) detailSearch.value = '';
    $('#genresScreen').scrollTop = 0;
    renderDetail();
  };
  const openPodcastDetail = key => {
    clearTimeout(podSearchTimer);
    G.detail = String(key ?? ''); G.view = 'detail'; G.page = 1; G.viewMode = 'cards'; G.sort = 'popular'; G.langLabel = '';
    G.podToken++; if (G.podLoader) { G.podLoader.cancel(); G.podLoader = null; }
    G.podItems = []; G.podItemMap = new Map(); G.podLoading = false; G.podLoadedKey = '';
    G.podTotal = null; G.podQuery = ''; G.podDone = false;
    const detailSearch = $('#genreDetailSearch'); if (detailSearch) detailSearch.value = '';
    $('#genresScreen').scrollTop = 0;
    if (G.section === 'genres' && !G.podCats) ensurePodcastCategories();
    renderDetail();
  };
  const openPodcastCountry = code => {
    open('podcasts', 'countries');
    G.podKind = 'country';
    openPodcastDetail(String(code || '').toUpperCase());
  };
  const openPodcastGenre = key => {
    open('podcasts', 'genres');
    G.podKind = 'category';
    if (!G.podCats) ensurePodcastCategories();
    openPodcastDetail(String(key || '').toLowerCase());
  };
  const openPodcastLanguage = (code, label = '') => {
    clearTimeout(podSearchTimer);
    G.open = true;
    G.section = 'languages'; G.media = 'podcasts'; G.langLabel = String(label || ''); G.podKind = 'language';
    G.detail = String(code || '').toLowerCase(); G.view = 'detail'; G.page = 1; G.viewMode = 'cards'; G.sort = 'popular';
    G.podToken++; if (G.podLoader) { G.podLoader.cancel(); G.podLoader = null; }
    G.podItems = []; G.podItemMap = new Map(); G.podLoading = false; G.podLoadedKey = '';
    G.podTotal = null; G.podQuery = ''; G.podDone = false;
    const detailSearch = $('#genreDetailSearch'); if (detailSearch) detailSearch.value = '';
    $('#genresScreen').classList.remove('hidden');
    $('#genresScreen').scrollTop = 0;
    syncScreenState();
    renderDetail();
    renderNav();
  };
  const rerenderDetail = () => {
    if (G.view !== 'detail') return;
    if (G.media === 'podcasts') renderPodcastItems(); else renderDetailStations();
  };
  $('#genresBack').onclick = close;
  $('#genreDetailBack').onclick = backToList;
  $('#genresScreen').addEventListener('click', event => {
    const mediaBtn = event.target.closest('[data-genre-media]');
    if (mediaBtn) {
      const media = mediaBtn.dataset.genreMedia === 'podcasts' ? 'podcasts' : 'radio';
      if (media !== G.media) setMedia(media, G.section);
      return;
    }
    const filter = event.target.closest('[data-genre-filter]');
    if (filter) {
      const value = filter.dataset.genreFilter;
      G.filter = GENRE_FILTERS.includes(value) ? value : 'all';
      renderList();
      return;
    }
    const country = event.target.closest('[data-country-key]');
    if (country) {
      const key = country.dataset.countryKey || '';
      if (G.media === 'podcasts') { G.podKind = 'language'; openPodcastDetail(String(key || '').toLowerCase()); }
      else if (key) COUNTRY_SCREEN.open(key, false, true);
      else COUNTRY_SCREEN.open('', true, true);
      return;
    }
    const language = event.target.closest('[data-language-key]');
    if (language) {
      if (G.media === 'podcasts') { G.podKind = 'language'; openPodcastDetail(String(language.dataset.languageKey || '').toLowerCase()); }
      return;
    }
    const genre = event.target.closest('[data-genre-key]');
    if (genre) { openDetail(genre.dataset.genreKey); return; }
    const view = event.target.closest('[data-genre-view]');
    if (view) { G.viewMode = view.dataset.genreView === 'list' ? 'list' : 'cards'; G.page = 1; rerenderDetail(); return; }
    const pageBtn = event.target.closest('[data-genre-page]');
    if (pageBtn && !pageBtn.disabled) {
      const step = pageBtn.dataset.genrePage === 'next' ? 1 : -1;
      const lastPage = Math.max(G.pages || 1, step > 0 && G.media === 'podcasts' && G.podLoader && !G.podDone ? (G.pages || 1) + 1 : (G.pages || 1));
      G.page = Math.min(lastPage, Math.max(1, G.page + step));
      if (G.media === 'podcasts') {
        const minItems = G.page * G.perPage;
        if (G.podLoader && !G.podDone && G.podItems.length < minItems) ensurePodcastItems(minItems);
        else rerenderDetail();
      } else rerenderDetail();
      $('#genresScreen').scrollTo({ top: 0 });
      return;
    }
    const pod = event.target.closest('#genreStations [data-pod-id]');
    if (pod) {
      const item = G.podItemMap.get(String(pod.dataset.podId));
      if (!item) return;
      const act = event.target.closest('[data-pod-act]')?.dataset.podAct;
      if (act === 'fav') {
        PODCASTS.libraryToggleFavorite(item).then(() => { if (G.open && G.media === 'podcasts' && G.view === 'detail') renderPodcastItems(); });
        return;
      }
      close();
      if (act === 'info') { PODCASTS.libraryOpenInfo(item); return; }
      if (act === 'episodes') { PODCASTS.libraryOpenEpisodes(item); return; }
      PODCASTS.libraryPlayPodcast(item);
      return;
    }
    const card = event.target.closest('#genreStations .card');
    if (card) {
      const id = card.dataset.id, act = event.target.closest('[data-act]')?.dataset.act;
      if (act === 'fav') { toggleFav(id); renderDetailStations(); return; }
      if (act === 'info') return openInfo(id);
      if (act === 'del') { removeCustomStations([id]); toast('🗑️ Emisora eliminada'); renderDetailStations(); return; }
      const st = S.byId.get(id); if (!st) return;
      if (S.current && S.current.id === st.id && st.s) { S.playerOpen = true; syncPlayer(); togglePlay(); }
      else play(st);
      return;
    }
    const row = event.target.closest('#genreStations .hrow');
    if (row) {
      const id = row.dataset.genreRadioId, act = event.target.closest('[data-act]')?.dataset.act;
      if (act === 'fav') { toggleFav(id); renderDetailStations(); return; }
      if (act === 'info') return openInfo(id);
      if (act === 'del') { removeCustomStations([id]); toast('🗑️ Emisora eliminada'); renderDetailStations(); return; }
      const st = S.byId.get(id); if (!st) return;
      if (S.current && S.current.id === st.id && st.s) { S.playerOpen = true; syncPlayer(); togglePlay(); }
      else play(st);
    }
  });
  $('#genreSearch').addEventListener('input', renderList);
  $('#genreDetailSearch').addEventListener('input', event => {
    const value = String(event.target.value || '');
    if (!G.open || G.view !== 'detail') return;
    if (G.media !== 'podcasts') {
      G.radioQuery = value.trim(); G.page = 1; renderDetailStations(); return;
    }
    clearTimeout(podSearchTimer);
    podSearchTimer = setTimeout(() => {
      if (!G.open || G.media !== 'podcasts' || G.view !== 'detail') return;
      G.podQuery = value.trim();
      G.page = 1;
      const expected = podcastDetailKey();
      if (G.podLoadedKey !== expected) loadPodcastDetail(expected);
      else renderPodcastDetail();
    }, 320);
  });
  $('#genrePageSize').addEventListener('change', event => {
    const value = Number(event.target.value); G.perPage = PAGE_SIZES.includes(value) ? value : 24; G.page = 1;
    if (G.media === 'podcasts' && G.podLoader && !G.podDone && G.podItems.length < G.perPage) ensurePodcastItems(G.perPage);
    else rerenderDetail();
  });
  $('#genreSort').addEventListener('change', event => {
    G.sort = G.media === 'podcasts' && event.target.value === 'name' ? 'name' : 'popular';
    G.page = 1; rerenderDetail();
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !G.open) return;
    if (G.view === 'detail') backToList(); else close();
  });
  const back = () => {
    if (!G.open) return false;
    if (G.view === 'detail') { backToList(); return true; }
    close(); return true;
  };
  return { open, openCountries, openPodcastCountry, openPodcastGenre, openPodcastLanguage, close, back, isOpen: () => G.open, refresh, showList, catalog: radioCatalog, iconName, openGenre: key => { open(); openDetail(key); } };
})();
I18N.hooks.push(() => GENRE_SCREEN.refresh());
const COUNTRY_SCREEN = (() => {
  const C = { open: false, all: false, code: '', tab: 'stations', viewMode: 'cards', perPage: 24, page: 1, sort: 'popular', q: '', regionKey: '', regionName: '', regionStations: null, regionLoading: false, regionToken: 0, states: null, statesCode: '', statesLoading: false };
  const PAGE_SIZES = [24, 48, 96, 200];
  const countLabel = n => `${fmtN(n)} emisoras`;
  const currentEntry = () => countryEntries().find(entry => entry.code === C.code);
  const regionList = () => (C.statesCode === C.code && Array.isArray(C.states) ? C.states : countryRegions(C.code));
  const loadRegions = async () => {
    if (C.all || !C.code || C.statesLoading || C.statesCode === C.code) return;
    const code = C.code;
    C.statesLoading = true;
    const states = await radioBrowserStates(code).catch(() => []);
    if (!C.open || C.code !== code) return;
    C.states = states;
    C.statesCode = code;
    C.statesLoading = false;
    if (C.tab === 'regions') renderRegions();
  };
  const loadRegionStations = async () => {
    const code = C.code, key = C.regionKey, name = C.regionName || key;
    if (!code || !key) return;
    const token = ++C.regionToken;
    C.regionLoading = true;
    const list = await radioBrowserStateStations(code, name).catch(() => []);
    if (!C.open || C.code !== code || C.regionKey !== key || C.regionToken !== token) return;
    C.regionLoading = false;
    C.regionStations = list;
    if (C.tab === 'stations') { renderHeader(); renderStations(); }
  };
  const syncViewButtons = () => {
    $$('#countryStationsView [data-country-view]').forEach(button => {
      const active = button.dataset.countryView === C.viewMode;
      button.classList.toggle('on', active);
      button.setAttribute('aria-pressed', String(active));
    });
  };
  const radioRowHtml = st => {
    const c = coverInner(st), playing = isPlayingNow() && S.current && S.current.id === st.id;
    const sub = [st.reg || st.c, primaryGenre(st)].filter(Boolean).join(' · ');
    const fav = S.favs.has(st.id);
    return `<div class="hrow" data-country-radio-id="${esc(st.id)}">
      <div class="hart" style="--h:${c.h}">${c.html}</div>
      <div class="hmeta"><div class="hs"><b>${esc(st.n)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}</div></div>
      <div class="hactions">
        <button type="button" class="ib" data-act="play" title="${playing ? 'Pausar' : 'Escuchar'}" aria-label="${playing ? 'Pausar' : 'Escuchar'} ${esc(st.n)}">${st.s ? (playing ? '⏸' : '▶') : (st.o || st.w) ? '↗' : '—'}</button>
        <button type="button" class="ib${fav ? ' fav' : ''}" data-act="fav" title="Favorita" aria-label="Favorita ${esc(st.n)}" aria-pressed="${fav}">${fav ? '★' : '☆'}</button>
        <button type="button" class="ib" data-act="info" title="Más" aria-label="Más información sobre ${esc(st.n)}">⋯</button>
        ${st.custom ? `<button type="button" class="ib del" data-act="del" title="Eliminar emisora" aria-label="Eliminar ${esc(st.n)}">🗑</button>` : ''}
      </div></div>`;
  };
  const renderPager = pages => {
    const pager = $('#countryPager');
    if (pages <= 1) { pager.hidden = true; pager.innerHTML = ''; return; }
    pager.hidden = false;
    pager.innerHTML = `<button type="button" class="btn" data-country-page="prev" ${C.page <= 1 ? 'disabled' : ''}>${esc(I18N.tr('Anterior'))}</button><span class="podPagerInfo">${esc(I18N.tr(`Página ${C.page} de ${pages}`))}</span><button type="button" class="btn" data-country-page="next" ${C.page >= pages ? 'disabled' : ''}>${esc(I18N.tr('Siguiente'))}</button>`;
  };
  const renderHeader = () => {
    const entry = C.all ? null : currentEntry();
    if (!C.all && !entry) { close(); return false; }
    const regions = C.all ? [] : regionList();
    const activeRegion = C.regionKey ? (regions.find(region => region.key === C.regionKey) || (C.regionName || C.regionKey ? { key: C.regionKey, name: C.regionName || C.regionKey } : null)) : null;
    if (activeRegion && regions.some(region => region.key === activeRegion.key)) C.regionName = activeRegion.name;
    const total = C.all ? S.all.length : S.all.filter(station => stationCountry(station) === C.code).length;
    $('#countryHeroFlag').innerHTML = C.all ? '<span>🌍</span>' : countryFlagIcon(entry.code);
    $('#countryHeroFlag').classList.toggle('is-all', C.all);
    $('#countryTitle').textContent = C.all ? I18N.tr('Todas las emisoras') : I18N.tr(`Emisoras de radio de ${entry.name}`);
    $('#countrySubtitle').textContent = I18N.tr(`${fmtN(total)} emisoras de radio disponibles`);
    const homeLabel = esc(I18N.tr('Inicio'));
    $('#countryCrumb').innerHTML = `<button type="button" class="countryCrumbLink" data-country-home>${homeLabel}</button><span class="countryCrumbSep" aria-hidden="true">›</span><span>${esc(C.all ? I18N.tr('Todas') : entry.name)}</span>`
      + (activeRegion ? `<span class="countryCrumbSep" aria-hidden="true">›</span><span>${esc(activeRegion.name)}</span>` : '');
    $('#countryTabStations').textContent = I18N.tr('Todas las emisoras');
    $('#countryTabRegions').textContent = I18N.tr('Explorar por región');
    const search = $('#countrySearch');
    if (search) {
      const placeholder = I18N.tr(!C.all && C.tab === 'regions' ? 'Buscar región…' : 'Buscar emisora…');
      search.placeholder = placeholder;
      search.setAttribute('aria-label', placeholder);
      if (search.value !== (C.q || '')) search.value = C.q || '';
    }
    return true;
  };
  const renderControls = () => {
    const sort = $('#countrySort');
    sort.innerHTML = `<option value="popular">${esc(I18N.tr('Más populares'))}</option>`;
    sort.value = C.sort;
    const size = $('#countryPageSize');
    size.innerHTML = PAGE_SIZES.map(n => `<option value="${n}">${esc(I18N.tr(`${n} por página`))}</option>`).join('');
    size.value = String(C.perPage);
    syncViewButtons();
  };
  const renderStations = () => {
    if (!C.all && !currentEntry()) { close(); return; }
    let list = C.all ? S.all.slice() : S.all.filter(station => stationCountry(station) === C.code);
    if (C.regionKey) {
      if (Array.isArray(C.regionStations)) list = C.regionStations.slice();
      else {
        const key = C.regionKey, alias = norm(C.regionName || C.regionKey);
        list = list.filter(station => norm(station.reg) === key || norm(station.reg) === alias);
      }
    }
    const q = norm(C.q);
    if (q) list = list.filter(station => station._q.includes(q));
    list.sort((a, b) => (b.votes || 0) - (a.votes || 0) || a.n.localeCompare(b.n, 'es'));
    const total = list.length, pages = Math.max(1, Math.ceil(total / C.perPage));
    C.pages = pages;
    C.page = Math.min(Math.max(1, C.page), pages);
    const slice = list.slice((C.page - 1) * C.perPage, C.page * C.perPage);
    const box = $('#countryStations');
    $('#countryResultCount').textContent = I18N.tr(C.regionLoading && !total ? 'Cargando…' : countLabel(total));
    box.className = `genreStations ${C.viewMode === 'cards' ? 'genreCards grid-cards' : 'genreRows'}`;
    if (!slice.length) box.innerHTML = `<p class="genreEmpty">${esc(I18N.tr(C.regionLoading ? 'Cargando…' : 'Sin resultados'))}</p>`;
    else if (C.viewMode === 'cards') { box.innerHTML = slice.map(cardHtml).join(''); observeLogos(box); }
    else { box.innerHTML = slice.map(radioRowHtml).join(''); observeLogos(box); }
    syncViewButtons();
    renderPager(pages);
  };
  const renderRegions = () => {
    const q = norm(C.q);
    const regions = regionList().filter(region => !q || norm(region.name).includes(q));
    const grid = $('#countryRegionsGrid');
    grid.innerHTML = regions.map(region => `<button type="button" class="regionCard" data-country-region="${esc(region.key)}" data-country-region-name="${esc(region.name)}"><span class="regionCardText"><span class="regionCardName">${esc(region.name)}</span><span class="regionCardMeta">${esc(I18N.tr(countLabel(region.count)))}</span></span><span class="regionCardIcon" aria-hidden="true">${iconSvg('map-pin', { size: 20 })}</span></button>`).join('');
    $('#countryRegionsEmpty').textContent = I18N.tr('Sin resultados');
    $('#countryRegionsEmpty').classList.toggle('hidden', !!regions.length);
    loadRegions();
  };
  const renderTabs = () => {
    $('#countryTabs').classList.toggle('hidden', C.all);
    const regionsMode = !C.all && C.tab === 'regions';
    $('#countryStationsView').classList.toggle('hidden', regionsMode);
    $('#countryRegionsView').classList.toggle('hidden', !regionsMode);
    $$('#countryTabs [data-country-tab]').forEach(button => {
      const active = button.dataset.countryTab === C.tab;
      button.classList.toggle('on', active);
      button.setAttribute('aria-selected', String(active));
    });
  };
  const renderAll = () => {
    if (!renderHeader()) return;
    renderControls();
    renderTabs();
    if (C.tab === 'regions') renderRegions(); else renderStations();
  };
  const open = (code, all = false, keepGenre = false) => {
    const target = String(code || '').toUpperCase();
    const entry = all ? null : countryEntries().find(item => item.code === target);
    if (!all && !entry) return false;
    if (!keepGenre) GENRE_SCREEN.close();
    RADIO_SEE_ALL.close();
    C.open = true; C.all = !!all; C.code = all ? '' : entry.code; C.tab = 'stations'; C.viewMode = 'cards'; C.perPage = 24; C.page = 1; C.sort = 'popular'; C.q = ''; const countrySearch = $('#countrySearch'); if (countrySearch) countrySearch.value = ''; C.regionKey = ''; C.regionName = ''; C.regionStations = null; C.regionLoading = false; C.regionToken = 0; C.states = null; C.statesCode = ''; C.statesLoading = false;
    $('#countryScreen').classList.remove('hidden');
    $('#countryScreen').scrollTop = 0;
    renderAll();
    renderNav();
    return true;
  };
  const close = () => {
    if (!C.open) return;
    C.open = false; C.all = false; C.regionKey = '';
    $('#countryScreen').classList.add('hidden');
    renderNav();
  };
  const refresh = () => {
    if (!C.open) return;
    renderAll();
  };
  const back = () => {
    if (!C.open) return false;
    if (C.regionKey) { C.regionKey = ''; C.tab = 'regions'; C.page = 1; renderAll(); return true; }
    close(); return true;
  };
  $('#countryBack').onclick = back;
  $('#countryScreen').addEventListener('click', event => {
    if (event.target.closest('[data-country-home]')) {
      close();
      resetRadioBrowse('top');
      setSideActive($('#side [data-nav="top"]') || null);
      return;
    }
    const tab = event.target.closest('[data-country-tab]');
    if (tab) {
      if (C.all) return;
      C.tab = tab.dataset.countryTab === 'regions' ? 'regions' : 'stations';
      C.regionKey = ''; C.page = 1; renderAll(); return;
    }
    const view = event.target.closest('[data-country-view]');
    if (view) { C.viewMode = view.dataset.countryView === 'list' ? 'list' : 'cards'; C.page = 1; renderStations(); return; }
    const region = event.target.closest('[data-country-region]');
    if (region) {
      C.regionKey = region.dataset.countryRegion || '';
      C.regionName = region.dataset.countryRegionName || C.regionKey;
      C.regionStations = null; C.regionLoading = false; C.regionToken += 1;
      C.tab = 'stations'; C.page = 1; renderAll();
      if (C.regionKey) loadRegionStations();
      return;
    }
    const pageBtn = event.target.closest('[data-country-page]');
    if (pageBtn && !pageBtn.disabled) {
      const step = pageBtn.dataset.countryPage === 'next' ? 1 : -1;
      C.page = Math.min(C.pages || 1, Math.max(1, C.page + step));
      renderStations();
      $('#countryScreen').scrollTo({ top: 0 });
      return;
    }
    const card = event.target.closest('#countryStations .card');
    if (card) {
      const id = card.dataset.id, act = event.target.closest('[data-act]')?.dataset.act;
      if (act === 'fav') { toggleFav(id); renderStations(); return; }
      if (act === 'info') return openInfo(id);
      if (act === 'del') { removeCustomStations([id]); toast('🗑️ Emisora eliminada'); renderStations(); return; }
      const st = stationById(id); if (!st) return;
      if (S.current && S.current.id === st.id && st.s) { S.playerOpen = true; syncPlayer(); togglePlay(); }
      else play(st);
      return;
    }
    const row = event.target.closest('#countryStations .hrow');
    if (row) {
      const id = row.dataset.countryRadioId, act = event.target.closest('[data-act]')?.dataset.act;
      if (act === 'fav') { toggleFav(id); renderStations(); return; }
      if (act === 'info') return openInfo(id);
      if (act === 'del') { removeCustomStations([id]); toast('🗑️ Emisora eliminada'); renderStations(); return; }
      const st = stationById(id); if (!st) return;
      if (S.current && S.current.id === st.id && st.s) { S.playerOpen = true; syncPlayer(); togglePlay(); }
      else play(st);
    }
  });
  $('#countrySearch').addEventListener('input', event => {
    C.q = String(event.target.value || '').trim(); C.page = 1;
    if (!C.open) return;
    if (C.tab === 'regions' && !C.all) renderRegions(); else renderStations();
  });
  $('#countryPageSize').addEventListener('change', event => {
    const value = Number(event.target.value); C.perPage = PAGE_SIZES.includes(value) ? value : 24; C.page = 1; renderStations();
  });
  $('#countrySort').addEventListener('change', () => { C.sort = 'popular'; C.page = 1; renderStations(); });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !C.open) return;
    back();
  });
  return { open, close, back, isOpen: () => C.open, refresh };
})();
I18N.hooks.push(() => COUNTRY_SCREEN.refresh());
/* ---------- Listas importadas: emisoras por lista ---------- */
const LIST_SCREEN = (() => {
  const L = { open: false, view: 'list', setId: '', query: '', viewMode: 'cards', perPage: 24, page: 1, pages: 1, sort: 'popular', sets: [], loading: false, token: 0 };
  const PAGE_SIZES = [24, 48, 96, 200];
  const countLabel = n => `${fmtN(n)} emisoras`;
  const currentSet = () => L.sets.find(set => set.id === L.setId) || null;
  const stationsForSet = () => S.all.filter(st => Array.isArray(st.setIds) && st.setIds.includes(L.setId));
  const syncViewButtons = () => {
    $$('#listsDetailView [data-lists-view]').forEach(button => {
      const active = button.dataset.listsView === L.viewMode;
      button.classList.toggle('on', active);
      button.setAttribute('aria-pressed', String(active));
    });
  };
  const syncHeader = () => {
    const detail = L.view === 'detail';
    const set = detail ? currentSet() : null;
    const icon = $('#listsHeroIcon'); if (icon) icon.innerHTML = iconSvg('list-ordered', { size: 32 });
    const title = $('#listsTitle'); if (title) title.textContent = detail ? (set?.label || I18N.tr('Lista importada')) : I18N.tr('Listas');
    const subtitle = $('#listsSubtitle');
    if (subtitle) subtitle.textContent = detail ? I18N.tr('Emisoras incluidas en esta lista') : I18N.tr('Explora emisoras de radio por listas importadas');
    const search = $('#listsSearch');
    if (search) {
      const placeholder = I18N.tr(detail ? 'Buscar emisora…' : 'Buscar listas…');
      search.placeholder = placeholder;
      search.setAttribute('aria-label', placeholder);
    }
  };
  const renderPager = pages => {
    const pager = $('#listsPager');
    if (pages <= 1) { pager.hidden = true; pager.innerHTML = ''; return; }
    pager.hidden = false;
    pager.innerHTML = `<button type="button" class="btn" data-lists-page="prev" ${L.page <= 1 ? 'disabled' : ''}>${esc(I18N.tr('Anterior'))}</button><span class="podPagerInfo">${esc(I18N.tr(`Página ${L.page} de ${pages}`))}</span><button type="button" class="btn" data-lists-page="next" ${L.page >= pages ? 'disabled' : ''}>${esc(I18N.tr('Siguiente'))}</button>`;
  };
  const radioRowHtml = st => {
    const c = coverInner(st), playing = isPlayingNow() && S.current && S.current.id === st.id;
    const sub = [countryDisplayName(st.cc || st.p), primaryGenre(st)].filter(Boolean).join(' · ');
    const fav = S.favs.has(st.id);
    return `<div class="hrow" data-lists-radio-id="${esc(st.id)}">
      <div class="hart" style="--h:${c.h}">${c.html}</div>
      <div class="hmeta"><div class="hs"><b>${esc(st.n)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}</div></div>
      <div class="hactions">
        <button type="button" class="ib" data-act="play" title="${playing ? 'Pausar' : 'Escuchar'}" aria-label="${playing ? 'Pausar' : 'Escuchar'} ${esc(st.n)}">${st.s ? (playing ? '⏸' : '▶') : (st.o || st.w) ? '↗' : '—'}</button>
        <button type="button" class="ib${fav ? ' fav' : ''}" data-act="fav" title="Favorita" aria-label="Favorita ${esc(st.n)}" aria-pressed="${fav}">${fav ? '★' : '☆'}</button>
        <button type="button" class="ib" data-act="info" title="Más" aria-label="Más información sobre ${esc(st.n)}">⋯</button>
      </div></div>`;
  };
  const renderLanding = () => {
    syncHeader();
    const q = norm(L.query);
    const sets = L.sets.slice().sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
    const filtered = sets.filter(set => !q || norm(`${set.label || ''} ${set.fname || ''}`).includes(q));
    const grid = $('#listsGrid');
    grid.innerHTML = filtered.map(set => {
      const count = Array.isArray(set.list) ? set.list.length : 0;
      const date = set.addedAt ? new Date(set.addedAt).toLocaleDateString(I18N.loc) : '';
      return `<button type="button" class="genreCard listsCard" data-lists-set="${esc(set.id)}"><span class="genreCardIcon" aria-hidden="true">${iconSvg('list-ordered', { size: 24 })}</span><span class="genreCardName">${esc(set.label || set.fname || I18N.tr('Lista importada'))}</span><span class="genreCardCount">${esc(countLabel(count))}${date ? ` · ${esc(date)}` : ''}</span></button>`;
    }).join('');
    const empty = $('#listsEmpty');
    empty.textContent = I18N.tr(q && sets.length ? 'Sin resultados' : 'Aún no has añadido ninguna lista.');
    empty.classList.toggle('hidden', L.loading || !!filtered.length);
    grid.classList.toggle('hidden', !filtered.length);
  };
  const renderDetailStations = () => {
    const set = currentSet();
    if (!set) { showLanding(); return; }
    const q = norm(L.query);
    let list = stationsForSet().filter(st => !q || st._q.includes(q));
    if (L.sort === 'name') list.sort((a, b) => a.n.localeCompare(b.n, I18N.loc, { sensitivity: 'base' }));
    else list.sort((a, b) => (b.votes || 0) - (a.votes || 0) || a.n.localeCompare(b.n, I18N.loc, { sensitivity: 'base' }));
    const total = list.length, pages = Math.max(1, Math.ceil(total / L.perPage));
    L.pages = pages;
    L.page = Math.min(Math.max(1, L.page), pages);
    const slice = list.slice((L.page - 1) * L.perPage, L.page * L.perPage);
    const box = $('#listsStations');
    $('#listsResultCount').textContent = countLabel(total);
    box.className = `genreStations ${L.viewMode === 'cards' ? 'genreCards grid-cards' : 'genreRows'}`;
    if (!slice.length) box.innerHTML = `<p class="genreEmpty">${esc(I18N.tr('Sin resultados'))}</p>`;
    else if (L.viewMode === 'cards') { box.innerHTML = slice.map(cardHtml).join(''); observeLogos(box); }
    else { box.innerHTML = slice.map(radioRowHtml).join(''); observeLogos(box); }
    syncViewButtons();
    renderPager(pages);
  };
  const renderDetail = () => {
    const set = currentSet();
    if (!set) { showLanding(); return; }
    syncHeader();
    $('#listsLandingView').classList.add('hidden');
    $('#listsDetailView').classList.remove('hidden');
    const sort = $('#listsSort');
    sort.innerHTML = `<option value="popular">${esc(I18N.tr('Más populares'))}</option><option value="name">A – Z</option>`;
    sort.value = L.sort === 'name' ? 'name' : 'popular';
    const size = $('#listsPageSize');
    size.innerHTML = PAGE_SIZES.map(n => `<option value="${n}">${esc(I18N.tr(`${n} por página`))}</option>`).join('');
    size.value = String(L.perPage);
    renderDetailStations();
  };
  const render = () => {
    if (!L.open) return;
    syncHeader();
    if (L.view === 'detail') renderDetail(); else {
      $('#listsDetailView').classList.add('hidden');
      $('#listsLandingView').classList.remove('hidden');
      renderLanding();
    }
  };
  const loadSets = async token => {
    const sets = ((await IDB.get('userSets')) || []).filter(u => u && u.id && !u.pq && Array.isArray(u.list));
    if (token !== L.token) return;
    L.sets = sets;
    L.loading = false;
  };
  const open = async () => {
    L.open = true; L.loading = true; L.token++;
    L.view = 'list'; L.setId = ''; L.query = ''; L.viewMode = 'cards'; L.perPage = 24; L.page = 1; L.sort = 'popular';
    const search = $('#listsSearch'); if (search) search.value = '';
    $('#listsScreen').classList.remove('hidden');
    $('#listsScreen').scrollTop = 0;
    showLanding();
    const token = L.token;
    await loadSets(token);
    if (L.open && token === L.token) {
      if (L.view === 'detail' && !currentSet()) showLanding(); else render();
    }
    renderNav();
  };
  const showLanding = () => {
    L.view = 'list'; L.setId = ''; L.query = ''; L.page = 1;
    const search = $('#listsSearch'); if (search) search.value = '';
    $('#listsDetailView').classList.add('hidden');
    $('#listsLandingView').classList.remove('hidden');
    renderLanding();
  };
  const close = () => {
    if (!L.open) return;
    L.open = false; L.token++;
    $('#listsScreen').classList.add('hidden');
    renderNav();
  };
  const back = () => {
    if (!L.open) return false;
    if (L.view === 'detail') { showLanding(); return true; }
    close(); return true;
  };
  const refresh = async () => {
    if (!L.open) return;
    const token = ++L.token;
    await loadSets(token);
    if (!L.open || token !== L.token) return;
    if (L.view === 'detail' && !currentSet()) { showLanding(); return; }
    render();
  };
  const openSet = id => {
    const set = L.sets.find(item => item.id === id); if (!set) return;
    L.setId = id; L.view = 'detail'; L.query = ''; L.viewMode = 'cards'; L.perPage = 24; L.page = 1; L.sort = 'popular';
    const search = $('#listsSearch'); if (search) search.value = '';
    $('#listsScreen').scrollTop = 0;
    renderDetail();
  };
  $('#listsBack').onclick = () => { if (!back()) return; };
  $('#listsScreen').addEventListener('click', event => {
    const setBtn = event.target.closest('[data-lists-set]');
    if (setBtn) { openSet(setBtn.dataset.listsSet); return; }
    const view = event.target.closest('[data-lists-view]');
    if (view) { L.viewMode = view.dataset.listsView === 'list' ? 'list' : 'cards'; L.page = 1; renderDetailStations(); return; }
    const pageBtn = event.target.closest('[data-lists-page]');
    if (pageBtn && !pageBtn.disabled) {
      const step = pageBtn.dataset.listsPage === 'next' ? 1 : -1;
      L.page = Math.min(L.pages || 1, Math.max(1, L.page + step));
      renderDetailStations();
      $('#listsScreen').scrollTo({ top: 0 });
      return;
    }
    const card = event.target.closest('#listsStations .card');
    if (card) {
      const id = card.dataset.id, act = event.target.closest('[data-act]')?.dataset.act;
      if (act === 'fav') { toggleFav(id); renderDetailStations(); return; }
      if (act === 'info') return openInfo(id);
      if (act === 'del') { removeCustomStations([id]); toast('🗑️ Emisora eliminada'); renderDetailStations(); return; }
      const st = S.byId.get(id); if (!st) return;
      if (S.current && S.current.id === st.id && st.s) { S.playerOpen = true; syncPlayer(); togglePlay(); }
      else play(st);
      return;
    }
    const row = event.target.closest('#listsStations .hrow');
    if (row) {
      const id = row.dataset.listsRadioId, act = event.target.closest('[data-act]')?.dataset.act;
      if (act === 'fav') { toggleFav(id); renderDetailStations(); return; }
      if (act === 'info') return openInfo(id);
      const st = S.byId.get(id); if (!st) return;
      if (S.current && S.current.id === st.id && st.s) { S.playerOpen = true; syncPlayer(); togglePlay(); }
      else play(st);
    }
  });
  $('#listsSearch').addEventListener('input', event => {
    L.query = String(event.target.value || '').trim(); L.page = 1;
    if (!L.open) return;
    if (L.view === 'detail') renderDetailStations(); else renderLanding();
  });
  $('#listsPageSize').addEventListener('change', event => {
    const value = Number(event.target.value); L.perPage = PAGE_SIZES.includes(value) ? value : 24; L.page = 1; renderDetailStations();
  });
  $('#listsSort').addEventListener('change', event => {
    L.sort = event.target.value === 'name' ? 'name' : 'popular'; L.page = 1; renderDetailStations();
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !L.open) return;
    back();
  });
  return { open, close, back, isOpen: () => L.open, refresh };
})();
I18N.hooks.push(() => LIST_SCREEN.refresh());
const RADIO_SEE_ALL = (() => {
  const A = { open: false, mode: 'popular', viewMode: 'cards', perPage: 24, page: 1, sort: 'popular', q: '', pages: 1, region: '', regionName: '', regionStations: null, regionLoading: false, regionToken: 0, gpsMode: false, gpsBusy: false, regions: null, regionsCode: '' };
  const PAGE_SIZES = [24, 48, 96, 200];
  const isTouchLayout = () => matchMedia('(max-width:1023px), (pointer:coarse)').matches;
  const defaultSort = mode => mode === 'trends' ? 'trend' : mode === 'favSuggest' ? 'match' : 'popular';
  const sortOptions = () => {
    const base = [{ value: 'popular', label: 'Más populares' }, { value: 'name', label: 'A – Z' }];
    if (A.mode === 'local' && A.gpsMode) return [{ value: 'distance', label: 'Distancia' }, ...base];
    if (A.mode === 'trends') return [{ value: 'trend', label: 'Tendencia' }, ...base];
    if (A.mode === 'favSuggest') return [{ value: 'match', label: 'Coincidencia' }, ...base];
    return base;
  };
  const localList = () => {
    const code = detectedCountryCode();
    let list = code ? S.all.filter(station => stationCountry(station) === code) : [];
    if (A.region && !A.gpsMode) {
      if (Array.isArray(A.regionStations)) list = A.regionStations.slice();
      else {
        const alias = norm(A.regionName || A.region);
        list = list.filter(station => norm(station.reg) === A.region || norm(station.reg) === alias);
      }
    }
    if (A.gpsMode && userLocation.gps) {
      const gps = userLocation.gps;
      return list.filter(station => station.lat !== null && station.lon !== null && (station.lat !== 0 || station.lon !== 0))
        .map(station => ({ ...station, localDistance: distanceKm(gps.lat, gps.lon, station.lat, station.lon) }))
        .sort((a, b) => a.localDistance - b.localDistance || (b.votes || 0) - (a.votes || 0) || a.n.localeCompare(b.n, I18N.loc));
    }
    return list.sort((a, b) => (b.votes || 0) - (a.votes || 0) || a.n.localeCompare(b.n, I18N.loc));
  };
  const source = () => {
    if (A.mode === 'country') {
      const code = detectedCountryCode();
      return code ? S.all.filter(station => stationCountry(station) === code).sort((a, b) => (b.votes || 0) - (a.votes || 0) || a.n.localeCompare(b.n, I18N.loc)) : [];
    }
    if (A.mode === 'local') return localList();
    if (A.mode === 'trends') return trendStations().slice(0, 100);
    if (A.mode === 'favSuggest') return favoriteSuggestionStations(100);
    return topStationsByCountry(S.all);
  };
  const rowHtml = st => {
    const c = coverInner(st), playing = isPlayingNow() && S.current && S.current.id === st.id;
    const sub = [countryDisplayName(st.cc || st.p), primaryGenre(st)].filter(Boolean).join(' · ');
    const fav = S.favs.has(st.id);
    return `<div class="hrow" data-popular-radio-id="${esc(st.id)}">
      <div class="hart" style="--h:${c.h}">${c.html}</div>
      <div class="hmeta"><div class="hs"><b>${esc(st.n)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}</div></div>
      <div class="hactions">
        <button type="button" class="ib" data-act="play" title="${playing ? 'Pausar' : 'Escuchar'}" aria-label="${playing ? 'Pausar' : 'Escuchar'} ${esc(st.n)}">${st.s ? (playing ? '⏸' : '▶') : (st.o || st.w) ? '↗' : '—'}</button>
        <button type="button" class="ib${fav ? ' fav' : ''}" data-act="fav" title="Favorita" aria-label="Favorita ${esc(st.n)}" aria-pressed="${fav}">${fav ? '★' : '☆'}</button>
        <button type="button" class="ib" data-act="info" title="Más" aria-label="Más información sobre ${esc(st.n)}">⋯</button>
        ${st.custom ? `<button type="button" class="ib del" data-act="del" title="Eliminar emisora" aria-label="Eliminar ${esc(st.n)}">🗑</button>` : ''}
      </div></div>`;
  };
  const syncOptions = () => {
    const size = $('#popularPageSize'), sort = $('#popularSort');
    size.innerHTML = PAGE_SIZES.map(n => `<option value="${n}">${n}</option>`).join('');
    size.value = String(A.perPage);
    const options = sortOptions();
    if (!options.some(option => option.value === A.sort)) A.sort = defaultSort(A.mode);
    sort.innerHTML = options.map(option => `<option value="${esc(option.value)}">${esc(I18N.tr(option.label))}</option>`).join('');
    sort.value = A.sort;
  };
  const renderPager = pages => {
    const pager = $('#popularPager');
    if (pages <= 1) { pager.hidden = true; pager.innerHTML = ''; return; }
    pager.hidden = false;
    pager.innerHTML = `<button type="button" class="btn" data-popular-page="prev" ${A.page <= 1 ? 'disabled' : ''}>${esc(I18N.tr('Anterior'))}</button><span class="podPagerInfo">${esc(I18N.tr(`Página ${A.page} de ${pages}`))}</span><button type="button" class="btn" data-popular-page="next" ${A.page >= pages ? 'disabled' : ''}>${esc(I18N.tr('Siguiente'))}</button>`;
  };
  const renderStations = () => {
    const query = norm(A.q);
    const list = source().filter(st => !query || st._q.includes(query));
    if (A.sort === 'name') list.sort((a, b) => a.n.localeCompare(b.n, I18N.loc));
    else if (A.sort === 'distance') list.sort((a, b) => (Number(a.localDistance) || 0) - (Number(b.localDistance) || 0) || a.n.localeCompare(b.n, I18N.loc));
    else if (A.sort === 'trend') list.sort(trendScore);
    else if (A.sort !== 'match') list.sort((a, b) => (b.votes || 0) - (a.votes || 0) || a.n.localeCompare(b.n, I18N.loc));
    const pages = Math.max(1, Math.ceil(list.length / A.perPage));
    A.pages = pages;
    A.page = Math.min(Math.max(1, A.page), pages);
    const slice = list.slice((A.page - 1) * A.perPage, A.page * A.perPage);
    $$('#popularScreen [data-popular-view]').forEach(button => {
      const active = button.dataset.popularView === A.viewMode;
      button.classList.toggle('on', active);
      button.setAttribute('aria-pressed', String(active));
    });
    const box = $('#popularStations');
    box.className = `genreStations ${A.viewMode === 'cards' ? 'genreCards grid-cards' : 'genreRows'}`;
    if (!slice.length) box.innerHTML = `<p class="genreEmpty">${esc(I18N.tr(A.regionLoading ? 'Cargando…' : 'Sin resultados'))}</p>`;
    else if (A.viewMode === 'cards') { box.innerHTML = slice.map(cardHtml).join(''); observeLogos(box); }
    else { box.innerHTML = slice.map(rowHtml).join(''); observeLogos(box); }
    renderPager(pages);
    nowLine();
  };
  const renderLocalBar = () => {
    const bar = $('#popularLocalBar'); if (!bar) return;
    bar.classList.toggle('hidden', A.mode !== 'local');
    if (A.mode !== 'local') return;
    const chips = $('#popularLocalRegions');
    let rows = Array.isArray(A.regions) ? A.regions : countryRegions(detectedCountryCode());
    if (A.region && !rows.some(region => region.key === A.region)) rows = [...rows, { key: A.region, name: A.regionName || A.region, count: 0 }];
    if (chips) {
      chips.innerHTML = `<button type="button" class="chip${!A.region && !A.gpsMode ? ' on' : ''}" data-local-region="" aria-pressed="${!A.region && !A.gpsMode}">${esc(I18N.tr('Todas'))}</button>` +
        rows.map(region => { const on = !A.gpsMode && A.region === region.key; return `<button type="button" class="chip${on ? ' on' : ''}" data-local-region="${esc(region.key)}" data-local-region-name="${esc(region.name)}" aria-pressed="${on}">${esc(region.name)}</button>`; }).join('');
    }
    const gps = $('#popularLocalGps');
    if (gps) {
      gps.classList.toggle('on', A.gpsMode);
      gps.setAttribute('aria-pressed', String(A.gpsMode));
      gps.disabled = A.gpsBusy;
      gps.innerHTML = `${iconSvg('locate-fixed', { size: 16 })}<span>${esc(I18N.tr('Mi ubicación'))}</span>`;
    }
  };
  const syncLocalBar = () => {
    const bar = $('#popularLocalBar'); if (!bar) return;
    if (A.mode !== 'local') { bar.classList.add('hidden'); return; }
    bar.classList.remove('hidden');
    const code = detectedCountryCode();
    if (!A.regions || A.regionsCode !== code) {
      A.regions = countryRegions(code); A.regionsCode = code;
      renderLocalBar();
      radioBrowserStates(code).then(rows => {
        if (!A.open || A.mode !== 'local' || A.regionsCode !== code) return;
        A.regions = rows; renderLocalBar();
      }).catch(() => {});
    } else renderLocalBar();
  };
  const loadLocalRegionStations = async () => {
    const code = detectedCountryCode(), key = A.region, name = A.regionName || key;
    if (!code || !key) return;
    const token = ++A.regionToken;
    A.regionLoading = true;
    const list = await radioBrowserStateStations(code, name).catch(() => []);
    if (!A.open || A.mode !== 'local' || A.gpsMode || A.region !== key || A.regionToken !== token) return;
    A.regionLoading = false;
    A.regionStations = list;
    renderLocalBar();
    renderStations();
  };
  const syncHeader = () => {
    const icon = $('#popularScreen .genreDetailIcon');
    const title = $('#popularTitle'), subtitle = $('#popularSubtitle');
    const code = detectedCountryCode();
    if (A.mode === 'country') {
      if (icon) icon.innerHTML = iconSvg('map-pin', { size: 32 });
      if (title) title.innerHTML = code ? `${countryFlagIcon(code)} <span>${esc(I18N.tr('Popular en') + ' ' + countryDisplayName(code))}</span>` : esc(I18N.tr('Popular en tu país'));
      if (subtitle) subtitle.textContent = I18N.tr('Las emisoras más escuchadas ahora');
    } else if (A.mode === 'local') {
      if (icon) icon.innerHTML = iconSvg('map-pin', { size: 32 });
      if (title) title.textContent = I18N.tr('Emisoras locales');
      if (subtitle) subtitle.textContent = '';
    } else if (A.mode === 'trends') {
      if (icon) icon.innerHTML = iconSvg('trending-up', { size: 32 });
      if (title) title.textContent = I18N.tr('Tendencias cerca de ti');
      if (subtitle) subtitle.textContent = '';
    } else if (A.mode === 'favSuggest') {
      if (icon) icon.innerHTML = iconSvg('heart', { size: 32 });
      if (title) title.textContent = I18N.tr('Sugerencias de tus favoritas');
      if (subtitle) subtitle.textContent = '';
    } else {
      if (icon) icon.innerHTML = iconSvg('trending-up', { size: 32 });
      if (title) title.textContent = I18N.tr('Emisoras de radio populares');
      if (subtitle) subtitle.textContent = I18N.tr('Las emisoras más escuchadas ahora');
    }
  };
  const open = (options = {}) => {
    A.open = true;
    A.mode = ['popular', 'country', 'local', 'trends', 'favSuggest'].includes(options.mode) ? options.mode : 'popular';
    A.viewMode = isTouchLayout() ? 'list' : 'cards';
    A.perPage = 24; A.page = 1; A.sort = defaultSort(A.mode); A.q = ''; A.region = ''; A.regionName = ''; A.regionStations = null; A.regionLoading = false; A.regionToken = 0; A.gpsMode = false; A.gpsBusy = false; A.regions = null; A.regionsCode = '';
    const input = $('#popularSearch'); if (input) input.value = '';
    const screen = $('#popularScreen'); screen.classList.remove('hidden'); screen.scrollTop = 0;
    syncHeader();
    syncOptions();
    syncLocalBar();
    renderStations();
  };
  const close = () => {
    if (!A.open) return;
    A.open = false;
    $('#popularScreen').classList.add('hidden');
    $('#popularLocalBar')?.classList.add('hidden');
  };
  const refresh = () => {
    if (!A.open) return;
    syncHeader();
    syncOptions();
    renderLocalBar();
    renderStations();
  };
  $('#popularBack').addEventListener('click', close);
  $('#popularLocalBar').addEventListener('click', async event => {
    const region = event.target.closest('[data-local-region]');
    if (region) {
      A.region = region.dataset.localRegion || ''; A.regionName = region.dataset.localRegionName || A.region;
      A.regionStations = null; A.regionLoading = false; A.regionToken += 1;
      A.gpsMode = false; A.sort = 'popular'; A.page = 1;
      syncOptions(); renderLocalBar(); renderStations();
      if (A.region) loadLocalRegionStations();
      return;
    }
    const gps = event.target.closest('#popularLocalGps');
    if (!gps || A.gpsBusy) return;
    A.gpsBusy = true; renderLocalBar();
    try {
      const position = await requestUserPosition();
      await persistUserPosition(position);
      if (!A.open || A.mode !== 'local') return;
      A.gpsMode = true; A.region = ''; A.regionName = ''; A.regionStations = null; A.regionLoading = false; A.regionToken += 1; A.sort = 'distance'; A.page = 1;
      syncOptions(); renderLocalBar(); renderStations();
    } catch (error) {
      toast(geolocationErrorMessage(error), 6500);
    } finally {
      A.gpsBusy = false;
      if (A.open && A.mode === 'local') renderLocalBar();
    }
  });
  $('#popularScreen').addEventListener('click', event => {
    const view = event.target.closest('[data-popular-view]');
    if (view) { A.viewMode = view.dataset.popularView === 'list' ? 'list' : 'cards'; A.page = 1; renderStations(); return; }
    const pageBtn = event.target.closest('[data-popular-page]');
    if (pageBtn && !pageBtn.disabled) {
      const step = pageBtn.dataset.popularPage === 'next' ? 1 : -1;
      A.page = Math.min(A.pages || 1, Math.max(1, A.page + step));
      renderStations();
      $('#popularScreen').scrollTo({ top: 0 });
      return;
    }
    const card = event.target.closest('#popularStations .card');
    if (card) {
      const id = card.dataset.id, act = event.target.closest('[data-act]')?.dataset.act;
      if (act === 'fav') { toggleFav(id); renderStations(); return; }
      if (act === 'info') return openInfo(id);
      if (act === 'del') { removeCustomStations([id]); toast('🗑️ Emisora eliminada'); renderStations(); return; }
      const st = stationById(id); if (!st) return;
      if (S.current && S.current.id === st.id && st.s) { S.playerOpen = true; syncPlayer(); togglePlay(); }
      else play(st);
      return;
    }
    const row = event.target.closest('#popularStations .hrow');
    if (row) {
      const id = row.dataset.popularRadioId, act = event.target.closest('[data-act]')?.dataset.act;
      if (act === 'fav') { toggleFav(id); renderStations(); return; }
      if (act === 'info') return openInfo(id);
      if (act === 'del') { removeCustomStations([id]); toast('🗑️ Emisora eliminada'); renderStations(); return; }
      const st = stationById(id); if (!st) return;
      if (S.current && S.current.id === st.id && st.s) { S.playerOpen = true; syncPlayer(); togglePlay(); }
      else play(st);
    }
  });
  $('#popularSearch').addEventListener('input', event => { A.q = event.target.value; A.page = 1; renderStations(); });
  $('#popularSearch').addEventListener('search', event => { A.q = event.target.value; A.page = 1; renderStations(); });
  $('#popularPageSize').addEventListener('change', event => {
    const value = Number(event.target.value); A.perPage = PAGE_SIZES.includes(value) ? value : 24; A.page = 1; renderStations();
  });
  $('#popularSort').addEventListener('change', event => {
    const options = sortOptions();
    A.sort = options.some(option => option.value === event.target.value) ? event.target.value : defaultSort(A.mode);
    A.page = 1; renderStations();
  });
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && A.open) close(); });
  return { open, close, isOpen: () => A.open, refresh };
})();
I18N.hooks.push(() => RADIO_SEE_ALL.refresh());

/* ---------- 8g / 8h: See All de podcasts ---------- */
const PODCAST_RANK = (() => {
  const R = { open: false, mode: 'top', tab: 'top', category: '', categoryLabel: '', q: '', page: 1, perPage: 24, viewMode: 'cards', sort: 'popular', pages: 1, items: [], cats: [], itemMap: new Map(), loading: false, token: 0 };
  const PAGE_SIZES = [24, 48, 96, 200];
  const isTouchLayout = () => matchMedia('(max-width:1023px), (pointer:coarse)').matches;
  const isCategoriesOverview = () => R.tab === 'categories' && !R.category;
  const defaultSort = () => R.mode === 'recommend' ? 'match' : R.tab === 'new' ? 'recent' : 'popular';
  const sortOptions = () => {
    if (R.mode === 'recommend') return [{ value: 'match', label: 'Coincidencia' }, { value: 'popular', label: 'Más populares' }, { value: 'name', label: 'A – Z' }];
    if (R.tab === 'new') return [{ value: 'recent', label: 'Más recientes' }, { value: 'popular', label: 'Más populares' }, { value: 'name', label: 'A – Z' }];
    return [{ value: 'popular', label: 'Más populares' }, { value: 'name', label: 'A – Z' }];
  };
  const syncHeader = () => {
    const tabs = $('#podcastRankTabs');
    if (tabs) {
      tabs.classList.toggle('hidden', R.mode === 'recommend');
      $$('[data-podcast-rank-tab]', tabs || document).forEach(button => {
        const active = R.mode !== 'recommend' && button.dataset.podcastRankTab === R.tab;
        button.classList.toggle('on', active);
        button.setAttribute('aria-selected', String(active));
      });
    }
    const title = R.mode === 'recommend' ? 'Podcasts recomendados' : R.tab === 'categories' ? (R.category ? R.categoryLabel : 'Categorías') : R.tab === 'new' ? 'Nuevos' : 'Más escuchados';
    const heading = $('#podcastRankTitle');
    if (heading) heading.textContent = I18N.tr(title);
    const subtitle = $('#podcastRankSubtitle');
    if (subtitle) { subtitle.textContent = ''; subtitle.classList.add('hidden'); }
  };
  const syncControls = () => {
    const controls = $('#podcastRankScreen .genreControls');
    if (controls) controls.classList.toggle('hidden', isCategoriesOverview());
    const sort = $('#podcastRankSort'), size = $('#podcastRankPageSize');
    if (size) {
      size.innerHTML = PAGE_SIZES.map(n => `<option value="${n}">${n}</option>`).join('');
      size.value = String(R.perPage);
    }
    if (sort) {
      const options = sortOptions();
      if (!options.some(option => option.value === R.sort)) R.sort = defaultSort();
      sort.innerHTML = options.map(option => `<option value="${esc(option.value)}">${esc(I18N.tr(option.label))}</option>`).join('');
      sort.value = R.sort;
    }
  };
  const renderPager = pages => {
    const pager = $('#podcastRankPager'); if (!pager) return;
    if (isCategoriesOverview() || pages <= 1) { pager.hidden = true; pager.innerHTML = ''; return; }
    pager.hidden = false;
    pager.innerHTML = `<button type="button" class="btn" data-podcast-rank-page="prev" ${R.page <= 1 ? 'disabled' : ''}>${esc(I18N.tr('Anterior'))}</button><span class="podPagerInfo">${esc(I18N.tr(`Página ${R.page} de ${pages}`))}</span><button type="button" class="btn" data-podcast-rank-page="next" ${R.page >= pages ? 'disabled' : ''}>${esc(I18N.tr('Siguiente'))}</button>`;
  };
  const rowHtml = item => {
    const fav = PODCASTS.libraryIsFavorite(item);
    const sub = [item.author, item.cats.slice(0, 2).join(', '), item.episodes ? `${fmtN(item.episodes)} episodios` : ''].filter(Boolean).join(' · ');
    const initial = (String(item.title || '').match(/[\p{L}\p{N}]/u) || ['🎙'])[0].toUpperCase();
    const image = qualityImageUrl(item.image, 'podcast') ? `<img src="${esc(qualityImageUrl(item.image, 'podcast'))}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : '';
    return `<div class="hrow podcastRankRow" data-pod-id="${esc(item.id)}">
      <div class="hart" style="--h:${hash(item.title) % 360}"><span>${esc(initial)}</span>${image}</div>
      <div class="hmeta"><div class="hs"><b>${esc(item.title)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}</div></div>
      <div class="hactions">
        <button type="button" class="ib" data-pod-act="play" title="Reproducir" aria-label="Reproducir ${esc(item.title)}">▶</button>
        <button type="button" class="ib${fav ? ' fav' : ''}" data-pod-act="fav" title="Favorito" aria-label="Favorito ${esc(item.title)}" aria-pressed="${fav}">${fav ? '★' : '☆'}</button>
        <button type="button" class="ib" data-pod-act="episodes" title="Episodios" aria-label="Episodios de ${esc(item.title)}">🎧</button>
        <button type="button" class="ib" data-pod-act="info" title="Más información" aria-label="Más información sobre ${esc(item.title)}">⋯</button>
      </div></div>`;
  };
  const render = () => {
    if (!R.open) return;
    syncHeader();
    const grid = $('#podcastRankGrid'), catGrid = $('#podcastRankCatGrid'), empty = $('#podcastRankEmpty');
    const count = $('#podcastRankCount');
    if (!grid || !catGrid || !empty) return;
    syncControls();
    if (R.loading) {
      grid.classList.remove('hidden'); catGrid.classList.add('hidden');
      grid.className = 'genreStations genreRows';
      grid.innerHTML = ''; empty.classList.add('hidden'); renderPager(1);
      if (count) count.textContent = I18N.tr('Cargando…');
      return;
    }
    const query = norm(R.q);
    if (isCategoriesOverview()) {
      const cats = R.cats.filter(row => !query || norm(`${row.label} ${row.category}`).includes(query));
      grid.classList.add('hidden'); catGrid.classList.remove('hidden'); renderPager(1);
      catGrid.innerHTML = cats.map(row => `<button type="button" class="genreCard podcastRankCategory" data-podcast-rank-cat="${esc(row.category)}" data-label="${esc(row.label)}"><span class="genreCardIcon" aria-hidden="true">${esc(row.icon || '🎙️')}</span><span class="genreCardName">${esc(row.label)}</span></button>`).join('');
      empty.classList.toggle('hidden', !!cats.length);
      if (count) count.textContent = `${fmtN(cats.length)} ${I18N.tr('Categorías')}`;
      return;
    }
    catGrid.classList.add('hidden'); grid.classList.remove('hidden');
    let list = R.items.filter(item => !query || (item.search || '').includes(query));
    if (R.sort === 'name') list.sort((a, b) => a.title.localeCompare(b.title, I18N.loc, { sensitivity: 'base' }));
    else if (R.sort === 'recent') list.sort((a, b) => (b.newest || 0) - (a.newest || 0) || (b.popularity || 0) - (a.popularity || 0));
    else if (R.sort === 'popular') list.sort((a, b) => (b.popularity || 0) - (a.popularity || 0) || (b.newest || 0) - (a.newest || 0));
    const pages = Math.max(1, Math.ceil(list.length / R.perPage));
    R.pages = pages;
    R.page = Math.min(Math.max(1, R.page), pages);
    const slice = list.slice((R.page - 1) * R.perPage, R.page * R.perPage);
    R.itemMap = new Map(list.map(item => [String(item.id), item]));
    $$('#podcastRankScreen [data-podcast-rank-view]').forEach(button => {
      const active = button.dataset.podcastRankView === R.viewMode;
      button.classList.toggle('on', active);
      button.setAttribute('aria-pressed', String(active));
    });
    grid.className = `genreStations ${R.viewMode === 'cards' ? 'genreCards grid-cards' : 'genreRows'}`;
    if (!slice.length) grid.innerHTML = '';
    else if (R.viewMode === 'cards') grid.innerHTML = slice.map(item => PODCASTS.itemCard(item)).join('');
    else grid.innerHTML = slice.map(rowHtml).join('');
    empty.classList.toggle('hidden', !!slice.length);
    if (count) count.textContent = `${fmtN(list.length)} ${I18N.tr(list.length === 1 ? 'podcast' : 'podcasts')}`;
    renderPager(pages);
  };
  const load = async () => {
    const token = ++R.token;
    R.loading = true; R.items = []; R.cats = []; R.itemMap = new Map(); render();
    try {
      let items = [], cats = [];
      if (isCategoriesOverview()) {
        cats = await PODCASTS.categories();
      } else {
        const code = detectedCountryCode();
        const countryName = code ? countryDisplayName(code) : '';
        const language = userLocation.language || '';
        if (R.mode === 'recommend') items = await PODCASTS.recommendations(100);
        else if (R.tab === 'new') items = await PODCASTS.newPodcasts(100);
        else if (R.tab === 'categories' && R.category) items = await PODCASTS.categoryTop(R.category, 100);
        else items = await PODCASTS.homeTop({ limit: 100, countryCode: code, countryName, language });
      }
      if (token !== R.token || !R.open) return;
      R.items = items; R.cats = cats; R.loading = false; render();
    } catch (error) {
      console.warn('Podcast rank:', error);
      if (token !== R.token || !R.open) return;
      R.items = []; R.cats = []; R.loading = false; render();
    }
  };
  const open = options => {
    const opts = options || {};
    R.open = true;
    R.mode = opts.mode === 'recommend' ? 'recommend' : 'top';
    R.tab = R.mode === 'recommend' ? 'recommend' : 'top';
    R.category = ''; R.categoryLabel = '';
    R.q = ''; R.page = 1; R.perPage = 24; R.sort = defaultSort();
    R.viewMode = isTouchLayout() ? 'list' : 'cards';
    const input = $('#podcastRankSearch'); if (input) input.value = '';
    const screen = $('#podcastRankScreen');
    if (screen) { screen.classList.remove('hidden'); screen.scrollTop = 0; }
    render();
    load();
  };
  const close = () => {
    if (!R.open) return;
    R.open = false; R.token++;
    $('#podcastRankScreen')?.classList.add('hidden');
  };
  $('#podcastRankBack').addEventListener('click', close);
  $('#podcastRankTabs').addEventListener('click', event => {
    const button = event.target.closest('[data-podcast-rank-tab]');
    if (!button) return;
    const tab = button.dataset.podcastRankTab;
    if (tab === R.tab && R.tab === 'categories') R.category = ''; else R.category = '';
    R.categoryLabel = '';
    R.tab = ['top', 'new', 'categories'].includes(tab) ? tab : 'top';
    R.q = ''; const input = $('#podcastRankSearch'); if (input) input.value = '';
    R.page = 1; R.sort = defaultSort();
    load();
  });
  $('#podcastRankScreen').addEventListener('click', event => {
    const view = event.target.closest('[data-podcast-rank-view]');
    if (view) { R.viewMode = view.dataset.podcastRankView === 'list' ? 'list' : 'cards'; render(); return; }
    const pageBtn = event.target.closest('[data-podcast-rank-page]');
    if (pageBtn && !pageBtn.disabled) {
      const step = pageBtn.dataset.podcastRankPage === 'next' ? 1 : -1;
      R.page = Math.min(R.pages || 1, Math.max(1, R.page + step));
      render();
      $('#podcastRankScreen').scrollTo({ top: 0 });
      return;
    }
    const cat = event.target.closest('[data-podcast-rank-cat]');
    if (cat) {
      R.category = cat.dataset.podcastRankCat || '';
      R.categoryLabel = cat.dataset.label || R.category;
      R.q = ''; R.page = 1; R.sort = 'popular';
      const input = $('#podcastRankSearch'); if (input) input.value = '';
      load();
      return;
    }
    const pod = event.target.closest('[data-pod-id]');
    if (!pod) return;
    const item = R.itemMap.get(String(pod.dataset.podId));
    if (!item) return;
    const act = event.target.closest('[data-pod-act]')?.dataset.podAct;
    if (act === 'fav') { PODCASTS.libraryToggleFavorite(item).then(render); return; }
    if (act === 'info') { PODCASTS.libraryOpenInfo(item); return; }
    if (act === 'episodes') { PODCASTS.libraryOpenEpisodes(item); return; }
    PODCASTS.libraryPlayPodcast(item).then(render);
  });
  $('#podcastRankSearch').addEventListener('input', event => { R.q = event.target.value; R.page = 1; render(); });
  $('#podcastRankSearch').addEventListener('search', event => { R.q = event.target.value; R.page = 1; render(); });
  $('#podcastRankPageSize').addEventListener('change', event => {
    const value = Number(event.target.value); R.perPage = PAGE_SIZES.includes(value) ? value : 24; R.page = 1; render();
  });
  $('#podcastRankSort').addEventListener('change', event => {
    const options = sortOptions();
    R.sort = options.some(option => option.value === event.target.value) ? event.target.value : defaultSort();
    R.page = 1; render();
  });
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && R.open) close(); });
  return { open, close, isOpen: () => R.open, refresh: () => { if (R.open) render(); } };
})();
I18N.hooks.push(() => PODCAST_RANK.refresh());

/* ---------- 8i / 8j: See All de artistas y canciones populares ---------- */
const MUSIC_RANK = (() => {
  const R = { open: false, kind: 'artists' };
  const render = () => {
    const songs = R.kind === 'songs';
    const ranked = musicHistoryRanking();
    const list = (songs ? ranked.songs : ranked.artists).slice(0, 100);
    const icon = $('#musicRankIcon');
    if (icon) icon.innerHTML = iconSvg(songs ? 'music' : 'users', { size: 32 });
    const title = $('#musicRankTitle');
    if (title) title.textContent = I18N.tr(songs ? 'Canciones populares' : 'Artistas populares');
    const subtitle = $('#musicRankSubtitle');
    if (subtitle) subtitle.textContent = I18N.tr('Según tu historial de música');
    const count = $('#musicRankCount');
    if (count) count.textContent = list.length ? `${fmtN(list.length)} / 100` : '';
    const listEl = $('#musicRankList'), empty = $('#musicRankEmpty');
    listEl.innerHTML = list.map((item, index) => musicRowHtml(item, songs ? 'song' : 'artist', index)).join('');
    if (!songs) hydrateArtistArt(listEl, list);
    empty.textContent = I18N.tr('Sin resultados');
    empty.classList.toggle('hidden', list.length > 0);
  };
  const open = kind => {
    R.open = true;
    R.kind = kind === 'songs' ? 'songs' : 'artists';
    RADIO_SEE_ALL.close(); GENRE_SCREEN.close(); COUNTRY_SCREEN.close();
    closeSide();
    const screen = $('#musicRankScreen');
    screen.classList.remove('hidden');
    screen.scrollTop = 0;
    render();
  };
  const close = () => {
    if (!R.open) return;
    R.open = false;
    $('#musicRankScreen').classList.add('hidden');
  };
  $('#musicRankBack').addEventListener('click', close);
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && R.open) close(); });
  return { open, close, isOpen: () => R.open, refresh: () => { if (R.open) render(); } };
})();
I18N.hooks.push(() => MUSIC_RANK.refresh());

/* ---------- Tamaño de letra (preferencia general) ---------- */
const FONT_SCALES = ['small', 'medium', 'large', 'xlarge'];
function fontScalePref() {
  const value = LS.get('fontSize', 'medium');
  return FONT_SCALES.includes(value) ? value : 'medium';
}
function applyFontScale() {
  document.documentElement.dataset.fontScale = fontScalePref();
}
applyFontScale();

/* ---------- Tema claro / oscuro (preferencia general) ---------- */
const THEMES = ['dark', 'light'];
function themePref() {
  const value = LS.get('theme', 'dark');
  return THEMES.includes(value) ? value : 'dark';
}
function applyTheme() {
  const theme = themePref();
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = theme === 'light' ? '#F4F5F7' : '#070b14';
  if (typeof RMAP !== 'undefined' && RMAP && typeof RMAP.refreshTheme === 'function') RMAP.refreshTheme();
}
applyTheme();

/* ---------- Podcasts (catálogo particionado con caché) ---------- */
const PODCASTS = installPodcasts({
  locale: () => I18N.loc,
  tr: text => I18N.tr(text),
  countryInfo: () => {
    const code = detectedCountryCode();
    return { code: code || '', name: code ? countryDisplayName(code) : '' };
  },
  openPodcastShelf: (kind, key, label) => {
    if (kind === 'country') GENRE_SCREEN.openPodcastCountry(key);
    else if (kind === 'genre') GENRE_SCREEN.openPodcastGenre(key);
    else if (kind === 'language') GENRE_SCREEN.openPodcastLanguage(key, label);
  },
  requestConsent: () => bootActive ? Promise.resolve() : EXPERIENCE.requestConsent(),
  onStatus: text => setBootSplashMessage(text),
  closeModals: () => closeModals(),
  closeMenu: () => closeMenu(),
  openModal: id => openModal(id),
  openGear: tab => openGear(tab),
  onOpen: () => renderNav(),
  onClose: () => renderNav(),
  showOptions: mode => EXPERIENCE.showOptions(mode),
  toast: (message, duration) => toast(message, duration),
  fetchText: async (url, { timeout = 15000 } = {}) => {
    const res = await pfetch(url, { headers: { Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml, */*' } }, timeout, 'api');
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return await res.text();
  },
  fetchBinary: async url => {
    const res = await pfetch(url, { headers: { Accept: 'audio/*,*/*' } }, 180000, 'res');
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return await res.blob();
  },
  audioUrl: url => {
    const direct = httpsUp(url);
    try { return proxyOn() && (PXV.mode === 'all' || pxHostGood(direct)) && !isProxied(direct) ? proxify(direct) : direct; } catch { return direct; }
  },
  onEnter: () => {
    try { userPause(); } catch {}
    try { radioStop(); } catch {}
    S.playerOpen = false; S.npOpen = false;
    document.body.classList.remove('np-open');
    releaseHistoryArt(); closeSide();
    try { syncPlayer(); renderNp(); } catch {}
  },
  releaseMedia: () => bindRadioMediaSession(),
});

/* ---------- Experiencia inicial y controles táctiles ---------- */
const resetRadioBrowse = (tab, render = true) => {
  COUNTRY_SCREEN.close();
  RADIO_SEE_ALL.close();
  MUSIC_RANK.close();
  S.tab = tab; S.cat = ''; S.country = ''; S.q = ''; S.pais = ''; S.extra = ''; S.req = []; S.page = 1; S.progressCount = 40;
  $('#q').value = '';  $$('#fToggles input[type="checkbox"]').forEach(input => { input.checked = false; });
  if (render) { applyFilters(); scrollTo({ top: 0 }); }
};
const dsCacheKeyFor = d => d.size ? `dsCache:${d.id}:${d.size}` : d.id.startsWith('asset:') && d.url ? `dsCache:${d.id}:${d.url}` : '';
async function libraryDatasetStations(d) {
  if (!d) return [];
  if (S.ds && S.ds.id === d.id) return S.all;
  if (d.kind === 'user' && Array.isArray(d.list)) return d.list.map(makeStation);
  const key = dsCacheKeyFor(d);
  if (key) {
    const cached = await IDB.get(key);
    if (Array.isArray(cached) && cached.length) return cached.map(makeStation);
  }
  if (d.kind === 'online') {
    const selection = normalizeRadioSelection(d.selection || (PERSIST.online && PERSIST.online[d.src]) || { all: true });
    const suffix = selection.all ? '' : ':' + hash(radioSelectionKey(selection)).toString(36);
    const cached = await IDB.get('dsCache:online:' + d.src + suffix);
    return cached && Array.isArray(cached.list) ? cached.list.map(makeStation) : [];
  }
  try {
    let list;
    if (/\.json$/i.test(d.fname || '')) list = rowsToStations(jsonToRows(d.blob ? await d.blob.text() : await (await fetch(d.url)).text()));
    else if (d.blob || d.url) list = await parseParquet(d.blob || d.url, { byteLength: d.size });
    else return [];
    if (key && Array.isArray(list) && list.length) IDB.set(key, list);
    return (list || []).map(makeStation);
  } catch { return []; }
}
async function libraryDatasetStationsCached(d) {
  if (!d) return [];
  if (S.ds && S.ds.id === d.id) return S.all;
  if (d.kind === 'user' && Array.isArray(d.list)) return d.list.map(makeStation);
  const key = dsCacheKeyFor(d);
  if (key) {
    const cached = await IDB.get(key);
    if (Array.isArray(cached) && cached.length) return cached.map(makeStation);
  }
  if (d.kind === 'online') {
    const selection = normalizeRadioSelection(d.selection || (PERSIST.online && PERSIST.online[d.src]) || { all: true });
    const suffix = selection.all ? '' : ':' + hash(radioSelectionKey(selection)).toString(36);
    const cached = await IDB.get('dsCache:online:' + d.src + suffix);
    return cached && Array.isArray(cached.list) ? cached.list.map(makeStation) : [];
  }
  return [];
}
async function libraryRadioFavorites() {
  await PERSIST_READY;
  const sets = allFavSets(), activeId = S.ds ? S.ds.id : '';
  const meta = new Map(allSets().map(d => [d.id, d]));
  const custom = new Map(S.custom.map(c => [c.id, makeStation({ ...c, custom: true })]));
  const order = Object.keys(sets).sort((a, b) => (b === activeId) - (a === activeId));
  const out = [];
  for (const datasetId of order) {
    const list = datasetId === activeId ? S.all : await libraryDatasetStations(meta.get(datasetId));
    const byId = new Map(list.map(st => [st.id, st]));
    const datasetLabel = datasetId === activeId ? (S.ds?.label || '') : (meta.get(datasetId)?.label || datasetId);
    for (const favId of sets[datasetId]) {
      const station = byId.get(favId) || custom.get(favId) || LIB_STATIONS.get(favId);
      if (station) { registerLibraryStation(station); out.push({ datasetId, datasetLabel, station }); }
      else out.push({ datasetId, datasetLabel, missingId: favId });
    }
  }
  return out;
}
async function libraryRadioHistory() {
  const activeById = new Map((S.ds ? S.all : []).map(st => [st.id, st]));
  const customById = new Map(S.custom.map(c => [c.id, makeStation({ ...c, custom: true })]));
  const meta = new Map(allSets().map(d => [d.id, d]));
  const sets = allFavSets();
  const fallbackCache = new Map();
  const recents = [];
  for (const id of S.recents) {
    const inActive = activeById.get(id);
    const isCustom = !inActive && customById.has(id);
    let station = inActive || customById.get(id) || stationById(id);
    if (!station) {
      for (const d of meta.values()) {
        if (d.id === S.ds?.id) continue;
        if (!fallbackCache.has(d.id)) fallbackCache.set(d.id, await libraryDatasetStationsCached(d));
        const hit = fallbackCache.get(d.id).find(st => st.id === id);
        if (hit) { station = hit; break; }
      }
    }
    if (!station) continue;
    let datasetId = (inActive || isCustom) ? (S.ds?.id || '') : '';
    let datasetLabel = (inActive || isCustom) ? (S.ds?.label || '') : '';
    if (!datasetId) {
      for (const [did, ids] of Object.entries(sets)) {
        if (ids.includes(id)) { datasetId = did; datasetLabel = meta.get(did)?.label || did; break; }
      }
    }
    if (!datasetId) {
      for (const d of meta.values()) {
        if (d.id === S.ds?.id) continue;
        if (!fallbackCache.has(d.id)) fallbackCache.set(d.id, await libraryDatasetStationsCached(d));
        if (fallbackCache.get(d.id).some(st => st.id === id)) { datasetId = d.id; datasetLabel = d.label || d.id; break; }
      }
    }
    if (!datasetId && S.ds) { datasetId = S.ds.id; datasetLabel = S.ds.label || ''; }
    registerLibraryStation(station);
    recents.push({ datasetId, datasetLabel, station });
  }
  return { recents, songs: S.hist.slice(), liked: S.liked.slice() };
}
function libraryRadioIsFavorite(entry) {
  const arr = entry?.datasetId === (S.ds?.id || '') ? [...S.favs] : (PERSIST.favs[favKey(entry?.datasetId)] || []);
  return !!entry?.station && arr.includes(entry.station.id);
}
function libraryRemoveFavoriteId(datasetId, id) {
  if (!datasetId) return;
  if (S.ds && datasetId === S.ds.id) {
    S.favs.delete(id); saveFavs(); updateFavBtn();
    if (S.tab === 'favs') applyFilters();
    return;
  }
  const k = favKey(datasetId), arr = Array.isArray(PERSIST.favs[k]) ? PERSIST.favs[k].filter(x => x !== id) : [];
  if (arr.length) PERSIST.favs[k] = arr; else delete PERSIST.favs[k];
  IDB.set('radio:favorites', PERSIST.favs);
}
function libraryRadioToggleFavorite(entry) {
  if (!entry?.station || !entry.datasetId) return;
  const id = entry.station.id;
  if (libraryRadioIsFavorite(entry)) libraryRemoveFavoriteId(entry.datasetId, id);
  else if (S.ds && entry.datasetId === S.ds.id) { S.favs.add(id); saveFavs(); updateFavBtn(); toast('Añadida a favoritas'); }
  else {
    const k = favKey(entry.datasetId), arr = Array.isArray(PERSIST.favs[k]) ? [...PERSIST.favs[k]] : [];
    if (!arr.includes(id)) arr.unshift(id);
    PERSIST.favs[k] = arr; IDB.set('radio:favorites', PERSIST.favs); toast('Añadida a favoritas');
  }
}
function libraryRadioRemoveMissing(entry) {
  if (!entry?.missingId || !entry.datasetId) return;
  libraryRemoveFavoriteId(entry.datasetId, entry.missingId);
  toast('Quitada de favoritas');
}
function libraryRadioStationSubtitle(st, datasetLabel = '') {
  const parts = [st.c, countryDisplayName(st.cc || st.p)].filter(Boolean);
  const activeLabel = S.ds?.label || '';
  if (datasetLabel && datasetLabel !== activeLabel) parts.push(datasetLabel);
  return parts.join(' · ') || 'Radio Browser';
}
function libraryRadioSongHtml(item, kind) { return historyRowHtml(item, kind, false); }
function libraryRadioHydrateSongs(root, arr, kind) {
  if (!root || !arr?.length) return;
  HIST_ART.active = true;
  const epoch = HIST_ART.epoch;
  for (const x of arr) HIST_ART.keys.add(norm(x.song));
  hydrateHistoryArt(root, arr, kind === 'liked', epoch);
}
function libraryRadioRemoveSong(kind, t) {
  const key = kind === 'liked' ? 'liked' : 'hist';
  S[key] = S[key].filter(x => String(x.t) !== String(t));
  if (kind === 'liked') LS.set('liked', S[key]); else IDB.set(hKey(), S[key]);
  applyFilters(); renderNp(); if (kind !== 'liked') syncPlayer();
}
function libraryRadioRemoveRecent(entry) {
  const id = entry?.station?.id;
  if (id == null || !removeRecentStation(id)) return;
  if (S.tab === 'recientes') applyFilters();
  toast('Eliminada de Emisoras recientes');
}
function libraryRadioClearHistory() {
  askDataClear({
    title: 'Borrar historial', filename: 'mi-radio-historial',
    data: () => ({
      emisorasRecientes: S.recents.map(id => ({ id, emisora: S.byId.get(id) || null })),
      cancionesEscuchadas: S.hist, misCanciones: S.liked, podcasts: PODCASTS.libraryHistory(),
    }),
    clear: () => {
      S.recents = []; IDB.del(rKey());
      S.hist = []; IDB.del(hKey());
      S.liked = []; LS.set('liked', []);
      PODCASTS.libraryClearHistory();
      applyFilters(); renderNp(); syncPlayer();
      LIBRARY.refresh();
    },
    done: 'Historial borrado',
  });
}
function libraryRadioClose() { releaseHistoryArt(); }
function libraryRadioPlay(st) {
  if (!st) return;
  registerLibraryStation(st);
  if (S.current && S.current.id === st.id) {
    S.playerOpen = true;
    if (wantsOn()) userPause(); else resumePlay();
    syncPlayer();
    return;
  }
  play(st);
}
const LIBRARY_RADIO = {
  favorites: libraryRadioFavorites,
  history: libraryRadioHistory,
  isFavorite: libraryRadioIsFavorite,
  toggleFavorite: libraryRadioToggleFavorite,
  removeMissing: libraryRadioRemoveMissing,
  stationSubtitle: libraryRadioStationSubtitle,
  songHtml: libraryRadioSongHtml,
  hydrateSongs: libraryRadioHydrateSongs,
  hydrateLogos: root => root.querySelectorAll('img.lg').forEach(hydrateImg),
  removeSong: libraryRadioRemoveSong,
  removeRecent: libraryRadioRemoveRecent,
  clearHistory: libraryRadioClearHistory,
  play: libraryRadioPlay,
  openInfo: st => openInfo(st),
  openOnAir,
  onOpen: () => renderNav(),
  onClose: () => { libraryRadioClose(); renderNav(); },
};
const radioStationsForCountry = country => {
  const code = country ? stationCountry({ p: country }) : '';
  return topStationsByCountry(S.all).filter(station => !code || stationCountry(station) === code);
};
const EXPERIENCE = installExperience({
  I18N, openModal, closeModals, openGear, openGlobalSearch,
  radio: {
    volume: () => Math.round(radioVolume * 100), setVolume: value => { setRadioBaseVolume(value / 100); $('#vol').value = String(value / 100); }, audio: () => audio,
    tab: name => {
      closeModals();
      if (name === 'local') { S.tab = 'local'; S.cat = ''; S.country = ''; userLocation = readUserLocation(); }
      else { S.tab = ['map', 'favs', 'historial'].includes(name) ? name : 'todas'; S.cat = ''; S.country = ''; }
      applyFilters(); scrollTo({ top: 0 });
    },
    stations: () => S.all, stationName: id => S.byId.get(id)?.n || 'Emisora', play: async id => { const station = S.byId.get(id); if (station) play(station); },
    filters: () => ({ countries: [...new Set(topStationsByCountry(S.all).map(stationCountry).filter(Boolean))].sort(), query: S.q, country: ['country', 'top'].includes(S.tab) && S.country ? S.country : S.pais, genre: S.extra }),
    genresForCountry: country => [...new Set(radioStationsForCountry(country).flatMap(st => st.t))].sort((a, b) => a.localeCompare(b, I18N.loc)),
    mainGenresForCountry: country => {
      const genres = new Set(radioStationsForCountry(country).flatMap(st => st.t).map(tag => genreDetails(tag).key).filter(Boolean));
      return GENRE_PRESETS.filter(preset => genres.has(preset.keys[0])).map(preset => ({ value: preset.keys[0], label: preset.label }));
    },
    search: ({ query, country, genre }) => { resetRadioBrowse('top', false); S.q = query; S.country = country ? stationCountry({ p: country }) : ''; S.extra = genre || ''; $('#q').value = query; applyFilters(); scrollTo({ top: 0 }); },
    home: () => resetRadioBrowse('top'), all: () => COUNTRY_SCREEN.open('', true),
    isHome: () => S.tab === 'top' && !S.country && !S.cat && !S.q && !S.pais && !S.extra && !S.req.length,
    applyFilter: (key, value) => {
      if (key === 'q') { $('#q').value = value; $('#q').dispatchEvent(new Event('input', { bubbles: true })); }
      else if (key === 'country') { $('#fPais').value = value; $('#fPais').dispatchEvent(new Event('change', { bubbles: true })); }
      else if (key === 'genre') { S.extra = value; applyFilters(); }
    },
    countries: countryEntries, countryName: countryDisplayName,
    country: code => { if (!countryEntries().some(row => row.code === code)) return; COUNTRY_SCREEN.open(code); },
    openCustom,
    stopRecording: stopRecordingAndWait, toast,
  },
  podcast: {
    open: () => PODCASTS.open(), close: () => PODCASTS.close(),
    isOpen: () => PODCASTS.abierto, volume: () => PODCASTS.volume(), setVolume: value => PODCASTS.setVolume(value),
    explicitHidden: () => PODCASTS.explicitHidden(), setHideExplicit: value => PODCASTS.setHideExplicit(value),
  },
  genres: {
    open: media => GENRE_SCREEN.open(media), openCountries: media => GENRE_SCREEN.openCountries(media), close: () => GENRE_SCREEN.close(), back: () => GENRE_SCREEN.back(),
    isOpen: () => GENRE_SCREEN.isOpen(), refresh: () => GENRE_SCREEN.refresh(),
  },
  countryScreen: {
    close: () => COUNTRY_SCREEN.close(), back: () => COUNTRY_SCREEN.back(),
    isOpen: () => COUNTRY_SCREEN.isOpen(), refresh: () => COUNTRY_SCREEN.refresh(),
  },
  lists: {
    open: () => LIST_SCREEN.open(), close: () => LIST_SCREEN.close(), back: () => LIST_SCREEN.back(),
    isOpen: () => LIST_SCREEN.isOpen(), refresh: () => LIST_SCREEN.refresh(),
  },
});
const LIBRARY = installLibrary({ I18N, radio: LIBRARY_RADIO, podcast: PODCASTS, confirm: askLibConfirm });

/* ---------- Engranaje unificado (App / Página, Radio y Podcasts) ---------- */
let gearTab = 'app';
function scrollGearTo(tab) {
  const scroll = $('#mGear .gearPanels'), target = $(`#mGear [data-gear-panel="${tab}"]`);
  if (!scroll || !target) return;
  const top = target.getBoundingClientRect().top - scroll.getBoundingClientRect().top + scroll.scrollTop - 14;
  scroll.scrollTop = Math.max(0, top);
}
function syncGearControls() {
  const volume = Math.max(0, Math.min(100, Math.round(PODCASTS.abierto ? PODCASTS.volume() : audio.volume * 100)));
  const range = $('#gearVolume'), out = $('#gearVolumeValue');
  if (range) range.value = volume;
  if (out) out.textContent = `${volume}%`;
  const podExplicit = $('#gearPodNoExplicit'); if (podExplicit) podExplicit.checked = PODCASTS.explicitHidden();
  const histAuto = $('#gearHistAuto'); if (histAuto) histAuto.checked = histAutoExportEnabled();
  const autoLast = $('#gearAutoLast'); if (autoLast) autoLast.checked = LS.get('autoLast', false);
  const lang = $('#oLang'); if (lang && lang.value !== I18N.lang) lang.value = I18N.lang;
  const fontScale = $('#gearFontScale'); if (fontScale) fontScale.value = fontScalePref();
  const theme = $('#gearTheme'); if (theme) theme.value = themePref();
  const dataQuality = $('#gearDataQuality'); if (dataQuality) dataQuality.value = getDataQuality();
}
function applyDataQuality() {
  LOGO.ok.clear();
  ART.clear(); ARTIST_ART.clear(); ARTIST_PENDING.clear();
  try { PODCASTS.refreshQuality?.(); } catch {}
  if (!PODCASTS.abierto) { renderGrid(true); updatePlayerUI(); }
  renderNp();
  if (GENRE_SCREEN.isOpen()) GENRE_SCREEN.refresh();
  if (COUNTRY_SCREEN.isOpen()) COUNTRY_SCREEN.refresh();
  if (LIST_SCREEN.isOpen()) LIST_SCREEN.refresh();
  if (RADIO_SEE_ALL.isOpen()) RADIO_SEE_ALL.refresh();
  if (MUSIC_RANK.isOpen()) MUSIC_RANK.refresh();
}
function selectGearTab(tab) {
  const valid = ['app', 'radio', 'podcast'].includes(tab) ? tab : 'app'; gearTab = valid;
  for (const panel of $$('#mGear [data-gear-panel]')) {
    panel.hidden = false;
    panel.classList.toggle('on', panel.dataset.gearPanel === valid);
  }
  syncGearControls();
  requestAnimationFrame(() => scrollGearTo(valid));
}
function syncGearVersion() {
  const el = $('#gearVersion'); if (!el) return;
  let native = '';
  try { native = String(window.AndroidRadio?.appVersion?.() || '').trim(); } catch {}
  const web = typeof __APP_VERSION__ !== 'undefined' ? String(__APP_VERSION__) : '';
  el.textContent = native ? `${I18N.tr('Versión de la app')}: ${native}` : (web ? `${I18N.tr('Versión web')}: ${web}` : '');
}
function openGear(tab = 'app') {
  closeModals();
  syncGearVersion();
  selectGearTab(tab);
  openModal('mGear');
  requestAnimationFrame(() => { scrollGearTo(gearTab); $('#mGear .gearClose')?.focus({ preventScroll: true }); });
}
function openPrivacyReader() {
  const modal = $('#mPrivacy'); if (!modal) return;
  if (modal.classList.contains('privacy-required')) { openModal('mPrivacy'); return; }
  closeModals();
  modal.classList.remove('privacy-required');
  const close = modal.querySelector('[data-close]'); if (close) close.classList.remove('hidden');
  const box = $('#privacyText'); if (box) box.scrollTop = 0;
  const read = $('#privacyRead'); if (read) { read.checked = true; read.disabled = false; }
  for (const id of ['privacyAccept', 'privacyConfirmRow', 'privacyProgress', 'privacyError']) $('#' + id)?.classList.add('hidden');
  openModal('mPrivacy');
}
function openTermsReader() {
  closeModals();
  const box = $('#termsText'); if (box) box.scrollTop = 0;
  openModal('mTerms');
}
const ensureRadioView = () => {
  if (PODCASTS.abierto) PODCASTS.close();
};
function gearRadioGo(tab) {
  closeModals(); ensureRadioView();
  if (tab === 'local') { S.tab = 'local'; S.cat = ''; S.country = ''; userLocation = readUserLocation(); }
  else { S.tab = tab; S.cat = ''; S.country = ''; }
  applyFilters(); scrollTo({ top: 0 });
}
$('#gearRadioPick').onclick = () => { closeModals(); ensureRadioView(); openM3uDirs(); };
$('#gearRadioCountries').onclick = () => { closeModals(); ensureRadioView(); EXPERIENCE.openRadioCountries(); };
$('#gearRadioHistory').onclick = () => gearRadioGo('historial');
$('#gearRadioAdd').onclick = () => { closeModals(); ensureRadioView(); openAdd(); };
$('#gearRadioLists').onclick = () => { closeModals(); ensureRadioView(); openImportedSets(); };
$('#gearRadioCustom').onclick = () => { closeModals(); ensureRadioView(); openCustom(); };
$('#gearRadioRecordings').onclick = () => { closeModals(); EXPERIENCE.openRecordings(); };
$('#gearRadioExport').onclick = () => { closeModals(); ensureRadioView(); openExport(); };
$('#gearRadioBackup').onclick = () => { closeModals(); saveBackup(); };
$('#gearRadioLoad').onclick = () => { closeModals(); ensureRadioView(); $('#fileBackup').click(); };
$('#gearLibraryFavs').onclick = () => { closeModals(); LIBRARY.open('favs'); };
$('#gearLibraryHistory').onclick = () => { closeModals(); LIBRARY.open('history'); };
$('#gearAutoLast').onchange = event => { LS.set('autoLast', event.target.checked); const legacy = $('#oAutoLast'); if (legacy) legacy.checked = event.target.checked; EXPERIENCE.syncOptions(); };
$('#gearHistAuto').onchange = event => { LS.set(HIST_AUTO_KEY, event.target.checked); EXPERIENCE.syncOptions(); };
$('#gearFontScale').onchange = event => {
  const value = FONT_SCALES.includes(event.target.value) ? event.target.value : 'medium';
  LS.set('fontSize', value);
  applyFontScale();
};
$('#gearTheme').onchange = event => {
  const value = THEMES.includes(event.target.value) ? event.target.value : 'dark';
  LS.set('theme', value);
  applyTheme();
};
$('#gearDataQuality').onchange = event => {
  setDataQuality(event.target.value);
  applyDataQuality();
};
$('#gearVolume').oninput = event => {
  const value = Math.max(0, Math.min(100, Math.round(Number(event.target.value) || 0)));
  const out = $('#gearVolumeValue'); if (out) out.textContent = `${value}%`;
  setRadioBaseVolume(value / 100);
  const radioVol = $('#vol'); if (radioVol) { radioVol.value = String(value / 100); }
  if ($('#volPct')) updateVol();
  PODCASTS.setVolume(value);
};
$('#gearClearCache').onclick = () => { closeModals(); $('#oDsCacheClr').click(); };
$('#gearQr').onclick = () => { closeModals(); openXfer(); };
$('#gearPrivacy').onclick = openPrivacyReader;
$('#gearTerms').onclick = openTermsReader;
$('#btnOpts').onclick = () => openGear('app');

/* ---------- Búsqueda global de la app (Radio y Podcasts) ---------- */
let gSearchTimer = 0, gSearchGen = 0, gSearchCarousels = [];
const gSearchPodCache = new Map(), gSearchPodPending = new Set();
const gSearchFold = value => norm(value).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
function gSearchMakeMatcher(raw) {
  const text = gSearchFold(raw), tokens = text.split(' ').filter(Boolean);
  return value => {
    if (!tokens.length) return false;
    const hay = gSearchFold(value);
    return hay.includes(text) || tokens.every(token => hay.includes(token));
  };
}
const gsMobileSearch = () => matchMedia('(max-width:1023px)').matches;
const gsStationCount = count => I18N.tr(`${fmtN(count)} emisoras`);
function gsMobileBrowseCard(attr, value, icon, name, count) {
  return `<button type="button" class="genreCard" ${attr}="${esc(value)}"><span class="genreCardIcon" aria-hidden="true">${iconSvg(icon, { size: 24 })}</span><span class="genreCardName">${esc(name)}</span><span class="genreCardCount">${esc(gsStationCount(count))}</span></button>`;
}
function gsMobileBrowseHtml() {
  const countries = countryEntries().map(entry => gsMobileBrowseCard('data-gs-country', entry.code, 'earth', entry.name, entry.count)).join('');
  const genres = GENRE_SCREEN.catalog().map(entry => gsMobileBrowseCard('data-gs-genre', entry.key, GENRE_SCREEN.iconName(entry.key), entry.label, entry.count)).join('');
  return `<section class="gsGroup gsSearchSection" data-gs-search-section="radio"><h4>${esc(I18N.tr('Radio'))}</h4>
    <div class="gsSubBlock"><h5>${esc(I18N.tr('Regiones'))}</h5><div class="gsCategoryGrid">${countries}</div></div>
    <div class="gsSubBlock"><h5>${esc(I18N.tr('Géneros'))}</h5><div class="gsCategoryGrid">${genres}</div></div>
  </section>
  <section class="gsGroup gsSearchSection" data-gs-search-section="podcasts"><h4>${esc(I18N.tr('Podcasts'))}</h4><p class="optionHint">${esc(I18N.tr('Escribe al menos 2 letras.'))}</p></section>`;
}
function destroyGlobalSearchCarousels() {
  for (const entry of gSearchCarousels) { try { entry.embla.destroy(); } catch {} }
  gSearchCarousels = [];
}
function searchGlobalPodcasts(raw, qKey, gen) {
  if (gSearchPodCache.has(qKey) || gSearchPodPending.has(qKey) || !PODCASTS.quickSearch) return;
  gSearchPodPending.add(qKey);
  PODCASTS.quickSearch(raw, 8).then(list => {
    while (gSearchPodCache.size >= 16) gSearchPodCache.delete(gSearchPodCache.keys().next().value);
    gSearchPodCache.set(qKey, Array.isArray(list) ? list : []);
  }).catch(() => {
    gSearchPodCache.set(qKey, []);
  }).finally(() => {
    gSearchPodPending.delete(qKey);
    if (gen === gSearchGen && $('#mGlobalSearch')?.classList.contains('on') && gSearchFold($('#gSearchQ')?.value || '') === qKey) renderGlobalSearch();
  });
}
function openGlobalSearch() {
  clearTimeout(gSearchTimer);
  closeModals();
  gSearchGen++; destroyGlobalSearchCarousels();
  const input = $('#gSearchQ'), results = $('#gSearchResults'), hint = $('#gSearchHint');
  if (input) input.value = '';
  if (results) results.innerHTML = '';
  if (hint) { hint.textContent = 'Escribe al menos 2 letras para buscar en Radio y Podcasts.'; hint.classList.remove('hidden'); }
  openModal('mGlobalSearch');
  if (gsMobileSearch()) renderGlobalSearch();
  requestAnimationFrame(() => input?.focus({ preventScroll: true }));
}
function renderGlobalSearch() {
  const input = $('#gSearchQ'), box = $('#gSearchResults'), hint = $('#gSearchHint'); if (!input || !box) return;
  const raw = input.value.trim(), q = norm(raw), qKey = gSearchFold(raw);
  const gen = ++gSearchGen;
  destroyGlobalSearchCarousels();
  if (q.length < 2 || !qKey) {
    box.innerHTML = gsMobileSearch() ? gsMobileBrowseHtml() : '';
    if (hint) { hint.textContent = 'Escribe al menos 2 letras para buscar en Radio y Podcasts.'; hint.classList.remove('hidden'); }
    return;
  }
  const match = gSearchMakeMatcher(raw);
  if (hint) { hint.textContent = `Resultados para «${raw}» en Radio y Podcasts.`; hint.classList.remove('hidden'); }
  const radioMatches = [];
  for (const st of S.all || []) {
    if (radioMatches.length >= 24) break;
    const tags = Array.isArray(st.t) ? st.t.join(' ') : '';
    const text = `${st.n || ''} ${st.p || ''} ${st.c || ''} ${st.cc || ''} ${tags} ${st._q || ''} ${countryDisplayName(st.cc || st.p) || ''}`;
    if (match(text)) radioMatches.push(st);
  }
  const pods = gSearchPodCache.get(qKey), podsLoading = !pods && gSearchPodPending.has(qKey);
  const parts = [];
  const gsIcon = key => key === 'podcasts' ? 'mic-vocal' : 'radio';
  const carousel = (key, title, count, cards) => `<section class="gsGroup" data-gs-carousel="${key}"><h4><span class="carouselTitleIcon" aria-hidden="true">${iconSvg(gsIcon(key), { size: 16 })}</span><span>${title}</span> <span class="gsCount">${fmtN(count)}</span></h4><div class="gsCarRow"><button type="button" class="podCarNav gsCarNav" data-gs-car-dir="prev" aria-label="Anterior">‹</button><div class="gsCarView"><div class="gsCarTrack">${cards}</div></div><button type="button" class="podCarNav gsCarNav" data-gs-car-dir="next" aria-label="Siguiente">›</button></div></section>`;
  if (radioMatches.length) parts.push(carousel('radio', 'Radio', radioMatches.length, radioMatches.map(st => `<button type="button" class="gsItem gsCard" data-gs-radio="${esc(st.id)}"><span class="gsIc" aria-hidden="true">📻</span><span class="gsTxt"><strong>${esc(st.n)}</strong><small>${esc([st.p, st.c].filter(Boolean).join(' · ') || 'Emisora de radio')}</small></span><span class="gsGo" aria-hidden="true">▶</span></button>`).join('')));
  if (pods?.length) parts.push(carousel('podcasts', 'Podcasts', pods.length, pods.map(item => `<button type="button" class="gsItem gsCard" data-gs-podcast="${esc(item.id)}"><span class="gsIc" aria-hidden="true">🎙️</span><span class="gsTxt"><strong>${esc(item.title)}</strong><small>${esc([item.author, (item.cats || [])[0]].filter(Boolean).join(' · ') || 'Podcast')}</small></span><span class="gsGo" aria-hidden="true">▶</span></button>`).join('')));
  const podSearchHead = title => `<h4><span class="carouselTitleIcon" aria-hidden="true">${iconSvg('mic-vocal', { size: 16 })}</span><span>${title}</span></h4>`;
  if (podsLoading) parts.push(`<section class="gsGroup">${podSearchHead('Podcasts')}<p class="optionHint">Buscando podcasts…</p></section>`);
  else if (pods && !pods.length) parts.push(`<section class="gsGroup">${podSearchHead('Podcasts')}<p class="optionHint">Sin resultados en Podcasts.</p></section>`);
  parts.push(`<section class="gsGroup">${podSearchHead('Podcasts')}<button type="button" class="gsItem" data-gs-pod="${esc(raw)}"><span class="gsIc" aria-hidden="true">🎙️</span><span class="gsTxt"><strong>Buscar «${esc(raw)}» en Podcasts</strong><small>Explora todos los resultados del catálogo</small></span><span class="gsGo" aria-hidden="true">→</span></button></section>`);
  box.innerHTML = parts.join('');
  searchGlobalPodcasts(raw, qKey, gen);
  requestAnimationFrame(() => {
    if (gen !== gSearchGen) return;
    destroyGlobalSearchCarousels();
    for (const root of $$('[data-gs-carousel]', box)) {
      const view = $('.gsCarView', root); if (!view) continue;
      const embla = EmblaCarousel(view, { align: 'start', containScroll: 'trimSnaps', dragFree: true, draggable: carouselTouchDrag() });
      const entry = { root, embla }; gSearchCarousels.push(entry);
      const prev = $('[data-gs-car-dir="prev"]', root), next = $('[data-gs-car-dir="next"]', root);
      const syncNav = () => { if (prev) prev.disabled = !embla.canScrollPrev(); if (next) next.disabled = !embla.canScrollNext(); };
      embla.on('select', syncNav).on('reInit', syncNav).on('scroll', syncNav);
      syncNav();
    }
  });
}
$('#gSearchQ')?.addEventListener('input', () => { clearTimeout(gSearchTimer); gSearchTimer = setTimeout(renderGlobalSearch, 160); });
$('#gSearchQ')?.addEventListener('search', () => { clearTimeout(gSearchTimer); renderGlobalSearch(); });
$('#gSearchQ')?.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); clearTimeout(gSearchTimer); renderGlobalSearch(); } });
$('#gSearchResults')?.addEventListener('click', async event => {
  const navBtn = event.target.closest('[data-gs-car-dir]');
  if (navBtn) {
    const root = navBtn.closest('[data-gs-carousel]'), entry = gSearchCarousels.find(item => item.root === root);
    if (entry) { if (navBtn.dataset.gsCarDir === 'prev') entry.embla.scrollPrev(); else entry.embla.scrollNext(); }
    return;
  }
  const carousel = event.target.closest('[data-gs-carousel]');
  if (carousel) {
    const entry = gSearchCarousels.find(item => item.root === carousel);
    if (entry?.embla?.clickAllowed?.() === false) return;
  }
  const countryBtn = event.target.closest('[data-gs-country]');
  if (countryBtn) {
    const code = countryBtn.dataset.gsCountry;
    destroyGlobalSearchCarousels(); closeModals(); ensureRadioView();
    openRadioCountry(code);
    return;
  }
  const genreBtn = event.target.closest('[data-gs-genre]');
  if (genreBtn) {
    const key = genreBtn.dataset.gsGenre;
    destroyGlobalSearchCarousels(); closeModals(); ensureRadioView();
    LIST_SCREEN.close(); COUNTRY_SCREEN.close();
    GENRE_SCREEN.openGenre(key);
    return;
  }
  const radioBtn = event.target.closest('[data-gs-radio]');
  if (radioBtn) {
    const station = S.byId.get(radioBtn.dataset.gsRadio); destroyGlobalSearchCarousels(); closeModals(); ensureRadioView();
    if (station) { try { userPause(); } catch {} play(station); }
    return;
  }
  const podCard = event.target.closest('[data-gs-podcast]');
  if (podCard) { const id = podCard.dataset.gsPodcast; destroyGlobalSearchCarousels(); closeModals(); await PODCASTS.openResult(id); return; }
  const podBtn = event.target.closest('[data-gs-pod]');
  if (podBtn) { const q = podBtn.dataset.gsPod; destroyGlobalSearchCarousels(); closeModals(); await PODCASTS.search(q); }
});

/* ---------- Resultados globales (lista) ---------- */
let gResultToken = 0;
const gResultPodItems = new Map();
function gResultRadioList(raw) {
  const match = gSearchMakeMatcher(raw);
  const out = [];
  for (const st of S.all || []) {
    if (out.length >= 200) break;
    const tags = Array.isArray(st.t) ? st.t.join(' ') : '';
    const text = `${st.n || ''} ${st.p || ''} ${st.c || ''} ${st.cc || ''} ${tags} ${st._q || ''} ${countryDisplayName(st.cc || st.p) || ''}`;
    if (match(text)) out.push(st);
  }
  return out;
}
function paintGlobalResults(raw, radioMatches, pods, loading) {
  const box = $('#gSearchScreenResults'), empty = $('#gSearchScreenEmpty');
  if (!box || !empty) return;
  const groups = [];
  const rowRadio = st => `<button type="button" class="gsItem" data-gsr-radio="${esc(st.id)}"><span class="gsIc" aria-hidden="true">📻</span><span class="gsTxt"><strong>${esc(st.n)}</strong><small>${esc([st.p, st.c].filter(Boolean).join(' · ') || I18N.tr('Emisora de radio'))}</small></span><span class="gsGo" aria-hidden="true">▶</span></button>`;
  const rowPodcast = item => `<button type="button" class="gsItem" data-gsr-podcast="${esc(item.id)}"><span class="gsIc" aria-hidden="true">🎙️</span><span class="gsTxt"><strong>${esc(item.title)}</strong><small>${esc([item.author, (item.cats || [])[0]].filter(Boolean).join(' · ') || 'Podcast')}</small></span><span class="gsGo" aria-hidden="true">▶</span></button>`;
  if (radioMatches.length) groups.push(`<section class="gSearchResultGroup"><h4><span class="carouselTitleIcon" aria-hidden="true">${iconSvg('radio', { size: 16 })}</span><span>${esc(I18N.tr('Radio'))}</span><span class="gsCount">${fmtN(radioMatches.length)}</span></h4><div class="gSearchResultRows">${radioMatches.map(rowRadio).join('')}</div></section>`);
  if (loading) groups.push(`<section class="gSearchResultGroup"><h4><span class="carouselTitleIcon" aria-hidden="true">${iconSvg('mic-vocal', { size: 16 })}</span><span>${esc(I18N.tr('Podcasts'))}</span></h4><p class="optionHint">${esc(I18N.tr('Buscando podcasts…'))}</p></section>`);
  else if (pods?.length) groups.push(`<section class="gSearchResultGroup"><h4><span class="carouselTitleIcon" aria-hidden="true">${iconSvg('mic-vocal', { size: 16 })}</span><span>${esc(I18N.tr('Podcasts'))}</span><span class="gsCount">${fmtN(pods.length)}</span></h4><div class="gSearchResultRows">${pods.map(rowPodcast).join('')}</div></section>`);
  box.innerHTML = groups.join('');
  empty.classList.toggle('hidden', !!groups.length);
}
async function openGlobalResults(value) {
  const raw = String(value ?? '').trim();
  const key = gSearchFold(raw);
  if (key.length < 2) { toast(I18N.tr('Escribe al menos 2 letras.'), 2500); return; }
  const token = ++gResultToken;
  closeModals();
  const screen = $('#globalSearchScreen');
  if (!screen) return;
  screen.classList.remove('hidden');
  screen.scrollTop = 0;
  const title = $('#gSearchScreenTitle'), subtitle = $('#gSearchScreenSubtitle');
  if (title) title.textContent = I18N.tr(`Resultados para «${raw}»`);
  if (subtitle) subtitle.textContent = I18N.tr('Radio y Podcasts');
  const radioMatches = gResultRadioList(raw);
  paintGlobalResults(raw, radioMatches, null, true);
  let pods = [];
  try { pods = await PODCASTS.quickSearch(raw, 40) || []; } catch {}
  if (token !== gResultToken) return;
  for (const item of pods) gResultPodItems.set(String(item.id), item);
  paintGlobalResults(raw, radioMatches, pods, false);
}
function closeGlobalResults() {
  gResultToken++;
  $('#globalSearchScreen')?.classList.add('hidden');
}
$('#gSearchScreenBack')?.addEventListener('click', closeGlobalResults);
$('#globalSearchScreen')?.addEventListener('click', async event => {
  const radioBtn = event.target.closest('[data-gsr-radio]');
  if (radioBtn) {
    const station = S.byId.get(radioBtn.dataset.gsrRadio);
    closeGlobalResults(); ensureRadioView();
    if (station) { try { userPause(); } catch {} play(station); }
    return;
  }
  const podBtn = event.target.closest('[data-gsr-podcast]');
  if (podBtn) {
    const id = podBtn.dataset.gsrPodcast;
    closeGlobalResults();
    await PODCASTS.openResult(id);
  }
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !$('#globalSearchScreen')?.classList.contains('hidden')) closeGlobalResults();
});

/* ---------- Arranque ---------- */
async function loadData() {
  rebuild();
  await Promise.all([loadUsers(), detectData()]);
  try { sessionStorage.removeItem('microapp'); sessionStorage.removeItem('dsOpen'); } catch {}
  return startOnlineRadio();
}
I18N.hooks.push(() => {
  if (typeof RMAP.refresh === 'function') RMAP.refresh();
  try { if (S.all && S.all.length) { setSubtitle(); applyFilters(true); } renderNp(); if ($('#dsMenu').classList.contains('on')) renderMenu(); updatePlayerUI(); } catch (e) { console.error(e); }
  localizeIconElements(document.body);
});
setIconTranslator(I18N.tr);
/* ---------- Selector de idioma accesible desde cualquier pantalla ---------- */
(() => {
  const pop = document.getElementById('langPop'); if (!pop) return; pop.setAttribute('data-notr', '');
  pop.innerHTML = Object.entries(I18N.LANGS).map(([k, v]) => `<button type="button" role="option" data-l="${k}"><img class="langFlag" src="${languageFlag(k)}" alt="" width="22" height="16"><span class="langName">${v[0]}</span></button>`).join('');
  let anchor = null;
  const close = () => { pop.classList.remove('on'); anchor = null; };
  const open = btn => {
    anchor = btn;
    pop.querySelectorAll('button').forEach(b => b.setAttribute('aria-selected', b.dataset.l === I18N.lang ? 'true' : 'false'));
    pop.classList.add('on');
    const r = btn.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight, vw = innerWidth, vh = innerHeight;
    const left = Math.max(8, Math.min(r.right - w, vw - w - 8));
    let top = r.bottom + 6; if (top + h > vh - 8) top = Math.max(8, r.top - h - 6);
    pop.style.left = left + 'px'; pop.style.top = top + 'px';
    const cur = pop.querySelector('[aria-selected="true"]'); if (cur) cur.focus({ preventScroll: true });
  };
  document.addEventListener('click', e => {
    const opt = e.target.closest('#langPop button[data-l]');
    if (opt) { e.stopPropagation(); const l = opt.dataset.l, a = anchor; close(); I18N.set(l); if (a && a.focus) a.focus({ preventScroll: true }); return; }
    const b = e.target.closest('.langBtn');
    if (b) { e.stopPropagation(); e.preventDefault(); if (anchor === b) close(); else open(b); return; }
    if (pop.classList.contains('on') && !e.target.closest('#langPop')) close();
  }, true);
  document.addEventListener('keydown', e => {
    if (!pop.classList.contains('on')) return;
    if (e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); const a = anchor; close(); if (a) a.focus({ preventScroll: true }); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const bs = [...pop.querySelectorAll('button')], i = bs.indexOf(document.activeElement); bs[(i + (e.key === 'ArrowDown' ? 1 : -1) + bs.length) % bs.length].focus(); }
  }, true);
  addEventListener('resize', close);
  addEventListener('scroll', e => { if (!pop.contains(e.target)) close(); }, true);
})();
/* Impide seleccionar, copiar, cortar y pegar texto dentro de los reproductores. */
(() => {
  const playerSelector = '#player, #podcastPlayer, .podPlayer';
  const editable = target => target instanceof Element && target.closest('input, textarea, [contenteditable="true"]');
  const inPlayer = target => target instanceof Element && !!target.closest(playerSelector);
  document.addEventListener('selectstart', event => {
    if (!editable(event.target) && inPlayer(event.target)) event.preventDefault();
  }, true);
  ['copy', 'cut', 'paste'].forEach(type => document.addEventListener(type, event => {
    if (editable(event.target)) return;
    const selection = window.getSelection?.();
    const anchor = selection?.anchorNode;
    const anchorEl = anchor instanceof Element ? anchor : anchor?.parentElement;
    if (inPlayer(event.target) || (anchorEl && anchorEl.closest?.(playerSelector))) event.preventDefault();
  }, true));
})();
I18N.init();
syncGearVersion();
return (async () => {
  await CACHE_PURGA.p;
  await PERSIST_READY;
  cleanupIncompleteRecordings().catch(() => {});
  await EXPERIENCE.ready();
  installImageCache(document);
  if (CACHE_PURGA.hecho) toast(`🧹 Caché borrada: llevabas ${CACHE_PURGA.dias} días sin usar la app`, 5000);
  await Promise.all([loadLogoCache().catch(() => {}), loadData()]);
  if (!LS.get('privacyAccepted', false)) {
    hideBootSplash();
    await EXPERIENCE.requestConsent();
  }
  finishBootInterface();
  if (document.body.classList.contains('podcast-on')) { updateFavBtn(); try { PODCASTS.resumeLast?.(); } catch {} flushBootPendingOffline(); return; }
  if (!openFromHash()) {
    let podcastResumed = false;
    try { podcastResumed = PODCASTS.resumeLast?.() === true; } catch {}
    if (!podcastResumed) restoreLast();
  } else closeMenu();
  updateFavBtn();
  renderNp();
  syncGearVersion();
  flushBootPendingOffline();
})();

  })();
  return globalThis.__miRadioRuntime;
}
