---
version: 2.5
name: Spotify-style Design System for the Radio + Podcast app
description: "Spotify visual language applied to the components that exist in the app, for Desktop (>=1024px) and Mobile/Tablet (<1024px). Sections 1 to 12 describe how existing elements look and behave. Section 13 defines the explicitly requested changes and new features; section 14 lists resolved and open decisions."
sourceUrl: "https://www.spotify.com"

colors:
  primary: "#1DB954"
  primary-hover: "#1ED760"
  primary-pressed: "#169C46"
  on-primary: "#000000"
  background: "#121212"
  surface: "#000000"
  surface-elevated: "#181818"
  surface-highlight: "#282828"
  border: "#292929"
  border-strong: "#7C7C7C"
  text: "#FFFFFF"
  text-muted: "#B3B3B3"
  text-subtle: "#727272"
  track: "#4D4D4D"
  danger: "#F3727F"
  warning: "#FFA42B"
  info: "#539DF5"
  overlay: "rgba(0, 0, 0, 0.7)"
  scrim-bottom: "linear-gradient(to top, #000000 0%, rgba(0, 0, 0, 0) 100%)"

typography:
  fontFamily: "SpotifyMixUI, CircularSp-Arab, CircularSp-Hebr, CircularSp-Cyrl, CircularSp-Grek, CircularSp-Deva, Helvetica Neue, helvetica, arial, Hiragino Sans, Hiragino Kaku Gothic ProN, Meiryo, MS Gothic, sans-serif"
  display:   { fontSize: 32px, fontWeight: 700, lineHeight: 1.2, letterSpacing: "-0.02em" }
  title:     { fontSize: 24px, fontWeight: 700, lineHeight: 1.25 }
  heading:   { fontSize: 20px, fontWeight: 700, lineHeight: 1.3 }
  body:      { fontSize: 16px, fontWeight: 400, lineHeight: 1.5 }
  body-bold: { fontSize: 16px, fontWeight: 700, lineHeight: 1.5 }
  small:     { fontSize: 14px, fontWeight: 400, lineHeight: 1.45 }
  small-bold: { fontSize: 14px, fontWeight: 700, lineHeight: 1.45 }
  caption:   { fontSize: 12px, fontWeight: 400, lineHeight: 1.4 }
  overline:  { fontSize: 11px, fontWeight: 700, lineHeight: 1.3, letterSpacing: "0.1em", textTransform: uppercase }

spacing:
  base: 4px
  scale: [4, 8, 12, 16, 20, 24, 32, 36, 40, 48]

radius:
  xs: 2px
  sm: 4px
  md: 8px
  lg: 12px
  pill: 9999px
  circle: 50%

shadows:
  card: "rgb(18, 18, 18) 0px 1px 0px 0px, rgb(124, 124, 124) 0px 0px 0px 1px inset"
  cover: "0 8px 24px rgba(0, 0, 0, 0.5)"
  play: "0 8px 8px rgba(0, 0, 0, 0.3)"
  menu: "0 16px 24px rgba(0, 0, 0, 0.3), 0 6px 8px rgba(0, 0, 0, 0.2)"

motion:
  duration-fast: 100ms
  duration-base: 220ms
  duration-slow: 500ms
  easing: "cubic-bezier(0.3, 0, 0, 1)"

breakpoints:
  tablet: 600px
  desktop: 1024px
  wide: 1200px
  touch: "pointer: coarse"

layout:
  sidebar-width: 280px
  bottom-nav-height: 56px
  gutter-mobile: 16px
  gutter-tablet: 24px
  card-min-width-mobile: 140px
  card-min-width-desktop: 180px
  sheet-max-height: 85dvh
  carousel-card-width-mobile: 140px
  carousel-card-width-desktop: 180px
  carousel-max-items: 20
  carousel-gap-mobile: 16px
  carousel-gap-desktop: 24px
  genre-card-columns: 2

fontScale:
  small: 0.875
  medium: 1
  large: 1.125
  extra-large: 1.25
  default: medium
---

## 0. How to read this file

1. This file is the single source of truth for **visuals and UX of elements that already exist in the app**. It never authorizes creating new features, screens, navigation entries, components, copy, icons or data.
2. If a rule here refers to something that does not exist in the code, the rule does not apply. Report it, do not create it.
3. If an element fits none of the rules, leave it unchanged and report it.
4. Behavior (JS, ids, classes, handlers, i18n keys) is owned by the code. This file only controls presentation.
5. Section 10 lists what is **not part of the app**. Section 13 lists what was **explicitly requested** and is now part of the app; it is the only authorization for new features.
6. Platforms: Desktop/Web = width >= 1024px. Mobile/iPad = width < 1024px (plus `pointer: coarse` rules). An iPad in landscape (>= 1024px) receives the Desktop layout (confirmed). Open decisions are in section 14.
7. Screenshots define structure and content; this file defines look and behavior. If they conflict, this file wins for visuals and the conflict is reported.

## 1. Visual Theme & Atmosphere

Refined, nocturnal, immersive. Canvas `#121212`; panels, bottom navigation on `#000000`; cards, modals and menus on `#181818`. Borders (`#292929`) are almost invisible and appear only where an edge is functionally needed.

