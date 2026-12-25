import { test, expect } from '@playwright/test';

test.use({ storageState: { cookies: [], origins: [] } });

const copy = {
  es: {
    language: 'Elige tu idioma', privacy: 'Privacidad y uso de datos',
    headings: ['Tu experiencia, bajo tu control', 'Datos que se guardan en este dispositivo', 'Ubicación y Emisoras Locales', 'Conexiones necesarias para reproducir', 'Canciones, búsquedas y contenido externo', 'Grabaciones y programación', 'Cookies, caché y eliminación'],
    intro: 'Mi Radio FM reproduce señales públicas de radio y televisión. No necesitas crear una cuenta ni facilitar tu nombre, correo electrónico o teléfono.',
    cookies: 'La aplicación utiliza localStorage e IndexedDB para recordar tus preferencias y permitir el uso offline. No instala cookies publicitarias ni perfiles de seguimiento. Al borrar los datos de navegación se elimina también la confirmación de este aviso y se repetirá la presentación inicial.',
    end: 'Al aceptar, confirmas que has leído esta política y comprendes estas condiciones de uso.',
    scroll: 'Desplázate hasta el final para poder aceptar.', ready: 'Marca la casilla para confirmar la lectura.',
    confirm: 'He leído la Política de Privacidad y Uso de Datos', rejected: 'NO SE HA ACEPTADO LA POLITICA DE PRIVACIDAD', accept: 'Aceptar y continuar',
    proxy: '🛰️ Proxy CORS local (opcional)', address: 'Dirección del proxy', when: 'Cuándo usarlo',
    modes: ['Solo si falla la conexión directa', 'Listas, metadatos y APIs', 'También para el audio'],
    test: '🧪 Probar', remove: '🧹 Quitar', inactive: 'Sin proxy: todo se pide directamente.', active: '✅ Proxy activo',
    missing: '❌ Escribe primero la dirección local que muestra server.py', saved: '✅ Proxy guardado', ok: '✅ El proxy funciona',
    failed: '❌ No responde o no añade las cabeceras CORS (el proxy respondió 503)',
    help: 'Usa la dirección que muestra server.py: localhost en este equipo o su IP local en móvil/iPad. Admite ?url=, una ruta con {url} o una URL base. Sin proxy, las peticiones se hacen directamente.',
  },
  en: {
    language: 'Choose your language', privacy: 'Privacy and data usage',
    headings: ['Your experience, under your control', 'Data stored on this device', 'Location and Local Stations', 'Connections needed to play', 'Songs, searches and external content', 'Recordings and scheduling', 'Cookies, cache and deletion'],
    intro: "Mi Radio FM plays public radio and TV signals. You don't need to create an account or provide your name, email or phone.",
    cookies: "The app uses localStorage and IndexedDB to remember your preferences and allow offline use. It does not install advertising cookies or tracking profiles. Clearing browsing data also removes this notice's confirmation and the initial presentation will repeat.",
    end: 'By accepting, you confirm you have read this policy and understand these terms of use.',
    scroll: 'Scroll to the end to be able to accept.', ready: 'Tick the box to confirm you have read it.',
    confirm: 'I have read the Privacy and Data Usage Policy', rejected: 'PRIVACY POLICY NOT ACCEPTED', accept: 'Accept and continue',
    proxy: '🛰️ Local CORS proxy (optional)', address: 'Proxy address', when: 'When to use it',
    modes: ['Only if direct connection fails', 'Lists, metadata and APIs', 'Also for audio'],
    test: '🧪 Test', remove: '🧹 Remove', inactive: 'No proxy: everything is requested directly.', active: '✅ Proxy active',
    missing: '❌ Enter the local address shown by server.py first', saved: '✅ Proxy saved', ok: '✅ Proxy works',
    failed: '❌ No response or CORS headers not added (the proxy responded 503)',
    help: 'Use the address shown by server.py: localhost on this computer or its local IP on mobile/iPad. It accepts ?url=, a path with {url} or a base URL. Without a proxy, requests are made directly.',
  },
  fr: {
    language: 'Choisis ta langue', privacy: 'Confidentialité et utilisation des données',
    headings: ['Ton expérience, sous ton contrôle', 'Données enregistrées sur cet appareil', 'Position et Radios locales', 'Connexions nécessaires pour la lecture', 'Titres, recherches et contenu externe', 'Enregistrements et programmation', 'Cookies, cache et suppression'],
    intro: "Mi Radio FM diffuse des signaux publics de radio et de télévision. Tu n'as pas besoin de créer un compte ni de fournir ton nom, email ou téléphone.",
    cookies: "L'application utilise localStorage et IndexedDB pour mémoriser tes préférences et permettre l'utilisation hors ligne. Elle n'installe pas de cookies publicitaires ni de profils de suivi. En effaçant les données de navigation, la confirmation de cet avis est aussi supprimée et la présentation initiale se répétera.",
    end: "En acceptant, tu confirmes avoir lu cette politique et compris ces conditions d'utilisation.",
    scroll: "Fais défiler jusqu'à la fin pour pouvoir accepter.", ready: 'Coche la case pour confirmer la lecture.',
    confirm: "J'ai lu la Politique de confidentialité et d'utilisation des données", rejected: 'POLITIQUE DE CONFIDENTIALITÉ NON ACCEPTÉE', accept: 'Accepter et continuer',
    proxy: '🛰️ Proxy CORS local (optionnel)', address: 'Adresse du proxy', when: "Quand l'utiliser",
    modes: ['Seulement si la connexion directe échoue', 'Listes, métadonnées et APIs', "Aussi pour l'audio"],
    test: '🧪 Tester', remove: '🧹 Retirer', inactive: 'Sans proxy : tout est demandé directement.', active: '✅ Proxy actif',
    missing: "❌ Saisis d'abord l'adresse locale affichée par server.py", saved: '✅ Proxy enregistré', ok: '✅ Le proxy fonctionne',
    failed: '❌ Aucune réponse ou en-têtes CORS non ajoutés (le proxy a répondu 503)',
    help: 'Utilise l\'adresse affichée par server.py : localhost sur cet ordinateur ou son IP locale sur mobile/iPad. Accepte ?url=, un chemin avec {url} ou une URL de base. Sans proxy, les requêtes sont directes.',
  },
  de: {
    language: 'Wähle deine Sprache', privacy: 'Datenschutz und Datennutzung',
    headings: ['Dein Erlebnis, unter deiner Kontrolle', 'Auf diesem Gerät gespeicherte Daten', 'Standort und lokale Sender', 'Für die Wiedergabe notwendige Verbindungen', 'Songs, Suchen und externe Inhalte', 'Aufnahmen und Planung', 'Cookies, Cache und Löschung'],
    intro: 'Mi Radio FM spielt öffentliche Radio- und TV-Signale ab. Du musst kein Konto erstellen und keine Namen, E-Mail oder Telefonnummer angeben.',
    cookies: 'Die App nutzt localStorage und IndexedDB, um deine Einstellungen zu merken und die Offline-Nutzung zu ermöglichen. Sie installiert keine Werbe-Cookies oder Tracking-Profile. Beim Löschen der Browserdaten wird auch die Bestätigung dieses Hinweises entfernt und die Ersteinrichtung wiederholt sich.',
    end: 'Durch Akzeptieren bestätigst du, dass du diese Richtlinie gelesen und diese Nutzungsbedingungen verstanden hast.',
    scroll: 'Scrolle bis zum Ende, um akzeptieren zu können.', ready: 'Aktiviere das Kontrollkästchen, um das Lesen zu bestätigen.',
    confirm: 'Ich habe die Datenschutz- und Datennutzungsrichtlinie gelesen', rejected: 'DATENSCHUTZRICHTLINIE NICHT AKZEPTIERT', accept: 'Akzeptieren und fortfahren',
    proxy: '🛰️ Lokaler CORS-Proxy (optional)', address: 'Proxy-Adresse', when: 'Wann verwenden',
    modes: ['Nur wenn direkte Verbindung fehlschlägt', 'Listen, Metadaten und APIs', 'Auch für Audio'],
    test: '🧪 Testen', remove: '🧹 Entfernen', inactive: 'Ohne Proxy: alles wird direkt abgerufen.', active: '✅ Proxy aktiv',
    missing: '❌ Gib zuerst die lokale Adresse aus server.py ein', saved: '✅ Proxy gespeichert', ok: '✅ Proxy funktioniert',
    failed: '❌ Keine Antwort oder CORS-Header nicht hinzugefügt (der Proxy hat mit 503 geantwortet)',
    help: 'Verwende die von server.py angezeigte Adresse: localhost auf diesem Computer oder seine lokale IP auf Mobilgerät/iPad. Akzeptiert ?url=, einen Pfad mit {url} oder eine Basis-URL. Ohne Proxy erfolgen die Anfragen direkt.',
  },
  it: {
    language: 'Scegli la tua lingua', privacy: 'Privacy e utilizzo dei dati',
    headings: ['La tua esperienza, sotto il tuo controllo', 'Dati salvati su questo dispositivo', 'Posizione ed Emittenti locali', 'Connessioni necessarie per riprodurre', 'Brani, ricerche e contenuti esterni', 'Registrazioni e programmazione', 'Cookie, cache ed eliminazione'],
    intro: 'Mi Radio FM riproduce segnali radio e TV pubblici. Non serve creare un account né fornire nome, email o telefono.',
    cookies: "L'app usa localStorage e IndexedDB per ricordare le tue preferenze e permettere l'uso offline. Non installa cookie pubblicitari né profili di tracciamento. Cancellando i dati di navigazione si elimina anche la conferma di questo avviso e la presentazione iniziale si ripeterà.",
    end: "Accettando, confermi di aver letto questa policy e di comprendere queste condizioni d'uso.",
    scroll: 'Scorri fino in fondo per poter accettare.', ready: 'Seleziona la casella per confermare la lettura.',
    confirm: "Ho letto la Politica sulla privacy e l'utilizzo dei dati", rejected: 'INFORMATIVA SULLA PRIVACY NON ACCETTATA', accept: 'Accetta e continua',
    proxy: '🛰️ Proxy CORS locale (opzionale)', address: 'Indirizzo del proxy', when: 'Quando usarlo',
    modes: ['Solo se la connessione diretta fallisce', 'Liste, metadati e API', "Anche per l'audio"],
    test: '🧪 Prova', remove: '🧹 Rimuovi', inactive: 'Senza proxy: tutto viene richiesto direttamente.', active: '✅ Proxy attivo',
    missing: '❌ Inserisci prima l\'indirizzo locale mostrato da server.py', saved: '✅ Proxy salvato', ok: '✅ Il proxy funziona',
    failed: '❌ Nessuna risposta o header CORS non aggiunti (il proxy ha risposto 503)',
    help: "Usa l'indirizzo mostrato da server.py: localhost su questo computer o il suo IP locale su mobile/iPad. Accetta ?url=, un percorso con {url} o un URL base. Senza proxy, le richieste sono dirette.",
  },
  pt: {
    language: 'Escolhe o teu idioma', privacy: 'Privacidade e uso de dados',
    headings: ['A tua experiência, sob o teu controlo', 'Dados guardados neste dispositivo', 'Localização e Estações Locais', 'Conexões necessárias para reproduzir', 'Músicas, pesquisas e conteúdo externo', 'Gravações e programação', 'Cookies, cache e eliminação'],
    intro: 'O Mi Radio FM reproduz sinais públicos de rádio e TV. Não precisas de criar conta nem fornecer o teu nome, email ou telefone.',
    cookies: 'A app usa localStorage e IndexedDB para recordar as tuas preferências e permitir o uso offline. Não instala cookies de publicidade nem perfis de rastreio. Ao apagar os dados de navegação, remove-se também a confirmação deste aviso e a apresentação inicial repete-se.',
    end: 'Ao aceitar, confirmas que leste esta política e compreendes estas condições de uso.',
    scroll: 'Desloca até ao fim para poderes aceitar.', ready: 'Marca a caixa para confirmar a leitura.',
    confirm: 'Li a Política de Privacidade e Uso de Dados', rejected: 'POLÍTICA DE PRIVACIDADE NÃO ACEITE', accept: 'Aceitar e continuar',
    proxy: '🛰️ Proxy CORS local (opcional)', address: 'Endereço do proxy', when: 'Quando usar',
    modes: ['Só se a ligação direta falhar', 'Listas, metadados e APIs', 'Também para o áudio'],
    test: '🧪 Testar', remove: '🧹 Remover', inactive: 'Sem proxy: tudo é pedido diretamente.', active: '✅ Proxy ativo',
    missing: '❌ Escreve primeiro o endereço local mostrado pelo server.py', saved: '✅ Proxy guardado', ok: '✅ O proxy funciona',
    failed: '❌ Sem resposta ou cabeçalhos CORS não adicionados (o proxy respondeu 503)',
    help: 'Usa o endereço mostrado pelo server.py: localhost neste computador ou o seu IP local em telemóvel/iPad. Admite ?url=, um caminho com {url} ou um URL base. Sem proxy, os pedidos são diretos.',
  },
};

