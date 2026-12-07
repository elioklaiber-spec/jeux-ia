'use strict';
/* =================================================================
   CRUISE EMPIRE
   Accueil (PLAY) → Pays → Port d'attache → Nom de la compagnie
   → Boutique (chantier de Saint-Nazaire ou de Turku)
   → Construction (1 à 4 minutes selon la longueur)
   → Voyage de livraison du chantier jusqu'au port d'attache
   ================================================================= */

/* ---------------- Réglages ---------------- */
const START_CASH = 1600;               // trésorerie de départ, en millions d'euros
/* CRUISE LINE MANAGER — version mobile (iPhone) du jeu */
const SAVE_KEY   = 'cruiseLineManager.save.v1';
const OLD_SAVES  = [];   // anciennes parties à effacer au démarrage
const TICKET_EUR = 1000;                       // recette par passager et par nuit à bord, versée à chaque fin de croisière
const SHIP_KNOTS = 20;                 // vitesse d'un paquebot (pour calculer les "jours de mer")
const MIN_STOPS  = 2;                  // escales minimum par croisière
const MAX_STOPS  = 15;                 // escales maximum par croisière
const MAX_NIGHTS = 100;                // durée maximum d'une croisière (nuits) : traversées et tours du monde possibles
const EMBARK_MS  = 5000;               // embarquement des passagers avant chaque départ (ms réelles)
const STOP_MS    = 4000;               // durée d'une escale dans le jeu (ms réelles)

/** Temps de construction (en minutes réelles) selon la longueur du navire */
function buildMinutes(len) {
  if (len < 100) return 1;   // moins de 100 m
  if (len < 200) return 2;   // de 100 à 200 m
  if (len < 300) return 3;   // de 200 à 300 m
  return 4;                  // de 300 à 400 m
}
/** Durée réelle du voyage de livraison (en secondes) selon la distance en milles nautiques */
function voyageSeconds(nm) { return Math.round(Math.min(120, Math.max(10, 10 + nm / 40))); }

/* ---------------- Petits outils ---------------- */
const $  = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtN = n => Math.round(n).toLocaleString('fr-FR');
const fmtM = v => Math.abs(v) >= 10000 ? (v / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 2 }) + ' Md€'
  : v.toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' M€';