Dark is the identity, not a toggle: the light/dark button and its code are removed from the gear menu. The previous slate/cyan palette (`#22d3ee`, `#070b14`, `#24334a`, `#f3f6fb`, `#86efac`) and the `prefers-color-scheme: light` branches are retired. `globals.css` is not imported at runtime (`main.jsx` imports `styles/tailwind.css`); tokens live where the app actually loads them.

Principles:
- Content first: covers, logos and posters carry the color; UI chrome stays neutral.
- One accent: green is for the single most important action in view (play) and for active/playing indicators.
- Round means interactive (pills, circles); 8px rounded squares are content.
- Elevation by color, not shadow: `background` -> `surface-elevated` -> `surface-highlight`.

## 2. Color System

| Token | Value | Use |
|---|---|---|
| `primary` | `#1DB954` | Play buttons, primary CTA, playing title, active toggle, checked switch/checkbox |
| `primary-hover` / `primary-pressed` | `#1ED760` / `#169C46` | Hover (+`scale(1.04)`) / pressed (+`scale(0.98)`) |
| `on-primary` | `#000000` | Icon/text on green; focus outline on green |
| `background` | `#121212` | Main canvas, gap between panels |
| `surface` | `#000000` | Sidebar panels, bottom navigation, controls overlay |
| `surface-elevated` | `#181818` | Cards, custom/dataset rows, modals, menus |
| `surface-highlight` | `#282828` | Hover, selected row/card, chips, inputs, search pills, logo tiles |
| `text` / `text-muted` / `text-subtle` | `#FFFFFF` / `#B3B3B3` / `#727272` | Primary / secondary / disabled and placeholders |
| `track` | `#4D4D4D` | Slider track, grabber |
| `danger` | `#F3727F` | Delete, recording, errors (always with icon or text) |
| `warning` / `info` | `#FFA42B` / `#539DF5` | Offline or buffering notices / cast connected state |

Rules: no other accent colors. Never rely on color alone. Official service colors (Spotify green, YouTube) appear only inside their own icons.

## 3. Typography

One family (stack in the frontmatter); 400 for body, 700 for titles and buttons.

| Style | Spec | Where |
|---|---|---|
| Display | 32/700 | Main heading of a **full page or full panel** only (e.g. `.xsSeriesInfo b` on the series detail page) |
| Title | 24/700 | Main title inside modals (`#podInfoTitle`, `#mPodcastInfo .podInfoTop h3`), header app title `h1`, `.nptitle` in the full-screen player |
| Heading | 20/700 | Panel headings (`#podPartTitle`, `.podEpPanelHead h3`, `.privacyText h4`, `.optionGroup h4`), titles of empty states **when the title is its own element** |
| Body | 16/400 | Descriptions, settings text |
| Body bold | 16/700 | Buttons, `.nptitle` in compact context, values in grids (`.podInfoGrid strong`, `.podLangFilterItem strong`, `.podDirCode`) |
| Small | 14/400 | List rows, subtitles (`#subtitle`, `#dsSubtitle`, `.podTitleBox p`, `.psub`), form labels (`label.lbl`), helper text, empty-state text that shares one element with its title (`#empty`), `#podPartMeta`'s neighbors |
| Small bold | 14/700 | `.genreLabel`, `.podGenreLabel`, compact non-`.btn` controls (`.gearThemeOption`, `.umapOption`, `#langPop button`, `.radioMapStationPlay`), floating toasts if one is ever introduced |
| Caption | 12/400 | Metadata: counts, bitrate, duration, dates, `.csong`, `#podPartMeta` |
| Overline | 11/700 uppercase, 0.1em | Group labels in sidebar (`.lbl` that is not a form label), column or section micro-labels, the LIVE badge |

Rules:
- **Font size setting** (13.1): sizes in this table are the Medium (default) values. Small, Large and Extra-large multiply every style by the `fontScale` factors of the frontmatter. Line heights scale with the size; truncation rules stay the same.
- Secondary text is muted `#B3B3B3` unless stated otherwise.
- Titles truncate to one line with ellipsis; subtitles to one or two lines.
- Empty states: when title and explanation are separate elements, title Heading + text Small muted. When they share one element (`#empty`), the whole block is Small muted until the markup phase splits them.
- `.podInfoDesc` has no line clamp or "more" control; none is to be added.
- Decorative glyphs, cover initials, `.xsPoster` and MapLibre vendor controls are not type-scale text.

## 4. Spacing, Radius, Elevation

- 4px base. Common values: 8 (compact), 12 (grid gap on tablet), 16 (cards, phone gutter), 24 (tablet/desktop gutter, desktop carousel gap), 32-48 (section separation).
- Radius: 2px flags and checkboxes, 4px thumbs/logos in rows and text fields, 8px cards/covers/menus, 12px modals and bottom-sheet top corners, 9999px chips/buttons/search pills, 50% play buttons.
- Shadows: `cover` on covers and posters, `play` on card play buttons, `menu` on floating menus only.

## 5. Layout Shells (what exists)

### 5.1 Desktop (>= 1024px)