const escapeRegExp = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

for (const [device, viewport] of Object.entries({ Desktop: { width: 1440, height: 900 }, Móvil: { width: 390, height: 844 }, iPad: { width: 820, height: 1180 } })) {
  test.describe(`Privacidad y proxy CORS traducidos · ${device}`, () => {
    test.use({ viewport, hasTouch: device !== 'Desktop' });

    for (const [lang, text] of Object.entries(copy)) {
      test(`${lang}: política completa, consentimiento y estados del proxy`, async ({ page }) => {
        const errors = [];
        let proxyStatus = 204;
        page.on('pageerror', error => errors.push(error.message));
        await page.route('http://localhost:8000/proxy?url=*', route => route.fulfill({
          status: proxyStatus,
          headers: {
            'access-control-allow-origin': '*',
            'x-final-url': 'https://www.gstatic.com/generate_204',
          },
          body: '',
        }));
        const activate = locator => device === 'Desktop' ? locator.click() : locator.tap();

        await page.goto('/');
        await expect(page.locator('html')).toHaveAttribute('lang', 'es');
        await page.locator('#experienceLang').selectOption(lang);
        await expect(page.locator('html')).toHaveAttribute('lang', lang);
        await expect(page.locator('#experienceLanguageTitle')).toHaveText(text.language);
        await activate(page.locator('#experienceLangNext'));
        await activate(page.locator('#tourSkip'));
        await expect(page.locator('#dsMenu')).toHaveClass(/on/);

        await expect(page.locator('#dsProxyTitle')).toHaveText(text.proxy);
        await expect(page.locator('label[for="dsProxy"]')).toHaveText(text.address);
        await expect(page.locator('label[for="dsProxyMode"]')).toHaveText(text.when);
        await expect(page.locator('#dsProxyMode option')).toHaveText(text.modes);
        await expect(page.locator('#dsProxyTest')).toHaveText(text.test);
        await expect(page.locator('#dsProxyClr')).toHaveText(text.remove);
        await expect(page.locator('#dsProxyMsg')).toHaveText(text.inactive);
        await expect(page.locator('#dsProxyBox > p').last()).toHaveText(text.help);

        await activate(page.locator('#dsProxyTest'));
        await expect(page.locator('#dsProxyMsg')).toHaveText(text.missing);
        await page.locator('#dsProxy').fill('http://localhost:8000/proxy?url=');
        await activate(page.locator('#dsProxySave'));
        await expect(page.locator('#dsProxyMsg')).toHaveText(text.active);
        await expect(page.locator('#oProxyMsg')).toHaveText(text.active);
        await expect(page.locator('#oProxy')).toHaveValue('http://localhost:8000/proxy?url=');
        await expect(page.locator('#toast')).toHaveText(text.saved);

        await activate(page.locator('#dsProxyTest'));
        await expect(page.locator('#dsProxyMsg')).toHaveText(new RegExp(`^${escapeRegExp(text.ok)} \\(\\d+ ms\\)$`));
        proxyStatus = 503;
        await activate(page.locator('#dsProxyTest'));
        await expect(page.locator('#dsProxyMsg')).toHaveText(text.failed);
        await expect(page.locator('#oProxyMsg')).toHaveText(text.failed);

        await activate(page.locator('#dsRadio'));
        await expect(page.locator('#mPrivacy')).toHaveClass(/on/);
        await expect(page.locator('#privacyTitle')).toHaveText(text.privacy);
        await expect(page.locator('#privacyText h4')).toHaveText(text.headings);
        await expect(page.locator('#privacyText p').first()).toHaveText(text.intro);
        await expect(page.locator('#privacyText p').nth(6)).toHaveText(text.cookies);
        await expect(page.locator('#privacyText p').last()).toHaveText(text.end);
        await expect(page.locator('#privacyProgress')).toHaveText(text.scroll);
        await expect(page.locator('#privacyConfirmRow')).toHaveText(text.confirm);
        await expect(page.locator('#privacyAccept')).toHaveText(text.accept);
        await expect(page.locator('#privacyAccept')).toBeDisabled();

        await page.locator('#privacyText').evaluate(element => {
          element.scrollTop = element.scrollHeight;
          element.dispatchEvent(new Event('scroll'));
        });
        await expect(page.locator('#privacyProgress')).toHaveText(text.ready);
        await expect(page.locator('#privacyRead')).toBeEnabled();
        await activate(page.locator('#privacyAccept'));
        await expect(page.locator('#privacyError')).toBeVisible();
        await expect(page.locator('#privacyError')).toHaveText(text.rejected);
        await page.locator('#privacyRead').check();
        await activate(page.locator('#privacyAccept'));
        await expect(page.locator('#dsSourcePicker')).toBeVisible();
        expect(errors).toEqual([]);
      });
    }
  });
}