const revenueM = (pax, nights) => pax * nights * TICKET_EUR / 1e6;   // recette d'une croisière (1 000 € × passagers × nuits), en millions d'euros
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mmss = ms => { const t = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
const starsHTML = n => '★'.repeat(n) + '<span class="off">' + '★'.repeat(5 - n) + '</span>';
const seaDays = nm => Math.max(1, Math.round(nm / (SHIP_KNOTS * 24)));

/* =================================================================
   DONNÉES : pays et ports
   (sea = point en mer par lequel les navires rejoignent le port)
   ================================================================= */
const COUNTRIES = [
  { code: 'FR', name: 'France', prep: 'en France', desc: 'Méditerranée, Atlantique et Manche : trois mers pour démarrer.', ports: [
    { id: 'marseille', name: 'Marseille', lat: 43.310, lng: 5.355, stars: 5, tax: 14, sea: ['MARS_B'], desc: 'Premier port de croisière de France, au cœur de la Méditerranée.' },
    { id: 'nice', name: 'Nice', lat: 43.695, lng: 7.285, stars: 4, tax: 16, sea: ['NICE_B'], desc: 'La Côte d’Azur et Monaco à deux pas.' },
    { id: 'ajaccio', name: 'Ajaccio', lat: 41.920, lng: 8.742, stars: 3, tax: 10, sea: ['AJACCIO_B'], desc: 'La Corse, l’île de beauté.' },
    { id: 'lehavre', name: 'Le Havre', lat: 49.485, lng: 0.110, stars: 3, tax: 11, sea: ['SEINE'], desc: 'L’escale idéale pour visiter Paris et la Normandie.' },
    { id: 'bordeaux', name: 'Bordeaux', lat: 44.846, lng: -0.568, stars: 3, tax: 12, sea: ['GIRONDE_IN'], desc: 'On accoste en plein centre-ville, sur la Garonne.' },
    { id: 'brest', name: 'Brest', lat: 48.380, lng: -4.495, stars: 2, tax: 8, sea: ['IROISE'], desc: 'Le bout de la Bretagne, cap sur l’Atlantique.' },
  ]},
  { code: 'IT', name: 'Italie', prep: 'en Italie', desc: 'Rome, Venise, Naples : les escales les plus célèbres d’Europe.', ports: [
    { id: 'civitavecchia', name: 'Civitavecchia (Rome)', lat: 42.093, lng: 11.790, stars: 5, tax: 15, sea: ['CIVITA_B'], desc: 'Le port de Rome : la Ville éternelle à une heure.' },
    { id: 'genes', name: 'Gênes', lat: 44.405, lng: 8.920, stars: 4, tax: 13, sea: ['GENOA_B'], desc: 'Grand port historique de la Ligurie.' },
    { id: 'venise', name: 'Venise', lat: 45.430, lng: 12.330, stars: 5, tax: 18, sea: ['VENICE_B'], desc: 'Une escale mythique… mais très chère.' },
    { id: 'naples', name: 'Naples', lat: 40.840, lng: 14.260, stars: 4, tax: 12, sea: ['NAPLES_B'], desc: 'Le Vésuve, Pompéi et la côte amalfitaine.' },
    { id: 'palerme', name: 'Palerme', lat: 38.125, lng: 13.370, stars: 3, tax: 9, sea: ['PALERMO_B'], desc: 'La Sicile, entre mer et volcans.' },
    { id: 'laspezia', name: 'La Spezia', lat: 44.100, lng: 9.830, stars: 3, tax: 10, sea: ['SPEZIA_B'], desc: 'La porte des Cinque Terre.' },
  ]},
  { code: 'ES', name: 'Espagne', prep: 'en Espagne', desc: 'Soleil garanti, des Baléares jusqu’aux Canaries.', ports: [
    { id: 'barcelone', name: 'Barcelone', lat: 41.370, lng: 2.180, stars: 5, tax: 15, sea: ['BCN_B'], desc: 'Le plus grand port de croisière d’Europe.' },
    { id: 'palma', name: 'Palma de Majorque', lat: 39.560, lng: 2.630, stars: 4, tax: 12, sea: ['PALMA_B'], desc: 'Les Baléares et leurs criques turquoise.' },
    { id: 'malaga', name: 'Malaga', lat: 36.710, lng: -4.420, stars: 3, tax: 10, sea: ['ALBORAN_W'], desc: 'Le soleil de l’Andalousie, tout près de Gibraltar.' },
    { id: 'valence', name: 'Valence', lat: 39.450, lng: -0.320, stars: 3, tax: 10, sea: ['VALENCIA_B'], desc: 'Plages, paella et Cité des arts.' },
    { id: 'cadix', name: 'Cadix', lat: 36.535, lng: -6.290, stars: 3, tax: 9, sea: ['CADIZ_B'], desc: 'Séville et l’Andalousie atlantique.' },
    { id: 'laspalmas', name: 'Las Palmas', lat: 28.140, lng: -15.420, stars: 4, tax: 9, sea: ['CANARIES_N'], desc: 'Les Canaries : des croisières toute l’année.' },
  ]},
  { code: 'GR', name: 'Grèce', prep: 'en Grèce', desc: 'Des centaines d’îles et des couchers de soleil de carte postale.', ports: [
    { id: 'piree', name: 'Le Pirée (Athènes)', lat: 37.940, lng: 23.635, stars: 5, tax: 12, sea: ['SARONIC'], desc: 'Le port d’Athènes, porte des îles grecques.' },
    { id: 'santorin', name: 'Santorin', lat: 36.420, lng: 25.430, stars: 5, tax: 17, sea: ['SANTORINI_B'], desc: 'Un volcan, une caldeira et des maisons blanches.' },
    { id: 'mykonos', name: 'Mykonos', lat: 37.460, lng: 25.330, stars: 4, tax: 14, sea: ['MYKONOS_B'], desc: 'Moulins à vent et plages animées.' },
    { id: 'corfou', name: 'Corfou', lat: 39.625, lng: 19.920, stars: 4, tax: 10, sea: ['CORFU_S'], desc: 'L’île verte de la mer Ionienne.' },
    { id: 'heraklion', name: 'Héraklion', lat: 35.345, lng: 25.140, stars: 3, tax: 9, sea: ['HERAKLION_B'], desc: 'La Crète et le palais de Knossos.' },
    { id: 'rhodes', name: 'Rhodes', lat: 36.450, lng: 28.230, stars: 4, tax: 11, sea: ['RHODES_B'], desc: 'La cité médiévale des chevaliers.' },
  ]},
  { code: 'HR', name: 'Croatie', prep: 'en Croatie', desc: 'L’Adriatique, ses îles et ses vieilles villes fortifiées.', ports: [
    { id: 'dubrovnik', name: 'Dubrovnik', lat: 42.660, lng: 18.080, stars: 5, tax: 16, sea: ['DUBROVNIK_B'], desc: 'La perle de l’Adriatique.' },
    { id: 'split', name: 'Split', lat: 43.500, lng: 16.440, stars: 4, tax: 11, sea: ['SPLIT_B'], desc: 'Une ville construite dans un palais romain.' },
    { id: 'zadar', name: 'Zadar', lat: 44.120, lng: 15.230, stars: 3, tax: 9, sea: ['ZADAR_B'], desc: 'L’orgue marin et les plus beaux couchers de soleil.' },
    { id: 'rijeka', name: 'Rijeka', lat: 45.330, lng: 14.430, stars: 2, tax: 7, sea: ['KVARNER'], desc: 'Le grand port du nord, pas cher pour débuter.' },
  ]},
  { code: 'PT', name: 'Portugal', prep: 'au Portugal', desc: 'L’Atlantique, Madère et les Açores.', ports: [
    { id: 'lisbonne', name: 'Lisbonne', lat: 38.710, lng: -9.120, stars: 5, tax: 13, sea: ['TAGUS'], desc: 'La ville aux sept collines, sur le Tage.' },
    { id: 'porto', name: 'Porto (Leixões)', lat: 41.185, lng: -8.700, stars: 4, tax: 11, sea: ['PORTO_B'], desc: 'Le pays du porto et des azulejos.' },
    { id: 'funchal', name: 'Funchal (Madère)', lat: 32.645, lng: -16.910, stars: 4, tax: 10, sea: ['MADEIRA'], desc: 'Le jardin flottant de l’Atlantique.' },
    { id: 'pontadelgada', name: 'Ponta Delgada (Açores)', lat: 37.740, lng: -25.660, stars: 3, tax: 8, sea: ['AZORES'], desc: 'Volcans et baleines en plein océan.' },
  ]},
  { code: 'GB', name: 'Royaume-Uni', prep: 'au Royaume-Uni', desc: 'Une grande tradition maritime et des clients fidèles.', ports: [
    { id: 'southampton', name: 'Southampton', lat: 50.900, lng: -1.405, stars: 5, tax: 15, sea: ['SPITHEAD'], desc: 'La capitale britannique des croisières.' },
    { id: 'douvres', name: 'Douvres', lat: 51.120, lng: 1.330, stars: 3, tax: 11, sea: ['DOVER'], desc: 'Les falaises blanches, face à la France.' },
    { id: 'liverpool', name: 'Liverpool', lat: 53.405, lng: -2.995, stars: 3, tax: 10, sea: ['LIVERPOOL_B'], desc: 'La ville des Beatles, ouverte sur la mer d’Irlande.' },
    { id: 'leith', name: 'Édimbourg (Leith)', lat: 55.980, lng: -3.170, stars: 4, tax: 12, sea: ['FORTH'], desc: 'Châteaux et Highlands écossais.' },
  ]},
  { code: 'DE', name: 'Allemagne', prep: 'en Allemagne', desc: 'Entre mer du Nord et mer Baltique.', ports: [
    { id: 'hambourg', name: 'Hambourg', lat: 53.540, lng: 9.970, stars: 5, tax: 13, sea: ['ELBE'], desc: 'Le grand port de l’Elbe.' },
    { id: 'kiel', name: 'Kiel', lat: 54.320, lng: 10.145, stars: 4, tax: 11, sea: ['KIELBAY'], desc: 'Cap sur la Baltique et la Scandinavie.' },
    { id: 'rostock', name: 'Rostock-Warnemünde', lat: 54.180, lng: 12.090, stars: 3, tax: 9, sea: ['KADET'], desc: 'L’escale pour visiter Berlin.' },
    { id: 'bremerhaven', name: 'Bremerhaven', lat: 53.555, lng: 8.570, stars: 3, tax: 9, sea: ['WESER'], desc: 'Un grand port moderne sur la mer du Nord.' },
  ]},
  { code: 'DK', name: 'Danemark', prep: 'au Danemark', desc: 'La porte d’entrée de la mer Baltique.', ports: [
    { id: 'copenhague', name: 'Copenhague', lat: 55.715, lng: 12.610, stars: 5, tax: 14, sea: ['ORESUND_C'], desc: 'La Petite Sirène et les maisons colorées.' },
    { id: 'aarhus', name: 'Aarhus', lat: 56.150, lng: 10.225, stars: 3, tax: 9, sea: ['AARHUS_B'], desc: 'Une ville jeune au cœur du Jutland.' },
    { id: 'skagen', name: 'Skagen', lat: 57.720, lng: 10.595, stars: 2, tax: 7, sea: ['SKAGEN'], desc: 'Là où deux mers se rencontrent.' },
  ]},
  { code: 'NO', name: 'Norvège', prep: 'en Norvège', desc: 'Fjords, glaciers et aurores boréales.', ports: [
    { id: 'bergen', name: 'Bergen', lat: 60.395, lng: 5.320, stars: 5, tax: 14, sea: ['KORSFJ'], desc: 'La porte des fjords.' },
    { id: 'oslo', name: 'Oslo', lat: 59.905, lng: 10.740, stars: 4, tax: 13, sea: ['OSLO_IN'], desc: 'La capitale, au fond de son fjord.' },
    { id: 'stavanger', name: 'Stavanger', lat: 58.975, lng: 5.730, stars: 4, tax: 11, sea: ['STAV'], desc: 'Le célèbre rocher du Preikestolen.' },
    { id: 'alesund', name: 'Ålesund', lat: 62.473, lng: 6.150, stars: 4, tax: 10, sea: ['NO_ALES'], desc: 'Le Geirangerfjord tout proche.' },
    { id: 'tromso', name: 'Tromsø', lat: 69.650, lng: 18.960, stars: 3, tax: 9, sea: ['GROTSUND'], desc: 'Aurores boréales et soleil de minuit.' },
  ]},
  { code: 'SE', name: 'Suède', prep: 'en Suède', desc: 'Archipels, îles et villes royales.', ports: [
    { id: 'stockholm', name: 'Stockholm', lat: 59.320, lng: 18.080, stars: 5, tax: 14, sea: ['STO'], desc: 'La capitale bâtie sur 14 îles.' },
    { id: 'goteborg', name: 'Göteborg', lat: 57.700, lng: 11.940, stars: 3, tax: 10, sea: ['GOTEBORG_B'], desc: 'Le plus grand port de Scandinavie.' },
    { id: 'visby', name: 'Visby', lat: 57.640, lng: 18.290, stars: 3, tax: 9, sea: ['GOT_W'], desc: 'Ville médiévale sur l’île de Gotland.' },
  ]},
  { code: 'FI', name: 'Finlande', prep: 'en Finlande', desc: 'Le pays des mille lacs… et du chantier naval de Turku.', ports: [
    { id: 'helsinki', name: 'Helsinki', lat: 60.160, lng: 24.950, stars: 5, tax: 13, sea: ['HEL'], desc: 'La capitale blanche de la Baltique.' },
    { id: 'turku', name: 'Turku', lat: 60.435, lng: 22.220, stars: 3, tax: 9, sea: ['TURKU_ARCH'], desc: 'Juste à côté du chantier naval : livraison express !' },
    { id: 'mariehamn', name: 'Mariehamn (Åland)', lat: 60.095, lng: 19.935, stars: 3, tax: 7, sea: ['MARIEHAMN_S'], desc: 'Les îles Åland, entre Suède et Finlande.' },
  ]},
  { code: 'US', name: 'États-Unis', prep: 'aux États-Unis', desc: 'Le plus grand marché de croisières au monde.', ports: [
    { id: 'miami', name: 'Miami', lat: 25.778, lng: -80.170, stars: 5, tax: 18, sea: ['MIAMI_B'], desc: 'La capitale mondiale des croisières.' },
    { id: 'canaveral', name: 'Port Canaveral', lat: 28.410, lng: -80.620, stars: 5, tax: 16, sea: ['CANAVERAL_B'], desc: 'Des fusées et des Caraïbes.' },
    { id: 'fortlauderdale', name: 'Fort Lauderdale', lat: 26.090, lng: -80.120, stars: 4, tax: 15, sea: ['FTL_B'], desc: 'La « Venise de l’Amérique ».' },
    { id: 'newyork', name: 'New York', lat: 40.770, lng: -74.000, stars: 4, tax: 17, sea: ['VERRAZZANO'], desc: 'On accoste au pied des gratte-ciel.' },
    { id: 'seattle', name: 'Seattle', lat: 47.610, lng: -122.350, stars: 4, tax: 14, sea: ['ADMIRALTY'], desc: 'Cap sur le Canada et la Californie… mais très loin des chantiers !' },
    { id: 'galveston', name: 'Galveston', lat: 29.310, lng: -94.790, stars: 3, tax: 12, sea: ['GALV_B'], desc: 'Le golfe du Mexique, au Texas.' },
    { id: 'sanfrancisco', name: 'San Francisco', lat: 37.805, lng: -122.400, stars: 5, tax: 16, sea: ['SF_B'], desc: 'Le Golden Gate et Alcatraz.' },
    { id: 'losangeles', name: 'Los Angeles', lat: 33.740, lng: -118.270, stars: 4, tax: 15, sea: ['LA_B'], desc: 'Hollywood et la côte californienne.' },
    { id: 'sandiego', name: 'San Diego', lat: 32.710, lng: -117.170, stars: 3, tax: 12, sea: ['SD_B'], desc: 'Le soleil de Californie toute l’année.' },
  ]},
];

/** Ports d'escale seulement (on ne peut pas y installer son siège) */
const EXTRA_PORTS = [
  { id: 'nassau', name: 'Nassau', land: 'Bahamas', lat: 25.080, lng: -77.350, stars: 5, tax: 16, sea: ['NASSAU_B'], desc: 'Plages de sable blanc des Bahamas.' },
  { id: 'cozumel', name: 'Cozumel', land: 'Mexique', lat: 20.490, lng: -86.990, stars: 5, tax: 12, sea: ['COZUMEL_B'], desc: 'Plongée et ruines mayas.' },
  { id: 'georgetown', name: 'George Town', land: 'Îles Caïmans', lat: 19.290, lng: -81.380, stars: 4, tax: 14, sea: ['CAYMAN_B'], desc: 'Eaux turquoise et raies pastenagues.' },
  { id: 'sanjuan', name: 'San Juan', land: 'Porto Rico', lat: 18.460, lng: -66.110, stars: 4, tax: 13, sea: ['SANJUAN_B'], desc: 'La vieille ville colorée des Caraïbes.' },
  { id: 'bermudes', name: 'Bermudes', land: 'Bermudes', lat: 32.320, lng: -64.830, stars: 4, tax: 15, sea: ['BERMUDA'], desc: 'Des plages de sable rose au milieu de l’Atlantique.' },
  { id: 'victoria', name: 'Victoria', land: 'Canada', lat: 48.420, lng: -123.370, stars: 4, tax: 11, sea: ['PUGET'], desc: 'Les jardins fleuris de l’île de Vancouver.' },
  { id: 'vancouver', name: 'Vancouver', land: 'Canada', lat: 49.290, lng: -123.110, stars: 5, tax: 13, sea: ['GEORGIA'], desc: 'Montagnes et gratte-ciel au bord du Pacifique.' },
  { id: 'halifax', name: 'Halifax', land: 'Canada', lat: 44.640, lng: -63.570, stars: 3, tax: 10, sea: ['HALIFAX_B'], desc: 'Phares et homards de la Nouvelle-Écosse.' },
  { id: 'fortdefrance', name: 'Fort-de-France', land: 'Martinique', lat: 14.600, lng: -61.070, stars: 4, tax: 12, sea: ['MART_B'], desc: 'L’île aux fleurs des Antilles françaises.' },
  { id: 'bridgetown', name: 'Bridgetown', land: 'Barbade', lat: 13.100, lng: -59.630, stars: 4, tax: 12, sea: ['BARB_B'], desc: 'Plages dorées et rhum des Caraïbes.' },
  // Bahamas : îles privées des compagnies et ports
  { id: 'cococay', name: 'CocoCay', land: 'Bahamas', lat: 25.820, lng: -77.940, stars: 5, tax: 12, sea: ['NWPC_E'], desc: 'L’île privée de Royal Caribbean : parc aquatique géant, tyrolienne et plages de rêve.' },
  { id: 'castawaycay', name: 'Castaway Cay', land: 'Bahamas', lat: 26.080, lng: -77.540, stars: 5, tax: 12, sea: ['NWPC_E'], desc: 'Île privée familiale : lagon, toboggans et pique-nique sur la plage.' },
  { id: 'halfmooncay', name: 'Half Moon Cay', land: 'Bahamas', lat: 24.580, lng: -75.950, stars: 5, tax: 11, sea: ['BAH_E'], desc: 'Île privée en forme de croissant de lune, sable blanc et raies.' },
  { id: 'oceancay', name: 'Ocean Cay', land: 'Bahamas', lat: 25.420, lng: -79.210, stars: 4, tax: 10, sea: ['OCEANCAY_B'], desc: 'L’île privée de MSC : réserve marine, plages et couchers de soleil spectaculaires.' },
  { id: 'celebrationkey', name: 'Celebration Key', land: 'Bahamas', lat: 26.500, lng: -78.500, stars: 5, tax: 12, sea: ['GBAHAMA_S'], desc: 'Le nouveau paradis des croisières : lagons géants et plages.' },
  { id: 'freeport', name: 'Freeport', land: 'Bahamas', lat: 26.520, lng: -78.770, stars: 3, tax: 9, sea: ['GBAHAMA_S'], desc: 'Grand Bahama : marchés et plongée avec les dauphins.' },
  { id: 'bimini', name: 'Bimini', land: 'Bahamas', lat: 25.730, lng: -79.300, stars: 3, tax: 9, sea: ['BIMINI_B'], desc: 'La petite île la plus proche de Miami.' },
  // Caraïbes
  { id: 'keywest', name: 'Key West', land: 'États-Unis', cc: 'US', lat: 24.550, lng: -81.800, stars: 4, tax: 14, sea: ['FL_STRAIT'], desc: 'Le bout des Keys de Floride et ses couchers de soleil.' },
  { id: 'grandturk', name: 'Grand Turk', land: 'Îles Turques-et-Caïques', lat: 21.430, lng: -71.140, stars: 4, tax: 11, sea: ['GTURK_B'], desc: 'Eaux cristallines et plongée sur le grand tombant.' },
  { id: 'ambercove', name: 'Amber Cove', land: 'République dominicaine', lat: 19.820, lng: -70.730, stars: 4, tax: 10, sea: ['AMBER_B'], desc: 'Le port des croisières de Puerto Plata, cascades et ambre.' },
  { id: 'labadee', name: 'Labadee', land: 'Haïti', lat: 19.780, lng: -72.250, stars: 5, tax: 10, sea: ['LABADEE_B'], desc: 'La presqu’île privée de Royal Caribbean : tyrolienne au-dessus de la mer et plages.' },
  // L'île privée de TA compagnie (son nom change avec le nom de ta compagnie)
  { id: 'monile', name: 'Mon île privée', land: 'Bahamas', private: true, lat: 24.300, lng: -74.950, stars: 5, tax: 0, sea: ['PRIV_B'], desc: 'L’île privée de ta compagnie : pas de taxe portuaire, plages réservées à tes passagers !' },
  { id: 'ochorios', name: 'Ocho Rios', land: 'Jamaïque', lat: 18.410, lng: -77.100, stars: 4, tax: 10, sea: ['JAM_N'], desc: 'Les chutes de Dunn’s River et le reggae.' },
  { id: 'falmouth', name: 'Falmouth', land: 'Jamaïque', lat: 18.490, lng: -77.650, stars: 4, tax: 10, sea: ['JAM_N'], desc: 'Port géorgien et lagon lumineux la nuit.' },
  { id: 'montegobay', name: 'Montego Bay', land: 'Jamaïque', lat: 18.470, lng: -77.930, stars: 4, tax: 10, sea: ['JAM_N'], desc: 'Plages célèbres et descente de rivière en radeau.' },
  { id: 'costamaya', name: 'Costa Maya', land: 'Mexique', lat: 18.710, lng: -87.710, stars: 4, tax: 10, sea: ['COSTAMAYA_B'], desc: 'Pyramides mayas et lagune aux sept couleurs.' },
  { id: 'harvestcaye', name: 'Harvest Caye', land: 'Belize', lat: 16.490, lng: -88.370, stars: 4, tax: 10, sea: ['BELIZE_B'], desc: 'Île privée près de la grande barrière de corail du Belize.' },
  { id: 'roatan', name: 'Roatán', land: 'Honduras', lat: 16.320, lng: -86.530, stars: 4, tax: 9, sea: ['ROATAN_B'], desc: 'Récifs coralliens et requins-baleines.' },
  { id: 'saintthomas', name: 'Saint-Thomas', land: 'Îles Vierges américaines', lat: 18.335, lng: -64.930, stars: 5, tax: 14, sea: ['STTHOMAS_B'], desc: 'Charlotte Amalie, shopping et plage de Magens Bay.' },
  { id: 'saintmartin', name: 'Saint-Martin', land: 'Saint-Martin', lat: 18.020, lng: -63.050, stars: 5, tax: 13, sea: ['STMAARTEN_B'], desc: 'Île franco-hollandaise : avions au ras de la plage de Maho !' },
  { id: 'antigua', name: 'Saint John’s', land: 'Antigua', lat: 17.120, lng: -61.850, stars: 4, tax: 11, sea: ['ANTIGUA_B'], desc: 'Une plage pour chaque jour de l’année.' },
  { id: 'pointeapitre', name: 'Pointe-à-Pitre', land: 'Guadeloupe', lat: 16.230, lng: -61.530, stars: 4, tax: 11, sea: ['GUADA_S'], desc: 'Le papillon des Antilles françaises et son volcan.' },
  { id: 'roseau', name: 'Roseau', land: 'Dominique', lat: 15.300, lng: -61.390, stars: 3, tax: 9, sea: ['ANTILLES_W'], desc: 'L’île nature : cascades, sources chaudes et baleines.' },
  { id: 'castries', name: 'Castries', land: 'Sainte-Lucie', lat: 14.010, lng: -60.990, stars: 4, tax: 11, sea: ['STLUCIA_B'], desc: 'Les deux pitons et le volcan où l’on entre en voiture.' },
  { id: 'saintgeorges', name: 'Saint-George’s', land: 'Grenade', lat: 12.050, lng: -61.750, stars: 4, tax: 10, sea: ['GRENADA_B'], desc: 'L’île aux épices et son parc de sculptures sous-marines.' },
  { id: 'oranjestad', name: 'Oranjestad', land: 'Aruba', lat: 12.520, lng: -70.040, stars: 5, tax: 13, sea: ['ARUBA_B'], desc: 'Plage d’Eagle Beach et flamants roses.' },
  { id: 'willemstad', name: 'Willemstad', land: 'Curaçao', lat: 12.110, lng: -68.930, stars: 5, tax: 12, sea: ['CURACAO_B'], desc: 'Maisons colorées et pont flottant.' },
  { id: 'kralendijk', name: 'Kralendijk', land: 'Bonaire', lat: 12.150, lng: -68.280, stars: 4, tax: 10, sea: ['BONAIRE_B'], desc: 'Un paradis de la plongée sous-marine.' },
  { id: 'carthagene', name: 'Carthagène', land: 'Colombie', lat: 10.400, lng: -75.530, stars: 4, tax: 9, sea: ['CARTA_B'], desc: 'Remparts espagnols et balcons fleuris.' },
  // Afrique et océan Indien (suite)
  { id: 'casablanca', name: 'Casablanca', land: 'Maroc', lat: 33.610, lng: -7.620, stars: 4, tax: 9, sea: ['CASA_B'], desc: 'La grande mosquée Hassan II au bord de l’océan.' },
  { id: 'agadir', name: 'Agadir', land: 'Maroc', lat: 30.420, lng: -9.620, stars: 4, tax: 8, sea: ['AGADIR_B'], desc: 'Plages dorées et souks colorés.' },
  { id: 'tunis', name: 'Tunis (La Goulette)', land: 'Tunisie', lat: 36.810, lng: 10.310, stars: 4, tax: 8, sea: ['TUNIS_B'], desc: 'Carthage et le village bleu et blanc de Sidi Bou Saïd.' },
  { id: 'mindelo', name: 'Mindelo', land: 'Cap-Vert', lat: 16.890, lng: -24.990, stars: 3, tax: 7, sea: ['MINDELO_B'], desc: 'Musique morna et volcans au milieu de l’Atlantique.' },
  { id: 'abidjan', name: 'Abidjan', land: 'Côte d’Ivoire', lat: 5.300, lng: -4.010, stars: 3, tax: 8, sea: ['ABIDJAN_B'], desc: 'La perle des lagunes.' },
  { id: 'walvisbay', name: 'Walvis Bay', land: 'Namibie', lat: -22.950, lng: 14.500, stars: 4, tax: 8, sea: ['WALVIS_B'], desc: 'Dunes géantes, flamants et otaries.' },
  { id: 'durban', name: 'Durban', land: 'Afrique du Sud', lat: -29.870, lng: 31.050, stars: 4, tax: 9, sea: ['DURBAN_S'], desc: 'Plages de surf et safaris à deux pas.' },
  { id: 'nosybe', name: 'Nosy Be', land: 'Madagascar', lat: -13.400, lng: 48.270, stars: 5, tax: 9, sea: ['NOSYBE_B'], desc: 'Lémuriens, ylang-ylang et eaux turquoise.' },
  { id: 'reunion', name: 'La Réunion (Le Port)', land: 'La Réunion', lat: -20.930, lng: 55.290, stars: 4, tax: 10, sea: ['REUNION_B'], desc: 'Le Piton de la Fournaise, un volcan très actif.' },
  { id: 'zanzibar', name: 'Zanzibar', land: 'Tanzanie', lat: -6.160, lng: 39.190, stars: 5, tax: 9, sea: ['ZANZI_B'], desc: 'L’île aux épices et sa vieille ville de pierre.' },
  { id: 'mombasa', name: 'Mombasa', land: 'Kenya', lat: -4.060, lng: 39.670, stars: 4, tax: 8, sea: ['MOMBASA_B'], desc: 'Porte des safaris du Kenya.' },
  { id: 'charm', name: 'Charm el-Cheikh', land: 'Égypte', lat: 27.860, lng: 34.300, stars: 4, tax: 9, sea: ['RED_N'], desc: 'Les coraux de la mer Rouge.' },
  // Amérique du Nord, côte ouest et Pacifique
  { id: 'ketchikan', name: 'Ketchikan', land: 'Alaska (États-Unis)', cc: 'US', lat: 55.340, lng: -131.650, stars: 4, tax: 12, sea: ['KETCH_B'], desc: 'La capitale mondiale du saumon et des totems.' },
  { id: 'juneau', name: 'Juneau', land: 'Alaska (États-Unis)', cc: 'US', lat: 58.300, lng: -134.420, stars: 5, tax: 13, sea: ['JUNEAU_B'], desc: 'Le glacier Mendenhall et les baleines à bosse.' },
  { id: 'skagway', name: 'Skagway', land: 'Alaska (États-Unis)', cc: 'US', lat: 59.450, lng: -135.320, stars: 4, tax: 12, sea: ['LYNN_N'], desc: 'La ville de la ruée vers l’or du Klondike.' },
  { id: 'sitka', name: 'Sitka', land: 'Alaska (États-Unis)', cc: 'US', lat: 57.050, lng: -135.340, stars: 4, tax: 11, sea: ['SITKA_B'], desc: 'Ours bruns et loutres de mer.' },
  { id: 'seward', name: 'Seward', land: 'Alaska (États-Unis)', cc: 'US', lat: 60.100, lng: -149.440, stars: 4, tax: 12, sea: ['SEWARD_B'], desc: 'Fjords de Kenai et glaciers qui tombent dans la mer.' },
  { id: 'ensenada', name: 'Ensenada', land: 'Mexique', lat: 31.850, lng: -116.630, stars: 3, tax: 8, sea: ['ENS_B'], desc: 'Le geyser marin de La Bufadora.' },
  { id: 'cabo', name: 'Cabo San Lucas', land: 'Mexique', lat: 22.880, lng: -109.910, stars: 5, tax: 11, sea: ['CABO_B'], desc: 'L’arche de pierre au bout de la Basse-Californie.' },
  { id: 'mazatlan', name: 'Mazatlán', land: 'Mexique', lat: 23.200, lng: -106.420, stars: 3, tax: 8, sea: ['MAZ_B'], desc: 'La « perle du Pacifique ».' },
  { id: 'vallarta', name: 'Puerto Vallarta', land: 'Mexique', lat: 20.620, lng: -105.250, stars: 4, tax: 9, sea: ['VALLARTA_B'], desc: 'Baie des Banderas et baleines.' },
  { id: 'acapulco', name: 'Acapulco', land: 'Mexique', lat: 16.850, lng: -99.900, stars: 3, tax: 8, sea: ['ACA_B'], desc: 'Les plongeurs de la falaise de La Quebrada.' },
  { id: 'maui', name: 'Maui (Kahului)', land: 'Hawaï', cc: 'US', lat: 20.900, lng: -156.470, stars: 5, tax: 15, sea: ['MAUI_B'], desc: 'Le volcan Haleakalā et la route de Hana.' },
  { id: 'hilo', name: 'Hilo', land: 'Hawaï', cc: 'US', lat: 19.720, lng: -155.070, stars: 4, tax: 14, sea: ['HILO_B'], desc: 'Le volcan Kīlauea et ses rivières de lave.' },
  // Asie et mer de Chine
  { id: 'phuket', name: 'Phuket', land: 'Thaïlande', lat: 7.880, lng: 98.400, stars: 5, tax: 9, sea: ['PHUKET_B'], desc: 'Plages, temples et îles calcaires.' },
  { id: 'penang', name: 'Penang', land: 'Malaisie', lat: 5.420, lng: 100.350, stars: 4, tax: 8, sea: ['MALACCA_N'], desc: 'Street art et cuisine de rue à George Town.' },
  { id: 'bangkok', name: 'Bangkok (Laem Chabang)', land: 'Thaïlande', lat: 13.080, lng: 100.880, stars: 4, tax: 9, sea: ['GTHAI'], desc: 'Le Grand Palais et les marchés flottants.' },
  { id: 'saigon', name: 'Hô Chi Minh-Ville', land: 'Vietnam', lat: 10.580, lng: 107.030, stars: 4, tax: 8, sea: ['VUNGTAU_B'], desc: 'Scooters, pho et delta du Mékong.' },
  { id: 'halong', name: 'Baie d’Along', land: 'Vietnam', lat: 20.950, lng: 107.070, stars: 5, tax: 9, sea: ['HALONG_B'], desc: 'Des milliers de pitons rocheux dans la mer.' },
  { id: 'sanya', name: 'Sanya (Hainan)', land: 'Chine', lat: 18.240, lng: 109.500, stars: 4, tax: 10, sea: ['SANYA_B'], desc: 'Les plages tropicales de la Chine.' },
  { id: 'manille', name: 'Manille', land: 'Philippines', lat: 14.580, lng: 120.970, stars: 4, tax: 8, sea: ['MANILA_B'], desc: 'Intramuros et couchers de soleil sur la baie.' },
  { id: 'kotakinabalu', name: 'Kota Kinabalu', land: 'Malaisie (Bornéo)', lat: 5.980, lng: 116.070, stars: 4, tax: 8, sea: ['KK_B'], desc: 'Orangs-outans et mont Kinabalu.' },
  { id: 'kaohsiung', name: 'Kaohsiung', land: 'Taïwan', lat: 22.600, lng: 120.280, stars: 3, tax: 9, sea: ['KAOH_B'], desc: 'Marchés de nuit et temples du Lotus.' },
  { id: 'keelung', name: 'Keelung (Taipei)', land: 'Taïwan', lat: 25.150, lng: 121.740, stars: 4, tax: 10, sea: ['KEELUNG_B'], desc: 'La porte de Taipei et de sa tour 101.' },
  { id: 'naha', name: 'Naha (Okinawa)', land: 'Japon', lat: 26.210, lng: 127.670, stars: 4, tax: 11, sea: ['NAHA_B'], desc: 'Plages subtropicales et château de Shuri.' },
  { id: 'busan', name: 'Busan', land: 'Corée du Sud', lat: 35.100, lng: 129.040, stars: 4, tax: 10, sea: ['BUSAN_B'], desc: 'Village coloré de Gamcheon et marché aux poissons.' },
  { id: 'kobe', name: 'Kobe (Osaka)', land: 'Japon', lat: 34.680, lng: 135.200, stars: 5, tax: 13, sea: ['OSAKA_B'], desc: 'Kyoto, Osaka et le bœuf de Kobe.' },
  // Océanie
  { id: 'brisbane', name: 'Brisbane', land: 'Australie', lat: -27.380, lng: 153.170, stars: 4, tax: 12, sea: ['BRIS_B'], desc: 'Koalas et plages de la Gold Coast.' },
  { id: 'cairns', name: 'Cairns', land: 'Australie', lat: -16.920, lng: 145.780, stars: 5, tax: 13, sea: ['CAIRNS_B'], desc: 'La Grande Barrière de corail !' },
  { id: 'darwin', name: 'Darwin', land: 'Australie', lat: -12.450, lng: 130.820, stars: 3, tax: 10, sea: ['DARWIN_B'], desc: 'Crocodiles et parc de Kakadu.' },
  { id: 'perth', name: 'Perth (Fremantle)', land: 'Australie', lat: -32.050, lng: 115.740, stars: 4, tax: 12, sea: ['FREO_B'], desc: 'Les quokkas souriants de l’île Rottnest.' },
  { id: 'hobart', name: 'Hobart', land: 'Tasmanie (Australie)', lat: -42.880, lng: 147.330, stars: 4, tax: 11, sea: ['HOBART_B'], desc: 'Diables de Tasmanie et nature sauvage.' },
  { id: 'wellington', name: 'Wellington', land: 'Nouvelle-Zélande', lat: -41.280, lng: 174.780, stars: 4, tax: 12, sea: ['WELL_B'], desc: 'La capitale venteuse et le musée Te Papa.' },
  { id: 'noumea', name: 'Nouméa', land: 'Nouvelle-Calédonie', lat: -22.280, lng: 166.440, stars: 5, tax: 12, sea: ['NOUMEA_B'], desc: 'Le plus grand lagon du monde.' },
  { id: 'suva', name: 'Suva', land: 'Fidji', lat: -18.140, lng: 178.420, stars: 4, tax: 10, sea: ['SUVA_B'], desc: 'Îles paradisiaques et danses fidjiennes.' },
  { id: 'portvila', name: 'Port-Vila', land: 'Vanuatu', lat: -17.740, lng: 168.310, stars: 4, tax: 9, sea: ['VILA_B'], desc: 'Volcans actifs et cascades bleues.' },
  { id: 'borabora', name: 'Bora Bora', land: 'Polynésie française', lat: -16.500, lng: -151.750, stars: 5, tax: 16, sea: ['BORA_B'], desc: 'Le plus beau lagon du monde et ses bungalows sur pilotis.' },
  // Grand Nord et pôle Nord
  { id: 'kirkenes', name: 'Kirkenes', land: 'Norvège', cc: 'NO', lat: 69.730, lng: 30.050, stars: 3, tax: 9, sea: ['KIRK_B'], desc: 'Crabes royaux et nuit polaire, au bout de la Norvège.' },
  { id: 'mourmansk', name: 'Mourmansk', land: 'Russie', lat: 68.970, lng: 33.070, stars: 3, tax: 8, sea: ['MURM_B'], desc: 'La plus grande ville au nord du cercle polaire.' },
  { id: 'nyalesund', name: 'Ny-Ålesund', land: 'Spitzberg', lat: 78.930, lng: 11.930, stars: 4, tax: 12, sea: ['KONGS_B'], desc: 'Le village le plus au nord du monde, d’où partaient les expéditions polaires.' },
  { id: 'polenord', name: 'Banquise du pôle Nord', land: 'Océan Arctique', lat: 84.500, lng: 15.000, stars: 5, tax: 20, sea: ['POLE_B'], desc: 'Cap au nord jusqu’à la banquise : ours polaires et glace à perte de vue !' },
  { id: 'nuuk', name: 'Nuuk', land: 'Groenland', lat: 64.170, lng: -51.740, stars: 4, tax: 11, sea: ['NUUK_B'], desc: 'La capitale du Groenland et ses maisons colorées.' },
  { id: 'ilulissat', name: 'Ilulissat', land: 'Groenland', lat: 69.220, lng: -51.100, stars: 5, tax: 13, sea: ['ILU_B'], desc: 'Des icebergs géants dans la baie de Disko.' },
  { id: 'scoresbysund', name: 'Ittoqqortoormiit', land: 'Groenland', lat: 70.480, lng: -21.970, stars: 4, tax: 12, sea: ['SCORESBY_B'], desc: 'Au bord du plus grand fjord du monde, chez les bœufs musqués.' },
  // Méditerranée et Moyen-Orient
  { id: 'monaco', name: 'Monaco', land: 'Monaco', lat: 43.735, lng: 7.425, stars: 5, tax: 20, sea: ['NICE_B'], desc: 'Le Rocher, le casino et le Grand Prix.' },
  { id: 'lavalette', name: 'La Valette', land: 'Malte', lat: 35.895, lng: 14.515, stars: 4, tax: 11, sea: ['VALLETTA_B'], desc: 'Une forteresse de pierre dorée au milieu de la mer.' },
  { id: 'kotor', name: 'Kotor', land: 'Monténégro', lat: 42.420, lng: 18.770, stars: 4, tax: 10, sea: ['KOTOR_B'], desc: 'Une ville médiévale au fond d’un fjord.' },
  { id: 'istanbul', name: 'Istanbul', land: 'Turquie', lat: 41.010, lng: 28.980, stars: 5, tax: 12, sea: ['MARMARA'], desc: 'Entre Europe et Asie, la ville aux mille mosquées.' },
  { id: 'alexandrie', name: 'Alexandrie', land: 'Égypte', lat: 31.200, lng: 29.880, stars: 4, tax: 9, sea: ['ALEX_B'], desc: 'La porte des pyramides de Gizeh.' },
  { id: 'dubai', name: 'Dubaï', land: 'Émirats arabes unis', lat: 25.270, lng: 55.290, stars: 5, tax: 15, sea: ['DUBAI_B'], desc: 'La plus haute tour du monde et le désert.' },
  // Asie
  { id: 'bombay', name: 'Bombay', land: 'Inde', lat: 18.940, lng: 72.840, stars: 4, tax: 8, sea: ['MUMBAI_B'], desc: 'La Porte de l’Inde et ses marchés colorés.' },
  { id: 'male', name: 'Malé', land: 'Maldives', lat: 4.170, lng: 73.510, stars: 5, tax: 14, sea: ['MALE_B'], desc: 'Des atolls turquoise au milieu de l’océan Indien.' },
  { id: 'colombo', name: 'Colombo', land: 'Sri Lanka', lat: 6.950, lng: 79.840, stars: 3, tax: 8, sea: ['COLOMBO_B'], desc: 'Thé, éléphants et temples bouddhistes.' },
  { id: 'singapour', name: 'Singapour', land: 'Singapour', lat: 1.260, lng: 103.820, stars: 5, tax: 15, sea: ['SINGAPORE_B'], desc: 'La ville-jardin futuriste de l’Asie.' },
  { id: 'bali', name: 'Bali', land: 'Indonésie', lat: -8.750, lng: 115.220, stars: 5, tax: 10, sea: ['BALI_B'], desc: 'Rizières, temples et surf.' },
  { id: 'hongkong', name: 'Hong Kong', land: 'Chine', lat: 22.290, lng: 114.170, stars: 5, tax: 14, sea: ['HK_S'], desc: 'Gratte-ciel, jonques et néons.' },
  { id: 'shanghai', name: 'Shanghai', land: 'Chine', lat: 31.230, lng: 121.490, stars: 4, tax: 12, sea: ['SHANGHAI_B'], desc: 'Le Bund et ses tours géantes.' },
  { id: 'tokyo', name: 'Tokyo', land: 'Japon', lat: 35.620, lng: 139.780, stars: 5, tax: 16, sea: ['TOKYO_B'], desc: 'Temples, mangas et mont Fuji.' },
  // Océanie et Pacifique
  { id: 'sydney', name: 'Sydney', land: 'Australie', lat: -33.860, lng: 151.210, stars: 5, tax: 15, sea: ['SYDNEY_B'], desc: 'L’Opéra et le Harbour Bridge.' },
  { id: 'melbourne', name: 'Melbourne', land: 'Australie', lat: -37.840, lng: 144.930, stars: 4, tax: 13, sea: ['MELB_B'], desc: 'Cafés, plages et kangourous.' },
  { id: 'auckland', name: 'Auckland', land: 'Nouvelle-Zélande', lat: -36.840, lng: 174.770, stars: 4, tax: 13, sea: ['AUCK_B'], desc: 'Volcans et voiliers au bout du monde.' },
  { id: 'papeete', name: 'Papeete', land: 'Tahiti', lat: -17.530, lng: -149.570, stars: 5, tax: 14, sea: ['TAHITI_B'], desc: 'Lagons et vahinés de Polynésie française.' },
  { id: 'honolulu', name: 'Honolulu', land: 'Hawaï', lat: 21.310, lng: -157.870, stars: 5, tax: 16, sea: ['HONO_B'], desc: 'Volcans, surf et colliers de fleurs.' },
  // Afrique et océan Indien
  { id: 'dakar', name: 'Dakar', land: 'Sénégal', lat: 14.680, lng: -17.430, stars: 3, tax: 8, sea: ['DAKAR_B'], desc: 'L’île de Gorée et le lac Rose.' },
  { id: 'lecap', name: 'Le Cap', land: 'Afrique du Sud', lat: -33.910, lng: 18.430, stars: 5, tax: 11, sea: ['CAPETOWN_B'], desc: 'La montagne de la Table et les manchots du Cap.' },
  { id: 'portlouis', name: 'Port-Louis', land: 'Maurice', lat: -20.160, lng: 57.500, stars: 5, tax: 12, sea: ['MAURITIUS_B'], desc: 'Lagons et plages de l’île Maurice.' },
  { id: 'mahe', name: 'Mahé', land: 'Seychelles', lat: -4.620, lng: 55.450, stars: 5, tax: 14, sea: ['SEY_B'], desc: 'Tortues géantes et plages de granit.' },
  // Amérique du Sud et Antarctique
  { id: 'rio', name: 'Rio de Janeiro', land: 'Brésil', lat: -22.900, lng: -43.170, stars: 5, tax: 12, sea: ['RIO_B'], desc: 'Le Pain de Sucre, Copacabana et le carnaval.' },
  { id: 'buenosaires', name: 'Buenos Aires', land: 'Argentine', lat: -34.600, lng: -58.370, stars: 4, tax: 10, sea: ['BA_B'], desc: 'La capitale du tango.' },
  { id: 'valparaiso', name: 'Valparaíso', land: 'Chili', lat: -33.030, lng: -71.630, stars: 3, tax: 9, sea: ['VALPA_B'], desc: 'Des maisons colorées sur les collines.' },
  { id: 'stanley', name: 'Port Stanley', land: 'Îles Malouines', lat: -51.690, lng: -57.850, stars: 3, tax: 9, sea: ['STANLEY_B'], desc: 'Manchots royaux et vent du Grand Sud.' },
  { id: 'ushuaia', name: 'Ushuaia', land: 'Argentine', lat: -54.810, lng: -68.300, stars: 4, tax: 11, sea: ['USH_B'], desc: 'La ville du bout du monde, porte de l’Antarctique.' },
  { id: 'antarctique', name: 'Péninsule Antarctique', land: 'Antarctique', lat: -64.820, lng: -63.500, stars: 5, tax: 20, sea: ['ANT_B'], desc: 'Manchots, glaciers et icebergs : cap vers le pôle Sud !' },
  // Grand Nord
  { id: 'reykjavik', name: 'Reykjavik', land: 'Islande', lat: 64.150, lng: -21.940, stars: 4, tax: 13, sea: ['REYK_B'], desc: 'Geysers, volcans et aurores boréales.' },
  { id: 'capnord', name: 'Cap Nord', land: 'Norvège', cc: 'NO', lat: 70.980, lng: 25.970, stars: 4, tax: 10, sea: ['NORDKAPP_B'], desc: 'Le point le plus au nord de l’Europe.' },
  { id: 'spitzberg', name: 'Longyearbyen', land: 'Spitzberg', lat: 78.220, lng: 15.630, stars: 5, tax: 15, sea: ['SVALBARD_B'], desc: 'Ours polaires et banquise, à 1 300 km du pôle Nord !' },
];

/** Tous les ports (sièges possibles + escales) */
const ALL_PORTS = [];
COUNTRIES.forEach(c => c.ports.forEach(p => { p.cc = c.code; p.land = c.name; ALL_PORTS.push(p); }));
EXTRA_PORTS.forEach(p => { p.extra = true; ALL_PORTS.push(p); });
const PORT_INDEX = Object.fromEntries(ALL_PORTS.map(p => [p.id, p]));

/* =================================================================
   DONNÉES : les deux chantiers navals et leurs navires
   (prix en millions d'euros)
   ================================================================= */
const YARDS = {
  stn: {
    id: 'stn', name: 'Saint-Nazaire', country: 'FR', lat: 47.285, lng: -2.205, sea: 'LOIRE',
    color: '#d64545', sky: ['#ffcfa8', '#fbefe3'],
    where: 'Estuaire de la Loire, France', tag: 'Le géant de l’Atlantique',
    perks: ['Spécialiste des plus grands paquebots du monde', 'Élégance et confort à la française'],
    ships: [
      { id: 'stn-perle', model: 'Perle', len: 95, pax: 220, price: 140, desc: 'Petit navire d’expédition, parfait pour débuter.' },
      { id: 'stn-riviera', model: 'Riviera', len: 168, pax: 950, price: 330, desc: 'Élégant et agile, idéal pour les petits ports.' },
      { id: 'stn-atlantique', model: 'Atlantique', len: 245, pax: 2500, price: 650, desc: 'Le grand classique des croisières en famille.' },
      { id: 'stn-majestic', model: 'Majestic', len: 296, pax: 4300, price: 910, desc: 'Toboggans, théâtre et parc aquatique.' },
      { id: 'stn-oceanis', model: 'Océanis', len: 362, pax: 6800, price: 1480, desc: 'Une ville flottante, parmi les plus grands navires du monde.' },
    ],
  },
  tku: {
    id: 'tku', name: 'Turku', country: 'FI', lat: 60.430, lng: 22.100, sea: 'TURKU_ARCH',
    color: '#2a6f97', sky: ['#bcd9f2', '#eef5fb'],
    where: 'Côte sud-ouest de la Finlande, mer Baltique', tag: 'L’innovation nordique',
    perks: ['Expert des navires des mers froides', 'Moteurs propres au gaz naturel (GNL)'],
    ships: [
      { id: 'tku-aurora', model: 'Aurora', len: 88, pax: 180, price: 115, desc: 'Navire d’expédition pour le Grand Nord.' },
      { id: 'tku-balticstar', model: 'Baltic Star', len: 182, pax: 1250, price: 340, desc: 'Confortable, taillé pour la Baltique.' },
      { id: 'tku-nordicspirit', model: 'Nordic Spirit', len: 262, pax: 3300, price: 680, desc: 'Grand, moderne et économe en carburant.' },
      { id: 'tku-polaris', model: 'Polaris', len: 318, pax: 5300, price: 990, desc: 'Un géant avec piscines et patinoire.' },
      { id: 'tku-borealis', model: 'Borealis', len: 348, pax: 6900, price: 1420, desc: 'Un géant classique, élégant et confortable.' },
      { id: 'tku-odyssee', model: 'Odyssée des Mers', len: 365, pax: 7600, price: 2000, style: 'mega',
        desc: 'Le plus grand paquebot du monde ! 20 ponts, dôme de verre géant, parc aquatique avec 6 toboggans et un parc arboré.' },
    ],
  },
};

const EMBLEMS = ['⚓', '🚢', '🛳️', '⛴️', '⛵', '🌊', '⭐', '🌟', '✨', '🐬', '🐋', '🐳', '🦈', '🐙', '🦀', '🐠', '🐢', '🦭',
  '🧭', '🌴', '🏝️', '🌺', '🌸', '🌻', '🍀', '👑', '💎', '🔱', '🦅', '🦁', '🐉', '🦄', '🦜', '🦩', '☀️', '🌙',
  '🌈', '❄️', '🔥', '⚡', '❤️', '💙', '🎉', '🎈', '🗺️', '🏰', '🗽', '🏔️', '🌋', '🎡', '🍹', '🥥'];
const COLORS  = ['#e8622c', '#d64545', '#e91e63', '#9b5de5', '#7b4fc9', '#13305a', '#2a6f97', '#00a6d6', '#00b4a6', '#2e9e5b',
  '#7cb342', '#c99a00', '#ffb703', '#8a5a2b', '#5f6a76', '#1d2a3a'];
const NAME_IDEAS = ['Azur Croisières', 'Étoile des Mers', 'Nordic Lines', 'Horizon Cruises', 'Océane Voyages', 'Sirius Maritime',
  'Atlantis Line', 'Poséidon Croisières', 'Blue Wave Cruises', 'Méridien Lines', 'Aurore Croisières', 'Cap Soleil', 'Grand Large', 'Vent du Sud'];
/** Les 9 étapes de la cinématique du chantier (to = fin de l'étape, en part du temps de construction) */
const STAGES = [
  { name: 'Arrivée de la coque', to: 0.10 },
  { name: 'Vidage de la cale de mise à l’eau', to: 0.20 },
  { name: 'Assemblage des ponts', to: 0.45 },
  { name: 'Installation des canots de sauvetage', to: 0.55 },
  { name: 'Installation de la cheminée et des hélices', to: 0.65 },
  { name: 'Installation des toboggans et attractions', to: 0.75 },
  { name: 'Remplissage de la cale', to: 0.85 },
  { name: 'Ouverture de la cale', to: 0.92 },
  { name: 'Le navire recule lentement pour sortir', to: 1.0001 },
];

/* =================================================================
   ROUTES MARITIMES
   Des points en mer reliés entre eux : le navire suit le plus court
   chemin (algorithme de Dijkstra) sans traverser les continents.
   ================================================================= */
const SEA_NODES = {
  // Atlantique (France) et Manche
  LOIRE: [47.15, -2.50], BISCAY_N: [47.00, -3.50], GIRONDE: [45.62, -1.30], GIRONDE_IN: [45.52, -0.98],
  USHANT: [48.50, -5.80], IROISE: [48.30, -4.80], CHAN_W: [49.70, -4.50], CHAN_M: [50.10, -2.00], SEINE: [49.55, -0.10],
  CHAN_E: [50.40, 0.20], SOLENT: [50.70, -0.90], SPITHEAD: [50.77, -1.20], DOVER: [51.00, 1.45], DOVER_N: [51.40, 1.90],
  CELTIC: [50.30, -7.00], STGEORGE: [51.80, -6.00], IRISH_S: [52.60, -5.50], IRISH_N: [53.60, -4.60], LIVERPOOL_B: [53.50, -3.40],
  // Mer du Nord
  NS_S: [52.80, 3.00], NS_WS: [53.50, 1.00], NS_NW: [55.80, -1.00], FORTH_OUT: [56.12, -2.40], FORTH: [56.08, -2.95],
  NS_C: [55.50, 3.50], NS_E: [56.50, 6.00], FRISIAN: [53.75, 5.00], GERBIGHT: [54.20, 7.60], ELBE: [53.90, 8.60], WESER: [53.85, 8.20],
  JUTLAND_W: [56.80, 7.60], SKAG_W: [57.80, 8.00], LINDESNES: [57.70, 7.00],
  // Skagerrak, Kattegat, détroits danois
  SKAGEN: [57.85, 10.75], SKAG_E: [58.50, 10.40], OSLOFJ: [58.98, 10.62], OSLO_IN: [59.65, 10.57],
  KATTEGAT: [56.90, 11.90], GOTEBORG_B: [57.60, 11.60], KATT_SE: [56.30, 12.25],
  ORESUND_N: [56.05, 12.65], ORESUND_C: [55.72, 12.68], DROGDEN: [55.55, 12.72], ORESUND_S: [55.35, 12.62],
  GBELT_N: [55.95, 10.95], GBELT_RN: [55.70, 10.75], GBELT_M: [55.35, 10.95], GBELT_S: [54.85, 10.98], AARHUS_B: [56.02, 10.50],
  KIELBAY: [54.55, 10.35], FEHMARN: [54.56, 11.30], KADET: [54.45, 12.20],
  // Mer Baltique
  ARKONA: [54.90, 13.40], BORN_N: [55.45, 14.60], SOUTH_BALTIC: [55.50, 15.60], GOT_S: [56.60, 18.60], GOT_E: [57.60, 19.90],
  GOT_SW: [56.80, 17.60], GOT_W: [57.50, 17.90], STO_S: [58.60, 18.30], STO: [59.30, 19.40], CENTRAL: [59.00, 20.00],
  ALAND_S: [59.75, 20.30], MARIEHAMN_S: [59.90, 19.85], TURKU_OUT: [59.78, 21.60], TURKU_ARCH: [60.20, 21.75],
  GOF_W: [59.65, 22.80], HEL: [60.00, 24.95],
  // Norvège
  NO_SW: [58.60, 5.20], STAV: [59.05, 5.45], NO_BERGEN: [60.30, 4.70], KORSFJ: [60.15, 5.05], STAD: [62.20, 4.70],
  NO_ALES: [62.55, 5.70], NO_MID: [64.00, 8.00], NO_LOF: [67.50, 11.00], NO_ANDOYA: [69.40, 15.20], NO_TROMSO: [70.15, 18.60],
  GROTSUND: [69.90, 19.30],
  // Péninsule ibérique et Méditerranée occidentale
  FINISTERRE: [43.30, -9.80], PORTO_B: [41.20, -9.20], LISBON_B: [38.60, -9.60], TAGUS: [38.65, -9.30], STVINCENT: [36.90, -9.20],
  CADIZ_B: [36.50, -6.60], GIB_W: [35.90, -5.90], GIB_E: [36.05, -5.10], ALBORAN_W: [36.40, -4.40], ALBORAN: [36.40, -2.00],
  PALOS: [37.50, -0.30], NAO: [38.60, 0.50], VALENCIA_B: [39.40, -0.10], EBRO: [40.60, 1.30], BCN_B: [41.25, 2.30],
  IBIZA_S: [38.50, 1.50], PALMA_B: [39.40, 2.65], MALL_S: [38.90, 3.00], MENORCA_S: [39.60, 4.60], ALGERIA: [37.60, 3.00],
  MED_N: [42.00, 4.50], MARS_B: [43.20, 5.20], HYERES: [42.85, 6.40], NICE_B: [43.60, 7.35], LIG: [43.80, 8.50],
  GENOA_B: [44.30, 8.90], SPEZIA_B: [44.00, 9.80], CORSE_N: [43.20, 9.60], CORSICA_W: [42.50, 8.20], AJACCIO_B: [41.85, 8.55],
  SARD_W: [40.00, 7.60], SARD_SW: [39.00, 7.90], SARD_S: [38.60, 8.60], SARD_SE: [38.90, 9.90],
  // Italie, Adriatique, Grèce
  TYR_N: [42.30, 10.20], CIVITA_B: [42.00, 11.60], TYR_C: [40.50, 12.00], NAPLES_B: [40.65, 14.08], PALERMO_B: [38.30, 13.40],
  SICILY_W: [38.30, 11.80], SICILY_CH: [37.50, 11.60], MALTA_N: [36.50, 14.00], PASSERO: [36.40, 15.40],
  MESSINA_N: [38.35, 15.55], MESSINA_S: [37.90, 15.45], IONIAN: [37.00, 17.00], IONIAN_N: [38.90, 19.60], OTRANTO: [40.00, 19.00],
  CORFU_S: [39.35, 20.10], ADR_S: [41.60, 17.80], DUBROVNIK_B: [42.55, 18.00], ADR_M: [42.90, 15.60], SPLIT_B: [43.42, 16.15],
  ADR_N: [44.30, 13.70], ZADAR_B: [44.30, 14.75], KVARNER: [44.75, 14.00], VENICE_B: [45.30, 12.50],
  MATAPAN: [36.10, 22.50], KYTHIRA_S: [36.00, 23.60], AEGEAN_SW: [36.90, 24.00], SARONIC: [37.60, 23.75], CYCL_W: [37.40, 24.65],
  SYROS_S: [37.33, 24.95], MYKONOS_B: [37.47, 25.20], PAROS_W: [36.95, 24.85], SANTORINI_B: [36.30, 25.20], CRETAN_N: [36.00, 24.80],
  HERAKLION_B: [35.50, 25.15], DODEC: [36.10, 26.50], RHODES_B: [36.35, 27.60],
  // Atlantique, îles et Amériques
  MADEIRA: [32.55, -16.90], CANARIES_N: [28.70, -15.30], AZORES: [37.60, -25.60], ATL_NE: [46.00, -20.00], ATL_N: [44.00, -45.00],
  ATL_C: [34.00, -45.00], NANTUCKET: [40.30, -69.50], NY_APP: [40.35, -73.60], VERRAZZANO: [40.60, -74.04], HATTERAS: [34.80, -74.80],
  BERMUDA: [32.00, -64.00], BAH_N: [27.60, -77.50], CANAVERAL_B: [28.38, -80.40], PALMBEACH: [26.90, -79.70], FTL_B: [26.09, -79.95],
  MIAMI_B: [25.75, -80.05], KEYS_E: [25.00, -80.15], FL_STRAIT: [24.30, -81.50], GULF_E: [25.00, -84.50], GALV_B: [29.10, -94.60],
  YUCATAN: [21.75, -85.90], CARIB_W: [17.00, -83.00], COLON: [9.50, -79.90], CANAL1: [9.27, -79.92], CANAL2: [9.12, -79.70],
  CANAL3: [8.95, -79.57], PANAMA_P: [8.75, -79.52], PAC_PAN: [6.80, -80.00], PAC_CR: [7.50, -86.00], PAC_MEX: [16.00, -100.00],
  PAC_BAJA: [22.00, -111.00], PAC_CA: [33.00, -121.00], PAC_OR: [42.00, -125.50], JUANDEFUCA: [48.45, -124.95], PUGET: [48.25, -123.00],
  ADMIRALTY: [48.08, -122.68],
  // Bahamas, Caraïbes, Californie, Canada (escales)
  NWPC: [26.00, -78.80], NWPC_E: [25.95, -77.60], NASSAU_B: [25.15, -77.35], NEPC: [25.72, -76.85], ATL_BAH: [26.00, -75.50],
  COZUMEL_B: [20.20, -87.02], COZ_E: [20.40, -86.50], CAYMAN_B: [19.25, -81.50], SANJUAN_B: [18.60, -66.10],
  PAC_SF: [37.60, -123.20], SF_B: [37.81, -122.62], LA_B: [33.60, -118.30], SD_B: [32.62, -117.30],
  HARO: [48.60, -123.20], BOUNDARY: [48.78, -123.00], GEORGIA: [49.15, -123.40],
  // Méditerranée orientale, Turquie, Égypte
  CRETE_W: [35.00, 22.80], CRETE_S: [34.50, 25.00], CRETE_E: [35.50, 26.60], EMED: [33.50, 29.00], ALEX_B: [31.45, 29.80],
  SAID_B: [31.45, 32.35], KAFIREAS: [37.95, 24.60], AEGEAN_N: [39.40, 25.40], DARD_S: [40.00, 26.15], DARD_N: [40.42, 26.72],
  MARMARA: [40.85, 27.90], VALLETTA_B: [36.00, 14.60], KOTOR_B: [42.35, 18.50],
  // Canal de Suez, mer Rouge, golfe Persique, océan Indien
  SUEZ_C: [30.60, 32.32], SUEZ_S: [29.90, 32.55], GSUEZ: [28.60, 33.00], RED_N: [27.20, 34.30], RED_C: [20.00, 38.50],
  BAB: [12.60, 43.35], ADEN_G: [12.30, 46.00], GUARDAFUI: [13.20, 52.00], ARAB_S: [12.00, 60.00], OMAN_SE: [21.50, 61.00],
  GULF_OMAN: [24.60, 59.30], HORMUZ: [26.60, 56.60], GULF_IN: [26.20, 54.80], DUBAI_B: [25.40, 55.00],
  MUMBAI_B: [18.90, 72.55], MALE_B: [4.10, 73.30], COLOMBO_B: [6.90, 79.60], SRI_S: [5.40, 80.60],
  SEY_B: [-4.55, 55.30], MAURITIUS_B: [-20.10, 57.20], IND_SW: [-30.00, 45.00], CAPE_S: [-35.50, 20.00], CAPETOWN_B: [-33.95, 18.25],
  // Asie du Sud-Est, Chine, Japon
  ANDAMAN_S: [6.30, 94.50], MALACCA_N: [5.20, 98.80], MALACCA_C: [2.60, 101.00], SINGAPORE_B: [1.15, 103.75], SING_E: [1.25, 104.40],
  SCS_S: [5.00, 106.50], VIETNAM_E: [10.50, 110.50], HK_S: [21.60, 114.30], TW_STRAIT: [24.00, 119.50], ECS_S: [27.50, 123.00],
  SHANGHAI_B: [31.20, 122.80], KYUSHU_S: [30.50, 131.50], TOKYO_B: [34.95, 139.75],
  // Indonésie, Australie, Nouvelle-Zélande, Pacifique
  KARIMATA: [-1.20, 107.20], JAVA_C: [-5.30, 110.50], JAVA_E: [-6.80, 114.80], BALI_N: [-8.20, 115.85], LOMBOK_S: [-9.00, 115.80],
  BALI_B: [-8.95, 115.30], AUS_NW: [-18.00, 113.00], AUS_W: [-28.00, 111.50], AUS_SW: [-36.00, 114.00], BIGHT: [-37.00, 130.00],
  BASS_W: [-39.20, 143.00], BASS_C: [-39.80, 146.00], BASS_E: [-39.30, 148.50], SYD_S: [-37.00, 150.60], SYDNEY_B: [-33.85, 151.35],
  MELB_B: [-38.45, 144.60], TASMAN: [-35.00, 163.00], NZ_N: [-34.20, 174.00], NZ_NE: [-35.40, 175.00], AUCK_B: [-36.60, 175.10],
  HONO_B: [21.15, -157.90], TAHITI_B: [-17.40, -149.75],
  // Atlantique sud, Amérique du Sud, Antarctique
  CAPEVERDE: [15.00, -26.50], DAKAR_B: [14.60, -17.70], ATL_EQ: [0.00, -30.00], ST_HELENA: [-15.00, -5.00], NATAL_E: [-6.00, -33.00],
  BRAZIL_E: [-15.00, -37.50], BRAZIL_SE: [-21.50, -39.50], CABOFRIO_S: [-23.40, -41.90], RIO_B: [-23.10, -43.15], SBRAZIL: [-30.00, -47.00],
  PLATA: [-35.40, -54.60], BA_B: [-34.95, -57.30], PATAG: [-45.00, -60.00], STANLEY_B: [-51.70, -57.40], FALK_SE: [-52.60, -58.00],
  STATEN_E: [-55.00, -63.00], USH_B: [-55.05, -66.60], HORN: [-56.60, -67.30], DRAKE: [-60.50, -65.00], ANT_B: [-65.10, -65.00],
  CHILE_SS: [-55.80, -75.00], CHILE_S: [-50.00, -77.00], CHILE_C: [-38.00, -75.00], VALPA_B: [-33.00, -72.00], PERU_W: [-15.00, -79.00],
  PERU_N: [-5.00, -82.50],
  // Antilles, Canada, Grand Nord
  ANTILLES_W: [15.30, -62.00], ANTILLES_E: [16.50, -60.50], ANTILLES_N: [18.80, -62.50], MART_B: [14.55, -61.40], BARB_B: [13.10, -59.80],
  HALIFAX_B: [44.50, -63.40], BARENTS_W: [74.00, 16.00], SVALBARD_B: [78.10, 13.40], NORDKAPP_B: [71.20, 25.60],
  FAROE_S: [61.60, -5.50], ICE_S: [63.00, -18.00], ICE_SW: [63.60, -23.00], REYK_B: [64.15, -22.30],
  // Bahamas et Caraïbes (îles des compagnies de croisière)
  OCEANCAY_B: [25.42, -79.35], BIMINI_B: [25.73, -79.42], GBAHAMA_S: [26.35, -78.65], BAH_E: [25.00, -75.60],
  CAICOS_N: [22.30, -71.60], GTURK_B: [21.45, -71.30], AMBER_B: [19.95, -70.75], LABADEE_B: [19.95, -72.25], WINDWARD: [19.90, -73.80],
  JAM_N: [18.65, -77.40], COSTAMAYA_B: [18.70, -87.50], BELIZE_B: [16.30, -87.90], ROATAN_B: [16.45, -86.55],
  STTHOMAS_B: [18.25, -64.95], VI_S: [18.10, -64.60], STMAARTEN_B: [17.95, -63.10], ANTIGUA_B: [17.15, -62.00], GUADA_S: [16.00, -61.45],
  STLUCIA_B: [14.00, -61.15], GRENADA_B: [12.00, -61.90], ARUBA_B: [12.40, -70.10], ARUBA_S: [12.30, -69.80], CURACAO_B: [12.05, -68.90],
  BONAIRE_B: [12.15, -68.32], ABC_MID: [12.30, -68.55], CARIB_S: [13.50, -69.00], CARIB_C: [14.50, -75.00], CARTA_B: [10.50, -75.80],
  PR_S: [17.60, -66.50], PRIV_B: [24.60, -74.85],
  // Afrique (suite)
  CASA_B: [33.70, -7.90], MOROCCO_W: [32.50, -10.50], AGADIR_B: [30.40, -9.90], TUNIS_B: [37.05, 10.45], MINDELO_B: [16.95, -25.15],
  GUINEA_W: [8.00, -16.00], GUINEA_G: [2.00, -3.00], ABIDJAN_B: [5.10, -4.00], WALVIS_B: [-23.00, 14.20],
  DURBAN_S: [-30.20, 31.40], AGULHAS_E: [-35.20, 26.00], MOZ_C: [-15.00, 42.50], NOSYBE_B: [-13.20, 48.00], MAD_N: [-11.00, 48.50],
  REUNION_B: [-20.85, 55.10], ZANZI_S: [-7.20, 40.20], ZANZI_B: [-6.60, 39.40], MOMBASA_B: [-4.10, 39.85],
  // Côte ouest de l'Amérique du Nord, Alaska, Hawaï
  ENS_B: [31.80, -116.90], CABO_B: [22.75, -109.90], MAZ_B: [23.10, -106.60], VALLARTA_W: [20.60, -106.00], VALLARTA_B: [20.62, -105.60],
  MANZ_S: [18.50, -104.80], ACA_B: [16.75, -99.90], BC_W: [49.50, -127.50], CAPE_SCOTT_W: [50.90, -129.20], HECATE_S: [52.30, -130.20],
  HECATE_N: [54.00, -131.00], DIXON_E: [54.60, -131.30], KETCH_B: [55.00, -131.45], DIXON_W: [54.45, -133.40], SITKA_B: [57.00, -135.80],
  CROSS_S: [58.10, -136.80], ICY: [58.28, -135.60], LYNN_S: [58.45, -135.00], LYNN_N: [59.15, -135.25], JUNEAU_B: [58.35, -134.75],
  GOA_E: [58.50, -141.00], GOA_W: [59.00, -147.00], SEWARD_B: [59.80, -149.40], HAW_N: [21.60, -156.50], MAUI_B: [21.05, -156.45], HILO_B: [19.80, -154.90],
  // Asie, mer de Chine
  PHUKET_B: [7.75, 98.20], GTHAI_S: [8.50, 103.00], GTHAI: [12.50, 100.75], VUNGTAU_B: [10.25, 107.20], HAINAN_S: [17.60, 109.50],
  SANYA_B: [18.10, 109.45], GTONKIN: [19.00, 107.60], HALONG_B: [20.70, 107.30], SCS_C: [14.50, 116.00], MANILA_B: [14.50, 120.60],
  KK_B: [6.10, 115.80], KAOH_B: [22.50, 120.10], KEELUNG_B: [25.30, 121.80], NAHA_B: [26.20, 127.40], JEJU_S: [32.80, 126.50],
  KSTRAIT: [34.40, 128.70], BUSAN_B: [34.95, 129.10], KII_S: [33.60, 134.75], OSAKA_B: [34.40, 135.10],
  // Océanie
  NSW_C: [-32.50, 153.00], NSW_N: [-30.50, 154.20], BRIS_B: [-26.80, 153.50], CORAL_S: [-22.00, 155.00], CORAL_N: [-16.00, 149.00],
  CAIRNS_B: [-16.75, 146.10], TIMOR_SEA: [-12.50, 124.00], DARWIN_B: [-12.20, 130.60], FREO_B: [-32.10, 115.35], TAS_E: [-41.50, 148.80],
  TAS_SE: [-43.40, 148.10], HOBART_B: [-43.20, 147.50], WELL_B: [-41.40, 174.75], NOUMEA_B: [-22.50, 166.30], SUVA_B: [-18.30, 178.40],
  VILA_B: [-18.00, 168.30], SOC_N: [-16.30, -150.80], BORA_B: [-16.45, -151.85],
  // Arctique
  BARENTS_S: [71.00, 31.00], KIRK_B: [69.90, 30.20], MURM_B: [69.30, 33.50], SVAL_W: [78.40, 9.50], KONGS_B: [79.00, 11.00],
  POLE_B: [84.30, 15.00], CAPE_FAREWELL: [59.00, -44.00], GREEN_SW: [61.00, -49.50], NUUK_B: [64.10, -52.30], DAVIS_E: [66.50, -55.50],
  DISKO: [68.60, -53.50], ILU_B: [69.20, -51.40], ICE_W: [65.50, -25.50], ICE_NW: [66.80, -23.50], ICE_N: [67.50, -18.00], SCORESBY_B: [70.30, -21.50],
};
const SEA_EDGES = `
LOIRE-BISCAY_N LOIRE-GIRONDE GIRONDE-GIRONDE_IN BISCAY_N-USHANT BISCAY_N-FINISTERRE
USHANT-IROISE USHANT-CHAN_W USHANT-CELTIC USHANT-ATL_NE USHANT-FINISTERRE
CHAN_W-CELTIC CHAN_W-CHAN_M CHAN_M-SEINE CHAN_M-SOLENT SEINE-CHAN_E SOLENT-SPITHEAD SOLENT-CHAN_E CHAN_E-DOVER DOVER-DOVER_N DOVER_N-NS_S
CELTIC-STGEORGE CELTIC-ATL_NE STGEORGE-IRISH_S IRISH_S-IRISH_N IRISH_N-LIVERPOOL_B
NS_S-FRISIAN NS_S-NS_C NS_S-NS_WS NS_WS-NS_NW NS_NW-FORTH_OUT FORTH_OUT-FORTH NS_NW-NS_C NS_C-NS_E
FRISIAN-GERBIGHT GERBIGHT-ELBE GERBIGHT-WESER GERBIGHT-JUTLAND_W GERBIGHT-NS_E
NS_E-JUTLAND_W NS_E-LINDESNES NS_E-NO_SW JUTLAND_W-SKAG_W SKAG_W-LINDESNES SKAG_W-SKAGEN LINDESNES-NO_SW
SKAGEN-SKAG_E SKAG_E-OSLOFJ OSLOFJ-OSLO_IN SKAGEN-KATTEGAT SKAGEN-GOTEBORG_B KATTEGAT-GOTEBORG_B
KATTEGAT-GBELT_N KATTEGAT-KATT_SE KATT_SE-ORESUND_N ORESUND_N-ORESUND_C ORESUND_C-DROGDEN DROGDEN-ORESUND_S ORESUND_S-ARKONA
GBELT_N-AARHUS_B GBELT_N-GBELT_RN GBELT_RN-GBELT_M GBELT_M-GBELT_S GBELT_S-FEHMARN FEHMARN-KIELBAY FEHMARN-KADET KADET-ARKONA
ARKONA-BORN_N BORN_N-SOUTH_BALTIC SOUTH_BALTIC-GOT_S SOUTH_BALTIC-GOT_SW GOT_SW-GOT_W GOT_W-STO_S GOT_S-GOT_E GOT_E-CENTRAL
CENTRAL-STO_S CENTRAL-STO STO-STO_S CENTRAL-ALAND_S CENTRAL-MARIEHAMN_S CENTRAL-TURKU_OUT CENTRAL-GOF_W
ALAND_S-MARIEHAMN_S ALAND_S-TURKU_OUT TURKU_OUT-TURKU_ARCH TURKU_OUT-GOF_W GOF_W-HEL
NO_SW-STAV NO_SW-NO_BERGEN NO_BERGEN-KORSFJ NO_BERGEN-STAD STAD-NO_ALES NO_ALES-NO_MID NO_MID-NO_LOF NO_LOF-NO_ANDOYA NO_ANDOYA-NO_TROMSO NO_TROMSO-GROTSUND
FINISTERRE-PORTO_B FINISTERRE-ATL_NE FINISTERRE-AZORES PORTO_B-LISBON_B LISBON_B-TAGUS LISBON_B-STVINCENT
STVINCENT-CADIZ_B STVINCENT-GIB_W STVINCENT-AZORES STVINCENT-MADEIRA STVINCENT-CANARIES_N CADIZ_B-GIB_W GIB_W-GIB_E GIB_W-CANARIES_N
GIB_E-ALBORAN_W ALBORAN_W-ALBORAN ALBORAN-PALOS ALBORAN-ALGERIA PALOS-NAO NAO-VALENCIA_B NAO-IBIZA_S VALENCIA_B-EBRO EBRO-BCN_B BCN_B-MED_N
IBIZA_S-PALMA_B IBIZA_S-MALL_S IBIZA_S-ALGERIA PALMA_B-MALL_S MALL_S-MENORCA_S MENORCA_S-MED_N MENORCA_S-ALGERIA MENORCA_S-SARD_SW
MED_N-MARS_B MED_N-HYERES MARS_B-HYERES HYERES-NICE_B HYERES-CORSICA_W NICE_B-LIG NICE_B-CORSICA_W LIG-GENOA_B LIG-CORSE_N GENOA_B-SPEZIA_B SPEZIA_B-CORSE_N
CORSE_N-TYR_N CORSICA_W-AJACCIO_B CORSICA_W-SARD_W AJACCIO_B-SARD_W SARD_W-SARD_SW SARD_SW-SARD_S SARD_SW-ALGERIA SARD_S-ALGERIA SARD_S-SICILY_W SARD_S-SICILY_CH SARD_S-SARD_SE SARD_SE-TYR_C
TYR_N-CIVITA_B TYR_N-TYR_C TYR_C-CIVITA_B TYR_C-NAPLES_B TYR_C-PALERMO_B TYR_C-MESSINA_N PALERMO_B-SICILY_W SICILY_W-SICILY_CH SICILY_CH-MALTA_N MALTA_N-PASSERO PASSERO-IONIAN PASSERO-MESSINA_S MESSINA_N-MESSINA_S MESSINA_S-IONIAN
IONIAN-IONIAN_N IONIAN-OTRANTO IONIAN-MATAPAN OTRANTO-IONIAN_N IONIAN_N-CORFU_S OTRANTO-ADR_S ADR_S-DUBROVNIK_B ADR_S-ADR_M ADR_M-SPLIT_B ADR_M-ADR_N ADR_N-ZADAR_B ADR_N-VENICE_B ADR_N-KVARNER
MATAPAN-KYTHIRA_S KYTHIRA_S-AEGEAN_SW KYTHIRA_S-CRETAN_N AEGEAN_SW-SARONIC AEGEAN_SW-CYCL_W SARONIC-CYCL_W CYCL_W-SYROS_S SYROS_S-MYKONOS_B SYROS_S-PAROS_W MYKONOS_B-PAROS_W PAROS_W-SANTORINI_B
SANTORINI_B-CRETAN_N SANTORINI_B-HERAKLION_B CRETAN_N-HERAKLION_B SANTORINI_B-DODEC HERAKLION_B-DODEC DODEC-RHODES_B
MADEIRA-CANARIES_N MADEIRA-AZORES MADEIRA-ATL_C AZORES-ATL_C AZORES-ATL_NE CANARIES_N-ATL_C ATL_NE-ATL_N ATL_N-ATL_C ATL_N-NANTUCKET ATL_C-BERMUDA
NANTUCKET-NY_APP NANTUCKET-BERMUDA NANTUCKET-HATTERAS NY_APP-VERRAZZANO NY_APP-HATTERAS HATTERAS-BERMUDA HATTERAS-BAH_N HATTERAS-CANAVERAL_B BERMUDA-BAH_N
BAH_N-PALMBEACH BAH_N-CANAVERAL_B CANAVERAL_B-PALMBEACH PALMBEACH-FTL_B FTL_B-MIAMI_B MIAMI_B-KEYS_E KEYS_E-FL_STRAIT FL_STRAIT-GULF_E GULF_E-GALV_B FL_STRAIT-YUCATAN GULF_E-YUCATAN
YUCATAN-CARIB_W CARIB_W-COLON COLON-CANAL1 CANAL1-CANAL2 CANAL2-CANAL3 CANAL3-PANAMA_P PANAMA_P-PAC_PAN PAC_PAN-PAC_CR PAC_CR-PAC_MEX PAC_MEX-PAC_BAJA PAC_BAJA-PAC_CA PAC_CA-PAC_OR PAC_OR-JUANDEFUCA JUANDEFUCA-PUGET PUGET-ADMIRALTY
MIAMI_B-NWPC FTL_B-NWPC PALMBEACH-NWPC NWPC-NWPC_E NWPC_E-NASSAU_B NASSAU_B-NEPC NEPC-ATL_BAH ATL_BAH-BAH_N ATL_BAH-BERMUDA ATL_BAH-SANJUAN_B SANJUAN_B-BERMUDA
COZUMEL_B-COZ_E COZ_E-YUCATAN COZ_E-CAYMAN_B CAYMAN_B-YUCATAN CAYMAN_B-CARIB_W
PAC_CA-PAC_SF PAC_SF-PAC_OR SF_B-PAC_SF LA_B-PAC_CA SD_B-LA_B SD_B-PAC_CA PUGET-HARO HARO-BOUNDARY BOUNDARY-GEORGIA
MATAPAN-CRETE_W IONIAN-CRETE_W CRETE_W-CRETE_S CRETE_S-EMED DODEC-CRETE_E CRETE_E-EMED EMED-ALEX_B EMED-SAID_B ALEX_B-SAID_B
CYCL_W-KAFIREAS KAFIREAS-AEGEAN_N AEGEAN_N-DARD_S DARD_S-DARD_N DARD_N-MARMARA VALLETTA_B-MALTA_N VALLETTA_B-PASSERO KOTOR_B-DUBROVNIK_B KOTOR_B-ADR_S
SAID_B-SUEZ_C SUEZ_C-SUEZ_S SUEZ_S-GSUEZ GSUEZ-RED_N RED_N-RED_C RED_C-BAB BAB-ADEN_G ADEN_G-GUARDAFUI GUARDAFUI-ARAB_S
ARAB_S-OMAN_SE OMAN_SE-GULF_OMAN GULF_OMAN-HORMUZ HORMUZ-GULF_IN GULF_IN-DUBAI_B
ARAB_S-MUMBAI_B ARAB_S-MALE_B ARAB_S-SRI_S MUMBAI_B-MALE_B MALE_B-SRI_S COLOMBO_B-SRI_S
GUARDAFUI-SEY_B SEY_B-MALE_B SEY_B-MAURITIUS_B MAURITIUS_B-MALE_B MAURITIUS_B-IND_SW IND_SW-CAPE_S CAPE_S-CAPETOWN_B
SRI_S-ANDAMAN_S ANDAMAN_S-MALACCA_N MALACCA_N-MALACCA_C MALACCA_C-SINGAPORE_B SINGAPORE_B-SING_E SING_E-SCS_S SCS_S-VIETNAM_E VIETNAM_E-HK_S
HK_S-TW_STRAIT TW_STRAIT-ECS_S ECS_S-SHANGHAI_B ECS_S-KYUSHU_S KYUSHU_S-TOKYO_B
SING_E-KARIMATA KARIMATA-JAVA_C JAVA_C-JAVA_E JAVA_E-BALI_N BALI_N-LOMBOK_S LOMBOK_S-BALI_B LOMBOK_S-AUS_NW AUS_NW-AUS_W AUS_W-AUS_SW AUS_SW-BIGHT
BIGHT-BASS_W BASS_W-BASS_C BASS_C-BASS_E BASS_E-SYD_S SYD_S-SYDNEY_B MELB_B-BASS_W MELB_B-BASS_C SYDNEY_B-TASMAN TASMAN-NZ_N NZ_N-NZ_NE NZ_NE-AUCK_B
HONO_B-PAC_SF HONO_B-PAC_CA HONO_B-TOKYO_B HONO_B-TAHITI_B TAHITI_B-NZ_NE TAHITI_B-PAC_PAN
CANARIES_N-CAPEVERDE CAPEVERDE-DAKAR_B CAPEVERDE-ATL_EQ CAPEVERDE-ATL_C ATL_EQ-NATAL_E ATL_EQ-ST_HELENA ST_HELENA-CAPETOWN_B
NATAL_E-BRAZIL_E BRAZIL_E-BRAZIL_SE BRAZIL_SE-CABOFRIO_S CABOFRIO_S-RIO_B RIO_B-SBRAZIL SBRAZIL-PLATA PLATA-BA_B PLATA-PATAG
PATAG-STANLEY_B STANLEY_B-FALK_SE FALK_SE-STATEN_E STATEN_E-USH_B STATEN_E-HORN HORN-DRAKE DRAKE-ANT_B
HORN-CHILE_SS CHILE_SS-CHILE_S CHILE_S-CHILE_C CHILE_C-VALPA_B VALPA_B-PERU_W PERU_W-PERU_N PERU_N-PAC_PAN
SANJUAN_B-ANTILLES_W ANTILLES_W-MART_B MART_B-BARB_B CARIB_W-ANTILLES_W BARB_B-ANTILLES_E ANTILLES_E-ANTILLES_N ANTILLES_N-SANJUAN_B
ANTILLES_E-BERMUDA ANTILLES_E-ATL_C BARB_B-ATL_EQ CAPEVERDE-BARB_B
HALIFAX_B-NANTUCKET HALIFAX_B-ATL_N NO_TROMSO-BARENTS_W BARENTS_W-SVALBARD_B NO_TROMSO-NORDKAPP_B
NO_BERGEN-FAROE_S FAROE_S-ICE_S ICE_S-ICE_SW ICE_SW-REYK_B ATL_N-ICE_SW
MIAMI_B-BIMINI_B BIMINI_B-OCEANCAY_B OCEANCAY_B-MIAMI_B BIMINI_B-NWPC OCEANCAY_B-NWPC NWPC-GBAHAMA_S PALMBEACH-GBAHAMA_S ATL_BAH-BAH_E
ATL_BAH-CAICOS_N CAICOS_N-GTURK_B CAICOS_N-LABADEE_B GTURK_B-AMBER_B AMBER_B-LABADEE_B AMBER_B-SANJUAN_B LABADEE_B-WINDWARD WINDWARD-JAM_N JAM_N-CAYMAN_B
COZ_E-COSTAMAYA_B COSTAMAYA_B-BELIZE_B BELIZE_B-ROATAN_B ROATAN_B-COZ_E ROATAN_B-CARIB_W
SANJUAN_B-STTHOMAS_B STTHOMAS_B-VI_S VI_S-STMAARTEN_B VI_S-ANTILLES_W VI_S-PR_S PR_S-ANTILLES_W PR_S-CARIB_S
ANTILLES_W-ANTIGUA_B ANTILLES_W-GUADA_S STLUCIA_B-MART_B STLUCIA_B-BARB_B GRENADA_B-STLUCIA_B GRENADA_B-BARB_B GRENADA_B-CARIB_S
PRIV_B-ATL_BAH PRIV_B-BAH_E PRIV_B-CAICOS_N
CASA_B-GIB_W CASA_B-CANARIES_N CASA_B-MOROCCO_W MOROCCO_W-AGADIR_B AGADIR_B-CANARIES_N TUNIS_B-SICILY_CH TUNIS_B-SARD_S MINDELO_B-CAPEVERDE
DAKAR_B-GUINEA_W GUINEA_W-GUINEA_G GUINEA_G-ABIDJAN_B GUINEA_G-ATL_EQ GUINEA_G-ST_HELENA WALVIS_B-ST_HELENA WALVIS_B-CAPETOWN_B
DURBAN_S-IND_SW DURBAN_S-AGULHAS_E AGULHAS_E-CAPE_S DURBAN_S-MOZ_C MOZ_C-NOSYBE_B NOSYBE_B-MAD_N MAD_N-SEY_B MOZ_C-ZANZI_S ZANZI_S-ZANZI_B
ZANZI_S-MOMBASA_B MOMBASA_B-SEY_B REUNION_B-MAURITIUS_B REUNION_B-IND_SW
ENS_B-SD_B ENS_B-PAC_CA CABO_B-PAC_BAJA CABO_B-MAZ_B CABO_B-VALLARTA_W MAZ_B-VALLARTA_W VALLARTA_W-VALLARTA_B VALLARTA_W-MANZ_S MANZ_S-PAC_MEX ACA_B-PAC_MEX
JUANDEFUCA-BC_W BC_W-CAPE_SCOTT_W CAPE_SCOTT_W-HECATE_S HECATE_S-HECATE_N HECATE_N-DIXON_E DIXON_E-KETCH_B DIXON_E-DIXON_W DIXON_W-SITKA_B
SITKA_B-CROSS_S CROSS_S-ICY ICY-LYNN_S LYNN_S-LYNN_N LYNN_S-JUNEAU_B CROSS_S-GOA_E GOA_E-GOA_W GOA_W-SEWARD_B
HONO_B-HAW_N HAW_N-MAUI_B HAW_N-HILO_B
PHUKET_B-ANDAMAN_S PHUKET_B-MALACCA_N SCS_S-GTHAI_S GTHAI_S-GTHAI VUNGTAU_B-SCS_S VUNGTAU_B-VIETNAM_E HK_S-HAINAN_S VIETNAM_E-HAINAN_S
HAINAN_S-SANYA_B HAINAN_S-GTONKIN GTONKIN-HALONG_B SCS_C-VIETNAM_E SCS_C-HK_S SCS_C-MANILA_B SCS_S-KK_B KK_B-SCS_C KAOH_B-HK_S KAOH_B-TW_STRAIT
KEELUNG_B-ECS_S NAHA_B-ECS_S NAHA_B-KYUSHU_S ECS_S-JEJU_S JEJU_S-KSTRAIT KSTRAIT-BUSAN_B KYUSHU_S-KII_S KII_S-OSAKA_B
SYDNEY_B-NSW_C NSW_C-NSW_N NSW_N-BRIS_B BRIS_B-CORAL_S CORAL_S-CORAL_N CORAL_N-CAIRNS_B LOMBOK_S-TIMOR_SEA TIMOR_SEA-DARWIN_B
FREO_B-AUS_W FREO_B-AUS_SW BASS_E-TAS_E TAS_E-TAS_SE TAS_SE-HOBART_B TASMAN-WELL_B NOUMEA_B-CORAL_S NOUMEA_B-TASMAN NOUMEA_B-SUVA_B
NOUMEA_B-VILA_B VILA_B-SUVA_B SUVA_B-TAHITI_B SUVA_B-NZ_NE TAHITI_B-SOC_N SOC_N-BORA_B
NORDKAPP_B-BARENTS_S BARENTS_S-KIRK_B BARENTS_S-MURM_B SVALBARD_B-SVAL_W SVAL_W-KONGS_B KONGS_B-POLE_B
ICE_SW-CAPE_FAREWELL ATL_N-CAPE_FAREWELL CAPE_FAREWELL-GREEN_SW GREEN_SW-NUUK_B NUUK_B-DAVIS_E DAVIS_E-DISKO DISKO-ILU_B
ICE_SW-ICE_W ICE_W-ICE_NW ICE_NW-ICE_N ICE_N-SCORESBY_B
ARUBA_B-ARUBA_S ARUBA_S-CARIB_S CURACAO_B-ABC_MID BONAIRE_B-ABC_MID ABC_MID-CARIB_S CARIB_S-CARIB_C CARIB_C-CARTA_B CARIB_C-CARIB_W CARTA_B-COLON
`.trim().split(/\s+/).map(e => e.split('-'));

/** Distance entre deux points [lat, lng] en milles nautiques */
function distNM(a, b) {
  const R = 3440.065, r = Math.PI / 180;
  const dLat = (b[0] - a[0]) * r, dLng = (b[1] - a[1]) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

let GRAPH = null;
function buildGraph() {
  const pos = {}, adj = {};
  const link = (a, b) => {
    if (!pos[a] || !pos[b]) { console.warn('Route inconnue :', a, b); return; }
    const d = distNM(pos[a], pos[b]);
    (adj[a] = adj[a] || []).push([b, d]);
    (adj[b] = adj[b] || []).push([a, d]);
  };
  Object.assign(pos, SEA_NODES);
  Object.values(YARDS).forEach(y => { pos['Y:' + y.id] = [y.lat, y.lng]; });
  ALL_PORTS.forEach(p => { pos['P:' + p.id] = [p.lat, p.lng]; });
  SEA_EDGES.forEach(([a, b]) => link(a, b));
  Object.values(YARDS).forEach(y => link('Y:' + y.id, y.sea));
  ALL_PORTS.forEach(p => p.sea.forEach(n => link('P:' + p.id, n)));
  // Un chantier et un port voisins (ex. Turku) sont reliés directement
  Object.values(YARDS).forEach(y => ALL_PORTS.forEach(p => {
    if (distNM([y.lat, y.lng], [p.lat, p.lng]) < 15) link('Y:' + y.id, 'P:' + p.id);
  }));
  GRAPH = { pos, adj };
}

/** Distances depuis un point vers tous les autres (Dijkstra), gardées en mémoire */
const TREE_CACHE = {};
function seaTree(from) {
  if (TREE_CACHE[from]) return TREE_CACHE[from];
  const { adj } = GRAPH;
  const dist = { [from]: 0 }, prev = {}, done = new Set();
  for (;;) {
    let u = null, best = Infinity;
    for (const k in dist) if (!done.has(k) && dist[k] < best) { best = dist[k]; u = k; }
    if (u === null) break;
    done.add(u);
    for (const [v, w] of (adj[u] || [])) {
      if (!done.has(v) && (dist[v] === undefined || best + w < dist[v])) { dist[v] = best + w; prev[v] = u; }
    }
  }
  return (TREE_CACHE[from] = { dist, prev });
}

/** Plus court chemin maritime entre deux nœuds */
function seaRoute(from, to) {
  if (!GRAPH) buildGraph();
  const { dist, prev } = seaTree(from);
  if (dist[to] === undefined) return null;
  const path = [];
  for (let k = to; k; k = prev[k]) path.unshift(GRAPH.pos[k]);
  return { path, nm: dist[to] };
}

/** Prépare le voyage de livraison d'un navire : du chantier au port d'attache */
function makeVoyage(yardId, portId, start) {
  const y = YARDS[yardId], p = portById(portId);
  let r = seaRoute('Y:' + yardId, 'P:' + portId);
  if (!r) r = { path: [[y.lat, y.lng], [p.lat, p.lng]], nm: distNM([y.lat, y.lng], [p.lat, p.lng]) };
  const path = unwrapPath(r.path), cum = [0];
  for (let i = 1; i < path.length; i++) cum.push(cum[i - 1] + distNM(path[i - 1], path[i]));
  const nm = cum[cum.length - 1];
  return { path, cum, nm, start, end: start + voyageSeconds(nm) * 1000, to: portId };
}
/** Trajet à vide d'un port à un autre (pour aller au port de départ d'une croisière) */
function makeReposition(fromPort, toPort, start, nextN) {
  const l = portLeg(fromPort, toPort);
  return { path: l.path, cum: l.cum, nm: l.nm, start, end: start + voyageSeconds(l.nm) * 1000, to: toPort, from: fromPort, reposition: true, nextN };
}
/** Lance la prochaine croisière, ou d'abord le trajet à vide si le port de départ choisi est ailleurs */
function startNextCruise(f, start, n) {
  const from = f.itinerary.from || shipAt(f);
  if (from !== shipAt(f)) {
    f.status = 'voyage';
    f.voyage = makeReposition(shipAt(f), from, start, n);
    delete f.cruise;
    return false;
  }
  f.status = 'cruise';
  f.cruise = makeCruise(f, start, n);
  return true;
}

/** Rend un trajet continu quand il traverse l'océan Pacifique (ligne de changement de date) :
    les longitudes peuvent dépasser ±180° pour que la carte trace le bon côté. */
function unwrapPath(path, refLng) {
  const out = [];
  let prev = refLng;
  path.forEach(([la, ln]) => {
    if (prev != null) { while (ln - prev > 180) ln -= 360; while (ln - prev < -180) ln += 360; }
    out.push([la, ln]);
    prev = ln;
  });
  return out;
}

/** Position du navire sur son trajet à un instant donné */
function voyageState(v, now) {
  const f = clamp((now - v.start) / (v.end - v.start), 0, 1);
  const d = f * v.nm;
  let i = 0;
  while (i < v.cum.length - 2 && v.cum[i + 1] < d) i++;
  const a = v.path[i], b = v.path[i + 1] || a;
  const seg = (v.cum[i + 1] - v.cum[i]) || 1;
  const t = clamp((d - v.cum[i]) / seg, 0, 1);
  const pos = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  return { f, pos, a, b, done: v.path.slice(0, i + 1).concat([pos]) };
}

/* =================================================================
   CROISIÈRES
   - en boucle : port de départ → escales → retour au port de départ (et ça recommence)
   - aller simple : port de départ → escales → le navire reste au dernier port
   ================================================================= */
const LEG_CACHE = {};
/** Trajet maritime entre deux ports (gardé en mémoire) */
function portLeg(a, b) {
  const k = a + '>' + b;
  if (LEG_CACHE[k]) return LEG_CACHE[k];
  const pa = portById(a), pb = portById(b);
  const r = seaRoute('P:' + a, 'P:' + b) || { path: [[pa.lat, pa.lng], [pb.lat, pb.lng]] };
  const path = unwrapPath(r.path), cum = [0];
  for (let i = 1; i < path.length; i++) cum.push(cum[i - 1] + distNM(path[i - 1], path[i]));
  return (LEG_CACHE[k] = { path, cum, nm: cum[cum.length - 1] });
}
/** Nombre de nuits : jours de navigation + 1 jour par escale */
const cruiseNights = (nm, nStops) => Math.max(2, Math.round(nm / (SHIP_KNOTS * 24) + nStops));
const shipAt = f => f.at || S.portId;                 // port où se trouve le navire
const minStops = loop => loop ? MIN_STOPS : 1;
/** Calcule tout ce qu'il faut savoir sur un itinéraire */
function tourInfo(stops, from = S.portId, loop = true) {
  const seq = [from, ...stops, ...(loop ? [from] : [])], legs = [];
  let nm = 0, lng = null;
  if (stops.length) for (let i = 0; i < seq.length - 1; i++) {
    // chaque étape est décalée pour rester continue avec la précédente (traversée du Pacifique)
    const base = portLeg(seq[i], seq[i + 1]);
    const shift = lng == null ? 0 : Math.round((lng - base.path[0][1]) / 360) * 360;
    const l = shift ? { path: base.path.map(([a, b]) => [a, b + shift]), cum: base.cum, nm: base.nm } : base;
    legs.push(l); nm += l.nm; lng = l.path[l.path.length - 1][1];
  }
  const stars = stops.length ? stops.reduce((a, id) => a + portById(id).stars, 0) / stops.length : 0;
  const fill = stops.length ? clamp(0.5 + 0.09 * stars, 0.5, 0.97) : 0;   // plus les escales sont belles, plus le navire est plein
  return { legs, nm, stars, fill, nights: stops.length ? cruiseNights(nm, stops.length) : 0 };
}
function itinProblem(info, n, loop = true) {
  const mn = minStops(loop);
  if (n < mn) return mn === 1 ? 'Choisis au moins une destination.' : `Ajoute au moins ${mn} escales (encore ${mn - n}).`;
  if (n > MAX_STOPS) return `${MAX_STOPS} escales maximum.`;
  if (info.nights > MAX_NIGHTS) return `Croisière trop longue : ${info.nights} nuits (${MAX_NIGHTS} maximum).`;
  return '';
}
const itinSummary = (stops, from = S.portId, loop = true) => [from, ...stops, ...(loop ? [from] : [])].map(id => portById(id).name).join(' → ');

/** Prépare une croisière (n = numéro de la croisière) qui part à l'instant "start" */
function makeCruise(f, start, n) {
  const stops = f.itinerary.stops.slice(), loop = f.itinerary.loop !== false, from = shipAt(f);
  const info = tourInfo(stops, from, loop);
  const sailMs = clamp(info.nm / 40, 15, 240) * 1000;
  return {
    n, from, loop, stops, legs: info.legs, nm: info.nm, nights: info.nights, pax: Math.round(f.pax * info.fill),
    start, sailMs, stopMs: STOP_MS, end: start + sailMs + (loop ? stops.length : stops.length - 1) * STOP_MS,
  };
}
const cruisePath = cr => cr.legs.reduce((a, l) => a.concat(l.path), []);
const cruiseFrom = cr => cr.from || S.portId;
const cruiseEnd = cr => cr.loop === false ? cr.stops[cr.stops.length - 1] : cruiseFrom(cr);

/** Où en est la croisière : embarquement, en mer, escale ou arrivée */
function cruiseState(cr, now) {
  let t = now - cr.start;
  const first = cr.legs[0].path;
  if (t < 0) return { phase: 'embark', pos: first[0], a: first[0], b: first[1] || first[0], done: [first[0]] };
  const done = [];
  const nStops = cr.loop === false ? cr.stops.length - 1 : cr.stops.length;   // escales intermédiaires
  for (let i = 0; i < cr.legs.length; i++) {
    const leg = cr.legs[i], dur = cr.sailMs * leg.nm / (cr.nm || 1);
    if (t <= dur) {
      const st = voyageState({ path: leg.path, cum: leg.cum, nm: leg.nm, start: 0, end: dur || 1 }, t);
      return { phase: 'sail', to: i < nStops ? cr.stops[i] : null, pos: st.pos, a: st.a, b: st.b, done: done.concat(st.done) };
    }
    t -= dur;
    done.push(...leg.path);
    const last = leg.path[leg.path.length - 1], prev = leg.path[leg.path.length - 2] || last;
    if (i < nStops) {
      if (t <= cr.stopMs) return { phase: 'stop', port: cr.stops[i], pos: last, a: prev, b: last, done: done.slice() };
      t -= cr.stopMs;
    } else return { phase: 'home', pos: last, a: prev, b: last, done };
  }
  return { phase: 'home', pos: first[0], a: first[0], b: first[0], done };
}
function cruisePhaseText(cr, now) {
  const st = cruiseState(cr, now), from = esc(portById(cruiseFrom(cr)).name), end = esc(portById(cruiseEnd(cr)).name);
  if (st.phase === 'embark') return `🧳 Embarquement des passagers à ${from} · départ dans ${mmss(cr.start - now)}`;
  if (st.phase === 'stop') return `⚓ Escale à <b>${esc(portById(st.port).name)}</b>`;
  if (st.phase === 'sail') return st.to ? `🌊 En mer vers <b>${esc(portById(st.to).name)}</b>` : `🌊 ${cr.loop === false ? 'Cap sur' : 'Retour vers'} <b>${end}</b>`;
  return `⚓ Arrivée à ${end}`;
}

/* =================================================================
   DESSINS (SVG)
   ================================================================= */
/** Drapeaux dessinés (les emojis drapeaux ne s'affichent pas sous Windows) */
function flagSVG(code) {
  const v = (a, b, c) => `<rect width="10" height="20" fill="${a}"/><rect x="10" width="10" height="20" fill="${b}"/><rect x="20" width="10" height="20" fill="${c}"/>`;
  const h = (a, b, c) => `<rect width="30" height="6.67" fill="${a}"/><rect y="6.67" width="30" height="6.67" fill="${b}"/><rect y="13.33" width="30" height="6.67" fill="${c}"/>`;
  const nordic = (bg, c1, c2) => `<rect width="30" height="20" fill="${bg}"/>` + (c2
    ? `<rect x="8" width="6" height="20" fill="${c1}"/><rect y="7" width="30" height="6" fill="${c1}"/><rect x="9.5" width="3" height="20" fill="${c2}"/><rect y="8.5" width="30" height="3" fill="${c2}"/>`
    : `<rect x="9" width="3.5" height="20" fill="${c1}"/><rect y="8.25" width="30" height="3.5" fill="${c1}"/>`);
  let s = '';
  switch (code) {
    case 'FR': s = v('#002654', '#fff', '#ce1126'); break;
    case 'IT': s = v('#009246', '#fff', '#ce2b37'); break;
    case 'DE': s = h('#000', '#dd0000', '#ffce00'); break;
    case 'HR': s = h('#ff0000', '#fff', '#171796') + '<rect x="12.2" y="5" width="5.6" height="7.5" fill="#fff" stroke="#ff0000" stroke-width=".5"/><g fill="#ff0000"><rect x="12.2" y="5" width="1.4" height="1.5"/><rect x="15" y="5" width="1.4" height="1.5"/><rect x="13.6" y="6.5" width="1.4" height="1.5"/><rect x="16.4" y="6.5" width="1.4" height="1.5"/><rect x="12.2" y="8" width="1.4" height="1.5"/><rect x="15" y="8" width="1.4" height="1.5"/><rect x="13.6" y="9.5" width="1.4" height="1.5"/><rect x="16.4" y="9.5" width="1.4" height="1.5"/></g>'; break;
    case 'ES': s = '<rect width="30" height="20" fill="#aa151b"/><rect y="5" width="30" height="10" fill="#f1bf00"/>'; break;
    case 'PT': s = '<rect width="30" height="20" fill="#ff0000"/><rect width="12" height="20" fill="#006600"/><circle cx="12" cy="10" r="3.8" fill="#ffcc00"/><rect x="10.6" y="8.2" width="2.8" height="3.6" rx=".6" fill="#fff" stroke="#c00" stroke-width=".6"/>'; break;
    case 'GR': {
      for (let i = 0; i < 9; i++) s += `<rect y="${(i * 20 / 9).toFixed(2)}" width="30" height="${(20 / 9 + .05).toFixed(2)}" fill="${i % 2 ? '#fff' : '#0d5eaf'}"/>`;
      s += '<rect width="11.11" height="11.11" fill="#0d5eaf"/><rect y="4.44" width="11.11" height="2.22" fill="#fff"/><rect x="4.44" width="2.22" height="11.11" fill="#fff"/>';
      break;
    }
    case 'GB': s = '<rect width="30" height="20" fill="#012169"/><path d="M0 0L30 20M30 0L0 20" stroke="#fff" stroke-width="4"/><path d="M0 0L30 20M30 0L0 20" stroke="#c8102e" stroke-width="1.4"/><path d="M15 0V20M0 10H30" stroke="#fff" stroke-width="6"/><path d="M15 0V20M0 10H30" stroke="#c8102e" stroke-width="3.4"/>'; break;
    case 'DK': s = nordic('#c8102e', '#fff'); break;
    case 'SE': s = nordic('#006aa7', '#fecc02'); break;
    case 'FI': s = nordic('#fff', '#002f6c'); break;
    case 'NO': s = nordic('#ba0c2f', '#fff', '#00205b'); break;
    case 'US': {
      for (let i = 0; i < 13; i++) s += `<rect y="${(i * 20 / 13).toFixed(2)}" width="30" height="${(20 / 13 + .05).toFixed(2)}" fill="${i % 2 ? '#fff' : '#b22234'}"/>`;
      s += '<rect width="12" height="10.77" fill="#3c3b6e"/><g fill="#fff">';
      for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) s += `<circle cx="${1.4 + c * 2.3}" cy="${1.5 + r * 2.6}" r=".55"/>`;
      s += '</g>';
      break;
    }
  }
  return `<svg viewBox="0 0 30 20" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">${s}</svg>`;
}

/** Partie sous la ligne de flottaison montrée dans les dessins (quille à y = 8) */
const UNDER = 10;

/** Mesures d'un navire vu de profil (unités = mètres, ligne de flottaison en y = 0) */
function shipGeo(len, style) {
  const hh = 7 + len * 0.03;                                    // hauteur de la coque au-dessus de l'eau
  let nd = Math.max(3, Math.min(12, Math.round(len / 32)));     // nombre de ponts de la superstructure
  let dh = 4.2;                                                 // hauteur d'un pont
  if (style === 'mega') { nd = 16; dh = 3.6; }                  // méga-paquebot : 20 ponts au total
  const fh = 5 + len * 0.025;                                   // hauteur de la cheminée
  return { hh, nd, dh, fh, top: hh + nd * dh + Math.max(fh, style === 'mega' ? 18 : 11) + 5 };
}
/** Profil des ponts : terrasses à l'arrière, avant incliné (comme les vrais paquebots) */
function deckX(L, nd, i) {
  const xs = L * (0.03 + 0.04 * Math.floor(i * 3 / nd));        // gradins à la poupe
  const xeB = L * (0.86 - 0.12 * (i / nd));                     // avant du pont (en bas)
  const xeT = L * (0.86 - 0.12 * ((i + 1) / nd));               // avant du pont (en haut)
  return { xs, xeB, xeT };
}
/** Position des canots de sauvetage (sur le pont promenade) */
function boatSlots(L) {
  const n = L < 120 ? 3 : Math.round(L / 26);
  const a = L * 0.2, b = L * 0.72, w = L < 120 ? 4 : 5.5;
  return Array.from({ length: n }, (_, i) => a + (b - a - w) * (n === 1 ? .5 : i / (n - 1)));
}

/**
 * Dessin d'un paquebot de profil, proue vers la droite.
 * o.parts permet de dessiner un navire en cours de construction :
 * { decks: nombre de ponts posés, boats: 0→1, funnel, props, fun }
 */
function shipInner(len, color, o = {}) {
  if (o.style === 'mega') return megaInner(len, color, o);
  const { hh, nd, dh, fh } = shipGeo(len);
  const L = len;
  const P = Object.assign({ decks: nd, boats: 1, funnel: true, props: true, fun: true }, o.parts || {});
  const glass = o.lit ? '#ffd27a' : '#27486b';
  let s = '';
  // --- Œuvres vives (sous l'eau) : bulbe d'étrave, safran, hélices
  s += `<path d="M${L * .02} 0 L${L * .935} 0 Q${L * .985} 1.5 ${L * .975} 4.5 Q${L * .965} 7.5 ${L * .92} 7.2 L${L * .1} 8 Q${L * .04} 7.5 ${L * .025} 3 Z" fill="#8f2d2d"/>`;
  s += `<rect x="${L * .018}" y="1.5" width="${Math.max(1.6, L * .012)}" height="6.5" rx=".6" fill="#6b2222"/>`;
  if (P.props) {
    const px = L * .065;
    s += `<line x1="${px}" y1="5" x2="${L * .14}" y2="6.6" stroke="#5b6672" stroke-width=".9"/>`;
    s += `<g fill="#c9a227" stroke="#8a6d12" stroke-width=".25"><ellipse cx="${px}" cy="3" rx=".9" ry="2.2"/><ellipse cx="${px}" cy="7" rx=".9" ry="2.2"/><circle cx="${px}" cy="5" r="1.1"/></g>`;
  }
  // --- Coque : poupe à tableau, étrave élancée
  s += `<path d="M0 ${-hh} L${L * .8} ${-hh} Q${L * .95} ${-hh - .4} ${L} ${-hh - 2.6} L${L * .985} ${-hh * .55} Q${L * .965} -1 ${L * .935} 0 L${L * .02} 0 L0 ${-hh * .3} Z" fill="${color}"/>`;
  s += `<path d="M.5 ${-hh + 1.1} L${L * .82} ${-hh + 1.1} Q${L * .95} ${-hh + .7} ${L * .99} ${-hh - 1.4}" fill="none" stroke="#fff" stroke-width=".7" opacity=".9"/>`;
  s += `<line x1="${L * .06}" y1="${-hh * .5}" x2="${L * .9}" y2="${-hh * .5}" stroke="#fff" stroke-opacity=".75" stroke-width="1.1" stroke-dasharray="1 2.3"/>`;
  s += `<line x1="${L * .03}" y1="-.6" x2="${L * .93}" y2="-.6" stroke="#1d2a3a" stroke-width="1.1" opacity=".55"/>`;
  s += `<circle cx="${L * .935}" cy="${-hh * .62}" r="${Math.max(.8, L * .004)}" fill="#1d2a3a" opacity=".7"/>`;
  // --- Superstructure, pont par pont
  const k = Math.min(nd, Math.floor(P.decks));
  const bridge = nd - 2;
  for (let i = 0; i < k; i++) {
    const yb = -hh - i * dh, yt = yb - dh, { xs, xeB, xeT } = deckX(L, nd, i);
    if (i === 0) {
      // pont promenade (canots de sauvetage) en retrait
      s += `<path d="M${xs} ${yb} L${xeB + L * .015} ${yb} L${xeT + L * .01} ${yt} L${xs} ${yt}Z" fill="#dfe6ee" stroke="#c3ccd7" stroke-width=".3"/>`;
      s += `<line x1="${xs + 1}" y1="${yt + dh * .72}" x2="${xeT}" y2="${yt + dh * .72}" stroke="${glass}" stroke-width="${dh * .3}" stroke-dasharray="1.6 1.2" opacity=".8"/>`;
      continue;
    }
    s += `<path d="M${xs} ${yb} L${xeB} ${yb} L${xeT} ${yt} L${xs} ${yt}Z" fill="#fff" stroke="#c9d3de" stroke-width=".3"/>`;
    if (i === nd - 1) {
      // pont soleil : quelques baies vitrées
      s += `<line x1="${xs + 2}" y1="${yt + dh * .55}" x2="${xeT - 2}" y2="${yt + dh * .55}" stroke="${glass}" stroke-width="${dh * .3}" stroke-dasharray="6 3" opacity=".7"/>`;
    } else {
      // balcons des cabines
      s += `<line x1="${xs + 1.2}" y1="${yt + dh * .55}" x2="${xeT - 1.5}" y2="${yt + dh * .55}" stroke="${glass}" stroke-width="${dh * .48}"/>`;
      s += `<line x1="${xs + 1.2}" y1="${yt + dh * .55}" x2="${xeT - 1.5}" y2="${yt + dh * .55}" stroke="#fff" stroke-width="${dh * .5}" stroke-dasharray=".35 2.1"/>`;
    }
    if (i === bridge) {
      // passerelle de commandement + ailerons
      s += `<rect x="${xeT - L * .05}" y="${yt + dh * .2}" width="${L * .05}" height="${dh * .55}" fill="#14273f"/>`;
      s += `<rect x="${xeT - 1}" y="${yt + dh * .12}" width="${L * .016 + 1}" height="${dh * .45}" fill="#fff" stroke="#c9d3de" stroke-width=".3"/>`;
    }
  }
  // --- Canots de sauvetage (orange), suspendus le long du pont promenade
  if (k >= 1 && P.boats > 0) {
    const slots = boatSlots(L), n = Math.round(slots.length * clamp(P.boats, 0, 1)), w = L < 120 ? 4 : 5.5;
    const y0 = -hh - dh * .88;
    for (let i = 0; i < n; i++) s += `<rect x="${slots[i].toFixed(1)}" y="${y0.toFixed(2)}" width="${w}" height="${(dh * .62).toFixed(2)}" rx="1.2" fill="#ff7a1a" stroke="#c75a0c" stroke-width=".25"/><line x1="${slots[i].toFixed(1)}" y1="${(y0 + .5).toFixed(2)}" x2="${(slots[i] + w).toFixed(1)}" y2="${(y0 + .5).toFixed(2)}" stroke="#fff" stroke-width=".35"/>`;
  }
  const topY = -hh - nd * dh, topDeck = deckX(L, nd, nd - 1);
  // --- Cheminée + mât radar
  if (k >= nd && P.funnel) {
    const fx = L * .18, fw = Math.max(6, L * .06);
    s += `<path d="M${fx} ${topY} L${fx + fw} ${topY} Q${fx + fw * .95} ${topY - fh * .6} ${fx + fw * .72} ${topY - fh} L${fx - fw * .28} ${topY - fh} Q${fx - fw * .12} ${topY - fh * .5} ${fx} ${topY}Z" fill="${color}" stroke="rgba(0,0,0,.15)" stroke-width=".3"/>`;
    s += `<path d="M${fx - fw * .2} ${topY - fh * .62} L${fx + fw * .86} ${topY - fh * .62}" stroke="#fff" stroke-width="${fh * .14}" opacity=".9"/>`;
    s += `<path d="M${fx - fw * .28} ${topY - fh} L${fx + fw * .72} ${topY - fh} L${fx + fw * .74} ${topY - fh + 1.6} L${fx - fw * .25} ${topY - fh + 1.6}Z" fill="#1d2a3a"/>`;
    const mx = topDeck.xeT - L * .04;
    s += `<line x1="${mx}" y1="${topY}" x2="${mx}" y2="${topY - 7}" stroke="#8796a8" stroke-width=".8"/><line x1="${mx - 2.2}" y1="${topY - 5.6}" x2="${mx + 2.2}" y2="${topY - 5.6}" stroke="#8796a8" stroke-width=".8"/><circle cx="${mx}" cy="${topY - 7.4}" r=".8" fill="#fff" stroke="#8796a8" stroke-width=".3"/>`;
  }
  // --- Piscines, toboggans et attractions sur le pont supérieur
  if (k >= nd && P.fun) {
    s += `<rect x="${L * .44}" y="${topY - 1.3}" width="${L * .07}" height="1.3" rx=".4" fill="#38bdf8"/>`;
    if (L >= 200) {
      s += `<rect x="${L * .555}" y="${topY - 1.3}" width="${L * .035}" height="1.3" rx=".4" fill="#38bdf8"/>`;
      s += `<line x1="${L * .3}" y1="${topY}" x2="${L * .3}" y2="${topY - 10}" stroke="#9aa8b6" stroke-width=".8"/>`;
      s += `<path d="M${L * .3} ${topY - 10} q6 1 3 4 q-5 2 1 4 q4 1 3 2" fill="none" stroke="#ffb703" stroke-width="1.5" stroke-linecap="round"/>`;
      s += `<path d="M${L * .3} ${topY - 9} q-5 1 -3 3.5 q4 2 -1 4 q-3 1 -1 1.5" fill="none" stroke="#e8622c" stroke-width="1.5" stroke-linecap="round"/>`;
      s += `<path d="M${L * .33} ${topY - 9.5} q7 0 5 4.5 q-2 3 3 5" fill="none" stroke="#2a9df4" stroke-width="1.3" stroke-linecap="round"/>`;
    }
    if (L >= 290) {
      // parcours aventure + terrain de sport
      s += `<g stroke="#d64545" stroke-width=".6" fill="none"><path d="M${L * .62} ${topY} v-6 h${L * .06} v6 M${L * .62} ${topY - 3} h${L * .06}"/></g>`;
      s += `<rect x="${L * .5}" y="${topY - 2.4}" width="${L * .035}" height="2.4" fill="#2e9e5b" opacity=".85"/>`;
    }
    if (L < 200) for (let x = L * .5; x < topDeck.xeT - L * .1; x += 7) s += `<path d="M${x - 2} ${topY - 2.6} L${x + 2} ${topY - 2.6} L${x} ${topY - 3.8}Z M${x} ${topY - 2.6} V${topY}" fill="#e8622c" stroke="#e8622c" stroke-width=".3"/>`;
  }
  return s;
}

/**
 * Méga-paquebot (inspiré des plus grands navires du monde) :
 * coque blanche décorée de vagues, 20 ponts, grand dôme de verre à l'avant,
 * parc aquatique géant à l'arrière, « Central Park » au milieu.
 */
function megaInner(len, color, o = {}) {
  const { hh, nd, dh, fh } = shipGeo(len, 'mega');
  const L = len;
  const P = Object.assign({ decks: nd, boats: 1, funnel: true, props: true, fun: true }, o.parts || {});
  const glass = o.lit ? '#ffd27a' : '#27486b';
  let s = '';
  // œuvres vives
  s += `<path d="M${L * .02} 0 L${L * .935} 0 Q${L * .985} 1.5 ${L * .975} 4.5 Q${L * .965} 7.5 ${L * .92} 7.2 L${L * .1} 8 Q${L * .04} 7.5 ${L * .025} 3 Z" fill="#1d2a3a"/>`;
  s += `<rect x="${L * .018}" y="1.5" width="${L * .012}" height="6.5" rx=".6" fill="#111a26"/>`;
  if (P.props) {
    const px = L * .065;
    s += `<g fill="#c9a227" stroke="#8a6d12" stroke-width=".25"><ellipse cx="${px}" cy="3" rx=".9" ry="2.2"/><ellipse cx="${px}" cy="7" rx=".9" ry="2.2"/><circle cx="${px}" cy="5" r="1.1"/></g>`;
    s += `<g fill="#c9a227" stroke="#8a6d12" stroke-width=".25"><ellipse cx="${px + L * .05}" cy="3.4" rx=".8" ry="2"/><ellipse cx="${px + L * .05}" cy="7" rx=".8" ry="2"/><circle cx="${px + L * .05}" cy="5.2" r="1"/></g>`;
  }
  // coque blanche + bande de la couleur de la compagnie + grandes vagues à la proue
  const hull = `M0 ${-hh} L${L * .8} ${-hh} Q${L * .95} ${-hh - .4} ${L} ${-hh - 2.6} L${L * .985} ${-hh * .55} Q${L * .965} -1 ${L * .935} 0 L${L * .02} 0 L0 ${-hh * .3} Z`;
  const cid = 'mh' + Math.random().toString(36).slice(2, 8);
  s += `<clipPath id="${cid}"><path d="${hull}"/></clipPath><path d="${hull}" fill="#fff" stroke="#c9d3de" stroke-width=".3"/>`;
  s += `<g clip-path="url(#${cid})">
    <rect x="0" y="${-hh * .32}" width="${L}" height="${hh * .32}" fill="${color}"/>
    <path d="M${L * .58} 0 C${L * .7} ${-hh * .9} ${L * .8} ${-hh * .1} ${L * .9} ${-hh * 1.1} L${L} ${-hh * 1.2} L${L} 0Z" fill="#2a9df4" opacity=".9"/>
    <path d="M${L * .66} 0 C${L * .76} ${-hh * .7} ${L * .84} ${-hh * .05} ${L * .95} ${-hh * .9} L${L} ${-hh} L${L} 0Z" fill="${color}"/>
    <path d="M${L * .52} 0 C${L * .62} ${-hh * .5} ${L * .7} ${-hh * .2} ${L * .78} ${-hh * .55}" fill="none" stroke="#7fd1ff" stroke-width="1.2"/>
  </g>`;
  s += `<line x1="${L * .06}" y1="${-hh * .55}" x2="${L * .55}" y2="${-hh * .55}" stroke="#27486b" stroke-opacity=".55" stroke-width="1" stroke-dasharray="1 2.3"/>`;
  // superstructure : 16 ponts de balcons
  const k = Math.min(nd, Math.floor(P.decks));
  const dx = i => ({ xs: L * (0.03 + 0.035 * Math.floor(i * 4 / nd)), xeB: L * (0.88 - 0.1 * (i / nd)), xeT: L * (0.88 - 0.1 * ((i + 1) / nd)) });
  for (let i = 0; i < k; i++) {
    const yb = -hh - i * dh, yt = yb - dh, { xs, xeB, xeT } = dx(i);
    if (i === 0) {
      s += `<path d="M${xs} ${yb} L${xeB + L * .012} ${yb} L${xeT + L * .008} ${yt} L${xs} ${yt}Z" fill="#dfe6ee"/>`;
      continue;
    }
    s += `<path d="M${xs} ${yb} L${xeB} ${yb} L${xeT} ${yt} L${xs} ${yt}Z" fill="#fff" stroke="#d3dbe4" stroke-width=".25"/>`;
    s += `<line x1="${xs + 1}" y1="${yt + dh * .55}" x2="${xeT - 1.2}" y2="${yt + dh * .55}" stroke="${glass}" stroke-width="${dh * .5}"/>`;
    s += `<line x1="${xs + 1}" y1="${yt + dh * .55}" x2="${xeT - 1.2}" y2="${yt + dh * .55}" stroke="#fff" stroke-width="${dh * .52}" stroke-dasharray=".3 1.9"/>`;
    if (i === nd - 3) {
      s += `<rect x="${xeT - L * .045}" y="${yt + dh * .15}" width="${L * .045}" height="${dh * .6}" fill="#14273f"/>`;
      s += `<rect x="${xeT - 1}" y="${yt + dh * .1}" width="${L * .014 + 1}" height="${dh * .5}" fill="#fff" stroke="#c9d3de" stroke-width=".3"/>`;
    }
  }
  // grande « vitrine » vitrée au milieu (rue intérieure)
  if (k >= 8) s += `<rect x="${L * .42}" y="${-hh - dh * 7}" width="${L * .1}" height="${dh * 5}" fill="${glass}" opacity=".35"/>`;
  // canots de sauvetage
  if (k >= 1 && P.boats > 0) {
    const n = Math.round(14 * clamp(P.boats, 0, 1)), y0 = -hh - dh * .9;
    for (let i = 0; i < n; i++) { const x = L * .16 + i * L * .042; s += `<rect x="${x.toFixed(1)}" y="${y0.toFixed(2)}" width="${(L * .034).toFixed(1)}" height="${(dh * .7).toFixed(2)}" rx="1.4" fill="#ff7a1a" stroke="#c75a0c" stroke-width=".25"/>`; }
  }
  const topY = -hh - nd * dh, top = dx(nd - 1);
  // cheminée (au tiers arrière) + mât
  if (k >= nd && P.funnel) {
    const fx = L * .3, fw = L * .07;
    s += `<path d="M${fx} ${topY} L${fx + fw} ${topY} Q${fx + fw * .95} ${topY - fh * .6} ${fx + fw * .75} ${topY - fh} L${fx - fw * .25} ${topY - fh} Q${fx - fw * .12} ${topY - fh * .5} ${fx} ${topY}Z" fill="#fff" stroke="#c9d3de" stroke-width=".3"/>`;
    s += `<path d="M${fx - fw * .22} ${topY - fh * .7} L${fx + fw * .86} ${topY - fh * .7}" stroke="${color}" stroke-width="${fh * .22}"/>`;
    s += `<path d="M${fx - fw * .25} ${topY - fh} L${fx + fw * .75} ${topY - fh} L${fx + fw * .77} ${topY - fh + 1.4} L${fx - fw * .23} ${topY - fh + 1.4}Z" fill="#1d2a3a"/>`;
    const mx = top.xeT - L * .1;
    s += `<line x1="${mx}" y1="${topY}" x2="${mx}" y2="${topY - 8}" stroke="#8796a8" stroke-width=".8"/><line x1="${mx - 2.4}" y1="${topY - 6.2}" x2="${mx + 2.4}" y2="${topY - 6.2}" stroke="#8796a8" stroke-width=".8"/>`;
  }
  // attractions : dôme de verre, parc aquatique, Central Park, piscines
  if (k >= nd && P.fun) {
    const d0 = L * .66, d1 = top.xeT - L * .005, dc = (d0 + d1) / 2, dr = (d1 - d0) / 2;
    s += `<path d="M${d0} ${topY} A${dr} ${dr * .75} 0 0 1 ${d1} ${topY}Z" fill="#9fdcff" opacity=".85" stroke="#fff" stroke-width=".5"/>`;
    for (let i = 1; i < 6; i++) s += `<line x1="${d0 + i * (d1 - d0) / 6}" y1="${topY}" x2="${dc}" y2="${topY - dr * .75}" stroke="#fff" stroke-width=".35" opacity=".9"/>`;
    s += `<path d="M${d0 + dr * .25} ${topY - dr * .3} A${dr * .75} ${dr * .5} 0 0 1 ${d1 - dr * .25} ${topY - dr * .3}" fill="none" stroke="#fff" stroke-width=".35"/>`;
    // parc aquatique : tour + toboggans multicolores
    const tx = L * .12;
    s += `<rect x="${tx}" y="${topY - 15}" width="2.2" height="15" fill="#9aa8b6"/><rect x="${tx - 1}" y="${topY - 16.5}" width="4.2" height="2" fill="#e8622c"/>`;
    const cols = ['#ffb703', '#e8622c', '#2a9df4', '#2e9e5b', '#d64545', '#9b5de5'];
    cols.forEach((c, i) => { s += `<path d="M${tx + 1} ${topY - 15 + i * 1.6} q${8 + i * 2} ${2 + i} ${3 + i} ${6 + i * .5} q${-8 - i} ${3} ${-1 - i} ${5 - i * .4} q${5 + i} 1 ${3} ${3}" fill="none" stroke="${c}" stroke-width="1.3" stroke-linecap="round"/>`; });
    s += `<path d="M${L * .05} ${topY} q2 -9 6 -11" fill="none" stroke="#ffb703" stroke-width="1.3"/>`;
    // piscines et Central Park
    s += `<rect x="${L * .4}" y="${topY - 1.3}" width="${L * .08}" height="1.3" rx=".4" fill="#38bdf8"/><rect x="${L * .5}" y="${topY - 1.3}" width="${L * .05}" height="1.3" rx=".4" fill="#38bdf8"/>`;
    for (let x = L * .565; x < L * .64; x += 4) s += `<circle cx="${x}" cy="${topY - 2.2}" r="2.2" fill="#2e9e5b"/>`;
    s += `<path d="M${L * .22} ${topY} v-5 h${L * .05} v5 M${L * .22} ${topY - 2.5} h${L * .05}" stroke="#d64545" stroke-width=".6" fill="none"/>`;
  }
  return s;
}

/** SVG complet d'un paquebot. o.attrs = attributs du <svg>, o.parts = navire en construction, o.style = 'mega' */
function shipSVG(len, color, o = {}) {
  const { top } = shipGeo(len, o.style);
  return `<svg viewBox="-2 ${(-top).toFixed(2)} ${len + 4} ${(top + UNDER).toFixed(2)}" ${o.attrs || ''} xmlns="http://www.w3.org/2000/svg">${shipInner(len, color, o)}${o.extra || ''}</svg>`;
}

/** Petit navire vu du dessus, pour la carte (pointe vers le haut) */
function topShipSVG(color, len) {
  const h = Math.round(32 + len / 400 * 12), w = Math.round(h * .32);
  return `<svg width="${w}" height="${h}" viewBox="0 0 10 32" xmlns="http://www.w3.org/2000/svg"><path d="M5 0C8.6 4 9.5 9 9.5 15V29Q9.5 32 5 32Q.5 32 .5 29V15C.5 9 1.4 4 5 0Z" fill="${color}" stroke="#fff" stroke-width=".9"/><rect x="2.3" y="9" width="5.4" height="19" rx="1.4" fill="#fff"/><rect x="3.4" y="12" width="3.2" height="3.5" rx=".8" fill="${color}"/><rect x="3.6" y="20" width="2.8" height="5" rx=".6" fill="#38bdf8"/></svg>`;
}

/** Vague répétée (période qui divise 800 pour une boucle parfaite) */
function wavePath(y, amp, period, filled, bottom = 900) {
  let d = `M0 ${y}`;
  for (let x = 0; x < 2400; x += period) d += ` q${period / 4} ${-amp} ${period / 2} 0 t${period / 2} 0`;
  return filled ? d + ` L2400 ${bottom} L0 ${bottom}Z` : d;
}

/** Image d'accueil : coucher de soleil, mer et grand paquebot */
function homeScene() {
  const W = 1600, H = 900, HZ = 600;
  const len = 340, g = shipGeo(len), sw = 900, sh = sw * (g.top + UNDER) / (len + 4), wl = 772, sy = wl - sw * g.top / (len + 4);
  let stars = '';
  for (let i = 0; i < 80; i++) stars += `<circle cx="${(i * 977) % W}" cy="${(i * 331) % 320}" r="${((i % 3) * .5 + .6).toFixed(1)}" fill="#fff" opacity="${(.2 + (i % 5) * .1).toFixed(2)}"/>`;
  let refl = '';
  for (let i = 0; i < 14; i++) refl += `<rect x="${1270 - (100 - i * 6) + (i % 2) * 14}" y="${HZ + 6 + i * 11}" width="${200 - i * 12}" height="3" rx="1.5" fill="#ffd166"/>`;
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="hSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b1f3a"/><stop offset=".4" stop-color="#2a4f7a"/><stop offset=".66" stop-color="#c2677a"/><stop offset=".85" stop-color="#f4a261"/><stop offset="1" stop-color="#ffd59e"/></linearGradient>
    <radialGradient id="hSun"><stop offset="0" stop-color="#fff6d5"/><stop offset=".55" stop-color="#ffd166"/><stop offset="1" stop-color="#f4845f"/></radialGradient>
    <radialGradient id="hGlow"><stop offset="0" stop-color="#ffd59e" stop-opacity=".85"/><stop offset="1" stop-color="#ffd59e" stop-opacity="0"/></radialGradient>
    <linearGradient id="hSea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3d6f99"/><stop offset=".35" stop-color="#1d4e74"/><stop offset="1" stop-color="#0a1c36"/></linearGradient>
  </defs>
  <rect width="${W}" height="${HZ}" fill="url(#hSky)"/>
  ${stars}
  <circle cx="1270" cy="${HZ}" r="340" fill="url(#hGlow)"/>
  <circle cx="1270" cy="${HZ - 28}" r="105" fill="url(#hSun)"/>
  <g fill="#ffd1b3" opacity=".35"><ellipse cx="320" cy="390" rx="190" ry="13"/><ellipse cx="470" cy="420" rx="140" ry="9"/><ellipse cx="1050" cy="360" rx="160" ry="11"/><ellipse cx="1420" cy="450" rx="170" ry="10"/></g>
  <path d="M0 ${HZ} L0 584 Q70 560 150 574 Q230 548 310 571 Q370 584 430 ${HZ}Z" fill="#2b2f4f" opacity=".8"/>
  <path d="M1440 ${HZ} Q1500 572 1560 580 Q1590 576 1600 582 L1600 ${HZ}Z" fill="#2b2f4f" opacity=".8"/>
  <rect y="${HZ}" width="${W}" height="${H - HZ}" fill="url(#hSea)"/>
  <g class="shimmer">${refl}</g>
  <g class="wv3"><path d="${wavePath(650, 3, 200, false)}" fill="none" stroke="#5f8fb8" stroke-width="2" opacity=".5"/></g>
  <g class="wv1"><path d="${wavePath(700, 4, 160, false)}" fill="none" stroke="#5f8fb8" stroke-width="2" opacity=".45"/></g>
  <g class="bob">${shipSVG(len, '#16365f', { lit: true, attrs: `x="120" y="${sy.toFixed(1)}" width="${sw}" height="${sh.toFixed(1)}"` })}</g>
  <path d="M120 ${wl + 2} q-70 4 -160 2" stroke="#fff" stroke-width="3" opacity=".45" fill="none"/>
  <g class="wv1"><path d="${wavePath(782, 7, 200, true)}" fill="#163f63"/></g>
  <g class="wv2"><path d="${wavePath(820, 9, 160, true)}" fill="#11335a"/></g>
  <g class="wv1"><path d="${wavePath(860, 8, 200, true)}" fill="#0c2747"/></g>
  <g class="gulls" fill="none" stroke="#1d2a3a" stroke-width="3" stroke-linecap="round">
    <path d="M600 210 q12 -12 24 0 q12 -12 24 0"/><path d="M680 250 q9 -9 18 0 q9 -9 18 0"/><path d="M560 280 q8 -8 16 0 q8 -8 16 0"/>
  </g>
</svg>`;
}

/** Illustration d'un chantier naval (en-tête des cartes de la boutique) */
function yardArt(y) {
  const g = shipGeo(300), w = 176, h = w * (g.top + UNDER) / 304;
  return `<svg viewBox="0 0 320 110" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
    <defs><linearGradient id="ys${y.id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${y.sky[0]}"/><stop offset="1" stop-color="${y.sky[1]}"/></linearGradient></defs>
    <rect width="320" height="110" fill="url(#ys${y.id})"/>
    <path d="M0 86 h30 v-14 h22 v8 h30 v-18 h18 v18 h40 V86Z" fill="#9aa8b6" opacity=".5"/>
    ${shipSVG(300, '#13305a', { attrs: `x="72" y="${(93 - g.top * w / 304).toFixed(1)}" width="${w}" height="${h.toFixed(1)}"` })}
    <rect y="92" width="320" height="18" fill="#2a5f86"/>
    <g fill="${y.color}"><rect x="40" y="16" width="240" height="10" rx="1"/><rect x="50" y="26" width="7" height="68"/><rect x="263" y="26" width="7" height="68"/><rect x="150" y="26" width="18" height="6"/></g>
    <line x1="159" y1="32" x2="159" y2="48" stroke="#1d2a3a" stroke-width="1"/><rect x="152" y="48" width="14" height="7" fill="#9aa8b6"/>
  </svg>`;
}

/* ---------- Scène du chantier : la cale sèche vue de côté ----------
   À gauche : l'estuaire (eau libre) et la porte de la cale.
   Au centre : la cale, qu'on vide et qu'on remplit.  En haut : le portique. */
const DOCK = { gateX: 84, x0: 96, x1: 732, ground: 232, floor: 282, full: 240, blocks: 274 };

function buildScene(y) {
  let blocks = '';
  for (let x = DOCK.x0 + 26; x < DOCK.x1 - 20; x += 36) blocks += `<rect x="${x}" y="${DOCK.blocks}" width="14" height="${DOCK.floor - DOCK.blocks - 2}" fill="#3b4652"/>`;
  return `<svg viewBox="0 0 800 300" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="bsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${y.sky[0]}"/><stop offset="1" stop-color="${y.sky[1]}"/></linearGradient>
      <linearGradient id="bwat" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3f86b5"/><stop offset="1" stop-color="#1d4e74"/></linearGradient>
    </defs>
    <rect width="800" height="300" fill="url(#bsky)"/>
    <path d="M90 232 v-26 h44 v14 h60 v-34 h26 v34 h70 v-20 h40 v20 h110 v-30 h34 v30 h80 v-14 h40 v14 h100 v-40 h30 v40 h96 V300 H90Z" fill="#9aa8b6" opacity=".45"/>
    <rect x="0" y="${DOCK.full}" width="${DOCK.gateX}" height="${300 - DOCK.full}" fill="url(#bwat)"/>
    <rect x="${DOCK.gateX}" y="${DOCK.ground}" width="${800 - DOCK.gateX}" height="${300 - DOCK.ground}" fill="#7d8894"/>
    <rect x="${DOCK.x0}" y="${DOCK.ground}" width="${DOCK.x1 - DOCK.x0}" height="${DOCK.floor - DOCK.ground}" fill="#56616d"/>
    <rect x="${DOCK.x0}" y="${DOCK.floor - 3}" width="${DOCK.x1 - DOCK.x0}" height="5" fill="#434e5a"/>
    ${blocks}
    <g id="bTug"></g>
    <g id="bShip"></g>
    <rect id="bDockWater" x="${DOCK.x0}" y="${DOCK.full}" width="${DOCK.x1 - DOCK.x0}" height="${DOCK.floor - DOCK.full}" fill="url(#bwat)" opacity=".78"/>
    <rect x="0" y="${DOCK.full}" width="${DOCK.gateX}" height="${300 - DOCK.full}" fill="url(#bwat)" opacity=".55"/>
    <g id="bGate"><rect x="${DOCK.gateX}" y="${DOCK.ground}" width="${DOCK.x0 - DOCK.gateX}" height="${DOCK.floor - DOCK.ground}" fill="#2f3a46"/>
      <rect x="${DOCK.gateX}" y="${DOCK.ground}" width="${DOCK.x0 - DOCK.gateX}" height="5" fill="#ffb703"/></g>
    <rect x="0" y="${DOCK.floor}" width="800" height="${300 - DOCK.floor}" fill="#5f6a76"/>
    <g fill="${y.color}">
      <rect x="104" y="48" width="14" height="${DOCK.ground - 48}"/><rect x="744" y="48" width="14" height="${DOCK.ground - 48}"/>
      <rect x="92" y="28" width="684" height="22" rx="2"/>
    </g>
    <g stroke="${y.color}" stroke-width="3" opacity=".8"><line x1="118" y1="50" x2="152" y2="84"/><line x1="744" y1="50" x2="710" y2="84"/></g>
    <text x="434" y="44" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-size="13" font-weight="800" fill="#fff" letter-spacing="5">CHANTIER NAVAL DE ${esc(y.name.toUpperCase())}</text>
    <g id="bTrolley" class="trolley2">
      <rect x="-18" y="50" width="36" height="10" fill="#1d2a3a"/>
      <line id="bCable" x1="0" y1="60" x2="0" y2="80" stroke="#1d2a3a" stroke-width="1.5"/>
      <g id="bLoad"></g>
    </g>
    <g id="bSparks"></g>
  </svg>`;
}

/** Petit remorqueur (vu de côté, proue vers la droite) */
function tugSVG(x, wl) {
  return `<g transform="translate(${x.toFixed(1)},${wl.toFixed(1)})">
    <path d="M-16 -5 L14 -5 Q19 -5 18 -1 L16 3 L-14 3 Z" fill="#d64545"/><rect x="-16" y="-1.5" width="34" height="1.4" fill="#1d2a3a"/>
    <rect x="-6" y="-12" width="12" height="7" fill="#fff"/><rect x="-4" y="-10.5" width="8" height="2.2" fill="#27486b"/>
    <rect x="-11" y="-14" width="3.2" height="9" fill="#1d2a3a"/></g>`;
}

const easeInOut = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

/** Dessine la cinématique du chantier à l'avancement p (0 → 1) */
function drawBuildScene(c, p) {
  if (!$('#bShip')) return;
  const si = Math.max(0, STAGES.findIndex(s => p < s.to)), st = si < 0 ? STAGES.length - 1 : si;
  const from = st === 0 ? 0 : STAGES[st - 1].to, q = clamp((p - from) / (STAGES[st].to - from), 0, 1);
  const g = shipGeo(c.len, c.style), sw = Math.max(c.len * 1.55, 290), s = sw / (c.len + 4), sh = (g.top + UNDER) * s;
  const nd = g.nd, depth = DOCK.floor - DOCK.full;

  // Niveau de l'eau dans la cale
  let level = DOCK.floor;
  if (st === 0) level = DOCK.full;
  else if (st === 1) level = DOCK.full + depth * easeInOut(q);
  else if (st === 6) level = DOCK.floor - depth * easeInOut(q);
  else if (st >= 7) level = DOCK.full;
  // Porte de la cale (1 = ouverte)
  let gate = 0;
  if (st === 0) gate = q < .8 ? 1 : 1 - (q - .8) / .2;
  else if (st === 7) gate = easeInOut(q);
  else if (st === 8) gate = 1;
  // Position du navire : il arrive par la gauche, et repart en marche arrière vers la gauche
  const outX = DOCK.gateX - sw / 2 - 60;
  let cx = 414;
  if (st === 0) cx = outX + (414 - outX) * easeInOut(Math.min(1, q / .8));
  if (st === 8) cx = 414 + (outX - 40 - 414) * (q * q);
  const rest = DOCK.blocks - 8 * s;                 // ligne de flottaison quand la quille repose sur les tins
  const wl = Math.min(cx - sw / 2 < DOCK.x0 ? DOCK.full : level, rest);
  // Pièces déjà posées
  const parts = { decks: 0, boats: 0, funnel: false, props: false, fun: false };
  if (st === 2) parts.decks = q * nd;
  if (st > 2) parts.decks = nd;
  if (st === 3) parts.boats = q;
  if (st > 3) parts.boats = 1;
  if (st === 4) { parts.props = q > .25; parts.funnel = q > .65; }
  if (st > 4) { parts.props = true; parts.funnel = true; }
  if (st === 5) parts.fun = q > .55;
  if (st > 5) parts.fun = true;

  const x0 = cx - sw / 2, X = u => x0 + (u + 2) * s, Y = v => wl + v * s;
  $('#bShip').innerHTML = shipSVG(c.len, c.color, { parts, style: c.style, attrs: `x="${x0.toFixed(1)}" y="${(wl - g.top * s).toFixed(1)}" width="${sw.toFixed(1)}" height="${sh.toFixed(1)}"` });
  $('#bDockWater').setAttribute('y', level.toFixed(1));
  $('#bDockWater').setAttribute('height', Math.max(0, DOCK.floor - level).toFixed(1));
  $('#bGate').setAttribute('transform', `translate(0,${(gate * (DOCK.floor - DOCK.ground)).toFixed(1)})`);
  // Remorqueur : pousse la coque à l'arrivée, tire le navire à la sortie
  const tugX = x0 - 26;
  $('#bTug').innerHTML = (st === 0 && q < .85) || st === 8
    ? tugSVG(tugX, tugX < DOCK.x0 ? DOCK.full : level) + (st === 8 ? `<line x1="${tugX + 14}" y1="${(DOCK.full - 3).toFixed(1)}" x2="${x0 + 4}" y2="${(wl - 3).toFixed(1)}" stroke="#1d2a3a" stroke-width="1"/>` : '')
    : '';
  // Portique : le chariot apporte les pièces au bon endroit
  const L = c.len, hh = g.hh, dh = g.dh;
  let tx = 600, hookY = 80, load = '', spark = null;
  const lower = (r, targetY) => { const t = clamp(r / .75, 0, 1); return 70 + (targetY - 70) * easeInOut(t); };
  if (st === 2) {
    const d = Math.min(nd - 1, Math.floor(q * nd)), r = (q * nd) % 1, dx = deckX(L, nd, d);
    tx = X((dx.xs + dx.xeT) / 2); hookY = lower(r, Y(-hh - (d + 1) * dh) - 10);
    if (r < .8) load = `<rect x="-34" y="0" width="68" height="8" fill="#fff" stroke="#9aa8b6"/><line x1="-30" y1="4" x2="30" y2="4" stroke="#27486b" stroke-width="3" stroke-dasharray="3 1.5"/>`;
    spark = [tx, Y(-hh - d * dh)];
  } else if (st === 3) {
    const slots = boatSlots(L), i = Math.min(slots.length - 1, Math.floor(q * slots.length)), r = (q * slots.length) % 1;
    tx = X(slots[i] + 2.5); hookY = lower(r, Y(-hh - dh) - 8);
    if (r < .8) load = `<rect x="-8" y="0" width="16" height="6" rx="2.5" fill="#ff7a1a"/>`;
  } else if (st === 4) {
    if (q < .55) { tx = 640; spark = [X(L * .065), Y(5)]; }
    else {
      const fx = X(L * .18 + Math.max(6, L * .06) / 2);
      tx = fx; hookY = lower((q - .55) / .45, Y(-hh - nd * dh) - g.fh * s - 4);
      if (q < .62) load = `<path d="M-8 0 L8 0 L6 18 L-10 18Z" fill="${c.color}"/>`;
    }
  } else if (st === 5) {
    tx = X(L * .32); hookY = lower(q / .55, Y(-hh - nd * dh) - 16);
    if (q < .55) load = `<path d="M-6 2 q10 2 5 8 q-7 4 2 9" fill="none" stroke="#ffb703" stroke-width="3" stroke-linecap="round"/>`;
  }
  $('#bTrolley').style.transform = `translateX(${tx.toFixed(1)}px)`;
  $('#bCable').setAttribute('y2', hookY.toFixed(1));
  $('#bLoad').setAttribute('transform', `translate(0,${hookY.toFixed(1)})`);
  $('#bLoad').innerHTML = load;
  // Étincelles de soudure
  let sp = '';
  if (spark) for (let i = 0; i < 7; i++) sp += `<circle cx="${(spark[0] + (Math.random() - .5) * 26).toFixed(1)}" cy="${(spark[1] + (Math.random() - .5) * 8).toFixed(1)}" r="${(.8 + Math.random() * 1.6).toFixed(1)}" fill="${i % 2 ? '#fff4b8' : '#ffb703'}"/>`;
  $('#bSparks').innerHTML = sp;
  return st;
}

/* =================================================================
   ÉTAT DU JEU ET SAUVEGARDE
   ================================================================= */
let S = null;          // partie en cours (sauvegardée)
let draft = {};        // choix pendant la création de la compagnie
let current = 'home';  // écran affiché
let shopYard = null;   // chantier choisi dans la boutique
let buildId = null, buildDone = false;

function loadGame() {
  try { const raw = localStorage.getItem(SAVE_KEY); if (raw) { const o = JSON.parse(raw); if (o && o.company) return o; } } catch (e) { /* stockage indisponible */ }
  return null;
}
function saveGame() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { /* stockage indisponible */ } }

const countryBy = code => COUNTRIES.find(c => c.code === code);
function portById(id) { return PORT_INDEX[id] || null; }
const homePort = () => portById(S.portId);
function findModel(mid) { for (const y of Object.values(YARDS)) { const m = y.ships.find(s => s.id === mid); if (m) return { m, y }; } return null; }

/* =================================================================
   NAVIGATION ENTRE LES ÉCRANS
   ================================================================= */
const RENDER = {};
function show(id, arg) {
  current = id;
  const sheet = $('#hqPanel'); if (sheet) sheet.classList.remove('open');
  $$('.screen').forEach(s => s.classList.toggle('active', s.id === id));
  $('#' + id).scrollTop = 0;
  if (RENDER[id]) RENDER[id](arg);
}

const STEPS = ['Pays', 'Sièges', 'Compagnie', 'Chantier naval'];
function stepHead(el, step, backLabel, backFn, extra = '') {
  el.innerHTML = `<button class="back">← ${backLabel}</button>
    <div class="steps">${STEPS.map((s, i) => `<div class="s ${i + 1 < step ? 'done' : ''} ${i + 1 === step ? 'cur' : ''}"><i>${i + 1 < step ? '✓' : i + 1}</i><span>${s}</span></div>`).join('')}</div>
    ${extra || '<div class="hlogo">⚓ <span>Cruise Line Manager</span></div>'}`;
  el.querySelector('.back').onclick = backFn;
}

/* ---------------- 1. Accueil ---------------- */
RENDER.home = () => {
  const b = $('#btnContinue');
  if (S) { b.style.display = ''; b.textContent = `▶ Continuer la partie — ${S.company.name}`; }
  else b.style.display = 'none';
};
function startNewGame() { draft = { emblem: '⚓', color: '#e8622c', hqs: [] }; show('country'); }
const countryOfPort = id => COUNTRIES.find(c => c.ports.some(p => p.id === id));
/** Petites étiquettes des sièges choisis au début de la partie */
function draftHQChips() {
  return draft.hqs.map((id, i) => `<span class="hqchip">${i ? `Siège ${i + 1}` : '⭐ Principal'} : <b>${esc(portById(id).name)}</b><button data-rmhq="${id}" title="Retirer">✕</button></span>`).join('');
}
function continueGame() {
  closeModal();
  if (!S.fleet.length && !S.constructions.length) show('shop');
  else if (!S.fleet.length) show('build', S.constructions[S.constructions.length - 1].id);
  else show('hq');
}

/* ---------------- 2. Pays ---------------- */
RENDER.country = () => {
  $('#cgrid').innerHTML = COUNTRIES.map(c => `
    <button class="ccard ${draft.country === c.code ? 'sel' : ''}" data-c="${c.code}">
      <span class="flag">${flagSVG(c.code)}</span>
      <span><b>${c.name}</b><small>${c.desc}</small><span class="np">${c.ports.length} ports</span></span>
    </button>`).join('');
  const c = countryBy(draft.country);
  $('#cSum').innerHTML = (draft.hqs.length ? `<span class="chips">${draftHQChips()}</span>` : '')
    + (c ? `<span class="flag sm">${flagSVG(c.code)}</span><span>Pays : <b>${c.name}</b></span>` : `<span>Choisis un pays pour ton ${draft.hqs.length ? 'siège ' + (draft.hqs.length + 1) : 'premier siège'}</span>`);
  $('#cGo').disabled = !c;
};

/* ---------------- 3. Port d'attache ---------------- */
let portMap = null, portLayer = null, portMapCountry = null;
// Fond de carte océanique (Esri), utilisable sans clé
const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services/Ocean/';
const TILE_ATTR = 'Tiles &copy; Esri — GEBCO, NOAA, National Geographic, Garmin, HERE';
/* Noms en français sur la carte : le fond de carte n'a pas d'étiquettes,
   on écrit nous-mêmes les mers, les pays, les villes et les ports. */
const FR_SEAS = [
  ['Océan Atlantique', 38, -36], ['Océan Atlantique', 52, -22], ['Océan Pacifique', 28, -132], ['Mer Méditerranée', 34.6, 19.5],
  ['Mer du Nord', 56, 3.2], ['Mer Baltique', 56.2, 18.4], ['Manche', 50.15, -2.6], ['Golfe de Gascogne', 45.4, -4.6],
  ['Mer Tyrrhénienne', 39.9, 12.4], ['Mer Adriatique', 42.6, 15.6], ['Mer Ionienne', 37.4, 18.6], ['Mer Égée', 38.7, 25.1],
  ['Mer Ligure', 43.75, 8.7], ['Mer d’Alboran', 35.9, -3.4], ['Mer Celtique', 50.2, -8.4], ['Mer d’Irlande', 53.85, -5.4],
  ['Mer de Norvège', 66, 2], ['Mer Noire', 43.3, 34], ['Golfe de Botnie', 62.6, 20], ['Golfe de Finlande', 59.85, 26.3],
  ['Mer des Caraïbes', 15, -75], ['Golfe du Mexique', 25.4, -90], ['Mer de Barents', 73, 38], ['Mer des Sargasses', 28, -62],
  ['Skagerrak', 58.1, 9.3], ['Kattegat', 56.75, 11.55], ['Mer des Baléares', 40.2, 2.4], ['Mer Rouge', 21, 38],
  ['Océan Indien', -15, 78], ['Océan Austral', -58, 20], ['Océan Austral', -60, -100], ['Océan Atlantique Sud', -25, -18],
  ['Océan Pacifique', -20, -120], ['Océan Pacifique', 25, 160], ['Mer de Chine méridionale', 13, 114], ['Mer de Chine orientale', 29, 126],
  ['Mer de Tasman', -38, 160], ['Mer d’Arabie', 15, 64], ['Golfe du Bengale', 15, 88], ['Golfe Persique', 27, 51.5],
  ['Mer de Corail', -16, 155], ['Passage de Drake', -58.5, -64], ['Mer de Weddell', -70, -45], ['Mer du Groenland', 75, -5],
  ['Océan Arctique', 82, 0], ['Mer de Marmara', 40.75, 28.2],
];
const FR_COUNTRIES = [
  ['France', 46.6, 2.4], ['Espagne', 40.2, -3.7], ['Portugal', 39.6, -8.0], ['Italie', 42.8, 12.6], ['Allemagne', 51.0, 10.3],
  ['Royaume-Uni', 52.6, -1.6], ['Irlande', 53.2, -8.0], ['Belgique', 50.6, 4.6], ['Pays-Bas', 52.3, 5.7], ['Suisse', 46.8, 8.2],
  ['Autriche', 47.5, 14.5], ['Pologne', 52.0, 19.3], ['Tchéquie', 49.8, 15.4], ['Danemark', 56.1, 9.2], ['Norvège', 61.5, 9.0],
  ['Suède', 62.5, 15.5], ['Finlande', 63.5, 26.5], ['Estonie', 58.7, 25.6], ['Lettonie', 56.9, 25.0], ['Lituanie', 55.3, 24.0],
  ['Russie', 59, 42], ['Biélorussie', 53.6, 28.0], ['Ukraine', 49.0, 31.5], ['Grèce', 39.4, 22.0], ['Turquie', 39.0, 34.5],
  ['Croatie', 45.3, 15.9], ['Bosnie', 44.2, 17.8], ['Serbie', 44.0, 20.8], ['Hongrie', 47.2, 19.4], ['Roumanie', 45.9, 24.9],
  ['Bulgarie', 42.7, 25.3], ['Albanie', 41.1, 20.1], ['Slovaquie', 48.7, 19.6], ['Maroc', 31.8, -6.5], ['Algérie', 28.5, 2.6],
  ['Tunisie', 34.0, 9.5], ['Libye', 27.0, 17.0], ['Égypte', 26.8, 30.0], ['Islande', 64.9, -18.5], ['Groenland', 72, -40],
  ['États-Unis', 39.5, -98], ['Canada', 56, -100], ['Mexique', 23.5, -102.5], ['Cuba', 21.9, -79.2], ['Colombie', 4.5, -73.5],
  ['Venezuela', 7.5, -66], ['Panama', 8.4, -80.6], ['Honduras', 14.8, -86.8], ['Nicaragua', 12.9, -85.0], ['Guatemala', 15.6, -90.3],
  ['Haïti', 19.0, -72.5], ['Rép. dominicaine', 18.8, -70.4], ['Jamaïque', 18.1, -77.3], ['Bahamas', 24.4, -76.9],
  ['Brésil', -10, -52], ['Argentine', -36, -65], ['Chili', -28, -70.5], ['Pérou', -9.5, -75], ['Bolivie', -17, -64.5],
  ['Afrique du Sud', -30, 24], ['Namibie', -22.5, 17.5], ['Angola', -12, 17.5], ['Nigeria', 9.5, 8], ['Mali', 17, -3],
  ['Mauritanie', 20, -10.5], ['Sénégal', 14.4, -14.5], ['Soudan', 15.5, 30], ['Éthiopie', 9, 39.5], ['Kenya', 0.5, 38],
  ['Madagascar', -19.5, 46.7], ['Arabie saoudite', 24, 45], ['Iran', 32, 54], ['Inde', 22, 79], ['Pakistan', 29.5, 69.5],
  ['Chine', 33, 104], ['Mongolie', 46.5, 103], ['Japon', 36.5, 138.2], ['Corée du Sud', 36.4, 127.9], ['Vietnam', 16, 107.5],
  ['Thaïlande', 15.5, 101], ['Malaisie', 4.3, 102], ['Indonésie', -2, 114], ['Philippines', 12.5, 122.5], ['Australie', -25, 134],
  ['Nouvelle-Zélande', -41.5, 172.5], ['Antarctique', -78, 0], ['Antarctique', -80, -110],
  ['Kazakhstan', 48, 67], ['Oman', 20.5, 56.5], ['Yémen', 15.5, 47.5], ['Somalie', 6, 46],
];
const FR_CITIES = [
  ['Paris', 48.86, 2.35], ['Londres', 51.51, -0.13], ['Madrid', 40.42, -3.70], ['Rome', 41.90, 12.50], ['Berlin', 52.52, 13.40],
  ['Bruxelles', 50.85, 4.35], ['Amsterdam', 52.37, 4.90], ['Vienne', 48.21, 16.37], ['Varsovie', 52.23, 21.01], ['Prague', 50.08, 14.44],
  ['Budapest', 47.50, 19.04], ['Munich', 48.14, 11.58], ['Milan', 45.46, 9.19], ['Florence', 43.77, 11.25], ['Lyon', 45.76, 4.84],
  ['Toulouse', 43.60, 1.44], ['Nantes', 47.22, -1.55], ['Lille', 50.63, 3.06], ['Strasbourg', 48.57, 7.75], ['Séville', 37.39, -5.98],
  ['Genève', 46.20, 6.14], ['Zurich', 47.38, 8.54], ['Dublin', 53.35, -6.26], ['Glasgow', 55.86, -4.25], ['Manchester', 53.48, -2.24],
  ['Francfort', 50.11, 8.68], ['Cologne', 50.94, 6.96], ['Moscou', 55.76, 37.62], ['Saint-Pétersbourg', 59.94, 30.31], ['Riga', 56.95, 24.11],
  ['Tallinn', 59.44, 24.75], ['Vilnius', 54.69, 25.28], ['Athènes', 37.98, 23.73], ['Istanbul', 41.01, 28.98], ['Alger', 36.75, 3.06],
  ['Tunis', 36.81, 10.18], ['Le Caire', 30.04, 31.24], ['Casablanca', 33.57, -7.59], ['Bucarest', 44.43, 26.10], ['Belgrade', 44.79, 20.45],
  ['Sofia', 42.70, 23.32], ['Zagreb', 45.81, 15.98], ['Kyiv', 50.45, 30.52], ['Reykjavik', 64.15, -21.94], ['Washington', 38.90, -77.04],
  ['Boston', 42.36, -71.06], ['Philadelphie', 39.95, -75.17], ['Chicago', 41.88, -87.63], ['Montréal', 45.50, -73.57], ['Québec', 46.81, -71.21],
  ['Toronto', 43.65, -79.38], ['Ottawa', 45.42, -75.70], ['La Havane', 23.11, -82.37], ['Mexico', 19.43, -99.13], ['Houston', 29.76, -95.37],
  ['La Nouvelle-Orléans', 29.95, -90.07], ['Atlanta', 33.75, -84.39], ['Orlando', 28.54, -81.38], ['Panama', 8.98, -79.52],
  ['Saint-Domingue', 18.49, -69.93], ['Portland', 45.52, -122.68],
];
function addFrenchLabels(m, withPorts) {
  const lab = (name, lat, lng, type) => L.marker([lat, lng], { interactive: false, keyboard: false,
    icon: L.divIcon({ className: 'frlab ' + type, html: `<span>${esc(name)}</span>`, iconSize: [0, 0] }) }).addTo(m);
  FR_SEAS.forEach(([n, a, b]) => lab(n, a, b, 'sea'));
  FR_COUNTRIES.forEach(([n, a, b]) => lab(n, a, b, 'country'));
  FR_CITIES.forEach(([n, a, b]) => lab(n, a, b, 'city'));
  if (withPorts) ALL_PORTS.forEach(p => lab(p.name, p.lat, p.lng, 'port'));
  const upd = () => {
    const z = m.getZoom(), el = m.getContainer();
    el.classList.toggle('z-sea', z <= 8);
    el.classList.toggle('z-country', z >= 3 && z <= 7.5);
    el.classList.toggle('z-city', z >= 5.5);
    el.classList.toggle('z-port', z >= 4.5);
  };
  m.on('zoomend', upd);
  upd();
}
function makeMap(el, withPorts = true) {
  const m = L.map(el, { worldCopyJump: true, zoomSnap: 0.5, maxZoom: 12, minZoom: 2 });
  L.tileLayer(ESRI + 'World_Ocean_Base/MapServer/tile/{z}/{y}/{x}', { maxNativeZoom: 10, maxZoom: 12, attribution: TILE_ATTR }).addTo(m);
  // l'île privée de ta compagnie (inventée, elle n'existe pas sur le fond de carte)
  const isle = PORT_INDEX.monile;
  L.polygon([[24.36, -75.02], [24.37, -74.95], [24.33, -74.88], [24.27, -74.89], [24.24, -74.96], [24.28, -75.03]],
    { color: '#d9c38f', weight: 1, fillColor: '#f3e2b3', fillOpacity: 1, interactive: false }).addTo(m);
  L.polygon([[24.34, -74.99], [24.345, -74.95], [24.31, -74.92], [24.285, -74.97]],
    { color: '#6fbf73', weight: 0, fillColor: '#7cc77f', fillOpacity: 1, interactive: false }).addTo(m);
  isle.lat = 24.30; isle.lng = -74.95;
  addFrenchLabels(m, withPorts);
  return m;
}
/** L'île privée porte le nom de ta compagnie */
function updatePrivateIsland() {
  PORT_INDEX.monile.name = S ? `Île ${S.company.name}` : 'Mon île privée';
}

RENDER.port = () => {
  const c = countryBy(draft.country), n = draft.hqs.length;
  $('#pTitle').textContent = `Choisis tes sièges ${c.prep} (${n}/${MAX_HQ})`;
  $('#plist').innerHTML = c.ports.map(p => {
    const k = draft.hqs.indexOf(p.id);
    return `<button class="pcard ${k >= 0 ? 'sel' : ''}" data-p="${p.id}">
      <div class="row sb"><b>${p.name}</b>${k >= 0 ? `<span class="tag blue">${k ? 'Siège ' + (k + 1) : '⭐ Siège principal'}</span>` : `<span class="stars" title="Attractivité">${starsHTML(p.stars)}</span>`}</div>
      <small>${p.desc}</small>
      <div class="pmeta"><span class="tag blue">Attractivité ${p.stars}/5</span><span class="tag">Taxe portuaire : ${p.tax} € / passager</span></div>
    </button>`;
  }).join('');
  $('#pSum').innerHTML = n
    ? `<span class="chips">${draftHQChips()}</span>${n < MAX_HQ ? '<button class="btn sm ghost" id="otherCountry">🌍 Siège dans un autre pays</button>' : ''}`
    : `<span>Clique sur un port pour en faire ton siège principal (jusqu’à ${MAX_HQ} sièges)</span>`;
  $('#pGo').disabled = !n;
  $('#pGo').textContent = n ? `Continuer avec ${n} siège${n > 1 ? 's' : ''} →` : 'Continuer →';
  drawPortMap(c);
};
function drawPortMap(c) {
  if (!window.L) { $('#pmap').classList.add('nomap'); $('#pmap').textContent = 'Carte indisponible (pas de connexion internet) — choisis dans la liste.'; return; }
  if (!portMap) { portMap = makeMap('pmap', false);portLayer = L.layerGroup().addTo(portMap); }
  portLayer.clearLayers();
  c.ports.forEach(p => {
    const sel = draft.hqs.includes(p.id);
    L.circleMarker([p.lat, p.lng], { radius: sel ? 11 : 8, color: '#fff', weight: 2.5, fillColor: sel ? '#e8622c' : '#13305a', fillOpacity: 1 })
      .bindTooltip(p.name, { permanent: true, direction: 'right', offset: [10, 0], className: 'ptip' + (sel ? ' sel' : '') })
      .on('click', () => selectPort(p.id, true))
      .addTo(portLayer);
  });
  setTimeout(() => {
    portMap.invalidateSize();
    if (portMapCountry !== c.code) {
      portMapCountry = c.code;
      portMap.fitBounds(L.latLngBounds(c.ports.map(p => [p.lat, p.lng])), { padding: [60, 60], maxZoom: 8 });
    }
  }, 30);
}
function selectPort(id, fromMap) {
  // un clic ajoute ou retire le port de la liste des sièges (3 maximum)
  if (draft.hqs.includes(id)) draft.hqs = draft.hqs.filter(x => x !== id);
  else if (draft.hqs.length < MAX_HQ) draft.hqs.push(id);
  else toast(`Tu as déjà choisi ${MAX_HQ} sièges : retire-en un pour en choisir un autre.`);
  draft.portId = draft.hqs[0] || null;
  RENDER.port();
  if (fromMap) { const el = $(`.pcard[data-p="${id}"]`); if (el) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
}

/* ---------------- 4. Nom de la compagnie ---------------- */
RENDER.company = () => {
  $('#cname').value = draft.name || '';
  $('#nameErr').textContent = '';
  $('#emblems').innerHTML = EMBLEMS.map(e => `<button class="${draft.emblem === e ? 'on' : ''}" data-e="${e}">${e}</button>`).join('');
  $('#colors').innerHTML = COLORS.map(c => `<button class="${draft.color === c ? 'on' : ''}" data-col="${c}" style="background:${c}" title="${c}"></button>`).join('');
  renderPreview();
  setTimeout(() => $('#cname').focus(), 50);
};
function renderPreview() {
  const nm = (draft.name || '').trim();
  $('#preview').innerHTML = `
    <div class="pv-top"><div class="pv-logo" style="background:${draft.color}">${draft.emblem}</div>
      <div><div class="pv-name">${esc(nm || 'Ta compagnie')}</div><div class="pv-sub">Compagnie de croisières</div></div></div>
    ${draft.hqs.map((id, i) => { const c = countryOfPort(id); return `<div class="pv-info"><span class="flag sm">${flagSVG(c.code)}</span><span>${i ? 'Siège ' + (i + 1) : '⭐ Siège principal'} : <b>${esc(portById(id).name)}</b>, ${c.name}</span></div>`; }).join('')}
    <div class="pv-sea">${shipSVG(250, draft.color)}</div>`;
  $('#coSum').innerHTML = nm ? `<span>Compagnie : <b>${esc(nm)}</b></span>` : 'Donne un nom à ta compagnie';
  $('#coGo').disabled = nm.length < 2;
}
function foundCompany() {
  const nm = ($('#cname').value || '').trim();
  if (nm.length < 2) { $('#nameErr').textContent = 'Le nom doit contenir au moins 2 caractères.'; return; }
  S = {
    v: 1, country: countryOfPort(draft.hqs[0]).code, portId: draft.hqs[0], hqs: draft.hqs.slice(0, MAX_HQ),
    company: { name: nm, emblem: draft.emblem, color: draft.color },
    cash: START_CASH, constructions: [], fleet: [], seq: 1, founded: Date.now(), paxTotal: 0, revenue: 0,
  };
  saveGame();
  updatePrivateIsland();
  hqFitted = false;
  shopYard = null;
  toast(`🎉 La compagnie <b>${esc(nm)}</b> est fondée ! Direction la boutique pour commander ton premier paquebot.`, 'good');
  show('shop');
}

/* ---------------- 5. Boutique : chantiers navals ---------------- */
RENDER.shop = () => {
  const first = !S.fleet.length && !S.constructions.length;
  const cash = `<div class="hcash"><span>Trésorerie</span><b>${fmtM(S.cash)}</b></div>`;
  if (first) stepHead($('#shopHead'), 4, 'Compagnie', () => show('company'), cash);
  else {
    $('#shopHead').innerHTML = `<button class="back">← Retour au siège</button><div class="spacer"></div><div class="hlogo">🛒 <span>Boutique</span></div>${cash}`;
    $('#shopHead .back').onclick = () => show('hq');
  }
  $('#yards').innerHTML = Object.values(YARDS).map(y => `
    <button class="yard ${shopYard === y.id ? 'sel' : ''}" data-yard="${y.id}">
      <div class="yart">${yardArt(y)}<span class="flag">${flagSVG(y.country)}</span><span class="chk">✓ Choisi</span></div>
      <div class="yb"><b>Chantier naval de ${y.name}</b><div class="where">${y.where}</div><div class="ytag">${y.tag}</div>
        <ul>${y.perks.map(p => `<li>${p}</li>`).join('')}</ul></div>
    </button>`).join('');
  renderCatalog();
};
function renderCatalog() {
  const box = $('#catalog');
  if (!shopYard) { box.innerHTML = '<div class="pickyard">👆 Choisis d’abord un chantier naval : Saint-Nazaire ou Turku</div>'; return; }
  const y = YARDS[shopYard];
  box.innerHTML = `
    <div class="cathead"><h2>Catalogue du chantier de ${y.name}</h2><div class="cashbox"><span>Trésorerie</span><b>${fmtM(S.cash)}</b></div></div>
    <div class="rules">⏱ <b>Temps de construction</b> : moins de 100 m → <b>1 min</b> · de 100 à 200 m → <b>2 min</b> · de 200 à 300 m → <b>3 min</b> · de 300 à 400 m → <b>4 min</b>.
      Ensuite, le navire navigue jusqu’au port de livraison que tu choisis (ton siège, ${esc(homePort().name)}, ou n’importe quel autre port).</div>
    <div class="sgrid">${y.ships.map(m => shipCard(m)).join('')}</div>`;
}
function shipCard(m) {
  const mins = buildMinutes(m.len), can = S.cash >= m.price;
  return `<div class="scard">
    <div class="sview"><span class="len">${m.len} m</span>${shipSVG(m.len, S.company.color, { style: m.style, attrs: `style="width:${(m.len / 400 * 92).toFixed(1)}%"` })}${m.style === 'mega' ? '<span class="mega">⭐ MÉGA-PAQUEBOT</span>' : ''}</div>
    <div class="sbody">
      <div class="row sb"><b class="sname">${m.model}</b><span class="tag time">⏱ ${mins} min de construction</span></div>
      <div class="sdesc">${m.desc}</div>
      <div class="specs"><div><span>Longueur</span><b>${m.len} m</b></div><div><span>Passagers</span><b>${fmtN(m.pax)}</b></div><div><span>Ponts</span><b>${Math.round(m.len / 20)}</b></div></div>
      <div class="row sb"><div class="price">${fmtM(m.price)}</div><button class="go sm" data-buy="${m.id}" ${can ? '' : 'disabled'}>${can ? 'Commander' : 'Fonds insuffisants'}</button></div>
    </div></div>`;
}
/* Noms de navires : le premier porte le nom du modèle, les suivants reçoivent un vrai nom de baptême */
const SHIP_FIRST = ['Étoile', 'Perle', 'Reine', 'Princesse', 'Belle', 'Aurore', 'Sirène', 'Lumière', 'Brise', 'Harmonie',
  'Symphonie', 'Odyssée', 'Splendeur', 'Merveille', 'Liberté', 'Fantaisie', 'Majesté', 'Splendide', 'Émeraude', 'Saphir',
  'Corail', 'Azur', 'Mistral', 'Alizé', 'Boréale', 'Horizon', 'Rêve', 'Légende', 'Magie', 'Mélodie', 'Caravelle', 'Escapade'];
const SHIP_SECOND = ['des Mers', 'du Sud', 'des Océans', 'du Nord', 'des Caraïbes', 'du Pacifique', 'de l’Atlantique',
  'des Îles', 'du Soleil', 'des Étoiles', 'de Méditerranée', 'des Vents', 'du Large', 'des Lagons', 'd’Azur', 'des Tropiques',
  'du Levant', 'des Glaces', 'de la Baltique', 'des Fjords'];
function usedShipNames() { return new Set(S.fleet.concat(S.constructions).map(s => s.name.toLowerCase())); }
/** Tire au sort un nom de baptême qui n'est pas déjà pris par un de tes navires */
function randomShipName(avoid = '') {
  const used = usedShipNames();
  for (let i = 0; i < 500; i++) {
    const n = SHIP_FIRST[Math.floor(Math.random() * SHIP_FIRST.length)] + ' ' + SHIP_SECOND[Math.floor(Math.random() * SHIP_SECOND.length)];
    if (!used.has(n.toLowerCase()) && n !== avoid) return n;
  }
  return 'Navire ' + (S.fleet.length + S.constructions.length + 1);
}
function defaultShipName(m) {
  return usedShipNames().has(m.model.toLowerCase()) ? randomShipName() : m.model;
}
function openOrder(mid) {
  const { m, y } = findModel(mid);
  const mins = buildMinutes(m.len);
  openModal(`
    <h2>Commander un ${m.model}</h2>
    <p>Au chantier naval de <b>${y.name}</b> · ${m.len} m · ${fmtN(m.pax)} passagers</p>
    <div class="mship">${shipSVG(m.len, S.company.color, { style: m.style })}</div>
    <label class="fld" for="shipName">Nom de ton navire</label>
    <div class="namerow"><input id="shipName" type="text" maxlength="28" value="${esc(defaultShipName(m))}" autocomplete="off"><button class="dice" id="shipDice" title="Un autre nom au hasard">🎲</button></div>
    <div class="err" id="shipErr"></div>
    <div class="osum">
      <div class="row sb"><span>Prix</span><b>${fmtM(m.price)}</b></div>
      <div class="row sb"><span>Trésorerie après l’achat</span><b>${fmtM(S.cash - m.price)}</b></div>
      <div class="row sb"><span>Durée de construction</span><b>⏱ ${mins} minute${mins > 1 ? 's' : ''}</b></div>
    </div>
    <label class="fld" for="deliverTo">Siège de livraison (le navire y est rattaché et y rentre lors d’un rappel)</label>
    <select id="deliverTo" class="portsel">${hqList().map((id, i) => `<option value="${id}">${i ? '🏢 Siège ' + (i + 1) : '⭐ Siège principal'} : ${esc(portById(id).name)}</option>`).join('')}</select>
    <div class="row end" style="margin-top:16px"><button class="btn ghost" data-close>Annuler</button><button class="go" id="confirmOrder">Confirmer la commande</button></div>`);
  const inp = $('#shipName');
  inp.focus(); inp.select();
  const confirm = () => {
    const name = inp.value.trim();
    if (!name) { $('#shipErr').textContent = 'Donne un nom à ton navire.'; return; }
    if (usedShipNames().has(name.toLowerCase())) { $('#shipErr').textContent = 'Tu as déjà un navire qui porte ce nom : choisis-en un autre (ou clique sur 🎲).'; return; }
    placeOrder(m, y, name, $('#deliverTo').value);
  };
  $('#shipDice').onclick = () => { inp.value = randomShipName(inp.value); $('#shipErr').textContent = ''; };
  $('#confirmOrder').onclick = confirm;
  inp.onkeydown = e => { if (e.key === 'Enter') confirm(); };
}
/** Liste déroulante de tous les ports, classés par pays */
function portOptions(selected) {
  const groups = {};
  ALL_PORTS.forEach(p => { (groups[p.land] = groups[p.land] || []).push(p); });
  return Object.keys(groups).sort((a, b) => a.localeCompare(b, 'fr')).map(land =>
    `<optgroup label="${esc(land)}">${groups[land].map(p => `<option value="${p.id}" ${p.id === selected ? 'selected' : ''}>${esc(p.name)}${p.id === S.portId ? ' (⭐ siège)' : isHQ(p.id) ? ' (siège)' : ''}</option>`).join('')}</optgroup>`).join('');
}
function placeOrder(m, y, name, deliverTo) {
  if (S.cash < m.price) return;
  const now = Date.now();
  const c = {
    id: 's' + (S.seq++), name, model: m.model, style: m.style, yard: y.id, len: m.len, pax: m.pax, price: m.price, color: S.company.color,
    deliverTo: isHQ(deliverTo) ? deliverTo : S.portId,
    base: isHQ(deliverTo) ? deliverTo : S.portId,           // siège de rattachement du navire
    orderedAt: now, readyAt: now + buildMinutes(m.len) * 60000,
  };
  S.cash -= m.price;
  S.constructions.push(c);
  saveGame();
  closeModal();
  show('build', c.id);
}

/* ---------------- 6. Construction ---------------- */
RENDER.build = cid => {
  buildId = cid; buildDone = false;
  const c = S.constructions.find(x => x.id === cid) || S.fleet.find(x => x.id === cid);
  if (!c) { show('hq'); return; }
  const y = YARDS[c.yard];
  $('#bwrap').innerHTML = `
    <div class="bhead">
      <div><div class="kicker">Chantier naval de ${y.name} · ${countryBy(y.country).name}</div>
        <h1 id="bTitle">Construction du <span>${esc(c.name)}</span></h1>
        <div class="bsub">${c.model} · ${c.len} m · ${fmtN(c.pax)} passagers · livraison à : ${esc(portById(c.deliverTo || S.portId).name)}</div></div>
      <button class="ghostd" id="bToHQ">Aller au siège en attendant →</button>
    </div>
    <div class="yardscene">${buildScene(y)}</div>
    <div id="bInfo">
      <div class="bstep" id="bStep"></div>
      <div class="bstat"><div><div class="lbl">Temps restant</div><div class="timer" id="bTimer">–:––</div></div><div class="pct" id="bPct">0 %</div></div>
      <div class="pbar"><i id="bBar"></i></div>
      <div class="stages" id="bStages"></div>
    </div>`;
  $('#bToHQ').onclick = () => show('hq');
  updateBuild();
};
function updateBuild() {
  if (buildDone || !$('#bShip')) return;
  const c = S.constructions.find(x => x.id === buildId);
  if (!c) { const f = S.fleet.find(x => x.id === buildId); if (f) showBuildDone(f); return; }
  const now = Date.now(), p = clamp((now - c.orderedAt) / (c.readyAt - c.orderedAt), 0, 1);
  $('#bTimer').textContent = mmss(c.readyAt - now);
  $('#bPct').textContent = Math.floor(p * 100) + ' %';
  $('#bBar').style.width = (p * 100).toFixed(2) + '%';
  const si = drawBuildScene(c, p);
  $('#bStep').innerHTML = `Étape ${si + 1}/9 : <b>${STAGES[si].name}</b>`;
  $('#bStages').innerHTML = STAGES.map((s, i) => `<div class="stage ${i < si ? 'done' : ''} ${i === si ? 'cur' : ''}"><i>${i < si ? '✓' : i + 1}</i>${s.name}</div>`).join('');
}
function showBuildDone(f) {
  buildDone = true;
  const y = YARDS[f.yard], v = f.voyage, port = portById((v && v.to) || S.portId);
  drawBuildScene(f, 1);
  $('#bShip').innerHTML = '';
  $('#bTug').innerHTML = '';
  $('#bTitle').innerHTML = `Le <span>${esc(f.name)}</span> est terminé !`;
  $('#bToHQ').style.display = 'none';
  const sec = v ? Math.round((v.end - v.start) / 1000) : 0;
  $('#bInfo').innerHTML = `
    <div class="donebox">
      <div class="big">🎉 Mise à l’eau réussie !</div>
      <p>Le <b>${esc(f.name)}</b> quitte le chantier naval de ${y.name} et met le cap sur <b>${esc(port.name)}</b>.</p>
      ${v ? `<div class="facts">
        <div><span>Trajet</span><b>${y.name} → ${esc(port.name)}</b></div>
        <div><span>Distance</span><b>${fmtN(v.nm)} milles</b></div>
        <div><span>En vrai</span><b>≈ ${seaDays(v.nm)} jour${seaDays(v.nm) > 1 ? 's' : ''} de mer</b></div>
        <div><span>Dans le jeu</span><b>${sec < 60 ? sec + ' s' : mmss(sec * 1000).replace(':', ' min ') + ' s'}</b></div>
      </div>` : ''}
      <button class="go" id="bFollow">🧭 Suivre le voyage sur la carte →</button>
    </div>`;
  $('#bFollow').onclick = () => show('hq', { follow: f.id });
  confetti();
}

/* ---------------- 7. Siège de la compagnie ---------------- */
let hqMap = null, hqLayer = null, hqFitted = false, voyLayers = {}, followId = null, rafOn = false;

RENDER.hq = (arg = {}) => {
  if (arg.follow) followId = arg.follow;
  renderHQ();
};
function renderHQ() {
  const port = homePort(), country = countryBy(S.country);
  $('#hqLogo').textContent = S.company.emblem;
  $('#hqLogo').style.background = S.company.color;
  $('#hqName').textContent = S.company.name;
  $('#hqSub').textContent = `Siège : ${port.name} · ${country.name}`;
  updateHQStats();

  const atSea = S.fleet.filter(f => f.status === 'voyage');
  const cruising = S.fleet.filter(f => f.status === 'cruise');
  const waiting = S.fleet.filter(f => f.status === 'port');
  // Un navire livré DOIT recevoir son itinéraire : gros rappel en haut du panneau
  let h = waiting.map(f => f.itinerary ? `
    <div class="alert"><div><b>⏸️ Le ${esc(f.name)} est à l’arrêt</b><small>À quai à ${esc(portById(shipAt(f)).name)}. Son itinéraire est gardé : ${esc(itinSummary(f.itinerary.stops, f.itinerary.from || shipAt(f), f.itinerary.loop !== false))}</small></div>
      <button class="go sm" data-relaunch="${f.id}">▶ Relancer</button></div>` : `
    <div class="alert"><div><b>⚠️ Le ${esc(f.name)} attend son itinéraire !</b><small>Il est à quai à ${esc(portById(shipAt(f)).name)}. Choisis ses escales pour lancer sa prochaine croisière.</small></div>
      <button class="go sm" data-itin="${f.id}">🗺️ Créer</button></div>`).join('');
  h += `<button class="go big" id="hqShop2">🛒 Commander un nouveau navire</button>`;
  if (S.constructions.length) {
    h += '<h3>🏗️ En construction</h3>' + S.constructions.map(c => `
      <div class="bcard">
        <div class="row sb"><b>${esc(c.name)}</b><span class="tag">Chantier de ${YARDS[c.yard].name}</span></div>
        <div class="small muted">${c.model} · ${c.len} m · ${fmtN(c.pax)} passagers</div>
        <div class="pbar light"><i data-cbar="${c.id}"></i></div>
        <div class="row sb small"><span>Prêt dans <b data-ctime="${c.id}">–:––</b></span><button class="btn sm" data-watch="${c.id}">Voir le chantier</button></div>
      </div>`).join('');
  }
  if (cruising.length) {
    h += '<h3>🛳️ En croisière</h3>' + cruising.map(f => `
      <div class="fcard voy" data-follow="${f.id}" title="Suivre sur la carte">
        <div class="fship">${shipSVG(f.len, f.color, { style: f.style })}</div>
        <div class="finfo"><b>${esc(f.name)}</b>
          <div class="small muted itsum">${f.cruise.loop === false ? '➡️ ' : '🔁 '}${esc(itinSummary(f.cruise.stops, cruiseFrom(f.cruise), f.cruise.loop !== false))}</div>
          <div class="small phase" data-cphase="${f.id}">…</div>
          <div class="pbar light sea"><i data-crbar="${f.id}"></i></div>
          <div class="small muted">Croisière n°${f.cruise.n} · ${f.cruise.nights} nuits · ${fmtN(f.cruise.pax)} passagers à bord · recette à l’arrivée : <b class="pos">+${fmtM(revenueM(f.cruise.pax, f.cruise.nights))}</b></div>
          <div class="small muted">Déjà gagné : ${fmtM(f.earned || 0)} · ${fmtN(f.paxCarried || 0)} passagers transportés</div>
          <div class="row" style="margin-top:7px"><button class="btn sm ghost" data-itin="${f.id}">✏️ Itinéraire</button><button class="btn sm ghost sell" data-sell="${f.id}">💰 Vendre</button></div>
        </div>
      </div>`).join('');
  }
  if (atSea.length) {
    h += `<h3>🧭 En route</h3>` + atSea.map(f => `
      <div class="fcard voy" data-follow="${f.id}" title="Suivre sur la carte">
        <div class="fship">${shipSVG(f.len, f.color, { style: f.style })}</div>
        <div class="finfo"><b>${esc(f.name)}</b>
          <div class="small muted">${f.voyage.reposition ? '🧭 Trajet à vide : ' + esc(portById(f.voyage.from).name) : '🏗️ Livraison : ' + YARDS[f.yard].name} → ${esc(portById(f.voyage.to || S.portId).name)} · ${fmtN(f.voyage.nm)} milles</div>
          <div class="pbar light sea"><i data-vbar="${f.id}"></i></div>
          <div class="small">Arrivée dans <b data-vtime="${f.id}">–:––</b></div>
        </div>
      </div>`).join('');
  }
  if (waiting.length) {
    h += `<h3>⚓ À quai (${waiting.length})</h3>` + waiting.map(f => `
      <div class="fcard">
        <div class="fship">${shipSVG(f.len, f.color, { style: f.style })}</div>
        <div class="finfo"><b>${esc(f.name)}</b>
          <div class="small muted">${f.model} · ${f.len} m · ${fmtN(f.pax)} passagers · à ${esc(portById(shipAt(f)).name)}</div>
          <div class="tags">${f.itinerary ? '<span class="tag blue">Itinéraire gardé</span>' : '<span class="tag warn">Itinéraire à créer</span>'}<span class="tag">Construit à ${YARDS[f.yard].name}</span></div>
          <div class="row" style="margin-top:7px">${f.itinerary ? `<button class="btn sm" data-relaunch="${f.id}">▶ Relancer</button><button class="btn sm ghost" data-itin="${f.id}">✏️ Modifier</button>` : `<button class="btn sm" data-itin="${f.id}">🗺️ Créer son itinéraire</button>`}<button class="btn sm ghost sell" data-sell="${f.id}">💰 Vendre</button></div>
        </div>
      </div>`).join('');
  }
  if (!S.fleet.length) h += `<div class="empty" style="margin-top:14px">Aucun navire en service pour l’instant.${S.constructions.length ? ' Ton premier paquebot est encore au chantier !' : ' Commande ton premier paquebot à la boutique.'}</div>`;
  // iPhone : la flotte s'affiche dans un panneau qui glisse du bas (titre + bouton fermer)
  $('#hqPanel').innerHTML = `<div class="sheethead"><b>🚢 Ma flotte</b><button id="sheetClose" aria-label="Fermer">✕</button></div>` + h;
  $('#hqShop2').onclick = () => show('shop');
  renderHQMap();
  updateHQTimers();
}
function updateHQStats() {
  const st = (l, v) => `<div class="st"><span>${l}</span><b>${v}</b></div>`;
  $('#hqStats').innerHTML = st('Trésorerie', fmtM(S.cash)) + st('Navires', S.fleet.length) + st('En croisière', S.fleet.filter(f => f.status === 'cruise').length)
    + st('Passagers', fmtN(S.paxTotal || 0)) + st('Recettes', fmtM(S.revenue || 0)) + st('En chantier', S.constructions.length);
  // version téléphone : les chiffres clés dans une petite bande sous le titre
  const m = (i, l, v) => `<div><span>${i} ${l}</span><b>${v}</b></div>`;
  $('#mobCash').innerHTML = m('💶', 'Trésorerie', fmtM(S.cash)) + m('🚢', 'Navires', S.fleet.length) + m('🧳', 'Passagers', fmtN(S.paxTotal || 0)) + m('📈', 'Recettes', fmtM(S.revenue || 0));
  // pastille rouge sur le bouton quand des navires attendent un itinéraire
  const waiting = S.fleet.filter(f => f.status === 'port' && !f.itinerary).length, badge = $('#fabBadge');
  if (badge) { badge.hidden = !waiting; badge.textContent = waiting; }
}

/* ---------------- iPhone : panneau de la flotte et grand menu ---------------- */
function openFleetSheet() { closeModal(); $('#hqPanel').classList.add('open'); $('#hqPanel').scrollTop = 0; }
function closeFleetSheet() { $('#hqPanel').classList.remove('open'); }
function openMobileMenu() {
  const waiting = S.fleet.filter(f => f.status === 'port' && !f.itinerary);
  const k = (i, l, v) => `<div class="mstat"><span>${i} ${l}</span><b>${v}</b></div>`;
  const item = (id, ico, title, sub, cls = '') => `<button class="mitem ${cls}" data-m="${id}"><i>${ico}</i><b>${title}</b><small>${sub}</small></button>`;
  openModal(`
    <div class="mhead"><div class="pv-logo" style="background:${S.company.color}">${S.company.emblem}</div>
      <div><div class="mname">${esc(S.company.name)}</div><div class="small muted">⭐ Siège : ${esc(homePort().name)}</div></div></div>
    <div class="mstats">${k('💶', 'Trésorerie', fmtM(S.cash))}${k('🚢', 'Navires', S.fleet.length)}${k('🧳', 'Passagers', fmtN(S.paxTotal || 0))}${k('📈', 'Recettes', fmtM(S.revenue || 0))}</div>
    ${waiting.length ? `<button class="mwarn" data-m="fleet">⚠️ ${waiting.length} navire${waiting.length > 1 ? 's attendent' : ' attend'} un itinéraire — voir</button>` : ''}
    <div class="mgrid">
      ${item('fleet', '🚢', 'Ma flotte', 'Navires, croisières, itinéraires')}
      ${item('shop', '🛒', 'Boutique', 'Commander un paquebot', 'acc')}
      ${item('port', '⚓', 'Mon port', 'Plan du port et des quais')}
      ${item('island', '🏝️', 'Mon île', 'Le quai de ton île privée')}
      ${item('hqs', '🏢', 'Mes sièges', `${hqList().length}/${MAX_HQ} sièges`)}
      ${item('recall', '🛑', 'Rappel général', 'Tous au siège principal', 'red')}
      ${item('edit', '✏️', 'Ma compagnie', 'Nom, logo et couleur')}
      ${item('home', '🏠', 'Accueil', 'Écran titre')}
    </div>
    <button class="mreset" data-m="reset">🔄 Nouvelle partie</button>`);
  $('#modalRoot').onclick = e => {
    const b = e.target.closest('[data-m]');
    if (!b) return;
    const a = b.dataset.m;
    $('#modalRoot').onclick = null;
    if (a === 'fleet') openFleetSheet();
    else if (a === 'shop') { closeModal(); show('shop'); }
    else if (a === 'port') openPortPlan();
    else if (a === 'island') openIslandView();
    else if (a === 'hqs') askMoveHQ();
    else if (a === 'recall') askRecallAll();
    else if (a === 'edit') openEditCompany();
    else if (a === 'home') { closeModal(); show('home'); }
    else if (a === 'reset') { openMenu(); $('#mReset').click(); }
  };
}
function updateHQTimers() {
  const now = Date.now();
  S.constructions.forEach(c => {
    const p = clamp((now - c.orderedAt) / (c.readyAt - c.orderedAt), 0, 1);
    const b = $(`[data-cbar="${c.id}"]`), t = $(`[data-ctime="${c.id}"]`);
    if (b) b.style.width = (p * 100).toFixed(1) + '%';
    if (t) t.textContent = mmss(c.readyAt - now);
  });
  S.fleet.filter(f => f.status === 'voyage').forEach(f => {
    const v = f.voyage, p = clamp((now - v.start) / (v.end - v.start), 0, 1);
    const b = $(`[data-vbar="${f.id}"]`), t = $(`[data-vtime="${f.id}"]`);
    if (b) b.style.width = (p * 100).toFixed(1) + '%';
    if (t) t.textContent = mmss(v.end - now);
  });
  S.fleet.filter(f => f.status === 'cruise').forEach(f => {
    const cr = f.cruise, p = clamp((now - cr.start) / (cr.end - cr.start), 0, 1);
    const b = $(`[data-crbar="${f.id}"]`), t = $(`[data-cphase="${f.id}"]`);
    if (b) b.style.width = (p * 100).toFixed(1) + '%';
    if (t) t.innerHTML = cruisePhaseText(cr, now);
  });
}
function renderHQMap() {
  if (!window.L) { const m = $('#hqMap'); m.classList.add('nomap'); m.textContent = 'Carte indisponible (pas de connexion internet).'; return; }
  if (!hqMap) { hqMap = makeMap('hqMap'); hqLayer = L.layerGroup().addTo(hqMap); }
  hqLayer.clearLayers();
  voyLayers = {};
  const port = homePort();
  // Chantiers navals
  Object.values(YARDS).forEach(y => {
    const busy = S.constructions.some(c => c.yard === y.id);
    L.marker([y.lat, y.lng], { icon: L.divIcon({ className: '', html: `<div class="yardpin ${busy ? 'busy' : ''}">🏗️</div>`, iconSize: [34, 34], iconAnchor: [17, 17] }) })
      .bindTooltip(`<b>Chantier naval de ${y.name}</b>${busy ? '<br>Construction en cours…' : ''}`, { direction: 'top', offset: [0, -16] })
      .on('click', () => { const c = S.constructions.find(x => x.yard === y.id); if (c) show('build', c.id); })
      .addTo(hqLayer);
  });
  // Sièges (jusqu'à 3) + navires à quai
  hqList().forEach((id, i) => {
    const p = portById(id);
    L.marker([p.lat, p.lng], { zIndexOffset: 1000, icon: L.divIcon({ className: '', html: `<div class="hqpin ${i ? 'second' : ''}" style="background:${S.company.color}">${S.company.emblem}</div>`, iconSize: [40, 40], iconAnchor: [20, 20] }) })
      .bindTooltip(`<b>${esc(S.company.name)}</b><br>${i ? 'Siège' : '⭐ Siège principal'} : ${esc(p.name)}<br><i>Clique pour voir le plan du port</i>`, { direction: 'top', offset: [0, -20] })
      .on('click', () => openPortPlan(id))
      .addTo(hqLayer);
  });
  // Navires à quai (au siège ou dans un autre port après un aller simple)
  const byPort = {};
  S.fleet.filter(f => f.status === 'port').forEach(f => { (byPort[shipAt(f)] = byPort[shipAt(f)] || []).push(f); });
  Object.entries(byPort).forEach(([pid, ships]) => {
    const p = portById(pid);
    L.marker([p.lat, p.lng], { zIndexOffset: 1100, icon: L.divIcon({ className: '', html: `<div class="fleetpin">🚢 ${ships.length}</div>`, iconSize: [52, 24], iconAnchor: [-16, 34] }) })
      .bindTooltip(`À quai à <b>${esc(p.name)}</b> : ${ships.map(s => esc(s.name)).join(', ')}`, { direction: 'top' }).addTo(hqLayer);
  });
  // Navires en route (livraison ou croisière) : trajet en pointillés + sillage + navire qui avance
  S.fleet.filter(f => f.status === 'voyage' || f.status === 'cruise').forEach(f => {
    const cruise = f.status === 'cruise';
    const route = L.polyline(shipPath(f), { color: cruise ? f.color : '#13305a', weight: 2.5, opacity: .65, dashArray: '6 8' }).addTo(hqLayer);
    if (cruise) f.cruise.stops.forEach((id, i) => {
      const p = portById(id);
      L.marker([p.lat, p.lng], { icon: L.divIcon({ className: '', html: `<div class="stopnum sm">${i + 1}</div>`, iconSize: [20, 20], iconAnchor: [10, 10] }) })
        .bindTooltip(`Escale ${i + 1} du ${esc(f.name)} : <b>${esc(p.name)}</b>`, { direction: 'top', offset: [0, -10] }).addTo(hqLayer);
    });
    const trail = L.polyline([], { color: f.color, weight: 4, opacity: .9 }).addTo(hqLayer);
    const marker = L.marker(shipPath(f)[0], { zIndexOffset: 1200, icon: L.divIcon({ className: '', html: `<div class="vship"><div class="rot">${topShipSVG(f.color, f.len)}</div></div>`, iconSize: [56, 56], iconAnchor: [28, 28] }) })
      .bindTooltip(cruise ? `<b>${esc(f.name)}</b><br>Croisière n°${f.cruise.n} · ${f.cruise.nights} nuits` : `<b>${esc(f.name)}</b><br>En route vers ${esc(portById(f.voyage.to || S.portId).name)}`, { direction: 'top', offset: [0, -18] })
      .addTo(hqLayer);
    voyLayers[f.id] = { route, trail, marker };
  });
  setTimeout(() => {
    hqMap.invalidateSize();
    const fol = followId && S.fleet.find(f => f.id === followId && shipPath(f));
    if (fol) {
      hqMap.fitBounds(L.latLngBounds(shipPath(fol)), { padding: [50, 50], maxZoom: 8 });
      followId = null; hqFitted = true;
    } else if (!hqFitted) {
      const pts = [[port.lat, port.lng], ...Object.values(YARDS).map(y => [y.lat, y.lng])];
      hqMap.fitBounds(L.latLngBounds(pts), { padding: [50, 50], maxZoom: 6 });
      hqFitted = true;
    }
  }, 40);
  animateVoyages();
  startAnim();
}
/* ---------------- Vente d'un navire ---------------- */
/** Prix d'achat d'un navire (anciennes sauvegardes : on le retrouve dans le catalogue) */
function shipPrice(f) {
  if (f.price) return f.price;
  for (const y of Object.values(YARDS)) { const m = y.ships.find(x => x.model === f.model); if (m) return m.price; }
  return 100;
}
/** Valeur de revente : 75 % du prix neuf, −1 % par croisière effectuée (40 % minimum) */
const sellValue = f => Math.round(shipPrice(f) * clamp(0.75 - 0.01 * (f.cruises || 0), 0.4, 0.75));
function askSell(id) {
  const f = S.fleet.find(x => x.id === id);
  if (!f || f.status === 'voyage') return;
  const v = sellValue(f);
  openModal(`<h2>Vendre le ${esc(f.name)} ?</h2>
    <div class="mship">${shipSVG(f.len, f.color, { style: f.style })}</div>
    <div class="osum">
      <div class="row sb"><span>Prix d’achat</span><b>${fmtM(shipPrice(f))}</b></div>
      <div class="row sb"><span>Croisières effectuées</span><b>${f.cruises || 0}</b></div>
      <div class="row sb"><span>Prix de vente</span><b class="pos">+ ${fmtM(v)}</b></div>
      <div class="row sb"><span>Trésorerie après la vente</span><b>${fmtM(S.cash + v)}</b></div>
    </div>
    <p style="margin-top:12px">Le navire quittera définitivement ta flotte.</p>
    <div class="row end" style="margin-top:16px"><button class="btn ghost" data-close>Annuler</button><button class="go" id="sellOk">💰 Vendre pour ${fmtM(v)}</button></div>`);
  $('#sellOk').onclick = () => {
    S.cash += v;
    S.fleet = S.fleet.filter(x => x.id !== id);
    saveGame();
    closeModal();
    toast(`💰 Le <b>${esc(f.name)}</b> a été vendu pour ${fmtM(v)}.`, 'good');
    renderHQ();
  };
}

/** Trajet affiché sur la carte : livraison ou boucle de croisière */
function shipPath(f) {
  if (f.status === 'voyage' && f.voyage) return f.voyage.path;
  if (f.status === 'cruise' && f.cruise) return cruisePath(f.cruise);
  return null;
}
function headingDeg(a, b) {
  const p1 = L.CRS.EPSG3857.latLngToPoint(L.latLng(a[0], a[1]), 5), p2 = L.CRS.EPSG3857.latLngToPoint(L.latLng(b[0], b[1]), 5);
  return Math.atan2(p2.x - p1.x, -(p2.y - p1.y)) * 180 / Math.PI;
}
function animateVoyages() {
  const now = Date.now();
  for (const id in voyLayers) {
    const f = S.fleet.find(x => x.id === id);
    if (!f || !shipPath(f)) continue;
    const st = f.status === 'voyage' ? voyageState(f.voyage, now) : cruiseState(f.cruise, now), lay = voyLayers[id];
    lay.marker.setLatLng(st.pos);
    lay.trail.setLatLngs(st.done);
    const el = lay.marker.getElement();
    const rot = el && el.querySelector('.rot');
    if (rot && (st.a[0] !== st.b[0] || st.a[1] !== st.b[1])) rot.style.transform = `rotate(${headingDeg(st.a, st.b).toFixed(1)}deg)`;
  }
}
function startAnim() {
  if (rafOn) return;
  rafOn = true;
  const loop = () => {
    if (current !== 'hq' || !Object.keys(voyLayers).length) { rafOn = false; return; }
    animateVoyages();
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
/* ---------------- Les sièges de la compagnie (3 maximum) ---------------- */
const MAX_HQ = 3;
/** Liste des sièges : le premier est le siège principal */
function hqList() {
  if (!S.hqs || !S.hqs.length) S.hqs = [S.portId];
  if (S.hqs[0] !== S.portId) S.hqs = [S.portId, ...S.hqs.filter(id => id !== S.portId)];
  return S.hqs;
}
const isHQ = id => hqList().includes(id);
/** Siège de rattachement d'un navire (choisi à la commande) ; le siège principal s'il a été fermé */
const shipBase = f => (f.base && isHQ(f.base)) ? f.base : S.portId;
/** Le siège le plus proche (par la mer) d'un port ou d'une position */
function nearestHQFrom(pos) {
  if (!GRAPH) buildGraph();
  const node = nearestSeaNode(pos);
  let best = S.portId, bd = Infinity;
  hqList().forEach(id => { const r = seaRoute(node, 'P:' + id); if (r && r.nm < bd) { bd = r.nm; best = id; } });
  return best;
}
function setMainHQ(id) {
  S.fleet.forEach(f => { if (!f.at) f.at = S.portId; });          // les navires restent où ils sont
  S.hqs = [id, ...hqList().filter(x => x !== id)];
  S.portId = id;
  S.country = COUNTRIES.find(c => c.ports.some(p => p.id === id)).code;
}
function askMoveHQ() {
  const list = hqList();
  const free = COUNTRIES.map(c => `<optgroup label="${esc(c.name)}">${c.ports.filter(p => !list.includes(p.id)).map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}</optgroup>`).join('');
  openModal(`<h2>🏢 Mes sièges (${list.length}/${MAX_HQ})</h2>
    <p>Ta compagnie peut avoir jusqu’à ${MAX_HQ} sièges dans le monde. Le siège principal ⭐ est ton port d’attache : il est proposé par défaut. À chaque commande, tu choisis le siège de livraison du navire. Lors d’un rappel général, tous les navires rentrent au siège principal ⭐.</p>
    <div class="hqlist">${list.map((id, i) => `
      <div class="hqrow"><div class="hqpin sm" style="background:${S.company.color}">${S.company.emblem}</div>
        <div class="nm"><b>${esc(portById(id).name)}</b><small>${esc(portById(id).land)}${i === 0 ? ' · ⭐ siège principal' : ''}</small></div>
        ${i === 0 ? '<span class="tag blue">Principal</span>' : `<button class="btn sm ghost" data-main="${id}">⭐ Principal</button><button class="btn sm ghost sell" data-close-hq="${id}">🗑️ Fermer</button>`}
      </div>`).join('')}</div>
    ${list.length < MAX_HQ ? `<label class="fld" for="newHQ">Ouvrir un nouveau siège</label>
      <div class="namerow"><select id="newHQ" class="portsel">${free}</select><button class="go sm" id="addHQ">➕ Ouvrir</button></div>`
    : `<div class="hint">Tu as déjà ${MAX_HQ} sièges, le maximum. Ferme un siège pour en ouvrir un ailleurs.</div>`}
    <div class="row end" style="margin-top:16px"><button class="btn ghost" data-close>Fermer la fenêtre</button></div>`);
  const done = msg => { hqFitted = false; saveGame(); toast(msg, 'good'); renderHQ(); askMoveHQ(); };
  if ($('#addHQ')) $('#addHQ').onclick = () => {
    const id = $('#newHQ').value;
    if (!id || isHQ(id) || hqList().length >= MAX_HQ) return;
    S.hqs.push(id);
    done(`🏢 Nouveau siège ouvert à <b>${esc(portById(id).name)}</b> !`);
  };
  $$('[data-main]').forEach(b => { b.onclick = () => { setMainHQ(b.dataset.main); done(`⭐ ${esc(homePort().name)} est maintenant ton siège principal.`); }; });
  $$('[data-close-hq]').forEach(b => { b.onclick = () => { const id = b.dataset.closeHq; S.hqs = hqList().filter(x => x !== id); done(`🗑️ Le siège de ${esc(portById(id).name)} est fermé.`); }; });
}

/* ---------------- Rappel général : toutes les croisières s'arrêtent ---------------- */
/** Point du réseau maritime le plus proche d'une position en mer */
function nearestSeaNode(pos) {
  let best = null, bd = Infinity;
  for (const k in SEA_NODES) { const d = distNM(pos, SEA_NODES[k]); if (d < bd) { bd = d; best = k; } }
  return best;
}
/** Trajet depuis une position quelconque (en mer ou à quai) jusqu'à un port */
function makeVoyageFrom(pos, toPort, start) {
  if (!GRAPH) buildGraph();
  const r = seaRoute(nearestSeaNode(pos), 'P:' + toPort);
  const raw = [pos].concat(r ? r.path : [[portById(toPort).lat, portById(toPort).lng]]);
  const path = unwrapPath(raw), cum = [0];
  for (let i = 1; i < path.length; i++) cum.push(cum[i - 1] + distNM(path[i - 1], path[i]));
  const nm = cum[cum.length - 1];
  return { path, cum, nm, start, end: start + voyageSeconds(nm) * 1000, to: toPort, recall: true };
}
/** Rappel général : tous les navires rentrent au siège principal (le siège officiel de départ). */
function askRecallAll() {
  const home = S.portId;
  const busy = S.fleet.filter(f => f.status === 'cruise' || f.status === 'voyage' || (f.status === 'port' && shipAt(f) !== home));
  if (!busy.length) { toast(`Tous tes navires sont déjà à quai au siège principal, à ${esc(homePort().name)}.`); return; }
  openModal(`<h2>🛑 Rappel général</h2>
    <p>Toutes les croisières en cours s’arrêtent et <b>${busy.length} navire${busy.length > 1 ? 's' : ''}</b> rentre${busy.length > 1 ? 'nt' : ''} au <b>siège principal ⭐ ${esc(homePort().name)}</b> :</p>
    <ul class="recall-list">${busy.map(f => `<li><b>${esc(f.name)}</b> → ${esc(homePort().name)}</li>`).join('')}</ul>
    <p>Attention : les croisières interrompues ne rapportent rien (les passagers sont remboursés). Chaque navire garde son itinéraire : tu pourras le relancer d’un clic avec « ▶ Relancer ».</p>
    <div class="row end" style="margin-top:16px"><button class="btn ghost" data-close>Annuler</button><button class="go red" id="recallOk">🛑 Rappeler tous les navires</button></div>`);
  $('#recallOk').onclick = () => {
    const now = Date.now();
    busy.forEach(f => {
      let pos;
      if (f.status === 'cruise' && f.cruise) pos = cruiseState(f.cruise, now).pos;
      else if (f.status === 'voyage' && f.voyage) pos = voyageState(f.voyage, now).pos;
      else { const p = portById(shipAt(f)); pos = [p.lat, p.lng]; }
      pos = [pos[0], ((pos[1] + 540) % 360) - 180];
      f.status = 'voyage';
      f.voyage = makeVoyageFrom(pos, home, now);   // tous au siège principal
      delete f.cruise;            // l'itinéraire est conservé : on pourra relancer la même croisière
    });
    saveGame();
    closeModal();
    toast(`🛑 Rappel général : ${busy.length} navire${busy.length > 1 ? 's rentrent' : ' rentre'} au siège principal, à ${esc(homePort().name)}.`, 'good');
    followId = null; hqFitted = false;
    renderHQ();
  };
}

/* ---------------- Plan du port du siège ---------------- */
/** Petit paquebot vu du dessus, proue vers le bas (pour le plan du port) */
function berthShipSVG(f, cx, top) {
  const Lp = 60 + f.len * .6, Wp = Lp * .14, x = cx - Wp / 2;
  let s = `<g transform="translate(${x.toFixed(1)},${top.toFixed(1)})">`;
  s += `<path d="M0 0 H${Wp} V${Lp * .82} Q${Wp} ${Lp * .93} ${Wp / 2} ${Lp} Q0 ${Lp * .93} 0 ${Lp * .82}Z" fill="${f.color}" stroke="#fff" stroke-width="1.2"/>`;
  s += `<rect x="${Wp * .14}" y="${Lp * .04}" width="${Wp * .72}" height="${Lp * .72}" rx="${Wp * .2}" fill="#fff"/>`;
  for (let y = Lp * .1; y < Lp * .7; y += 9) s += `<rect x="1.5" y="${y}" width="${Wp * .1}" height="4" rx="1" fill="#ff7a1a"/><rect x="${Wp - 1.5 - Wp * .1}" y="${y}" width="${Wp * .1}" height="4" rx="1" fill="#ff7a1a"/>`;
  s += `<rect x="${Wp * .3}" y="${Lp * .38}" width="${Wp * .4}" height="${Lp * .1}" rx="2" fill="#38bdf8"/>`;
  s += `<rect x="${Wp * .32}" y="${Lp * .14}" width="${Wp * .36}" height="${Lp * .06}" rx="2" fill="${f.color}"/>`;
  s += `<rect x="${Wp * .2}" y="${Lp * .7}" width="${Wp * .6}" height="${Lp * .035}" fill="#14273f"/>`;
  if (f.style === 'mega') {
    s += `<ellipse cx="${Wp / 2}" cy="${Lp * .6}" rx="${Wp * .3}" ry="${Lp * .06}" fill="#9fdcff" stroke="#fff"/>`;
    s += `<path d="M${Wp * .25} ${Lp * .08} q${Wp * .5} 4 0 8 q${Wp * .5} 4 0 8" fill="none" stroke="#ffb703" stroke-width="2"/><path d="M${Wp * .7} ${Lp * .08} q${-Wp * .4} 5 0 10" fill="none" stroke="#e8622c" stroke-width="2"/>`;
  }
  return s + '</g>';
}
function openPortPlan(hqId) {
  if (typeof hqId !== 'string' || !isHQ(hqId)) hqId = S.portId;
  const home = portById(hqId), now = Date.now(), main = hqId === S.portId;
  // Siège principal : le port grandit avec toute la flotte (un poste par navire, construits et en commande).
  // Autres sièges : les navires amarrés là-bas, plus deux postes libres.
  const here = f => (f.status === 'port' && shipAt(f) === hqId) || (f.status === 'cruise' && f.cruise && cruiseFrom(f.cruise) === hqId);
  const ships = main ? S.fleet.slice() : S.fleet.filter(here), orders = main ? S.constructions.slice() : [];
  const berths = Math.max(2, ships.length + orders.length + (main ? 0 : 1)), piers = Math.ceil(berths / 2);
  const PW = 170, W = 120 + piers * PW, H = 470, landH = 120;
  const tropical = Math.abs(home.lat) < 42, nordic = Math.abs(home.lat) >= 55;
  const tree = tropical ? '🌴' : nordic ? '🌲' : '🌳';
  let s = `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" class="portplan">
    <defs><linearGradient id="ppw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${nordic ? '#3d7aa6' : '#3aa0d0'}"/><stop offset="1" stop-color="${nordic ? '#1d4e74' : '#1f6fa3'}"/></linearGradient></defs>
    <rect width="${W}" height="${H}" fill="url(#ppw)"/>
    <rect width="${W}" height="${landH}" fill="${nordic ? '#cfd8cf' : tropical ? '#efe2c4' : '#e3dccb'}"/>
    <rect y="${landH - 10}" width="${W}" height="10" fill="#9aa8b6"/>`;
  // la ville en arrière-plan
  for (let x = 10; x < W - 20; x += 46) {
    const h = 20 + ((x * 37) % 30);
    s += `<rect x="${x}" y="${12}" width="36" height="${h}" rx="3" fill="${['#c9b79c', '#b8c4cf', '#d4b49a', '#a9b8c8'][(x / 46 | 0) % 4]}"/>`;
    s += `<text x="${x + 18}" y="${landH - 22}" font-size="16" text-anchor="middle">${(x / 46 | 0) % 3 === 0 ? tree : ''}</text>`;
  }
  // jetées, terminaux et postes à quai
  let b = 0;
  for (let i = 0; i < piers; i++) {
    const px = 60 + PW / 2 + i * PW;
    s += `<rect x="${px - 34}" y="${landH - 44}" width="68" height="34" rx="4" fill="${S.company.color}"/><text x="${px}" y="${landH - 21}" font-size="18" text-anchor="middle">${S.company.emblem}</text>`;
    s += `<text x="${px}" y="${landH - 50}" font-family="Inter,Arial" font-size="10" font-weight="800" fill="#13305a" text-anchor="middle">TERMINAL ${i + 1}</text>`;
    s += `<rect x="${px - 9}" y="${landH - 10}" width="18" height="${H - landH - 20}" fill="#b9c3cd" stroke="#8796a8"/>`;
    for (let y = landH + 10; y < H - 40; y += 40) s += `<circle cx="${px - 6}" cy="${y}" r="2" fill="#1d2a3a"/><circle cx="${px + 6}" cy="${y}" r="2" fill="#1d2a3a"/>`;
    for (const side of [-1, 1]) {
      const cx = px + side * 40;
      const item = b < ships.length ? { f: ships[b] } : b < ships.length + orders.length ? { c: orders[b - ships.length] } : null;
      b++;
      if (!item) { s += `<text x="${cx}" y="${landH + 150}" font-family="Inter,Arial" font-size="10" fill="#fff" opacity=".6" text-anchor="middle">poste libre</text>`; continue; }
      const f = item.f || item.c;
      const docked = item.f && ((f.status === 'port' && shipAt(f) === hqId) || (f.status === 'cruise' && f.cruise && cruiseFrom(f.cruise) === hqId && cruiseState(f.cruise, now).phase === 'embark'));
      if (docked) s += berthShipSVG(f, cx, landH + 4);
      else s += `<rect x="${cx - 22}" y="${landH + 6}" width="44" height="${60 + f.len * .6}" rx="10" fill="none" stroke="#fff" stroke-width="1.5" stroke-dasharray="5 5" opacity=".7"/>`;
      const where = item.c ? '🏗️ en construction' : docked ? '⚓ à quai' : f.status === 'cruise' ? '🛳️ en croisière' : f.status === 'voyage' ? '🧭 en route' : '⚓ à ' + portById(shipAt(f)).name;
      s += `<text x="${cx}" y="${H - 34}" font-family="Inter,Arial" font-size="9.5" font-weight="800" fill="#fff" text-anchor="middle">${esc(f.name.length > 13 ? f.name.slice(0, 12) + '…' : f.name)}</text>`;
      s += `<text x="${cx}" y="${H - 20}" font-family="Inter,Arial" font-size="9.5" fill="#dbeafe" text-anchor="middle">${esc(where)}</text>`;
    }
  }
  s += '</svg>';
  const docked = S.fleet.filter(f => f.status === 'port' && shipAt(f) === hqId).length;
  const tabs = hqList().length > 1 ? `<div class="hqtabs">${hqList().map((id, i) => `<button class="${id === hqId ? 'on' : ''}" data-plan="${id}">${i ? '' : '⭐ '}${esc(portById(id).name)}</button>`).join('')}</div>` : '';
  openModal(`<h2>⚓ Plan du port de ${esc(home.name)}${main ? ' <span class="tag blue">Siège principal</span>' : ''}</h2>
    ${tabs}
    <p>${piers} jetée${piers > 1 ? 's' : ''} · ${piers * 2} postes à quai · ${docked} navire${docked > 1 ? 's' : ''} amarré${docked > 1 ? 's' : ''} en ce moment.${main ? ' Le port s’agrandit à chaque navire commandé.' : ''}</p>
    <div class="ppwrap">${s}</div>`, { wide: true });
  $$('[data-plan]').forEach(b => { b.onclick = () => openPortPlan(b.dataset.plan); });
}

/* ---------------- Image du quai de l'île privée ---------------- */
function palmSVG(x, y, s = 1, flip = 1) {
  return `<g transform="translate(${x},${y}) scale(${s * flip},${s})">
    <path d="M0 0 Q6 -40 -4 -88" fill="none" stroke="#8a5a2b" stroke-width="7" stroke-linecap="round"/>
    <g fill="#2e9e5b"><path d="M-4 -88 q-30 -6 -48 14 q26 -8 48 -14Z"/><path d="M-4 -88 q-26 -22 -50 -16 q28 4 50 16Z"/>
    <path d="M-4 -88 q10 -30 36 -32 q-22 12 -36 32Z"/><path d="M-4 -88 q30 -12 50 6 q-26 -6 -50 -6Z"/><path d="M-4 -88 q20 6 30 32 q-16 -18 -30 -32Z"/></g>
    <circle cx="-6" cy="-84" r="3.5" fill="#6b4423"/><circle cx="0" cy="-83" r="3.5" fill="#6b4423"/></g>`;
}
/** Navires de ta flotte actuellement à ton île privée */
function shipsAtIsland() {
  const now = Date.now();
  return S.fleet.filter(f => (f.status === 'port' && shipAt(f) === 'monile')
    || (f.status === 'cruise' && f.cruise && ((() => { const st = cruiseState(f.cruise, now); return (st.phase === 'stop' && st.port === 'monile') || (st.phase === 'embark' && cruiseFrom(f.cruise) === 'monile') || (st.phase === 'home' && cruiseEnd(f.cruise) === 'monile'); })())));
}
function islandScene(opts = {}) {
  const c = S.company.color, name = PORT_INDEX.monile.name;
  let ships = shipsAtIsland().sort((a, b) => b.len - a.len);
  if (opts.arriving) ships = [opts.arriving, ...ships.filter(f => f.id !== opts.arriving.id)];
  const W = 1200, H = 520, SEA = 330;
  let s = `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" class="islandimg">
  <defs>
    <linearGradient id="isky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3fa9f5"/><stop offset="1" stop-color="#bfe8ff"/></linearGradient>
    <linearGradient id="isea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2ec4d6"/><stop offset=".35" stop-color="#1aa3c4"/><stop offset="1" stop-color="#0d6d99"/></linearGradient>
    <linearGradient id="isand" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff1c9"/><stop offset="1" stop-color="#ead39a"/></linearGradient>
  </defs>
  <rect width="${W}" height="${SEA}" fill="url(#isky)"/>
  <circle cx="1080" cy="80" r="46" fill="#fff3b0"/><circle cx="1080" cy="80" r="70" fill="#fff3b0" opacity=".25"/>
  <g fill="#fff" opacity=".9"><ellipse cx="220" cy="70" rx="70" ry="18"/><ellipse cx="270" cy="58" rx="46" ry="20"/><ellipse cx="640" cy="100" rx="80" ry="16"/><ellipse cx="690" cy="88" rx="40" ry="16"/></g>
  <g stroke="#1d2a3a" stroke-width="2.5" fill="none" stroke-linecap="round"><path d="M480 60 q8 -8 16 0 q8 -8 16 0"/><path d="M530 82 q6 -6 12 0 q6 -6 12 0"/></g>
  <rect y="${SEA}" width="${W}" height="${H - SEA}" fill="url(#isea)"/>
  <path d="M600 ${SEA + 40} Q760 ${SEA + 10} 1200 ${SEA + 30} L1200 ${H} L600 ${H}Z" fill="#7fe3e0" opacity=".45"/>`;
  // l'île : sable, végétation
  s += `<path d="M640 ${SEA + 6} Q700 ${SEA - 40} 800 ${SEA - 52} Q950 ${SEA - 90} 1100 ${SEA - 60} Q1170 ${SEA - 40} 1200 ${SEA - 44} L1200 ${SEA + 22} Q900 ${SEA + 30} 640 ${SEA + 6}Z" fill="url(#isand)"/>
    <path d="M820 ${SEA - 52} Q950 ${SEA - 120} 1100 ${SEA - 72} Q1000 ${SEA - 62} 820 ${SEA - 52}Z" fill="#4fb36b"/>`;
  // parc aquatique aux couleurs de la compagnie
  s += `<rect x="1010" y="${SEA - 190}" width="16" height="130" fill="#9aa8b6"/><rect x="996" y="${SEA - 204}" width="44" height="18" rx="4" fill="${c}"/>
    <path d="M1026 ${SEA - 180} q60 10 30 50 q-40 30 20 60" fill="none" stroke="#ffb703" stroke-width="9" stroke-linecap="round"/>
    <path d="M1010 ${SEA - 170} q-60 20 -20 55 q40 30 -30 55" fill="none" stroke="${c}" stroke-width="9" stroke-linecap="round"/>
    <path d="M1026 ${SEA - 150} q40 30 10 60" fill="none" stroke="#e8622c" stroke-width="8" stroke-linecap="round"/>
    <ellipse cx="1060" cy="${SEA - 46}" rx="58" ry="9" fill="#38bdf8"/>`;
  // phare
  s += `<path d="M1150 ${SEA - 44} L1158 ${SEA - 150} L1172 ${SEA - 150} L1180 ${SEA - 44}Z" fill="#fff"/><path d="M1153 ${SEA - 80} h25 v14 h-25Z M1156 ${SEA - 120} h19 v14 h-19Z" fill="${c}"/>
    <rect x="1155" y="${SEA - 166}" width="20" height="16" fill="#ffd166"/><path d="M1152 ${SEA - 166} L1165 ${SEA - 180} L1178 ${SEA - 166}Z" fill="${c}"/>`;
  // parasols, transats et palmiers
  for (let i = 0; i < 6; i++) {
    const x = 760 + i * 46, y = SEA - 38 - Math.sin(i) * 6;
    s += `<line x1="${x}" y1="${y}" x2="${x}" y2="${y - 34}" stroke="#6b4423" stroke-width="2.5"/><path d="M${x - 22} ${y - 30} Q${x} ${y - 52} ${x + 22} ${y - 30}Z" fill="${i % 2 ? c : '#fff'}" stroke="${c}" stroke-width="1.5"/>
      <rect x="${x + 6}" y="${y - 6}" width="18" height="4" rx="2" fill="#fff" stroke="#c9d3de"/>`;
  }
  s += palmSVG(700, SEA - 14, .9) + palmSVG(880, SEA - 66, 1.1, -1) + palmSVG(950, SEA - 80, 1.25) + palmSVG(1110, SEA - 66, 1) + palmSVG(1190, SEA - 40, .85, -1);
  // arche d'accueil avec le nom de l'île
  s += `<rect x="600" y="${SEA - 108}" width="10" height="100" fill="#8a5a2b"/><rect x="790" y="${SEA - 108}" width="10" height="100" fill="#8a5a2b"/>
    <rect x="586" y="${SEA - 140}" width="228" height="40" rx="10" fill="${c}" stroke="#fff" stroke-width="3"/>
    <text x="700" y="${SEA - 113}" text-anchor="middle" font-family="Inter,Arial" font-size="${name.length > 20 ? 14 : 17}" font-weight="900" fill="#fff">${S.company.emblem} ${esc(name)}</text>
    <line x1="606" y1="${SEA - 140}" x2="606" y2="${SEA - 176}" stroke="#555" stroke-width="2"/><path d="M606 ${SEA - 176} h26 l-6 8 l6 8 h-26Z" fill="${c}"/>`;
  // navire au mouillage plus loin (le 2e)
  if (ships[1]) {
    const f = ships[1], g = shipGeo(f.len, f.style), w = 90 + f.len * .35, sc = w / (f.len + 4);
    s += shipSVG(f.len, f.color, { style: f.style, attrs: `x="12" y="${(SEA + 4 - g.top * sc).toFixed(1)}" width="${w.toFixed(1)}" height="${((g.top + UNDER) * sc).toFixed(1)}" opacity=".8"` });
  }
  // navire principal à quai
  if (ships[0]) {
    const f = ships[0], g = shipGeo(f.len, f.style), w = 200 + f.len * .78, sc = w / (f.len + 4), wl = SEA + 52, x0 = 640 - w;
    const ship = shipSVG(f.len, f.color, { style: f.style, attrs: `x="${x0.toFixed(1)}" y="${(wl - g.top * sc).toFixed(1)}" width="${w.toFixed(1)}" height="${((g.top + UNDER) * sc).toFixed(1)}"` })
      + `<rect x="${x0.toFixed(1)}" y="${wl}" width="${w.toFixed(1)}" height="${(UNDER * sc).toFixed(1)}" fill="#1aa3c4" opacity=".7"/>`;
    if (opts.arriving) {
      // cinématique : le navire arrive en glissant, laisse un sillage, ralentit puis s'amarre
      const wake = `<g class="wake">${[0, 1, 2, 3].map(i => `<ellipse cx="${x0 - 30 - i * 70}" cy="${wl + 2}" rx="${60 - i * 8}" ry="${5 - i}" fill="#fff" opacity="${.7 - i * .15}"/>`).join('')}
        <path d="M${x0 + w * .9} ${wl + 1} q30 -6 60 0" stroke="#fff" stroke-width="4" fill="none" opacity=".8"/></g>`;
      s += `<g class="arrive-ship">${wake}<g class="arrive-bob">${ship}</g></g>`;
      // coup de sirène et fumée
      const fx = x0 + w * .3, fy = wl - g.top * sc;
      s += `<g class="toot"><path d="M${fx + 30} ${fy - 10} h150 a14 14 0 0 1 14 14 v30 a14 14 0 0 1 -14 14 h-150 a14 14 0 0 1 -14 -14 v-30 a14 14 0 0 1 14 -14Z" fill="#fff" stroke="${c}" stroke-width="3"/>
        <text x="${fx + 105}" y="${fy + 21}" text-anchor="middle" font-family="Inter,Arial" font-size="22" font-weight="900" fill="${c}">TUUUUT ! 📯</text></g>`;
    } else s += ship;
  }
  // la jetée (au premier plan), avec ses pieux et ses lampadaires
  s += `<rect x="70" y="${SEA + 56}" width="600" height="14" fill="#a0703f"/><rect x="70" y="${SEA + 54}" width="600" height="4" fill="#c99560"/>`;
  for (let x = 80; x < 670; x += 40) s += `<rect x="${x}" y="${SEA + 70}" width="8" height="40" fill="#7a4f28"/><line x1="${x + 4}" y1="${SEA + 54}" x2="${x + 4}" y2="${SEA + 30}" stroke="#555" stroke-width="2"/><circle cx="${x + 4}" cy="${SEA + 28}" r="3.5" fill="#ffd166"/>`;
  s += `<path d="M640 ${SEA + 56} Q660 ${SEA + 30} 700 ${SEA + 8}" stroke="#a0703f" stroke-width="14" fill="none"/>`;
  // vaguelettes et petits bateaux
  s += `<g stroke="#fff" stroke-width="2" opacity=".6" fill="none">${[0, 1, 2, 3, 4, 5].map(i => `<path d="M${80 + i * 190} ${SEA + 120 + (i % 2) * 40} q10 -6 20 0 q10 -6 20 0"/>`).join('')}</g>
    <g transform="translate(860,${SEA + 70})"><path d="M0 0 h40 l-6 10 h-28Z" fill="#e8622c"/><circle cx="20" cy="-6" r="5" fill="#ffd1a6"/></g>
    <g transform="translate(980,${SEA + 110})"><path d="M0 0 h34 l-5 8 h-24Z" fill="#ffb703"/><circle cx="17" cy="-5" r="4.5" fill="#8a5a2b"/></g>`;
  if (!ships.length) s += `<rect x="150" y="${SEA - 70}" width="380" height="54" rx="12" fill="#fff" opacity=".92"/><text x="340" y="${SEA - 37}" text-anchor="middle" font-family="Inter,Arial" font-size="17" font-weight="800" fill="#13305a">⚓ Le quai attend ton premier navire !</text>`;
  return s + '</svg>';
}
function openIslandView() {
  const ships = shipsAtIsland(), p = PORT_INDEX.monile;
  openModal(`<h2>🏝️ ${esc(p.name)}</h2>
    <p>L’île privée de ta compagnie, aux Bahamas : plages réservées, parc aquatique, phare et grande jetée. Pas de taxe portuaire ! ${ships.length ? `<b>À quai en ce moment : ${ships.map(f => esc(f.name)).join(', ')}.</b>` : 'Ajoute-la comme escale dans un itinéraire pour y voir tes navires.'}</p>
    <div class="ppwrap">${islandScene()}</div>`, { wide: true });
}

/* ---------------- Modifier le nom, le logo et la couleur de la compagnie ---------------- */
function openEditCompany() {
  const ed = { name: S.company.name, emblem: S.company.emblem, color: S.company.color };
  openModal(`<h2>✏️ Ma compagnie</h2>
    <div class="edprev" id="edPrev"></div>
    <label class="fld" for="edName">Nom de la compagnie</label>
    <div class="namerow"><input id="edName" type="text" maxlength="30" value="${esc(ed.name)}" autocomplete="off"><button class="dice" id="edDice" title="Un nom au hasard">🎲</button></div>
    <div class="err" id="edErr"></div>
    <label class="fld">Logo</label><div class="emblems small" id="edEmb">${EMBLEMS.map(e => `<button data-e="${e}" class="${e === ed.emblem ? 'on' : ''}">${e}</button>`).join('')}</div>
    <label class="fld">Couleur</label><div class="colors" id="edCol">${COLORS.map(c => `<button data-col="${c}" class="${c === ed.color ? 'on' : ''}" style="background:${c}"></button>`).join('')}</div>
    <label class="checkrow"><input type="checkbox" id="edRepaint" checked> Repeindre aussi tous mes navires avec la nouvelle couleur</label>
    <div class="row end" style="margin-top:16px"><button class="btn ghost" data-close>Annuler</button><button class="go" id="edOk">💾 Enregistrer</button></div>`);
  const prev = () => {
    $('#edPrev').innerHTML = `<div class="pv-logo" style="background:${ed.color}">${ed.emblem}</div><div><div class="pv-name">${esc(ed.name.trim() || 'Ta compagnie')}</div><div class="pv-sub">Compagnie de croisières</div></div>`;
  };
  prev();
  $('#edName').oninput = e => { ed.name = e.target.value; $('#edErr').textContent = ''; prev(); };
  $('#edDice').onclick = () => { ed.name = NAME_IDEAS[Math.floor(Math.random() * NAME_IDEAS.length)]; $('#edName').value = ed.name; prev(); };
  $('#edEmb').onclick = e => { const b = e.target.closest('[data-e]'); if (!b) return; ed.emblem = b.dataset.e; $$('#edEmb button').forEach(x => x.classList.toggle('on', x === b)); prev(); };
  $('#edCol').onclick = e => { const b = e.target.closest('[data-col]'); if (!b) return; ed.color = b.dataset.col; $$('#edCol button').forEach(x => x.classList.toggle('on', x === b)); prev(); };
  $('#edOk').onclick = () => {
    const nm = ed.name.trim();
    if (nm.length < 2) { $('#edErr').textContent = 'Le nom doit contenir au moins 2 caractères.'; return; }
    const repaint = $('#edRepaint').checked;
    S.company = { name: nm, emblem: ed.emblem, color: ed.color };
    if (repaint) { S.fleet.forEach(f => { f.color = ed.color; }); S.constructions.forEach(c => { c.color = ed.color; }); }
    updatePrivateIsland();
    saveGame();
    closeModal();
    toast(`✏️ Ta compagnie s’appelle maintenant <b>${esc(nm)}</b> ${ed.emblem}`, 'good');
    renderHQ();
  };
}

function openMenu() {
  openModal(`<h2>Menu</h2>
    <div class="choices">
      <button class="choice" id="mEdit"><b>✏️ Nom, logo et couleur</b><small>Renommer ta compagnie et changer son logo</small></button>
      <button class="choice" id="mIsland"><b>🏝️ Mon île privée</b><small>Voir le quai et la plage de ${esc(PORT_INDEX.monile.name)}</small></button>
      <button class="choice" id="mPlan"><b>⚓ Plan de mon port</b><small>Voir tes navires amarrés au port de ${esc(homePort().name)}</small></button>
      <button class="choice" id="mRecall"><b>🛑 Rappel général</b><small>Arrêter toutes les croisières et ramener tous les navires au siège</small></button>
      <button class="choice" id="mMove"><b>🏢 Mes sièges (${hqList().length}/${MAX_HQ})</b><small>Ouvrir jusqu’à ${MAX_HQ} sièges, choisir le principal, fermer un siège</small></button>
      <button class="choice" id="mHome"><b>🏠 Écran d’accueil</b><small>Ta partie est sauvegardée automatiquement</small></button>
      <button class="choice" id="mReset"><b>🔄 Nouvelle partie</b><small>Recommencer depuis le début (ta compagnie actuelle sera effacée)</small></button>
    </div>`);
  $('#mHome').onclick = () => { closeModal(); show('home'); };
  $('#mPlan').onclick = openPortPlan;
  $('#mEdit').onclick = openEditCompany;
  $('#mIsland').onclick = openIslandView;
  $('#mRecall').onclick = askRecallAll;
  $('#mMove').onclick = askMoveHQ;
  $('#mReset').onclick = () => {
    openModal(`<h2>Recommencer ?</h2><p>La compagnie <b>${esc(S.company.name)}</b>, ses navires et sa trésorerie seront effacés.</p>
      <div class="row end" style="margin-top:16px"><button class="btn ghost" data-close>Annuler</button><button class="go" id="mResetOk">Oui, nouvelle partie</button></div>`);
    $('#mResetOk').onclick = () => {
      try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* rien */ }
      S = null; closeModal(); startNewGame();
    };
  };
}

/* ---------------- 8. Création de l'itinéraire ---------------- */
let itMap = null, itLayer = null, itDraft = null;

RENDER.itin = shipId => {
  const f = S.fleet.find(x => x.id === shipId);
  if (!f || f.status === 'voyage') { show('hq'); return; }
  itDraft = { shipId, from: (f.itinerary && f.itinerary.from) || shipAt(f), loop: f.itinerary ? f.itinerary.loop !== false : true, stops: f.itinerary ? f.itinerary.stops.slice() : [] };
  $('#itinHead').innerHTML = `<button class="back">← Siège</button><div class="spacer"></div><div class="hlogo">🗺️ <span>Itinéraire du ${esc(f.name)}</span></div>`;
  $('#itinHead .back').onclick = () => show('hq');
  renderItin(true);
};
function renderItin(fit) { renderItinPanel(); renderItinMap(fit); }

const draftInfo = (stops = itDraft.stops) => tourInfo(stops, itDraft.from, itDraft.loop);
function canAddStop(id) {
  const st = itDraft.stops;
  if (id === itDraft.from || st.includes(id) || st.length >= MAX_STOPS) return false;
  return draftInfo(st.concat(id)).nights <= MAX_NIGHTS;
}
function addStop(id) {
  const st = itDraft.stops;
  if (id === itDraft.from) return;
  if (st.includes(id)) { removeStop(st.indexOf(id)); return; }
  if (st.length >= MAX_STOPS) { toast(`${MAX_STOPS} escales maximum par croisière.`); return; }
  if (draftInfo(st.concat(id)).nights > MAX_NIGHTS) { toast(`${esc(portById(id).name)} est trop loin : la croisière dépasserait ${MAX_NIGHTS} nuits.`); return; }
  st.push(id);
  renderItin(false);
}
function removeStop(i) { itDraft.stops.splice(i, 1); renderItin(false); }
function moveStop(i, d) {
  const st = itDraft.stops, j = i + d;
  if (j < 0 || j >= st.length) return;
  [st[i], st[j]] = [st[j], st[i]];
  renderItin(false);
}

function renderItinPanel() {
  const f = S.fleet.find(x => x.id === itDraft.shipId), from = portById(itDraft.from), st = itDraft.stops, loop = itDraft.loop;
  const info = draftInfo(), pb = itinProblem(info, st.length, loop), editing = f.status === 'cruise';
  const flagOf = p => p.cc ? `<span class="flag sm">${flagSVG(p.cc)}</span>` : '🌍';
  const isHome = itDraft.from === S.portId;
  let list = `<li class="home"><span class="n">⚓</span><div class="nm"><b>${esc(from.name)}</b><small>Départ${isHome ? ' · port d’attache' : ''}</small></div></li>`;
  st.forEach((id, i) => {
    const p = portById(id), last = !loop && i === st.length - 1;
    list += `<li class="leg">↓ ${fmtN(info.legs[i].nm)} milles</li>
      <li class="${last ? 'arrival' : ''}"><span class="n">${last ? '🏁' : i + 1}</span>
        <div class="nm"><b>${flagOf(p)} ${esc(p.name)}</b><small>${esc(p.land)} · <span class="stars">${starsHTML(p.stars)}</span> · ${last ? 'arrivée, le navire reste ici' : '1 jour d’escale'}</small></div>
        <div class="ctl"><button class="iconbtn" data-up="${i}" title="Monter" ${i === 0 ? 'disabled' : ''}>↑</button><button class="iconbtn" data-down="${i}" title="Descendre" ${i === st.length - 1 ? 'disabled' : ''}>↓</button><button class="iconbtn rm" data-rm="${i}" title="Retirer">✕</button></div>
      </li>`;
  });
  if (!st.length) list += `<li class="placeholder">👆 Clique sur les ports de la carte pour ajouter ${loop ? 'tes escales' : 'tes escales et ta destination'}</li>`;
  if (loop) {
    if (st.length) list += `<li class="leg">↓ ${fmtN(info.legs[info.legs.length - 1].nm)} milles</li>`;
    list += `<li class="home"><span class="n">⚓</span><div class="nm"><b>${esc(from.name)}</b><small>Retour au port de départ</small></div></li>`;
  }
  const kp = (l, v) => `<div class="kpi"><span>${l}</span><b>${v}</b></div>`;
  const pax = Math.round(f.pax * info.fill);
  $('#itPanel').innerHTML = `
    <div class="itship"><div class="fship">${shipSVG(f.len, f.color, { style: f.style })}</div>
      <div><b>${esc(f.name)}</b><div class="small muted">${f.model} · ${f.len} m · ${fmtN(f.pax)} passagers · à quai à ${esc(from.name)}</div></div></div>
    <label class="fld" for="itFrom">Port de départ de la croisière</label>
    <select id="itFrom" class="portsel">${portOptions(itDraft.from)}</select>
    ${itDraft.from !== shipAt(f) ? `<div class="hint warn">🧭 Le navire est à ${esc(portById(shipAt(f)).name)} : il ira d’abord à vide jusqu’à ${esc(from.name)} (${fmtN(portLeg(shipAt(f), itDraft.from).nm)} milles), puis la croisière commencera.</div>` : ''}
    <div class="modes">
      <button class="${loop ? 'on' : ''}" data-mode="loop"><b>🔁 Croisière en boucle</b><small>Retour à ${esc(from.name)}, puis la croisière recommence</small></button>
      <button class="${loop ? '' : 'on'}" data-mode="oneway"><b>➡️ Aller simple</b><small>Traversée d’océan, Hong Kong, pôle Sud… le navire reste au dernier port</small></button>
    </div>
    <div class="hint">${loop ? `Choisis de ${MIN_STOPS} à ${MAX_STOPS} escales.` : `Choisis ta destination (le dernier port) et des escales en chemin si tu veux.`} Jusqu’à ${MAX_NIGHTS} nuits de croisière.</div>
    <ol class="stoplist">${list}</ol>
    <div class="kpis">
      ${kp('Escales', st.length)}${kp('Distance', fmtN(info.nm) + ' milles')}${kp('Durée', info.nights ? info.nights + ' nuits' : '—')}
      ${kp('Remplissage', st.length ? Math.round(info.fill * 100) + ' %' : '—')}${kp('Passagers', st.length ? fmtN(pax) : '—')}${kp('Recette', st.length ? '+' + fmtM(revenueM(pax, info.nights)) : '—')}
    </div>
    <div class="err">${pb}</div>
    <div class="row wrapbtns"><button class="btn ghost" id="itSuggest">✨ Proposer un itinéraire</button><button class="btn ghost" id="itClear" ${st.length ? '' : 'disabled'}>🗑️ Tout effacer</button></div>
    <button class="go big" id="itGo" ${pb ? 'disabled' : ''}>${editing ? '💾 Enregistrer l’itinéraire' : '⚓ Valider et lancer la croisière'}</button>
    ${editing ? '<div class="small muted" style="margin-top:6px;text-align:center">Le nouvel itinéraire commencera à la prochaine croisière.</div>' : ''}`;
}

function hqPinIcon() {
  return L.divIcon({ className: '', html: `<div class="hqpin" style="background:${S.company.color}">${S.company.emblem}</div>`, iconSize: [40, 40], iconAnchor: [20, 20] });
}
function renderItinMap(fit) {
  if (!window.L) { const m = $('#itMap'); m.classList.add('nomap'); m.textContent = 'Carte indisponible (pas de connexion internet).'; return; }
  if (!itMap) { itMap = makeMap('itMap'); itLayer = L.layerGroup().addTo(itMap); }
  itLayer.clearLayers();
  const home = portById(itDraft.from), st = itDraft.stops, info = draftInfo();
  info.legs.forEach(l => L.polyline(l.path, { color: '#e8622c', weight: 3.5, opacity: .9, dashArray: '9 7' }).addTo(itLayer));
  ALL_PORTS.forEach(p => {
    if (p.id === itDraft.from) return;
    const idx = st.indexOf(p.id);
    if (idx >= 0) {
      const lbl = !itDraft.loop && idx === st.length - 1 ? '🏁' : idx + 1;
      L.marker([p.lat, p.lng], { zIndexOffset: 800, icon: L.divIcon({ className: '', html: `<div class="stopnum">${lbl}</div>`, iconSize: [26, 26], iconAnchor: [13, 13] }) })
        .bindTooltip(`Escale ${idx + 1} : <b>${esc(p.name)}</b><br>Clique pour la retirer`, { direction: 'top', offset: [0, -12] })
        .on('click', () => removeStop(idx)).addTo(itLayer);
      return;
    }
    const ok = canAddStop(p.id);
    L.circleMarker([p.lat, p.lng], { radius: ok ? 7 : 5, color: '#fff', weight: 2, fillColor: ok ? '#13305a' : '#9aa8b6', fillOpacity: ok ? 1 : .7 })
      .bindTooltip(`<b>${esc(p.name)}</b> <span style="color:#e0a000">${'★'.repeat(p.stars)}</span><br>${ok ? 'Clique pour ajouter cette escale' : 'Trop loin pour cette croisière'}`, { direction: 'top', offset: [0, -6] })
      .on('click', () => addStop(p.id)).addTo(itLayer);
  });
  L.marker([home.lat, home.lng], { zIndexOffset: 1000, icon: hqPinIcon() })
    .bindTooltip(`<b>${esc(home.name)}</b><br>${itDraft.loop ? 'Départ et retour de la croisière' : 'Port de départ'}`, { direction: 'top', offset: [0, -20] }).addTo(itLayer);
  setTimeout(() => { itMap.invalidateSize(); if (fit) fitItinMap(); }, 40);
}
function fitItinMap() {
  const home = portById(itDraft.from);
  let pts = itDraft.stops.length ? draftInfo().legs.flatMap(l => l.path) : [];
  if (!pts.length) pts = ALL_PORTS.filter(p => p.id !== itDraft.from)
    .map(p => ({ p, nm: portLeg(itDraft.from, p.id).nm })).sort((a, b) => a.nm - b.nm).slice(0, 8).map(o => [o.p.lat, o.p.lng]);
  itMap.fitBounds(L.latLngBounds(pts.concat([[home.lat, home.lng]])), { padding: [60, 60], maxZoom: 7 });
}

/** Propose un itinéraire en boucle : on va de port en port vers le plus proche (beaux ports d'abord) */
function suggestItin() {
  const stops = [], from = itDraft.from;
  let cur = from;
  itDraft.loop = true;
  const pick = (minStars, maxNights) => {
    const c = ALL_PORTS.filter(p => p.id !== from && !stops.includes(p.id) && p.stars >= minStars)
      .map(p => ({ p, nm: portLeg(cur, p.id).nm })).sort((a, b) => a.nm - b.nm)
      .find(o => tourInfo(stops.concat(o.p.id), from, true).nights <= maxNights);
    return c ? c.p.id : null;
  };
  while (stops.length < 4) {
    const id = pick(3, 10) || pick(1, 30);
    if (!id) break;
    stops.push(id);
    cur = id;
  }
  if (stops.length < MIN_STOPS) { toast('Aucun itinéraire possible autour de ce port.'); return; }
  itDraft.stops = stops;
  renderItin(true);
}

function validateItin() {
  const f = S.fleet.find(x => x.id === itDraft.shipId), st = itDraft.stops.slice(), info = draftInfo(st);
  if (itinProblem(info, st.length, itDraft.loop)) return;
  const first = f.status !== 'cruise';
  f.itinerary = { stops: st, nights: info.nights, loop: itDraft.loop, from: itDraft.from };
  if (first) {
    f.cruises = f.cruises || 0;
    f.paxCarried = f.paxCarried || 0;
    if (startNextCruise(f, Date.now() + EMBARK_MS, 1))
      toast(`🛳️ Itinéraire validé ! ${fmtN(f.cruise.pax)} passagers embarquent sur le <b>${esc(f.name)}</b> pour ${info.nights} nuits.`, 'good');
    else
      toast(`🧭 Le <b>${esc(f.name)}</b> part à vide vers ${esc(portById(itDraft.from).name)}, où sa croisière commencera.`, 'good');
  } else {
    toast(`💾 Nouvel itinéraire enregistré : il commencera à la prochaine croisière du <b>${esc(f.name)}</b>.`, 'good');
  }
  saveGame();
  show('hq', { follow: f.id });
}

/* =================================================================
   HORLOGE DU JEU : fin des constructions, départ et arrivée des navires
   ================================================================= */
function tick() {
  if (!S) return;
  const now = Date.now();
  let changed = false;

  // 1) Constructions terminées → le navire quitte le chantier pour son port d'attache
  const finished = S.constructions.filter(c => c.readyAt <= now);
  if (finished.length) {
    S.constructions = S.constructions.filter(c => c.readyAt > now);
    finished.forEach(c => {
      const dest = c.deliverTo || S.portId;
      const voyage = makeVoyage(c.yard, dest, c.readyAt);
      S.fleet.push({ id: c.id, base: c.base || dest, name: c.name, model: c.model, style: c.style, yard: c.yard, len: c.len, pax: c.pax, price: c.price, color: c.color, builtAt: c.readyAt, status: 'voyage', voyage });
      if (!(current === 'build' && buildId === c.id)) {
        toast(`🎉 Le <b>${esc(c.name)}</b> est sorti du chantier de ${YARDS[c.yard].name} ! Il navigue vers ${esc(portById(dest).name)}.`, 'good');
        if (current === 'hq') followId = c.id;
      }
    });
    changed = true;
  }

  // 2) Navires arrivés : livraison (→ créer l'itinéraire) ou trajet à vide vers le port de départ (→ la croisière commence)
  const arrived = [];
  S.fleet.forEach(f => {
    if (f.status === 'voyage' && f.voyage.end <= now) {
      const v = f.voyage;
      f.at = v.to || S.portId;
      changed = true;
      if (v.recall) {
        // retour au siège après un rappel général
        f.status = 'port';
        delete f.voyage;
        toast(`⚓ Le <b>${esc(f.name)}</b> est rentré au siège, à ${esc(portById(f.at).name)}.`, 'good');
        return;
      }
      if (v.reposition && f.itinerary) {
        f.status = 'cruise';
        f.cruise = makeCruise(f, v.end + EMBARK_MS, v.nextN || 1);
        delete f.voyage;
        toast(`⚓ Le <b>${esc(f.name)}</b> est arrivé à ${esc(portById(f.at).name)} : les passagers embarquent !`, 'good');
        return;
      }
      f.status = 'port';                       // à quai, en attente d'itinéraire
      f.arrivedAt = v.end;
      f.trip = { from: f.yard, nm: Math.round(v.nm) };
      delete f.voyage;
      arrived.push(f);
    }
  });
  if (arrived.length) {
    const popup = current === 'hq' || current === 'build';
    arrived.forEach((f, i) => {
      const port = portById(f.at);
      if (popup && i === 0) {
        openModal(`<div class="arrive"><div class="big">⚓</div><h2>Le ${esc(f.name)} est arrivé à ${esc(port.name)} !</h2>
          <p>Après ${fmtN(f.trip.nm)} milles nautiques depuis le chantier de ${YARDS[f.yard].name}, ton paquebot est à quai.</p>
          <p class="must">Pour accueillir ses ${fmtN(f.pax)} passagers, tu dois maintenant <b>créer son itinéraire de croisière</b>.</p>
          <button class="go" id="arrItin">🗺️ Créer son itinéraire →</button></div>`, { locked: true });
        $('#arrItin').onclick = () => { closeModal(true); show('itin', f.id); };
        confetti();
      } else {
        toast(`⚓ Le <b>${esc(f.name)}</b> est arrivé à ${esc(port.name)} ! Crée son itinéraire depuis le siège.`, 'good');
      }
    });
  }

  // 3) Croisières terminées → les passagers débarquent et paient : 1 000 € par nuit à bord et par passager
  S.fleet.forEach(f => {
    if (f.status !== 'cruise' || !f.cruise) return;
    let n = 0, pax = 0, gain = 0, nights = 0, oneWay = false;
    while (f.cruise.end <= now && n < 500) {
      n++;
      pax += f.cruise.pax;
      nights = f.cruise.nights;
      gain += revenueM(f.cruise.pax, f.cruise.nights);
      if (f.cruise.loop === false) {
        // aller simple : le navire reste au port d'arrivée et attend un nouvel itinéraire
        f.at = cruiseEnd(f.cruise);
        f.status = 'port';
        delete f.cruise;
        delete f.itinerary;
        oneWay = true;
        break;
      }
      const next = f.cruise.end + EMBARK_MS, nn = f.cruise.n + 1;
      if (!startNextCruise(f, next, nn)) break;   // le navire part d'abord à vide vers son nouveau port de départ
    }
    if (!n) return;
    S.cash += gain;
    S.revenue = (S.revenue || 0) + gain;
    f.cruises = (f.cruises || 0) + n;
    f.paxCarried = (f.paxCarried || 0) + pax;
    f.earned = (f.earned || 0) + gain;
    S.paxTotal = (S.paxTotal || 0) + pax;
    changed = true;
    if (oneWay) toast(`🛳️ Le <b>${esc(f.name)}</b> est arrivé à ${esc(portById(f.at).name)} : ${fmtN(pax)} passagers × ${nights} nuits × 1 000 € = <b>+${fmtM(gain)}</b> ! Crée son prochain itinéraire.`, 'good');
    else toast(n === 1
      ? `🛳️ Le <b>${esc(f.name)}</b> a terminé sa croisière : ${fmtN(pax)} passagers × ${nights} nuits × 1 000 € = <b>+${fmtM(gain)}</b> !`
      : `🛳️ Pendant ton absence, le <b>${esc(f.name)}</b> a fait ${n} croisières : <b>+${fmtM(gain)}</b> (${fmtN(pax)} passagers).`, 'good');
  });

  if (changed) {
    saveGame();
    if (current === 'hq') renderHQ();
    if (current === 'shop') RENDER.shop();
  }
  if (current === 'build') updateBuild();
  if (current === 'hq') { updateHQTimers(); updateHQStats(); }
}

/* =================================================================
   FENÊTRES, NOTIFICATIONS, CONFETTIS
   ================================================================= */
let modalLocked = false;   // fenêtre obligatoire (impossible de la fermer sans choisir)
function openModal(html, opts = {}) {
  modalLocked = !!opts.locked;
  const r = $('#modalRoot');
  r.innerHTML = `<div class="overlay"><div class="modal ${opts.wide ? 'wide' : ''}">${modalLocked ? '' : '<button class="mclose" data-close aria-label="Fermer">✕</button>'}${html}</div></div>`;
  r.style.display = 'block';
  $$('[data-close]', r).forEach(b => { b.onclick = () => closeModal(); });
  $('.overlay', r).onclick = e => { if (e.target.classList.contains('overlay')) closeModal(); };
}
function closeModal(force) {
  if (modalLocked && !force) return;
  modalLocked = false;
  const r = $('#modalRoot'); r.innerHTML = ''; r.style.display = 'none';
}
function toast(msg, cls = '') {
  const t = document.createElement('div');
  t.className = 'toast ' + cls;
  t.innerHTML = msg;
  $('#toasts').appendChild(t);
  setTimeout(() => t.classList.add('out'), 5000);
  setTimeout(() => t.remove(), 5600);
}
function confetti() {
  const cols = ['#e8622c', '#ffb703', '#2a6f97', '#2e9e5b', '#d64545', '#ffffff'];
  for (let i = 0; i < 90; i++) {
    const d = document.createElement('div');
    d.className = 'confetti';
    d.style.left = Math.random() * 100 + 'vw';
    d.style.background = cols[i % cols.length];
    d.style.animationDuration = (2.2 + Math.random() * 2) + 's';
    d.style.animationDelay = (Math.random() * .6) + 's';
    document.body.appendChild(d);
    setTimeout(() => d.remove(), 5200);
  }
}

/* =================================================================
   DÉMARRAGE ET ÉVÉNEMENTS
   ================================================================= */
function init() {
  $('#homeScene').innerHTML = homeScene();
  // Les anciennes parties sont effacées : on repart de zéro
  OLD_SAVES.forEach(k => { try { localStorage.removeItem(k); } catch (e) { /* rien */ } });
  S = loadGame();
  updatePrivateIsland();
  // compatibilité : un navire sans statut est considéré à quai
  if (S) {
    S.paxTotal = S.paxTotal || 0;
    S.fleet.forEach(f => { if (!f.status) f.status = 'port'; });
  }

  stepHead($('#country .stephead'), 1, 'Accueil', () => show('home'));
  stepHead($('#port .stephead'), 2, 'Pays', () => show('country'));
  stepHead($('#company .stephead'), 3, 'Sièges', () => { draft.country = draft.country || countryOfPort(draft.hqs[0]).code; show('port'); });

  // Accueil
  $('#btnPlay').onclick = () => {
    if (!S) { startNewGame(); return; }
    openModal(`<h2>Une partie est déjà en cours</h2>
      <p>Ta compagnie <b>${esc(S.company.name)}</b> t’attend. Veux-tu la continuer ou tout recommencer ?</p>
      <div class="choices">
        <button class="choice" id="mCont"><b>▶ Continuer ma partie</b><small>Reprendre là où tu t’étais arrêté</small></button>
        <button class="choice" id="mNew"><b>🆕 Nouvelle partie</b><small>Ta compagnie actuelle sera remplacée quand tu en fonderas une nouvelle</small></button>
      </div>`);
    $('#mCont').onclick = continueGame;
    $('#mNew').onclick = () => { closeModal(); startNewGame(); };
  };
  $('#btnContinue').onclick = continueGame;

  // Pays
  $('#cgrid').onclick = e => {
    const b = e.target.closest('[data-c]');
    if (!b) return;
    draft.country = b.dataset.c;
    RENDER.country();
  };
  $('#cgrid').ondblclick = e => { if (e.target.closest('[data-c]') && draft.country) show('port'); };
  $('#cGo').onclick = () => { if (draft.country) show('port'); };

  // Port
  $('#plist').onclick = e => { const b = e.target.closest('[data-p]'); if (b) selectPort(b.dataset.p); };
  $('#pGo').onclick = () => { if (draft.hqs.length) show('company'); };
  const chipClick = e => {
    const rm = e.target.closest('[data-rmhq]');
    if (rm) { draft.hqs = draft.hqs.filter(x => x !== rm.dataset.rmhq); draft.portId = draft.hqs[0] || null; RENDER[current] && RENDER[current](); return; }
    if (e.target.closest('#otherCountry')) { draft.country = null; show('country'); }
  };
  $('#pSum').onclick = chipClick;
  $('#cSum').onclick = chipClick;

  // Compagnie
  $('#cname').oninput = e => { draft.name = e.target.value; $('#nameErr').textContent = ''; renderPreview(); };
  $('#cname').onkeydown = e => { if (e.key === 'Enter') foundCompany(); };
  $('#dice').onclick = () => {
    const pool = NAME_IDEAS.filter(n => n !== draft.name);
    draft.name = pool[Math.floor(Math.random() * pool.length)];
    $('#cname').value = draft.name; renderPreview();
  };
  $('#emblems').onclick = e => { const b = e.target.closest('[data-e]'); if (!b) return; draft.emblem = b.dataset.e; $$('#emblems button').forEach(x => x.classList.toggle('on', x === b)); renderPreview(); };
  $('#colors').onclick = e => { const b = e.target.closest('[data-col]'); if (!b) return; draft.color = b.dataset.col; $$('#colors button').forEach(x => x.classList.toggle('on', x === b)); renderPreview(); };
  $('#coGo').onclick = foundCompany;

  // Boutique
  $('#yards').onclick = e => { const b = e.target.closest('[data-yard]'); if (!b) return; shopYard = b.dataset.yard; RENDER.shop(); setTimeout(() => $('#catalog').scrollIntoView({ behavior: 'smooth', block: 'start' }), 50); };
  $('#catalog').onclick = e => { const b = e.target.closest('[data-buy]'); if (b && !b.disabled) openOrder(b.dataset.buy); };

  // Siège
  $('#hqShopBtn').onclick = () => show('shop');
  $('#hqMenuBtn').onclick = openMenu;
  $('#hqPortBtn').onclick = openPortPlan;
  $('#hqIslandBtn').onclick = openIslandView;
  $('#hqRecallBtn').onclick = askRecallAll;
  // iPhone : le bouton unique ouvre le grand menu
  $('#mobFab').onclick = openMobileMenu;
  $('#hqPanel').addEventListener('click', e => { if (e.target.closest('#sheetClose')) closeFleetSheet(); });
  // Pas de zoom par double-tap ni de pincement sur iPhone (l'appli reste bien cadrée)
  document.addEventListener('gesturestart', e => e.preventDefault());
  $('#hqPanel').addEventListener('click', e => {
    const it = e.target.closest('[data-itin]');
    if (it) { show('itin', it.dataset.itin); return; }
    const sl = e.target.closest('[data-sell]');
    if (sl) { askSell(sl.dataset.sell); return; }
    const rl = e.target.closest('[data-relaunch]');
    if (rl) {
      // relance la croisière avec l'itinéraire gardé
      const f = S.fleet.find(x => x.id === rl.dataset.relaunch);
      if (f && f.itinerary) {
        const n = (f.cruises || 0) + 1;
        if (startNextCruise(f, Date.now() + EMBARK_MS, n)) toast(`▶ Le <b>${esc(f.name)}</b> repart en croisière !`, 'good');
        else toast(`🧭 Le <b>${esc(f.name)}</b> part à vide vers ${esc(portById(f.itinerary.from).name)} pour reprendre sa croisière.`, 'good');
        saveGame(); renderHQ();
      }
      return;
    }
    const w = e.target.closest('[data-watch]');
    if (w) { show('build', w.dataset.watch); return; }
    const f = e.target.closest('[data-follow]');
    if (f && hqMap) {
      const ship = S.fleet.find(x => x.id === f.dataset.follow), path = ship && shipPath(ship);
      if (path) hqMap.fitBounds(L.latLngBounds(path), { padding: [50, 50], maxZoom: 8 });
    }
  });

  // Itinéraire
  $('#itPanel').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    if (b.dataset.up) moveStop(+b.dataset.up, -1);
    else if (b.dataset.down) moveStop(+b.dataset.down, 1);
    else if (b.dataset.rm) removeStop(+b.dataset.rm);
    else if (b.id === 'itSuggest') suggestItin();
    else if (b.id === 'itClear') { itDraft.stops = []; renderItin(false); }
    else if (b.id === 'itGo') validateItin();
    else if (b.dataset.mode) { itDraft.loop = b.dataset.mode === 'loop'; renderItin(false); }
  });
  $('#itPanel').addEventListener('change', e => {
    if (e.target.id !== 'itFrom') return;
    itDraft.from = e.target.value;
    itDraft.stops = itDraft.stops.filter(id => id !== itDraft.from);
    renderItin(true);
  });

  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });
  RENDER.home();
  tick();
  setInterval(tick, 250);
}
init();