- **Sidebar** (`#side`, state `.side-on`): two rounded panels on `surface` (`#000`) with an 8px gap showing `background`. Structure (requested): first panel, **Home** and **Explore** (children: **Countries**, **Genres** and **Podcasts**); second panel, below: **Favorites** (radio and podcasts together) and **History** (radios and podcasts), see 13.12. On Desktop/Web the Explore group can be expanded and collapsed by the user (initial state: expanded, proposed). Every other item the sidebar has today moves into the gear menu, into its respective section (13.1); the Management (Gestión) menu no longer exists. Labels are new i18n texts in all supported languages. Width 280px when expanded. It follows the existing `.side-on` state at every width >= 1024px; `#tvNavToggle` works at every width >= 1024px. Any collapsed mode is the one the code already had.
- **Topbar** (`.hdr`): contains what already exists (logo, title, options, filters); the Random Mode button sits to the left of the gear icon (13.3) and the genre and country carousels are removed (13.2). Only restyled; no back/forward, search pill or avatar.
- **Main** (`#main-content`): `background` canvas, 24px gutter.
- **Player**: the full-screen `#player` dialog (`Player.jsx`) is the player on Desktop and Mobile. The side panel `#np` (`body.np-open`) shows at < 1200px as defined in 6.7. There is no bottom player bar.
- Card grid: `repeat(auto-fill, minmax(180px, 1fr))`, gap 24px.
- Section headers: style whatever action already exists (e.g. `.podCarSeeAll`). "See All" exists only on the carousels of 13.4 and 13.6.

### 5.2 Mobile and tablet (< 1024px)

- **Bottom navigation** (`#appBottom` / `.mobileBottom`): 56px, `surface`, safe-area bottom padding, four entries in this order: Search, **Explore** (new, to the right of Search), Radio and Podcasts; the three existing entries keep their handlers. Explore is a single entry, not an expandable group, and opens the Explore screen (13.2). Icon: Lucide (proposed Compass). 24px icons, 11px labels, active = white, inactive = muted, no active pill.
- **Gutters**: `--gutter` 16px phone, 24px tablet, on header, main content, search modal and podcast header/body.
- **Phone (< 600px)**: cards keep the stacked list layout with 44px action buttons. Radio and podcast cards stay as the richer list cards (cover, metadata, actions); they are not converted to 56-64px rows.
- **Tablet (600-1023px)**: auto-fill grids with `--card-min-width-mobile` (140px) and 12px gap. Country grid: 3 columns tablet, 2 below 600px, 1 on narrow phones. Podcast directory grid: 3 columns from 600px.
- **Full-screen overlays** (`#player`, `#podcastPlayer`): slide up with `duration-base` and the standard easing below 1024px; horizontal padding `--gutter`.
- **Touch (`pointer: coarse`)**: every control has at least 44x44px: `.ib`, row/action buttons, `.customDel`, `.pr`, `.gearThemeOption`, `.umapOption`, `#langPop button`, map play buttons, `.gsCarNav`, carousel arrows, player controls (`.pExit`, `.pNow`, `.pico`, `.pAction`, `.pRecordBtn`), podcast controls. Hover-only affordances become always visible.

## 6. Components

### 6.1 Buttons
- **Secondary** (`.btn`): transparent pill, white bold text, 1px `border-strong`, 48px min-height. Hover: white border + `scale(1.04)`. Active: `scale(0.98)`. Disabled: opacity .4, not-allowed.
- **Primary** (`.btn.primary`): green pill, black bold text, 48px, 32px horizontal padding. Hover `primary-hover` + scale; pressed `primary-pressed` + scale; black focus outline.
- **Compact search pills on desktop**: 40px (`#q`, `.podSearchBox`); selects stay 48px.
- **Destructive** (`.ib.del`, `.xsDel`, `.customDel`): transparent, `border-strong`, `danger` text; same hover/active/disabled; confirmations stay in existing modals.
- **Icon button** (`.ib` and equivalents such as header buttons, modal close buttons, `.pAction`, `.podCtrl`): 32px desktop, 44px mobile/touch, transparent circle, muted icon, hover white + scale. Active toggles (`.ib.fav`, `[aria-pressed="true"]`) are green with a 4px green dot below.
- **Play button on cards** (`.ib[data-act="play"]`, `.podEpPlay`, `.radioMapStationPlay`): 48px green circle, black icon, `play` shadow.
- **Play button in players**: `#btnPlay`/`.pplay` are 64px white circles with black icon.
- **`.xsPlay`** stays a green text pill (existing labeled button).
- **`.row`**: 48px, left icon, 14px bold text, hover `surface-highlight`.
- **Tertiary** (`.podCarSeeAll`): muted bold text, white + underline on hover.
- Focus-visible everywhere: 2px white outline, 2px offset; black outline on green.

### 6.2 Cards (`.card`, `.xsCard`, `.dsCard`)
- Container: `surface-elevated`, 8px radius, 16px padding, no border; hover `surface-highlight`.
- Cover/logo: 8px radius, `cover` shadow; transparent logos on `surface-highlight` with 12% padding.
- `.cname` 16/700 truncated, `.csub` 14/400 muted two lines. `.xsCardMeta` muted.
- Play reveal (>= 600px): button bottom-right of the cover, opacity 0 -> 1 and `translateY(8px -> 0)` in `duration-base` on hover or `:focus-within`; always visible while `.card.playing` and on touch. On phone (< 600px) the play button stays in `.cbtns`.
- `.card.playing`: green title; the existing `.eq` inside the cover shows; the play button remains the pause control.
- `.xsPoster`: 2:3, 8px radius.
- No `...` context menu, no poster progress bar (they do not exist in the app).

### 6.3 Lists and rows (`.hrow`, `.playlistRow`, `.customRow`, `.xsEpisode`, `.gsItem`/`.gsCard`, `.countryItem`, `.nprow`)
- Height: 56px min (64px for `.xsEpisode`), 8px radius, 16px horizontal padding, no border, no dividers, no zebra. Hover `surface-highlight`.
- Cover slot 40px, 4px radius (`.hart`, `.gsIc`, `.npth`). `.hs span` is muted.
- Row actions (`.hactions`, `.customDel`, `.xsDel`): revealed on hover/focus-within on desktop hover devices, always visible on mobile/touch.
- Flags (`.fi`, `.langFlag`): 20x15px, 2px radius, never replacing the country name.
- Only the selected/playing classes that exist are styled (`.card.playing`).
- `.dsCard`: no distinct selected state exists; `.dsCard.last` has no special container styling.
- No column header row is added.

### 6.4 Chips, filters and carousels
- **Chips** (`.tab`, `.chip`, `.genreSlide`, `.countryFilterSlide`, `.podGenreSlide`): 32px high pill, 16px horizontal padding, vertically centered, `surface-highlight`, 14px text. Selected (`.on`, `aria-selected="true"`, `aria-pressed="true"`) = white background + black text.
- **`.dsTag`**: neutral chip (`surface-highlight`, white small text, pill). Not green.
- **Carousels**: existing Embla configuration is untouched (`align: 'start'`, `dragFree: true`). Gap is CSS-driven: 16px mobile, 24px desktop (`.genreTrack`, `.podCarTrack`, `.gsCarTrack`). Scrollbars hidden. Phone edge-bleed aligned to the 16px gutter on `.genreCarousel` and `#podHome .podCarView`. Podcasts home uses native scroll; it is not converted to Embla.
- **Arrows** (`.genreNav`, `.podCarNav`, `.gsCarNav`): 32px circles, `surface` at 70%, revealed on desktop on hover/focus-within of the carousel row, 100% on hover, 30% when disabled; 44px on touch.
- Carousels using the template of 13.4 and the 2-per-row region/genre cards of 13.7 are requested features. No colored category palette exists or is defined.

### 6.5 Inputs, search, sliders, switches
- **Text field / select** (`.inp`, `select.inp`, `.gearSelect`, `.languageChoice`): `surface-highlight`, 4px radius, 12px padding, 48px high. Hover 1px `border-strong`; focus-visible 2px white outline offset 2; disabled opacity .6; `[aria-invalid="true"]` and `.privacyError`: 1px `danger` border + `danger` caption. Placeholder `text-subtle`. Native select chevron kept.
- **Search pills** (`#q`, `#countrySearch`, `#xsQ`, `#mobileSearchQ`, `#mobileCountryQ`, `#dsPickSearch`, `#gSearchQ`, `#teQ`, `.podSearchBox`): 48px (40px desktop for `#q`, `.podSearchBox`), pill radius, 16px horizontal padding, focus-visible white outline, no glow. Magnifier and clear button exist only where the markup already has them.
- **Sliders** (`#vol`, `#gearVolume`, `.optionVolume`, `#podFullSeek`, `#podFullVol`): 4px `track`, 12px white thumb shown on hover/focus-visible and always on touch; filled part white, green on hover/drag. Firefox fill uses `::-moz-range-progress`. WebKit fill and the removal of runtime's inline cyan gradient on `#vol` depend on a small JS change (sets one CSS variable, no logic change), scheduled in the markup/JS phase; until then the inline gradient stays hidden.
- **Switches** (`.gearToggle input`, `#oAutoLast`, `#eqOn`, `#fToggles` where they are checkboxes): 40x24px pill, off `text-subtle`, on `primary`, 20px white knob, CSS only.
- **Checkboxes** (`.podCheck`, `.privacyConfirm`, `.recDeleteAll`, `.recDeleteItem`): 18px, 2px radius, `border-strong`, checked green with black check; 48px hit area on `.podCheck`.

### 6.6 Navigation items
- Sidebar items: 40px high, muted -> white on hover, active = white bold text, no pill. Applied to the items of 5.1; the children of Explore use the same style indented 16px.
- Bottom nav: see 5.2.

### 6.7 Now-playing surfaces
- **Full-screen player** (`#player`, `Player.jsx`), same on Desktop and Mobile: cover (`.pcover`, 8px radius, `cover` shadow), title (`.pname`, Title) and subtitle (`.psub`, Small muted). The LIVE badge (`.pill.live`) is overline green with a pulsing 6px dot on Desktop/Web; on Mobile/iPad `#pPill` and `#pNote` are removed (13.9). Transport: `#btnPlay` 64px white circle, `.pico` 48px, `.pAction` 32/44px, volume `#vol`, record controls keep their danger-tinted look. The like button stays inside `#pActions`.
- **Side panel `#np`** (`body.np-open`): side panel at < 1200px; below 1024px a bottom sheet: full width, max 85dvh, 12px top radius, safe-area padding, slide-up in `duration-base`. No grabber or drag-to-dismiss exists.
- `.npcover`/`.npart`: 8px radius, `cover` shadow. `.nptitle`: Body bold in the panel, Title in the full-screen player. `.npst`: Small muted, opacity fade (`duration-base`, `duration-fast` under reduced motion). `.nph`: overline muted.
- **Service/action buttons** (`.npb`, `.npb.sp`, `.npb.yt`, `.npb.letra`): secondary pill, 32px high (44px touch), transparent, `border-strong`, white text, hover white border + scale. Labels remain visible. Official colors only on the service icon inside.
- **Queue/history** (`.nprow`): row spec of 6.3; `.nprow button/a` are icon buttons 32/44px.
- **Lyrics** (`#lyrBody`, `.lyr`): static `<pre>` at 24/700 white. No current-line highlight, autoscroll or cover tint.

### 6.8 Modals, sheets, menus, messages
Applies to the existing modal and message elements (e.g. `#mPrivacy`, `#mEq`, `#mGear`, `#mPodcastInfo`, `#mPodEpisodes`, `#dsPicker`, `#langPop`, `.msg`, `.mobileModalClose`). Verify each exists before editing.
- **Modal**: `surface-elevated`, 12px radius, max-width 480-560px, 24px padding, overlay `rgba(0,0,0,0.7)`, Title + close icon button top-right, actions right-aligned (secondary then primary). Enter: fade + `translateY(16px -> 0)`, `duration-base`.
- **Mobile**: existing mobile modals may present as bottom sheets only when this is possible with CSS alone: `surface-elevated`, 12px top radius, max 85dvh, safe-area padding.
- **Popover / menu**: `surface-highlight`, 4px radius, `menu` shadow, items 40px, 14px text.
- **Messages** (`.msg`): follow the neutral message style (white background, black 14px bold, 8px radius) only if the element behaves as a toast; inline text uses Small muted.
- **Empty and loading states**: see typography rules; no skeletons or icons are added.

### 6.9 Maps (`.radioMapStation`, `.radioMapListEmpty`, `.radioMapLocate`)
- The radio map must render on every platform (13.10). Existing map configuration (library, tiles, markers, clusters) is untouched unless the fix requires otherwise and is approved.
- List rows follow 6.3; station play buttons 48px green circles (44px+ touch); empty messages per typography rules.
- Locate and "more" buttons (`.radioMapLocate`, `.mapListMore`) are left as they are until specified.

### 6.10 Podcasts and recordings
- Series page: `.xsSeriesInfo b` Display. Podcast info modal: `#podInfoTitle` Title. Episode panel heads Heading. Grid values Body bold.
- Episodes: `.xsEpisode` per 6.3; `.podEpPlay` green circle 48px.
- Recordings: `.recordingActions button` and `.recDeleteActions .btn` as listed in 6.1 (48px secondary where `.btn`); recording-specific danger tint on `.pRecord`/`.pRecordBtn` is kept.
- Custom stations: `.customRow` per 6.3 with `.customDel`.

### 6.11 Equalizer, sleep timer, cast, settings
- Style these through the generic components above (modal, rows, switches, sliders). `#mGear` options use `.gearToggle` switches, `.gearSelect` fields and `.gearThemeOption` small-bold controls.
- Nothing is added: no preset chips, duration rows or QR tile unless they already exist.

## 7. Iconography & Imagery
- Station logos: `object-fit: contain` on `surface-highlight`, lazy loaded through the existing image cache; fallback behavior as already coded. Posters and covers: `object-fit: cover`, 8px radius.
- Icon set: **Lucide React** (already in the project). One set only, 16/24/32px, default stroke; color follows the control (muted by default, white on hover, green when active, `danger` when destructive). Emojis used as UI icons are replaced by their Lucide equivalent only where a one-to-one meaning exists; the rest stay and are reported. Genre icon mapping: 13.11. Random Mode button: a Lucide icon (proposed: Shuffle).

## 8. Motion
- 100ms fast (hover color, icon swaps), 220ms base (play reveal, chips, sheets, arrows, `.npst` fade), 500ms slow (overlay or page-level transitions). One easing: `cubic-bezier(0.3, 0, 0, 1)`.
- Card hover changes color only; buttons scale 1.04 on hover and 0.98 pressed.
- `prefers-reduced-motion`: remove transforms and animations (static `.eq`), keep opacity fades at 100ms.

## 9. Accessibility
- Contrast: `#FFFFFF` on `#121212` far above AAA; `#B3B3B3` on `#121212` about 8:1; `#727272` only for disabled or non-essential text; `#000000` on `#1DB954` about 8:1.
- Touch targets >= 44x44px on mobile/touch; >= 32px on desktop with 8px spacing.
- Focus: visible 2px white outline with 2px offset on every focusable element; black on green.
- Keep existing `aria-pressed`, `aria-label` and `aria-live` usage; do not add new roles or regions through styling work.
- Never rely on color alone for playing, recording, favorite or error states.

## 10. Not part of this app (do not create)

The following were described in earlier versions and are **still not part of the app**. Add any of them only through an explicit feature request:

bottom player bar and mini-player; any navigation other than the sidebar of 5.1 and the bottom navigation of 5.2 (no Search/Library/Map/"More" entries, no "Your library" header with chips and view toggle); right-hand now-playing panel on desktop; topbar back/forward, search pill and avatar; the colored category tiles with a 12-color palette; card `...` context menu and long-press; poster progress bar; sticky list column header; bottom-sheet grabber and drag-to-dismiss; skeleton loaders; lyrics line sync; like button beside the player title; EQ/queue/lyrics tool row in the full-screen player; podcast description clamp with "more".

Items from earlier versions of section 10 that are **now requested** and defined in section 13: carousels with navigation arrows and "See All", the "See All" list screen, two-per-row cards with icons for regions and genres (without colored palette), a sectioned search on Mobile/iPad, genre icons, the Random Mode button, and the sidebar structure of 5.1 (Home, Explore, Favorites, History).

## 11. Specific screens without a visual spec

Dataset menu and picker (`#dsMenu`, `#dsPicker`, `#dsProxyBox`), onboarding/language/tour (`#experienceGate`), car mode, export/transfer/delete-data modals, schedule modal, mobile search and countries modals, on-air list, podcast directory.

Rule until each is audited: restyle only with the generic components above (modal 6.8, rows 6.3, fields 6.5, buttons 6.1, chips 6.4, cards 6.2). Car mode and onboarding/tour have no spec: leave unchanged and report.

## 12. Implementation notes

- Tokens live as CSS custom properties in the stylesheets the app imports (`src/styles/`: `legacy.css`, `responsive.css`, `experience.css`, `player-map.css`, `podcasts.css`). Names already in use include `--gutter`, `--card-min-width-mobile`, `--space-12`, `--t-base`, `--ease`, `--radius-md`, `--shadow-cover`, `--color-border-strong`, `--color-highlight`.
- JS breakpoints in use stay as they are: `max-width:1023px`, `min-width:1024px`, `min-width:1200px`, `pointer: coarse`; 600px is added for tablet grids in CSS.
- Pending phases: modals/maps/podcasts/settings pass, icons, motion and accessibility, final verification, a markup/JS phase (slider fill variable, splitting title and text in `#empty`, Lucide React icon replacement) and the feature phase of section 13 (font scale variable applied to all text styles, Explore, Random Mode, carousels and See All, Mobile/iPad search, podcasts restructure). Each requires explicit approval and respects the open decisions of section 14.

## 13. Requested features and changes (version 2.5)

Everything in this section was explicitly requested. Screenshots define **structure and content** (what goes where, order, labels). This document defines **how it looks and behaves**. If a screenshot's styling conflicts with this file, this file wins for visuals and the conflict is reported. Screenshots referenced: "GENEROS_DESKTOP.png", "GENEROS_DESKTOP2.png", "Populares Now.png", "CARRUSELES2.png", "CARRUSELES3.png", "LISTADORADIOS.jpeg", "GENEROS_MOVIL.png". Nothing outside this list is authorized.

Data rule for all features: use only data sources, fields and APIs that already exist in the project. If a needed field does not exist (votes, coordinates, icons, history), stop and report it; do not fabricate it.

Text rule: every new text exists in all the languages the app supports, through the existing I18N layer; no new text relies on an English fallback.

### 13.1 Settings (gear menu)
- **Removed**: the light/dark mode button and its code (state, storage, handlers, CSS, i18n keys). The app is dark-only.
- **Added: font size**. One settings row (existing settings-row pattern, 6.5 and 6.11) with four options: Small, Medium, Large, Extra-large. Default Medium. Persisted like the other settings. Scale factors are in the frontmatter (`fontScale`); they multiply every text style of section 3. Controls with fixed heights and the 44px touch targets must not clip or overlap at Extra-large.
- **Moved**: every item of the former left-hand menu that is not Home, Explore (Countries, Genres, Podcasts), Favorites or History (5.1) now lives in its respective section of the gear menu. Behavior does not change. The Management menu and its code are removed.
- **Mobile/iPad** (< 1024px): Favorites (radio and podcasts together) and History (radios and podcasts) live inside the main gear menu (13.12).
- **Podcast history** uses the existing data (recently watched episodes per podcast). Its location is the sidebar History on Desktop/Web and the gear menu on Mobile/iPad (13.12).

### 13.2 Radio Home and Explore
- The "Top 100" title is renamed "Home".
- **Explore on Desktop/Web**: a group of the sidebar (5.1) with three items: **Countries**, **Genres** and **Podcasts**.
- **Explore on Mobile/iPad** (< 1024px): an **Explore** entry in the bottom navigation, to the right of Search (5.2). It opens a screen with **Countries** and **Genres** as two rows (6.3). Podcasts stay in the bottom navigation.
- Existing country and genre data and filtering logic are reused unchanged.
- **Countries**: the screen keeps the current Radio country list (rows 6.3).
- **Genres** are no longer a carousel. Selecting Genres opens the Genres screen and selecting a genre opens its detail (13.11), adapted to each screen size.
- **Genres apply only to Radio. Podcasts use Categories** (existing podcast category data), never Genres.
- **Removed**: the Countries carousel and the Genres carousel on Home; the Local Stations button; the City selection button (city search through the search bar still works); the radio station counter everywhere in the app. The items-count button of the "See All" screen (13.5) is a different, requested control and stays.

### 13.3 Random Mode
- An icon button (6.1, Lucide icon, proposed Shuffle) placed to the left of the gear icon. Active state: green icon with 4px green dot below.
- Behavior: starts only when the user presses its button, never automatically when Home opens. When active, it plays a random station from the stations available in Home data and zaps to another random station every 10 seconds without any interaction. Never the same station twice in a row. A station that fails to load is skipped after the existing error handling.
- Stops when the user presses the button again or selects a station manually.
- Uses the existing playback functions; playback logic is not changed.

### 13.4 Carousel template ("Popular Current Stations")
Structure from "Populares Now.png". Styling:
- Section header row: title (Title 24/700) on the left, **See All** on the right as tertiary text button (6.1: muted bold, white and underline on hover).
- Track: existing Embla configuration (`align: 'start'`, `dragFree: true`), gap 16px mobile and 24px desktop, scrollbar hidden, phone edge-bleed aligned to the 16px gutter.
- Cards: card spec 6.2 at `carousel-card-width-mobile` (140px) and `carousel-card-width-desktop` (180px). Card content follows the screenshot. Play reveal and playing state as in 6.2.
- Arrows: 32px circles, `surface` at 70%, desktop reveal on hover/focus-within of the row, 100% on hover, 30% when disabled, 44px on touch (6.4).
- Maximum `carousel-max-items` (20) items. The only controls of the section are the navigation arrows and See All.
- This carousel shows popular current stations from around the world based on user votes, from the votes field of the existing data (confirmed to exist).

### 13.5 "See All" screen
Structure from "CARRUSELES2.png" and "CARRUSELES3.png" (Desktop/Web) and "LISTADORADIOS.jpeg" (Mobile/iPad). Present on all platforms:
- **Search bar** as shown in LISTADORADIOS.jpeg (search pill 6.5, 48px; 40px on desktop).
- **Items-count button** (secondary pill 6.1): on Mobile/iPad shows only the number; on Desktop/Web it is larger and includes the text "Show Number of Items".
- **Sort** button (secondary pill) using existing sort logic where it exists.
- **View toggle**: two icon buttons (list and card). Active one is green with dot (6.1).
- List view uses rows (6.3). Card view uses the card grid (6.2; `minmax(180px, 1fr)` and 24px gap on desktop, 140px min and 12px gap on tablet, existing stacked layout on phone).

### 13.6 Additional carousels (same template as 13.4)
- **Popular in your country**: same as 13.4 for the user's country. Country comes from the existing country detection; no new geolocation or IP service.
- **Local stations**: See All opens the 13.5 screen with a way to filter by nearby region or by GPS (closest stations). GPS uses browser geolocation only when the user chooses it, with the native permission prompt; coordinates are not stored beyond the session. Station coordinates exist in the collected data (confirmed).
- **Genres**: carousel sized as in "GENEROS_MOVIL.png", each genre with its Lucide React icon (mapping in 13.11). See All opens the Explore > Genres screen (13.11).

### 13.7 Search redesign (Mobile/iPad only, < 1024px)
- Desktop search is unchanged.
- Screen sections: **Radio**, **Podcasts**.
- Inside Radio: **Playlists** (carousel template 13.4), **Regions** and **Genres** as cards, **2 per row**, each with its icon.
- Cards: the category card of 13.11 (icon and name), 2 per row, 12px gap, 44px minimum touch height. No colored palette.
- Search logic and data are reused (`#gSearchQ`, `.gsGroup`, `.gsItem`); playlists come from existing playlist data.

### 13.8 Podcasts
- The "All" button is removed. Podcasts **Home** shows the list of all podcasts (existing data and list).
- The "Back to Radio" button is removed. A checkbox (6.5) toggles showing favorites only (existing favorites data).
- Once consolidated, the section is renamed **Podcasts**. On Desktop/Web it is an item of Explore in the sidebar (13.2); on Mobile/iPad it stays in the bottom navigation. Deep links, state and behavior stay working.
- **Podcast history**: the existing history keeps, per podcast, the recently watched episodes. It appears in the sidebar History on Desktop/Web (13.12); on Mobile/iPad it appears inside History in the gear menu (13.12).
- **Categories**: podcasts are organized by Categories (existing podcast category data and chips, 6.4). Genres apply only to Radio and Categories only to Podcasts.
- **Episode search**: each podcast player/episode panel has a search field (6.5) that filters the loaded episodes by title as the user types, shows the existing empty state when nothing matches, and restores the full list when cleared. No new endpoints.

### 13.9 Mobile/iPad player cleanup (< 1024px)
Removed on Mobile/iPad only: `<span class="pill live" id="pPill"><i></i><span id="pState">LIVE</span></span>` and `<span class="pnote" id="pNote">`. They stay on Desktop/Web. Playback and state updates must not break.

### 13.10 Maps
The radio map must render and be interactive on Desktop/Web, Mobile and iPad. The fix comes first; styling follows 6.9 afterwards.

### 13.11 Explore > Genres (screenshots GENEROS_DESKTOP.png and GENEROS_DESKTOP2.png)
Structure comes from the screenshots; colors and style come from this document. The screenshots' navy, pink and cyan are not used: only the neutrals of section 2 and the single green accent. Genres are no longer a carousel.

**Genres screen** (GENEROS_DESKTOP.png)
- Header band: description text (Body, muted) "Discover radio stations by your favorite music genres" over a band with a vertical gradient from `surface-highlight` to `background`.
- Controls row: the genre search pill (6.5, placeholder "Search genres..."). The category chips of the screenshot (All, Music, News, Sports, Debates) are not part of this screen: genres have no category field and Categories exist only for Podcasts (decision B in section 14).
- Section **Popular genres** (Title 24/700): category cards.
- Section **All genres** (Title 24/700): the full list of category cards.
- **Category card** (also used in 13.7): `surface-elevated`, 8px radius, 16px padding, centered content; icon (Lucide, 24px, white) inside a 64px circle on `surface-highlight`; genre name in Body bold, one line truncated; station count in Caption muted. Hover `surface-highlight`; focus-visible outline; minimum 44px touch height.
- Grid: 4 columns at >= 1200px (as in the screenshot), 3 columns from 600px to 1199px, 2 columns below 600px. Gap 24px on desktop, 12px on tablet and phone.

**Genre detail** (GENEROS_DESKTOP2.png)
- Header band as above: circle icon 96px (`surface-highlight`, 1px `border-strong`, Lucide 32px white) to the left; Display title "{Genre} radio stations" (i18n); a neutral pill with the station count (`surface-highlight`, Small).
- Controls row: station count text (Small, muted), view toggle (list and card icon buttons as in 13.5; active green with dot), a "Show: N" selector and a "Sort by: Most popular" selector (selects of 6.5, 48px). The controls wrap on narrow screens.
- Station list: existing station cards (6.2) in card view and rows (6.3) in list view, with their existing actions. Card grid per 5.1 and 5.2 (desktop `minmax(180px, 1fr)`, tablet 140px minimum, phone stacked list). The overlaid buttons of the screenshot are not reproduced.
- Below 1024px the header stacks (icon 64px) and the controls wrap into two rows; the rest is unchanged.
- **Show: N per page** is added (requested): it sets how many items each page of the genre detail list shows (default 24, as in the screenshot) and the list is paginated. The option values and the pagination control are proposed by the agent from existing components (an existing pager pattern such as `.podPager` if present, 6.1) and approved before implementing. "Sort" uses existing sort logic only; report if absent.

**Icon mapping** (Lucide React, only for what the screenshots show): `Music` for music genres and as the default (as in the screenshot), `MessageCircle` for Talk and Debates, `Newspaper` for News, `Trophy` for Sports. A genre without a clear match uses `Music`.

Counts: the counts in the genre cards and in the genre detail are part of these requested screens (confirmed): they are kept only on these screens. The app-wide station counter stays removed.

### 13.12 Sidebar Favorites and History (Desktop/Web)
- **Favorites**: one view that shows the favorites of both functions together (radio stations, podcasts), from the existing favorites data. The global search works across radio and podcasts.
- **History**: one view for radios and podcasts, from the existing history data. Podcast history is the recently watched episodes per podcast.
- Rows follow 6.3.
- **Mobile/iPad** (< 1024px): Favorites and History live inside the main gear menu (13.1), with the same content (both functions together).

## 14. Decisions

### Resolved
1. iPad in landscape (>= 1024px) receives the Desktop layout.
2. Bottom navigation on Mobile/iPad: Search, **Explore** (new, to the right of Search), Radio, Podcasts.
3. Desktop sidebar structure is the one of 5.1; everything else moves to the gear menu.
4. Font scale: 0.875 / 1 / 1.125 / 1.25 (Small, Medium, Large, Extra-large).
5. The data has a votes field (popular carousels).
6. Icon set: Lucide React (already in the project).
7. Random Mode starts only when the user activates it with its button.
8. Station coordinates exist in the collected data (GPS filter).
9. Podcast history exists: recently watched episodes per podcast.
10. Countries as displayed today; Genres as the screens of 13.11 adapted to each screen size.
11. All new texts exist in all the languages the app supports.
12. Counts of stations are kept only on the genre screens (genre cards and genre detail); the app-wide station counter stays removed.
13. Favorites and History on Mobile/iPad (< 1024px) live inside the main gear menu.
14. Explore on Mobile/iPad is an entry of the bottom navigation, to the right of Search.
15. Explore on Desktop/Web is a group of the sidebar that can be expanded and collapsed; on Mobile/iPad it is a single entry, not a group.
16. Genres apply only to Radio. Categories apply only to Podcasts. Genres have no category field.
17. "Show: N per page" is added to the genre detail list (new logic).
18. The "See All" of the Genres carousel opens Explore > Genres.
19. Station cards in the genre detail are the existing cards with their existing actions.

### Open (must be answered before implementing the affected parts)
A. **"Show: N per page"**: the option values and the pagination control are proposed by the agent from existing components (an existing pager pattern if there is one) and approved before implementing.
B. **Genres screen without category chips**: the chips of the screenshot (All, Music, News, Sports, Debates) are left out because genres have no category field and Categories exist only for Podcasts. Interpretation to confirm.
C. **Initial state of the sidebar Explore group**: proposed expanded.
D. **Explore on Mobile/iPad**: icon proposed (Lucide Compass) and screen structure proposed (Countries and Genres as two rows); to confirm.