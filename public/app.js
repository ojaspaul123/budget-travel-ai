/**
 * Budget Travel AI - Frontend Logic
 * High-performance Vanilla JS with Leaflet Map, Route Optimizer & Local Storage
 */

// --- Map Layer Providers ---
const TILE_PROVIDERS = {
  topo: {
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}",
    options: { attribution: "Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ", maxZoom: 18 }
  },
  dark: {
    url: "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png",
    options: { attribution: "&copy; OpenStreetMap contributors &copy; CARTO", maxZoom: 19, subdomains: 'abcd' }
  },
  street: {
    url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    options: { attribution: "&copy; OpenStreetMap contributors", maxZoom: 19 }
  },
  satellite: {
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    options: { attribution: "Tiles &copy; Esri &mdash; Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP, and the GIS User Community", maxZoom: 18 }
  }
};

// --- State ---
const state = {
  lat: null,
  lng: null,
  locationName: "",
  radiusKm: 5.0,
  places: [],
  filteredPlaces: [],
  savedPlaces: JSON.parse(localStorage.getItem("bt_saved_places") || "{}"),
  map: null,
  currentTileLayer: null,
  activeTileKey: "topo",
  markersLayer: null,
  radiusCircle: null,
  originMarker: null,
  
  // Phase 3 Routing & Tour State
  routeLayer: null,
  routeMode: "walking", // "walking" | "driving"
  activeRoutePlaces: [],
  activeRouteTitle: "",
  showWalkRings: false,
  walkRingsLayer: null,

  // AI Recommendations State
  aiSummary: "",
  selectedVibe: "all",
};

const LAST_SEARCH_STORAGE_KEY = "bt_last_search";
const AUTH_TOKEN_KEY = "bt_auth_token";
const AUTH_USER_KEY = "bt_auth_user";

let authToken = localStorage.getItem(AUTH_TOKEN_KEY) || null;
let authUser = JSON.parse(localStorage.getItem(AUTH_USER_KEY) || "null");
let authMode = "login"; // "login" | "register"

// --- DOM Elements ---
const locationInput = document.getElementById("location-input");
const geocodeDropdown = document.getElementById("geocode-dropdown");
const locationStatus = document.getElementById("location-status");
const gpsBtn = document.getElementById("gps-btn");
const queryInput = document.getElementById("query-input");
const budgetSelect = document.getElementById("budget-select");
const radiusSlider = document.getElementById("radius-slider");
const radiusVal = document.getElementById("radius-val");
const searchForm = document.getElementById("search-form");
const resultsSection = document.getElementById("results-section");
const placesList = document.getElementById("places-list");
const emptyState = document.getElementById("empty-state");
const loadingOverlay = document.getElementById("loading-overlay");

// AI Concierge Elements
const aiConciergeCard = document.getElementById("ai-concierge-card");
const aiSummaryText = document.getElementById("ai-summary-text");

// Analytics
const statTotal = document.getElementById("stat-total");
const statRating = document.getElementById("stat-rating");
const statCheap = document.getElementById("stat-cheap");
const statModerate = document.getElementById("stat-moderate");

// Secondary Filters & Actions
const categoryFilter = document.getElementById("category-filter");
const sortSelect = document.getElementById("sort-select");
const openNowCheckbox = document.getElementById("open-now-checkbox");
const quickTourBtn = document.getElementById("quick-tour-btn");

// Route Tour UI
const routeTourPanel = document.getElementById("route-tour-panel");
const routeTitle = document.getElementById("route-title");
const routeDist = document.getElementById("route-dist");
const routeTime = document.getElementById("route-time");
const routeStopsCount = document.getElementById("route-stops-count");
const routeStopsList = document.getElementById("route-stops-list");
const routeGmapsBtn = document.getElementById("route-gmaps-btn");
const closeRouteBtn = document.getElementById("close-route-btn");
const toggleWalkRingsBtn = document.getElementById("toggle-walk-rings-btn");

// Drawer
const savedDrawer = document.getElementById("saved-drawer");
const drawerBackdrop = document.getElementById("drawer-backdrop");
const openSavedBtn = document.getElementById("open-saved-btn");
const closeSavedBtn = document.getElementById("close-saved-btn");
const clearSavedBtn = document.getElementById("clear-saved-btn");
const savedPlacesList = document.getElementById("saved-places-list");
const savedCountBadge = document.getElementById("saved-count-badge");
const savedActionsBar = document.getElementById("saved-actions-bar");
const planSavedTourBtn = document.getElementById("plan-saved-tour-btn");

// --- Initialization ---
document.addEventListener("DOMContentLoaded", () => {
  initTheme();
  initLanguage();
  initEventListeners();
  initAuth();
  initItineraries();
  updateSavedBadge();
  renderSavedPlaces();
});

// --- Multi-Language (i18n) Support ---
const LANG_STORAGE_KEY = "bt_lang";
let currentLang = localStorage.getItem(LANG_STORAGE_KEY) || "en";

const I18N = {
  en: {
    nav_track_plans: "Track Plans",
    nav_saved_spots: "Saved Spots",
    nav_sign_in: "Sign In",
    hero_title: 'Find High-Rated, <span class="gradient-text">Budget-Friendly</span> Places',
    hero_subtitle: "Smart AI budget filtering near any location with interactive satellite maps and direct navigation.",
    label_location: "Location",
    ph_location: "Type city, landmark or neighborhood (e.g. Patia Bhubaneswar, Paris)...",
    label_query: "What are you looking for?",
    ph_query: "e.g. restaurant, cafes, street food, budget stays",
    label_budget: "Max Budget Tier",
    label_radius: "Search Radius",
    btn_explore: "Explore Budget Places",
    btn_plan_day: "Plan Full Day",
    stat_total: "🎯 Total Matches",
    stat_rating: "⭐ Avg Rating",
    stat_cheap: "🏷️ Inexpensive / Free",
    stat_moderate: "💲💲 Moderate",
    ai_title: "AI Budget Concierge Recommendations",
    map_title: "Map & Route Navigator",
    filter_cat: "Category:",
    filter_sort: "Sort by:",
    filter_open: "🟢 Open Now",
    drawer_title: "Saved Trip Bucket List",
  },
  hi: {
    nav_track_plans: "प्लान ट्रैक करें",
    nav_saved_spots: "सेव की गई जगहें",
    nav_sign_in: "साइन इन",
    hero_title: 'अपने बजट में <span class="gradient-text">बेहतरीन जगहें</span> खोजें',
    hero_subtitle: "इंटरैक्टिव मैप और AI बजट फ़िल्टर के साथ किसी भी लोकेशन के पास किफ़ायती स्थान पाएं।",
    label_location: "लोकेशन",
    ph_location: "शहर, जगह या इलाका लिखें (जैसे Patia Bhubaneswar, Delhi)...",
    label_query: "आप क्या खोज रहे हैं?",
    ph_query: "जैसे restaurant, cafes, street food, budget stays",
    label_budget: "अधिकतम बजट",
    label_radius: "खोज दायरा",
    btn_explore: "बजट जगहें खोजें",
    btn_plan_day: "पूरे दिन का प्लान",
    stat_total: "🎯 कुल परिणाम",
    stat_rating: "⭐ औसत रेटिंग",
    stat_cheap: "🏷️ सस्ता / मुफ़्त",
    stat_moderate: "💲💲 मध्यम",
    ai_title: "AI बजट कंसियर्ज सुझाव",
    map_title: "मैप और रूट नेविगेटर",
    filter_cat: "श्रेणी:",
    filter_sort: "क्रमबद्ध करें:",
    filter_open: "🟢 अभी खुला है",
    drawer_title: "सेव की गई यात्रा सूची",
  },
  bn: {
    nav_track_plans: "প্ল্যান ট্র্যাক",
    nav_saved_spots: "সেভ করা জায়গা",
    nav_sign_in: "সাইন ইন",
    hero_title: 'বাজেটের মধ্যে <span class="gradient-text">সেরা জায়গা</span> খুঁজুন',
    hero_subtitle: "ইন্টারেক্টিভ ম্যাপ ও AI বাজেট ফিল্টারের মাধ্যমে যেকোনো এলাকার সাশ্রয়ী জায়গা খুঁজে নিন।",
    label_location: "লোকেশন",
    ph_location: "শহর বা এলাকার নাম লিখুন (যেমন Agartala, Kolkata)...",
    label_query: "আপনি কী খুঁজছেন?",
    ph_query: "যেমন restaurant, cafes, street food, budget stays",
    label_budget: "সর্বোচ্চ বাজেট",
    label_radius: "খোঁজার দূরত্ব",
    btn_explore: "বাজেট জায়গা খুঁজুন",
    btn_plan_day: "সারাদিনের প্ল্যান",
    stat_total: "🎯 মোট ফলাফল",
    stat_rating: "⭐ গড় রেটিং",
    stat_cheap: "🏷️ সস্তা / ফ্রি",
    stat_moderate: "💲💲 মাঝারি",
    ai_title: "AI বাজেট কনসিয়ার্জ পরামর্শ",
    map_title: "ম্যাপ ও রুট নেভিগেটর",
    filter_cat: "বিভাগ:",
    filter_sort: "সাজান:",
    filter_open: "🟢 এখন খোলা",
    drawer_title: "সেভ করা ভ্রমণ তালিকা",
  },
  es: {
    nav_track_plans: "Mis Planes",
    nav_saved_spots: "Guardados",
    nav_sign_in: "Iniciar sesión",
    hero_title: 'Encuentra Lugares <span class="gradient-text">Económicos</span> y Bien Valorados',
    hero_subtitle: "Filtros inteligentes por presupuesto con IA, mapas interactivos y navegación directa.",
    label_location: "Ubicación",
    ph_location: "Escribe ciudad o zona (ej. Madrid, París, Bhubaneswar)...",
    label_query: "¿Qué estás buscando?",
    ph_query: "ej. restaurant, cafes, street food, budget stays",
    label_budget: "Presupuesto Máx.",
    label_radius: "Radio de Búsqueda",
    btn_explore: "Explorar Lugares",
    btn_plan_day: "Planear el Día",
    stat_total: "🎯 Coincidencias",
    stat_rating: "⭐ Calificación",
    stat_cheap: "🏷️ Económico / Gratis",
    stat_moderate: "💲💲 Moderado",
    ai_title: "Recomendaciones del Asistente IA",
    map_title: "Mapa y Navegador de Rutas",
    filter_cat: "Categoría:",
    filter_sort: "Ordenar por:",
    filter_open: "🟢 Abierto Ahora",
    drawer_title: "Lista de Viaje Guardada",
  },
  fr: {
    nav_track_plans: "Mes Plans",
    nav_saved_spots: "Favoris",
    nav_sign_in: "Connexion",
    hero_title: 'Trouvez des Lieux <span class="gradient-text">Abordables</span> et Bien Notés',
    hero_subtitle: "Filtrage budgétaire intelligent par IA avec cartes interactives et itinéraires directs.",
    label_location: "Lieu",
    ph_location: "Ville ou quartier (ex. Paris, Lyon, Bhubaneswar)...",
    label_query: "Que recherchez-vous ?",
    ph_query: "ex. restaurant, cafes, street food, budget stays",
    label_budget: "Budget Max",
    label_radius: "Rayon de Recherche",
    btn_explore: "Explorer les Lieux",
    btn_plan_day: "Planifier la Journée",
    stat_total: "🎯 Résultats",
    stat_rating: "⭐ Note Moyenne",
    stat_cheap: "🏷️ Économique / Gratuit",
    stat_moderate: "💲💲 Modéré",
    ai_title: "Recommandations du Concierge IA",
    map_title: "Carte & Navigateur d'Itinéraire",
    filter_cat: "Catégorie :",
    filter_sort: "Trier par :",
    filter_open: "🟢 Ouvert",
    drawer_title: "Liste de Voyage Enregistrée",
  },
  or: {
    nav_track_plans: "ପ୍ଲାନ୍ ଟ୍ରାକ୍",
    nav_saved_spots: "ସେଭ୍ ସ୍ଥାନ",
    nav_sign_in: "ସାଇନ୍ ଇନ୍",
    hero_title: 'ଆପଣଙ୍କ ବଜେଟ୍ରେ <span class="gradient-text">ଶ୍ରେଷ୍ଠ ସ୍ଥାନ</span> ଖୋଜନ୍ତୁ',
    hero_subtitle: "ଇଣ୍ଟରାକ୍ଟିଭ୍ ମ୍ୟାପ୍ ଏବଂ AI ବଜେଟ୍ ଫିଲ୍ଟର ସହିତ ନିକଟସ୍ଥ ଶସ୍ତା ଓ ଉତ୍ତମ ସ୍ଥାନ ପାଆନ୍ତୁ।",
    label_location: "ସ୍ଥାନ",
    ph_location: "ସହର କିମ୍ବା ଅଞ୍ଚଳ ଲେଖନ୍ତୁ (ଯେପରି Bhubaneswar, Puri)...",
    label_query: "ଆପଣ କଣ ଖୋଜୁଛନ୍ତି?",
    ph_query: "ଯେପରି restaurant, cafes, street food, budget stays",
    label_budget: "ସର୍ବାଧିକ ବଜେଟ୍",
    label_radius: "ଖୋଜିବା ଦୂରତା",
    btn_explore: "ବଜେଟ୍ ସ୍ଥାନ ଖୋଜନ୍ତୁ",
    btn_plan_day: "ସମ୍ପୂର୍ଣ୍ଣ ଦିନ ପ୍ଲାନ୍",
    stat_total: "🎯 ମୋଟ୍ ଫଳାଫଳ",
    stat_rating: "⭐ ହାରାହାରି ରେଟିଂ",
    stat_cheap: "🏷️ ଶସ୍ତା / ମାଗଣା",
    stat_moderate: "💲💲 ମଧ୍ୟମ",
    ai_title: "AI ବଜେଟ୍ ପରାମର୍ଶ",
    map_title: "ମ୍ୟାପ୍ ଏବଂ ରୁଟ୍ ନେଭିଗେଟର୍",
    filter_cat: "ବର୍ଗ:",
    filter_sort: "ସଜାନ୍ତୁ:",
    filter_open: "🟢 ଏବେ ଖୋଲା",
    drawer_title: "ସେଭ୍ ହୋଇଥିବା ଯାତ୍ରା ତାଲିକା",
  },
  te: {
    nav_track_plans: "ప్లాన్‌లు",
    nav_saved_spots: "సేవ్ చేసినవి",
    nav_sign_in: "సైన్ ఇన్",
    hero_title: 'మీ బడ్జెట్‌లో <span class="gradient-text">అత్యుత్తమ ప్రదేశాలు</span> కనుగొనండి',
    hero_subtitle: "ఇంటరాక్టివ్ మ్యాప్‌లు మరియు AI బడ్జెట్ ఫిల్టర్‌లతో సమీపంలోని చవకైన ప్రదేశాలు చూడండి.",
    label_location: "ప్రాంతం",
    ph_location: "నగరం లేదా ప్రాంతం టైప్ చేయండి (ఉదా. Hyderabad, Vizag)...",
    label_query: "మీరు ఏమి వెతుకుతున్నారు?",
    ph_query: "ఉదా. restaurant, cafes, street food, budget stays",
    label_budget: "గరిష్ట బడ్జెట్",
    label_radius: "శోధన పరిధి",
    btn_explore: "బడ్జెట్ ప్రదేశాలు చూడండి",
    btn_plan_day: "రోజు ప్లాన్ చేయండి",
    stat_total: "🎯 మొత్తం ఫలితాలు",
    stat_rating: "⭐ సగటు రేటింగ్",
    stat_cheap: "🏷️ చవక / ఉచితం",
    stat_moderate: "💲💲 మధ్యస్థం",
    ai_title: "AI బడ్జెట్ సిఫార్సులు",
    map_title: "మ్యాప్ & రూట్ నావిగేటర్",
    filter_cat: "వర్గం:",
    filter_sort: "క్రమం:",
    filter_open: "🟢 ఇప్పుడు తెరిచి ఉంది",
    drawer_title: "సేవ్ చేసిన ట్రిప్ జాబితా",
  },
  ta: {
    nav_track_plans: "திட்டங்கள்",
    nav_saved_spots: "சேமித்தவை",
    nav_sign_in: "உள்நுழைக",
    hero_title: 'உங்கள் பட்ஜெட்டில் <span class="gradient-text">சிறந்த இடங்களை</span> கண்டறியுங்கள்',
    hero_subtitle: "AI பட்ஜெட் வடிகட்டி மற்றும் வரைபடத்துடன் அருகிலுள்ள மலிவான இடங்களைப் பாருங்கள்.",
    label_location: "இடம்",
    ph_location: "நகரம் அல்லது பகுதியை உள்ளிடவும் (எ.கா. Chennai, Madurai)...",
    label_query: "எதைத் தேடுகிறீர்கள்?",
    ph_query: "எ.கா. restaurant, cafes, street food, budget stays",
    label_budget: "அதிகபட்ச பட்ஜெட்",
    label_radius: "தேடல் தூரம்",
    btn_explore: "இடங்களைத் தேடுங்கள்",
    btn_plan_day: "முழு நாள் திட்டம்",
    stat_total: "🎯 மொத்த இடங்கள்",
    stat_rating: "⭐ சராசரி மதிப்பீடு",
    stat_cheap: "🏷️ மலிவு / இலவசம்",
    stat_moderate: "💲💲 நடுத்தரம்",
    ai_title: "AI பட்ஜெட் பரிந்துரைகள்",
    map_title: "வரைபடம் & வழி காட்டி",
    filter_cat: "வகை:",
    filter_sort: "வரிசை:",
    filter_open: "🟢 இப்போது திறந்துள்ளது",
    drawer_title: "சேமித்த பயணப் பட்டியல்",
  },
  ml: {
    nav_track_plans: "പ്ലാനുകൾ",
    nav_saved_spots: "സേവ് ചെയ്തവ",
    nav_sign_in: "സൈൻ ഇൻ",
    hero_title: 'നിങ്ങളുടെ ബജറ്റിൽ <span class="gradient-text">മികച്ച സ്ഥലങ്ങൾ</span> കണ്ടെത്തൂ',
    hero_subtitle: "ഇന്ററാക്ടീവ് മാപ്പും AI ബജറ്റ് ഫിൽട്ടറും ഉപയോഗിച്ച് അടുത്തുള്ള കുറഞ്ഞ ചെലവുള്ള ഇടങ്ങൾ കാണൂ.",
    label_location: "സ്ഥലം",
    ph_location: "നഗരം അല്ലെങ്കിൽ സ്ഥലം നൽകുക (ഉദാ. Kochi, Trivandrum)...",
    label_query: "എന്താണ് തിരയുന്നത്?",
    ph_query: "ഉദാ. restaurant, cafes, street food, budget stays",
    label_budget: "പരമാവധി ബജറ്റ്",
    label_radius: "തിരയൽ പരിധി",
    btn_explore: "സ്ഥലങ്ങൾ കണ്ടെത്തുക",
    btn_plan_day: "മുഴുവൻ ദിവസ പ്ലാൻ",
    stat_total: "🎯 ആകെ ഫലങ്ങൾ",
    stat_rating: "⭐ ശരാശരി റേറ്റിംഗ്",
    stat_cheap: "🏷️ ചെലവ് കുറഞ്ഞത് / സൗജന്യം",
    stat_moderate: "💲💲 മിതമായത്",
    ai_title: "AI ബജറ്റ് നിർദ്ദേശങ്ങൾ",
    map_title: "മാപ്പും റൂട്ട് നാവിഗേറ്ററും",
    filter_cat: "വിഭാഗം:",
    filter_sort: "ക്രമീകരിക്കുക:",
    filter_open: "🟢 ഇപ്പോൾ തുറന്നിരിക്കുന്നു",
    drawer_title: "സേവ് ചെയ്ത യാത്രാ ലിസ്റ്റ്",
  },
  kn: {
    nav_track_plans: "ಪ್ಲಾನ್‌ಗಳು",
    nav_saved_spots: "ಉಳಿಸಿದ ಸ್ಥಳಗಳು",
    nav_sign_in: "ಸೈನ್ ಇನ್",
    hero_title: 'ನಿಮ್ಮ ಬಜೆಟ್‌ನಲ್ಲಿ <span class="gradient-text">ಅತ್ಯುತ್ತಮ ಸ್ಥಳಗಳನ್ನು</span> ಹುಡುಕಿ',
    hero_subtitle: "ಇಂಟರಾಕ್ಟಿವ್ ನಕ್ಷೆ ಮತ್ತು AI ಬಜೆಟ್ ಫಿಲ್ಟರ್‌ನೊಂದಿಗೆ ಹತ್ತಿರದ ಕೈಗೆಟುಕುವ ಸ್ಥಳಗಳನ್ನು ಪಡೆಯಿರಿ.",
    label_location: "ಸ್ಥಳ",
    ph_location: "ನಗರ ಅಥವಾ ಪ್ರದೇಶ ನಮೂದಿಸಿ (ಉದಾ. Bengaluru, Mysuru)...",
    label_query: "ನೀವು ಏನು ಹುಡುಕುತ್ತಿದ್ದೀರಿ?",
    ph_query: "ಉದಾ. restaurant, cafes, street food, budget stays",
    label_budget: "ಗರಿಷ್ಠ ಬಜೆಟ್",
    label_radius: "ಹುಡುಕಾಟ ವ್ಯಾಪ್ತಿ",
    btn_explore: "ಬಜೆಟ್ ಸ್ಥಳಗಳನ್ನು ಹುಡುಕಿ",
    btn_plan_day: "ಪೂರ್ಣ ದಿನದ ಪ್ಲಾನ್",
    stat_total: "🎯 ಒಟ್ಟು ಸ್ಥಳಗಳು",
    stat_rating: "⭐ ಸರಾಸರಿ ರೇಟಿಂಗ್",
    stat_cheap: "🏷️ ಅಗ್ಗ / ಉಚಿತ",
    stat_moderate: "💲💲 ಮಧ್ಯಮ",
    ai_title: "AI ಬಜೆಟ್ ಶಿಫಾರಸುಗಳು",
    map_title: "ನಕ್ಷೆ ಮತ್ತು ಮಾರ್ಗ ದರ್ಶಕ",
    filter_cat: "ವರ್ಗ:",
    filter_sort: "ವಿಂಗಡಿಸಿ:",
    filter_open: "🟢 ಈಗ ತೆರೆದಿದೆ",
    drawer_title: "ಉಳಿಸಿದ ಪ್ರವಾಸ ಪಟ್ಟಿ",
  },
  as: {
    nav_track_plans: "প্লেন ট্ৰেক",
    nav_saved_spots: "চেভ কৰা ঠাই",
    nav_sign_in: "ছাইন ইন",
    hero_title: 'আপোনাৰ বাজেটত <span class="gradient-text">শ্ৰেষ্ঠ ঠাই</span> বিচাৰক',
    hero_subtitle: "ইণ্টাৰেক্টিভ মেপ আৰু AI বাজেট ফিল্টাৰৰ সহায়ত ওচৰৰ সস্তীয়া আৰু ভাল ঠাই পাওক।",
    label_location: "ঠাই",
    ph_location: "চহৰ বা অঞ্চল লিখক (যেনে Guwahati, Jorhat)...",
    label_query: "আপুনি কি বিচাৰিছে?",
    ph_query: "যেনে restaurant, cafes, street food, budget stays",
    label_budget: "সৰ্বোচ্চ বাজেট",
    label_radius: "সন্ধানৰ দূৰত্ব",
    btn_explore: "বাজেট ঠাই বিচাৰক",
    btn_plan_day: "সম্পূৰ্ণ দিনৰ প্লেন",
    stat_total: "🎯 মুঠ ফলাফল",
    stat_rating: "⭐ গড় ৰেটিং",
    stat_cheap: "🏷️ সস্তীয়া / বিনামূলীয়া",
    stat_moderate: "💲💲 মধ্যমীয়া",
    ai_title: "AI বাজেট পৰামৰ্শ",
    map_title: "মেপ আৰু ৰুট নেভিগেটৰ",
    filter_cat: "শ্ৰেণী:",
    filter_sort: "সজাওক:",
    filter_open: "🟢 এতিয়া খোলা",
    drawer_title: "চেভ কৰা ভ্ৰমণ তালিকা",
  },
  gu: {
    nav_track_plans: "પ્લાન ટ્રેક",
    nav_saved_spots: "સેવ કરેલ સ્થળો",
    nav_sign_in: "સાઇન ઇન",
    hero_title: 'તમારા બજેટમાં <span class="gradient-text">શ્રેષ્ઠ સ્થળો</span> શોધો',
    hero_subtitle: "ઇન્ટરેક્ટિવ મેપ અને AI બજેટ ફિલ્ટર સાથે નજીકના સસ્તા અને ઉત્તમ સ્થળો મેળવો.",
    label_location: "સ્થળ",
    ph_location: "શહેર અથવા વિસ્તાર લખો (દા.ત. Ahmedabad, Surat)...",
    label_query: "તમે શું શોધી રહ્યા છો?",
    ph_query: "દા.ત. restaurant, cafes, street food, budget stays",
    label_budget: "મહત્તમ બજેટ",
    label_radius: "શોધ ત્રિજ્યા",
    btn_explore: "બજેટ સ્થળો શોધો",
    btn_plan_day: "આખા દિવસનો પ્લાન",
    stat_total: "🎯 કુલ પરિણામો",
    stat_rating: "⭐ સરેરાશ રેટિંગ",
    stat_cheap: "🏷️ સસ્તું / મફત",
    stat_moderate: "💲💲 મધ્યમ",
    ai_title: "AI બજેટ ભલામણો",
    map_title: "મેપ અને રૂટ નેવિગેટર",
    filter_cat: "શ્રેણી:",
    filter_sort: "ક્રમ:",
    filter_open: "🟢 અત્યારે ખુલ્લું છે",
    drawer_title: "સેવ કરેલ ટ્રિપ લિસ્ટ",
  },
  mr: {
    nav_track_plans: "प्लॅन ट्रॅक",
    nav_saved_spots: "सेव्ह केलेली ठिकाणे",
    nav_sign_in: "साइन इन",
    hero_title: 'तुमच्या बजेटमध्ये <span class="gradient-text">सर्वोत्तम ठिकाणे</span> शोधा',
    hero_subtitle: "इंटरअ‍ॅक्टिव्ह मॅप आणि AI बजेट फिल्टरसह जवळची परवडणारी ठिकाणे मिळवा.",
    label_location: "ठिकाण",
    ph_location: "शहर किंवा भाग टाइप करा (उदा. Pune, Mumbai)...",
    label_query: "तुम्ही काय शोधत आहात?",
    ph_query: "उदा. restaurant, cafes, street food, budget stays",
    label_budget: "कमाल बजेट",
    label_radius: "शोध अंतर",
    btn_explore: "बजेट ठिकाणे शोधा",
    btn_plan_day: "पूर्ण दिवसाचा प्लॅन",
    stat_total: "🎯 एकूण ठिकाणे",
    stat_rating: "⭐ सरासरी रेटिंग",
    stat_cheap: "🏷️ स्वस्त / मोफत",
    stat_moderate: "💲💲 मध्यम",
    ai_title: "AI बजेट शिफारसी",
    map_title: "मॅप आणि रूट नेव्हिगेटर",
    filter_cat: "प्रकार:",
    filter_sort: "क्रमवारी:",
    filter_open: "🟢 आता सुरू आहे",
    drawer_title: "सेव्ह केलेली ट्रिप यादी",
  },
  bho: {
    nav_track_plans: "प्लान देखीं",
    nav_saved_spots: "सेव जगह",
    nav_sign_in: "साइन इन",
    hero_title: 'अपन बजट में <span class="gradient-text">बढ़िया जगह</span> खोजीं',
    hero_subtitle: "मैप आ AI बजट फ़िल्टर से अपना नजदीक के सस्ता आ बढ़िया जगह जानीं।",
    label_location: "जगह",
    ph_location: "शहर या इलाका लिखीं (जइसे Patna, Varanasi)...",
    label_query: "का खोजत बानी?",
    ph_query: "जइसे restaurant, cafes, street food, budget stays",
    label_budget: "सबसे जादे बजट",
    label_radius: "खोज के दूरी",
    btn_explore: "बजट जगह खोजीं",
    btn_plan_day: "पूरा दिन के प्लान",
    stat_total: "🎯 कुल जगह",
    stat_rating: "⭐ औसत रेटिंग",
    stat_cheap: "🏷️ सस्ता / मुफ़्त",
    stat_moderate: "💲💲 ठीक-ठाक",
    ai_title: "AI बजट सलाह",
    map_title: "मैप आ रास्ता देखावे वाला",
    filter_cat: "श्रेणी:",
    filter_sort: "सजाईं:",
    filter_open: "🟢 अभी खुलल बा",
    drawer_title: "सेव कइल यात्रा लिस्ट",
  },
};

function applyLanguage(lang) {
  const safeLang = I18N[lang] ? lang : "en";
  currentLang = safeLang;
  localStorage.setItem(LANG_STORAGE_KEY, safeLang);
  document.documentElement.lang = safeLang;

  const select = document.getElementById("lang-select");
  if (select) select.value = safeLang;

  const dict = I18N[safeLang];
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    if (dict[key] !== undefined) {
      if (key === "hero_title") {
        el.innerHTML = dict[key];
      } else {
        el.textContent = dict[key];
      }
    }
  });

  document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
    const key = el.getAttribute("data-i18n-placeholder");
    if (dict[key] !== undefined) {
      el.setAttribute("placeholder", dict[key]);
    }
  });
}

function initLanguage() {
  const select = document.getElementById("lang-select");
  applyLanguage(currentLang);
  if (select) {
    select.addEventListener("change", (e) => {
      applyLanguage(e.target.value);
    });
  }
}

// --- Dark / Light Theme Toggle ---
const THEME_STORAGE_KEY = "bt_theme";

function applyTheme(theme) {
  const normalized = theme === "light" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", normalized);
  const btn = document.getElementById("theme-toggle-btn");
  if (btn) {
    btn.innerHTML =
      normalized === "light"
        ? '<i class="fa-solid fa-moon"></i><span>Dark</span>'
        : '<i class="fa-solid fa-sun"></i><span>Light</span>';
  }
}

function initTheme() {
  const savedTheme = localStorage.getItem(THEME_STORAGE_KEY) || "dark";
  applyTheme(savedTheme);
  initAmbientParticles();

  const btn = document.getElementById("theme-toggle-btn");
  if (btn) {
    btn.addEventListener("click", () => {
      const current = document.documentElement.getAttribute("data-theme") || "dark";
      const next = current === "dark" ? "light" : "dark";
      localStorage.setItem(THEME_STORAGE_KEY, next);
      applyTheme(next);
    });
  }
}

function initAmbientParticles() {
  const canvas = document.getElementById("ambient-particles");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  let width = (canvas.width = window.innerWidth);
  let height = (canvas.height = window.innerHeight);

  window.addEventListener("resize", () => {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
  });

  const particles = Array.from({ length: 42 }, () => ({
    x: Math.random() * width,
    y: Math.random() * height,
    r: 1.2 + Math.random() * 2.0,
    vx: (Math.random() - 0.5) * 0.45,
    vy: -0.2 - Math.random() * 0.45,
    alpha: 0.25 + Math.random() * 0.45,
  }));

  function tick() {
    const isLight = document.documentElement.getAttribute("data-theme") === "light";
    if (!isLight) {
      ctx.clearRect(0, 0, width, height);
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        if (p.y < -10) {
          p.y = height + 10;
          p.x = Math.random() * width;
        }
        if (p.x < -10) p.x = width + 10;
        if (p.x > width + 10) p.x = -10;

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(94, 234, 212, ${p.alpha})`;
        ctx.fill();
      }
    }
    requestAnimationFrame(tick);
  }

  requestAnimationFrame(tick);
}

// --- Event Listeners ---
function initEventListeners() {
  // Radius slider update
  radiusSlider.addEventListener("input", (e) => {
    state.radiusKm = parseFloat(e.target.value);
    radiusVal.textContent = `${state.radiusKm.toFixed(1)} km`;
    if (state.radiusCircle && state.lat && state.lng) {
      state.radiusCircle.setRadius(state.radiusKm * 1000);
    }
  });

  // Query preset pills
  document.querySelectorAll(".pill-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      queryInput.value = btn.dataset.query;
      if (state.lat && state.lng) {
        performSearch();
      }
    });
  });

  // GPS Geolocation
  gpsBtn.addEventListener("click", handleGPSLocation);

  // Geocoding Autocomplete with debounce
  let debounceTimeout = null;
  locationInput.addEventListener("input", (e) => {
    const val = e.target.value.trim();
    // Reset stale coordinates whenever user types a different location
    if (val !== state.locationName) {
      state.lat = null;
      state.lng = null;
      locationStatus.textContent = val ? "🔍 Pick a match or press Search to auto-detect" : "";
    }
    clearTimeout(debounceTimeout);
    if (val.length < 2) {
      hideGeocodeDropdown();
      return;
    }
    debounceTimeout = setTimeout(() => fetchGeocodeSuggestions(val), 350);
  });

  // Hide dropdown on click outside
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".location-group")) {
      hideGeocodeDropdown();
    }
  });

  // Search Form Submit
  searchForm.addEventListener("submit", (e) => {
    e.preventDefault();
    hideGeocodeDropdown();
    const placeText = locationInput.value.trim();

    if (!state.lat || !state.lng || (placeText && placeText !== state.locationName)) {
      if (placeText) {
        showLoading("Resolving location...");
        fetch(`/api/geocode?place=${encodeURIComponent(placeText)}`)
          .then((r) => r.json())
          .then((data) => {
            hideLoading();
            if (data.matches && data.matches.length > 0) {
              const match = data.matches[0];
              setLocation(match.lat, match.lng, match.formatted_address);
              performSearch();
            } else {
              alert("Location not found. Please pick from suggested matches or use GPS.");
            }
          })
          .catch((err) => {
            hideLoading();
            alert("Error locating place. Please try again.");
          });
        return;
      } else {
        alert("Please specify a search location.");
        return;
      }
    }
    performSearch();
  });

  // Filter toolbar changes
  categoryFilter.addEventListener("change", applyFiltersAndRender);
  sortSelect.addEventListener("change", applyFiltersAndRender);
  openNowCheckbox.addEventListener("change", applyFiltersAndRender);

  // AI Vibe Filter Pills
  document.querySelectorAll(".vibe-pill").forEach((pill) => {
    pill.addEventListener("click", () => {
      state.selectedVibe = pill.dataset.vibe;
      document.querySelectorAll(".vibe-pill").forEach((p) => p.classList.remove("active"));
      pill.classList.add("active");
      applyFiltersAndRender();
    });
  });

  // Quick Tour Button
  if (quickTourBtn) {
    quickTourBtn.addEventListener("click", () => {
      const candidates = state.filteredPlaces.slice(0, 5);
      if (candidates.length === 0) {
        alert("No places available to route. Try searching or adjusting filters.");
        return;
      }
      buildAndRenderOptimizedTour(candidates, "⚡ Quick Walking Tour (Top Spots)");
    });
  }

  // Map Tile Switcher Buttons
  document.querySelectorAll(".tile-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const layerKey = btn.dataset.layer;
      switchMapTileLayer(layerKey);
      document.querySelectorAll(".tile-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
    });
  });

  // Walking Isochrone Rings Toggle
  if (toggleWalkRingsBtn) {
    toggleWalkRingsBtn.addEventListener("click", () => {
      state.showWalkRings = !state.showWalkRings;
      toggleWalkRingsBtn.classList.toggle("active", state.showWalkRings);
      renderWalkingRings();
    });
  }

  // Route Tour Controls (Mode Toggle & Close)
  document.querySelectorAll(".btn-mode").forEach((btn) => {
    btn.addEventListener("click", () => {
      const mode = btn.dataset.mode;
      if (mode === state.routeMode) return;
      state.routeMode = mode;
      document.querySelectorAll(".btn-mode").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");

      if (state.activeRoutePlaces.length > 0) {
        buildAndRenderOptimizedTour(state.activeRoutePlaces, state.activeRouteTitle, false);
      }
    });
  });

  if (closeRouteBtn) {
    closeRouteBtn.addEventListener("click", clearActiveRoute);
  }

  // Drawer Tour Button
  if (planSavedTourBtn) {
    planSavedTourBtn.addEventListener("click", () => {
      const savedList = Object.values(state.savedPlaces);
      if (savedList.length === 0) {
        alert("No saved places to tour yet. Click the heart icon on places to add them.");
        return;
      }
      closeDrawer();
      buildAndRenderOptimizedTour(savedList, "🗺️ Saved Bucket-List Tour");
      resultsSection.classList.remove("hidden");
      resultsSection.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  // Saved Drawer toggle
  openSavedBtn.addEventListener("click", openDrawer);
  closeSavedBtn.addEventListener("click", closeDrawer);
  drawerBackdrop.addEventListener("click", closeDrawer);
  clearSavedBtn.addEventListener("click", () => {
    state.savedPlaces = {};
    localStorage.removeItem("bt_saved_places");
    updateSavedBadge();
    renderSavedPlaces();
    renderPlacesList();
    if (authToken) {
      fetch("/api/bucket-list", {
        method: "DELETE",
        headers: { Authorization: `Bearer ${authToken}` },
      }).catch(() => {});
    }
  });
}

// --- GPS Geolocation ---
function handleGPSLocation() {
  if (!navigator.geolocation) {
    alert("Geolocation is not supported by your browser.");
    return;
  }
  locationStatus.textContent = "Detecting GPS location...";
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const lat = pos.coords.latitude;
      const lng = pos.coords.longitude;
      setLocation(lat, lng, `My Location (${lat.toFixed(4)}, ${lng.toFixed(4)})`);
      locationStatus.textContent = `📍 GPS Detected: ${lat.toFixed(4)}, ${lng.toFixed(4)}`;
    },
    (err) => {
      locationStatus.textContent = "⚠️ GPS permission denied. Please type a place name.";
    },
    { timeout: 10000 }
  );
}

// --- Geocoding Suggestions ---
async function fetchGeocodeSuggestions(query) {
  try {
    const res = await fetch(`/api/geocode?place=${encodeURIComponent(query)}`);
    if (!res.ok) return;
    const data = await res.json();
    const matches = data.matches || [];
    renderGeocodeDropdown(matches);
  } catch (err) {
    console.error("Geocoding fetch error:", err);
  }
}

function renderGeocodeDropdown(matches) {
  if (!matches || matches.length === 0) {
    hideGeocodeDropdown();
    return;
  }
  geocodeDropdown.innerHTML = matches
    .map(
      (m) =>
        `<div class="geocode-item" data-lat="${m.lat}" data-lng="${m.lng}" data-address="${m.formatted_address}">
          📍 ${m.formatted_address}
        </div>`
    )
    .join("");

  geocodeDropdown.classList.remove("hidden");

  geocodeDropdown.querySelectorAll(".geocode-item").forEach((item) => {
    item.addEventListener("click", () => {
      const lat = parseFloat(item.dataset.lat);
      const lng = parseFloat(item.dataset.lng);
      const addr = item.dataset.address;
      setLocation(lat, lng, addr);
      hideGeocodeDropdown();
    });
  });
}

function setLocation(lat, lng, address) {
  state.lat = lat;
  state.lng = lng;
  state.locationName = address;
  locationInput.value = address;
  locationStatus.textContent = `📍 Coordinates: ${lat.toFixed(4)}, ${lng.toFixed(4)}`;
}

function hideGeocodeDropdown() {
  geocodeDropdown.classList.add("hidden");
  geocodeDropdown.innerHTML = "";
}

// --- Offline / Fallback Banner Helpers ---
function showFallbackBanner(message, icon = "🛡️") {
  const banner = document.getElementById("fallback-banner");
  const textEl = document.getElementById("fallback-banner-text");
  const iconEl = document.getElementById("fallback-banner-icon");
  if (!banner || !textEl) return;
  if (iconEl) iconEl.textContent = icon;
  textEl.textContent = message;
  banner.classList.remove("hidden");
}

function hideFallbackBanner() {
  const banner = document.getElementById("fallback-banner");
  if (banner) banner.classList.add("hidden");
}

const fallbackCloseBtn = document.getElementById("fallback-banner-close");
if (fallbackCloseBtn) {
  fallbackCloseBtn.addEventListener("click", hideFallbackBanner);
}

window.addEventListener("offline", () => {
  showFallbackBanner("You are offline. Your saved Trip Bucket List and last search results remain available.", "📡");
});

window.addEventListener("online", () => {
  hideFallbackBanner();
});

function saveLastSearchOffline(payload, data) {
  try {
    localStorage.setItem(
      LAST_SEARCH_STORAGE_KEY,
      JSON.stringify({
        savedAt: Date.now(),
        locationName: state.locationName,
        lat: state.lat,
        lng: state.lng,
        radiusKm: state.radiusKm,
        query: payload.query,
        results: data.results || [],
        ai_summary: data.ai_summary || "",
      })
    );
  } catch (e) {
    // Ignore storage quota errors
  }
}

function loadLastSearchOffline() {
  try {
    const raw = localStorage.getItem(LAST_SEARCH_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}

function renderSearchResponse(data) {
  state.places = data.results || [];
  state.aiSummary = data.ai_summary || "";

  hideLoading();
  resultsSection.classList.remove("hidden");

  if (data.fallback_mode && data.fallback_notice) {
    const icon = data.fallback_mode === "offline" ? "📡" : "🛡️";
    showFallbackBanner(data.fallback_notice, icon);
  } else {
    hideFallbackBanner();
  }

  // Display AI Concierge Summary if present
  if (state.aiSummary && aiConciergeCard && aiSummaryText) {
    aiSummaryText.textContent = state.aiSummary;
    aiConciergeCard.classList.remove("hidden");
  } else if (aiConciergeCard) {
    aiConciergeCard.classList.add("hidden");
  }

  // Reset vibe filter to all on new search
  state.selectedVibe = "all";
  document.querySelectorAll(".vibe-pill").forEach((p) => p.classList.remove("active"));
  const allPill = document.querySelector('.vibe-pill[data-vibe="all"]');
  if (allPill) allPill.classList.add("active");

  // Clear active route when new search is made
  clearActiveRoute();

  // Populate category dropdown
  populateCategoryFilter();

  // Apply filters, render metrics, map, and cards
  applyFiltersAndRender();

  // Scroll smoothly to results
  resultsSection.scrollIntoView({ behavior: "smooth", block: "start" });
}

// --- Search Execution ---
async function performSearch() {
  const query = queryInput.value.trim() || "restaurant";
  const maxBudget = parseInt(budgetSelect.value, 10);
  const radiusMeters = Math.round(state.radiusKm * 1000);
  const payload = {
    query: query,
    lat: state.lat,
    lng: state.lng,
    radius: radiusMeters,
    max_budget_level: maxBudget,
    language: currentLang,
  };

  showLoading(`Discovering budget ${query} near ${state.locationName}...`);

  try {
    const res = await fetch("/api/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      throw new Error(`Search request failed (${res.status})`);
    }

    const data = await res.json();
    if (Array.isArray(data.results) && data.results.length > 0 && data.fallback_mode !== "offline") {
      saveLastSearchOffline(payload, data);
    }

    renderSearchResponse(data);
  } catch (err) {
    // Offline / network failure rescue from localStorage
    const offlineSnapshot = loadLastSearchOffline();
    if (offlineSnapshot && Array.isArray(offlineSnapshot.results) && offlineSnapshot.results.length > 0) {
      if (state.lat === null && offlineSnapshot.lat != null) {
        state.lat = offlineSnapshot.lat;
        state.lng = offlineSnapshot.lng;
        state.locationName = offlineSnapshot.locationName || "Saved Area";
      }
      renderSearchResponse({
        results: offlineSnapshot.results,
        ai_summary: offlineSnapshot.ai_summary,
        fallback_mode: "offline",
        fallback_notice: `Connection unavailable — showing your last saved results (${offlineSnapshot.query} near ${offlineSnapshot.locationName || "previous area"}).`,
      });
      return;
    }

    hideLoading();
    alert(`Could not complete search: ${err.message}`);
  }
}

// --- Filter, Sort & Render ---
function populateCategoryFilter() {
  const categories = Array.from(
    new Set(state.places.map((p) => p.category || "Place").filter(Boolean))
  ).sort();

  categoryFilter.innerHTML = `<option value="all">All Categories</option>` +
    categories.map((c) => `<option value="${c}">${c}</option>`).join("");
}

function applyFiltersAndRender() {
  const selectedCategory = categoryFilter.value;
  const sortBy = sortSelect.value;
  const openOnly = openNowCheckbox.checked;

  let list = [...state.places];

  // Category filter
  if (selectedCategory !== "all") {
    list = list.filter((p) => (p.category || "Place") === selectedCategory);
  }

  // Open now filter
  if (openOnly) {
    list = list.filter((p) => p.open_now === true);
  }

  // AI Vibe filter
  if (state.selectedVibe && state.selectedVibe !== "all") {
    list = list.filter((p) => (p.ai_badge || "") === state.selectedVibe);
  }

  // Sorting
  if (sortBy === "rating") {
    list.sort((a, b) => (b.rating || 0) - (a.rating || 0) || (b.user_rating_count || 0) - (a.user_rating_count || 0));
  } else if (sortBy === "reviews") {
    list.sort((a, b) => (b.user_rating_count || 0) - (a.user_rating_count || 0));
  } else if (sortBy === "budget") {
    list.sort((a, b) => (a.price_score ?? 1) - (b.price_score ?? 1));
  }

  state.filteredPlaces = list;

  // Update Metrics
  updateAnalytics();

  // Render Map & Cards
  renderMap();
  renderPlacesList();
}

function updateAnalytics() {
  const total = state.filteredPlaces.length;
  statTotal.textContent = total;

  if (total > 0) {
    const avg = state.filteredPlaces.reduce((sum, p) => sum + (p.rating || 0), 0) / total;
    statRating.textContent = `${avg.toFixed(2)} / 5.0`;
  } else {
    statRating.textContent = "0.0";
  }

  const cheapCount = state.filteredPlaces.filter((p) => (p.price_score ?? 1) <= 1).length;
  const moderateCount = state.filteredPlaces.filter((p) => (p.price_score ?? 1) === 2).length;

  statCheap.textContent = cheapCount;
  statModerate.textContent = moderateCount;
}

// --- Leaflet Map Rendering ---
function renderMap() {
  if (!state.map) {
    // Initialize map
    state.map = L.map("map", {
      center: [state.lat || 20.2961, state.lng || 85.8245],
      zoom: 13,
      fullscreenControl: true,
    });

    // Mount initial tile provider
    switchMapTileLayer(state.activeTileKey);

    state.markersLayer = L.layerGroup().addTo(state.map);
    state.walkRingsLayer = L.layerGroup().addTo(state.map);
    state.routeLayer = L.layerGroup().addTo(state.map);
  } else if (state.lat && state.lng) {
    state.map.setView([state.lat, state.lng], 13);
    state.markersLayer.clearLayers();
    if (state.radiusCircle) state.map.removeLayer(state.radiusCircle);
    if (state.originMarker) state.map.removeLayer(state.originMarker);
  }

  if (!state.lat || !state.lng) return;

  // Add search origin marker
  const originIcon = L.divIcon({
    className: "custom-pin-wrapper",
    html: `<div class="pin-origin">📍</div>`,
    iconSize: [32, 32],
    iconAnchor: [16, 16],
  });

  state.originMarker = L.marker([state.lat, state.lng], { icon: originIcon })
    .bindPopup(`<div class="popup-card"><b>🎯 Search Origin</b><br>Radius: ${state.radiusKm.toFixed(1)} km</div>`)
    .addTo(state.map);

  // Add search radius circle
  state.radiusCircle = L.circle([state.lat, state.lng], {
    radius: state.radiusKm * 1000,
    color: "#0d9488",
    weight: 2,
    fillColor: "#14b8a6",
    fillOpacity: 0.1,
    dashArray: "6, 6",
  }).addTo(state.map);

  // Render walking rings if enabled
  renderWalkingRings();

  // Add Place Markers
  state.filteredPlaces.forEach((p, idx) => {
    if (!p.location || !p.location.latitude || !p.location.longitude) return;

    const lat = p.location.latitude;
    const lng = p.location.longitude;
    const score = p.price_score ?? 1;
    const symbol = p.price_symbol || "$";
    const bg = score <= 1 ? "#10b981" : score === 2 ? "#f59e0b" : "#ef4444";

    const pinIcon = L.divIcon({
      className: "custom-pin-wrapper",
      html: `<div class="custom-pin" style="background: ${bg}; color: white;">#${idx + 1} ${symbol}</div>`,
      iconSize: [50, 24],
      iconAnchor: [25, 12],
    });

    const openBadge = p.open_now === true
      ? '<span style="color: #6ee7b7; float: right; font-size: 11px; font-weight: 600;">🟢 Open</span>'
      : p.open_now === false
      ? '<span style="color: #fca5a5; float: right; font-size: 11px; font-weight: 600;">🔴 Closed</span>'
      : '';

    const gmapsUrl = p.google_maps_url || `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;

    const aiBadgeHtml = p.ai_badge
      ? `<div style="font-size: 11px; color: #c4b5fd; margin-bottom: 5px; font-weight: 700; background: rgba(139, 92, 246, 0.15); border: 1px solid rgba(139, 92, 246, 0.35); padding: 2px 6px; border-radius: 6px; display: inline-block;">✨ ${escapeHtml(p.ai_badge)}</div>`
      : '';

    const popupHtml = `
      <div class="popup-card">
        <div class="popup-title">#${idx + 1}. ${escapeHtml(p.name)}</div>
        ${aiBadgeHtml}
        <div class="popup-meta">🏷️ ${p.category || 'Place'} | <b>${p.price_symbol || '$'} ${p.price_level || 'Budget'}</b></div>
        <div style="font-size: 12px; margin-bottom: 6px;">
          ⭐ <b>${p.rating || 'N/A'}</b> <span style="color: #94a3b8; font-size: 11px;">(${p.user_rating_count || 0} reviews)</span>
          ${openBadge}
        </div>
        <div style="font-size: 11px; color: #94a3b8; margin-bottom: 8px;">📍 ${escapeHtml(p.address || '')}</div>
        <a href="${gmapsUrl}" target="_blank" rel="noopener noreferrer" class="popup-btn">🧭 Open in Google Maps ↗</a>
      </div>
    `;

    L.marker([lat, lng], { icon: pinIcon })
      .bindPopup(popupHtml, { maxWidth: 280 })
      .addTo(state.markersLayer);
  });
}

// --- Map Tile Layer Switcher ---
function switchMapTileLayer(layerKey) {
  const provider = TILE_PROVIDERS[layerKey] || TILE_PROVIDERS.topo;
  state.activeTileKey = layerKey;

  if (state.map) {
    if (state.currentTileLayer) {
      state.map.removeLayer(state.currentTileLayer);
    }
    state.currentTileLayer = L.tileLayer(provider.url, provider.options).addTo(state.map);
  }
}

// --- Walking Isochrone Rings (15 min & 30 min) ---
function renderWalkingRings() {
  if (!state.map || !state.walkRingsLayer) return;
  state.walkRingsLayer.clearLayers();

  if (!state.showWalkRings || !state.lat || !state.lng) return;

  // 15-min walk (~1.2 km at 4.8 km/h)
  const ring15 = L.circle([state.lat, state.lng], {
    radius: 1200,
    color: "#10b981",
    weight: 1.8,
    fillColor: "#10b981",
    fillOpacity: 0.06,
    dashArray: "4, 6",
  }).bindTooltip("🚶 15-min walk (~1.2 km)", { permanent: false, direction: "top" });

  // 30-min walk (~2.4 km)
  const ring30 = L.circle([state.lat, state.lng], {
    radius: 2400,
    color: "#f59e0b",
    weight: 1.8,
    fillColor: "#f59e0b",
    fillOpacity: 0.04,
    dashArray: "4, 6",
  }).bindTooltip("🚶 30-min walk (~2.4 km)", { permanent: false, direction: "top" });

  state.walkRingsLayer.addLayer(ring15);
  state.walkRingsLayer.addLayer(ring30);
}

// =========================================================
// PHASE 3: MULTI-STOP ROUTE OPTIMIZER & OSRM ENGINE
// =========================================================

/**
 * Haversine Distance helper (in meters)
 */
function getDistanceMeters(lat1, lon1, lat2, lon2) {
  const R = 6371e3; // Earth radius in meters
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lon2 - lon1) * Math.PI) / 180;

  const a = Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
            Math.cos(φ1) * Math.cos(φ2) *
            Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c;
}

/**
 * TSP Nearest-Neighbor Algorithm:
 * Returns places sorted in optimal sequential visiting order from origin.
 */
function optimizeStopOrder(originLat, originLng, places) {
  const validPlaces = places.filter(p => p.location && p.location.latitude && p.location.longitude);
  if (validPlaces.length <= 1) return validPlaces;

  let currentLat = originLat;
  let currentLng = originLng;
  const unvisited = [...validPlaces];
  const ordered = [];

  while (unvisited.length > 0) {
    let nearestIdx = 0;
    let nearestDist = Infinity;

    for (let i = 0; i < unvisited.length; i++) {
      const p = unvisited[i];
      const dist = getDistanceMeters(currentLat, currentLng, p.location.latitude, p.location.longitude);
      if (dist < nearestDist) {
        nearestDist = dist;
        nearestIdx = i;
      }
    }

    const nextPlace = unvisited.splice(nearestIdx, 1)[0];
    ordered.push(nextPlace);
    currentLat = nextPlace.location.latitude;
    currentLng = nextPlace.location.longitude;
  }

  return ordered;
}

/**
 * Fetch real route path from OSRM (Walking or Driving)
 */
async function fetchOSRMRoute(waypoints, mode = "walking") {
  // OSRM coordinates format: lng,lat;lng,lat;...
  const coordsParam = waypoints.map(wp => `${wp.lng.toFixed(6)},${wp.lat.toFixed(6)}`).join(";");
  const osrmMode = mode === "driving" ? "driving" : "foot";
  const url = `https://router.project-osrm.org/route/v1/${osrmMode}/${coordsParam}?overview=full&geometries=geojson`;

  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error("OSRM routing request failed");
    const data = await res.json();
    if (data.code === "Ok" && data.routes && data.routes.length > 0) {
      const route = data.routes[0];
      const geometry = route.geometry.coordinates.map(c => [c[1], c[0]]); // Leaflet is [lat, lng]
      return {
        success: true,
        coordinates: geometry,
        distanceMeters: route.distance,
        durationSeconds: route.duration,
      };
    }
    throw new Error("No route geometry returned");
  } catch (err) {
    console.warn("OSRM routing unavailable, using straight-line geodesic fallback:", err);
    // Fallback: straight lines
    let totalDist = 0;
    const fallbackCoords = waypoints.map(wp => [wp.lat, wp.lng]);
    for (let i = 0; i < waypoints.length - 1; i++) {
      totalDist += getDistanceMeters(waypoints[i].lat, waypoints[i].lng, waypoints[i+1].lat, waypoints[i+1].lng);
    }
    const speedKmh = mode === "driving" ? 35 : 4.5;
    const durationSeconds = (totalDist / (speedKmh * 1000 / 3600));

    return {
      success: true,
      coordinates: fallbackCoords,
      distanceMeters: totalDist,
      durationSeconds: durationSeconds,
      isFallback: true,
    };
  }
}

/**
 * Build & Render the Multi-Stop Tour
 */
async function buildAndRenderOptimizedTour(places, title = "Optimized Tour", reorder = true) {
  if (!state.lat || !state.lng) {
    alert("Please set a location first.");
    return;
  }

  showLoading("Calculating optimal multi-stop route...");

  // Optimize stop sequence
  const orderedPlaces = reorder
    ? optimizeStopOrder(state.lat, state.lng, places)
    : places;

  state.activeRoutePlaces = orderedPlaces;
  state.activeRouteTitle = title;

  // Create waypoints list: Origin -> Stop 1 -> Stop 2 ...
  const waypoints = [
    { lat: state.lat, lng: state.lng, name: "Start (Origin)", isOrigin: true }
  ];

  orderedPlaces.forEach((p, idx) => {
    if (p.location && p.location.latitude && p.location.longitude) {
      waypoints.push({
        lat: p.location.latitude,
        lng: p.location.longitude,
        name: p.name,
        category: p.category,
        price_symbol: p.price_symbol,
        rating: p.rating,
        id: p.id || `stop_${idx}`,
      });
    }
  });

  if (waypoints.length < 2) {
    hideLoading();
    alert("Not enough locations to build a route.");
    return;
  }

  // Fetch routing geometry
  const routeResult = await fetchOSRMRoute(waypoints, state.routeMode);

  hideLoading();

  // Clear previous route layer
  if (!state.routeLayer) {
    state.routeLayer = L.layerGroup().addTo(state.map);
  } else {
    state.routeLayer.clearLayers();
  }

  // Draw Route Polyline with modern gradient glow
  const polyline = L.polyline(routeResult.coordinates, {
    color: state.routeMode === "driving" ? "#3b82f6" : "#14b8a6",
    weight: 5,
    opacity: 0.9,
    lineJoin: "round",
  }).addTo(state.routeLayer);

  // Add subtle outer glow line
  L.polyline(routeResult.coordinates, {
    color: state.routeMode === "driving" ? "#60a5fa" : "#5eead4",
    weight: 10,
    opacity: 0.25,
    lineJoin: "round",
  }).addTo(state.routeLayer);

  // Add Waypoint Numbered Markers
  orderedPlaces.forEach((p, idx) => {
    if (!p.location || !p.location.latitude || !p.location.longitude) return;
    const lat = p.location.latitude;
    const lng = p.location.longitude;

    const waypointIcon = L.divIcon({
      className: "custom-pin-wrapper",
      html: `<div class="route-waypoint-pin">${idx + 1}</div>`,
      iconSize: [28, 28],
      iconAnchor: [14, 14],
    });

    const gmapsUrl = p.google_maps_url || `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;

    const popupHtml = `
      <div class="popup-card">
        <div class="popup-title">Stop #${idx + 1}: ${escapeHtml(p.name)}</div>
        <div class="popup-meta">🏷️ ${p.category || 'Place'} | <b>${p.price_symbol || '$'}</b> | ⭐ ${p.rating || 'N/A'}</div>
        <div style="font-size: 11px; color: #94a3b8; margin-bottom: 8px;">📍 ${escapeHtml(p.address || '')}</div>
        <a href="${gmapsUrl}" target="_blank" rel="noopener noreferrer" class="popup-btn">🧭 Directions in Google Maps ↗</a>
      </div>
    `;

    L.marker([lat, lng], { icon: waypointIcon })
      .bindPopup(popupHtml, { maxWidth: 280 })
      .addTo(state.routeLayer);
  });

  // Fit Map bounds to show entire route
  state.map.fitBounds(polyline.getBounds(), { padding: [40, 40] });

  // Update Route Tour Panel UI
  const distKm = (routeResult.distanceMeters / 1000).toFixed(2);
  const totalMins = Math.round(routeResult.durationSeconds / 60);
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  const timeStr = hours > 0 ? `${hours}h ${mins}m` : `${mins} mins`;

  routeTitle.textContent = `${state.routeMode === "driving" ? "🚗 Driving" : "🚶 Walking"} ${title}`;
  routeDist.textContent = `📏 ${distKm} km`;
  routeTime.textContent = `⏱️ ~${timeStr}`;
  routeStopsCount.textContent = `📍 ${orderedPlaces.length} Stops`;

  // Build Multi-Waypoint Google Maps Navigation Link
  // Google Maps directions format: https://www.google.com/maps/dir/lat0,lng0/lat1,lng1/lat2,lng2/...
  const gmapsCoords = [
    `${state.lat},${state.lng}`,
    ...orderedPlaces.map(p => `${p.location.latitude},${p.location.longitude}`)
  ].join("/");
  const gmapsTravelMode = state.routeMode === "driving" ? "driving" : "walking";
  routeGmapsBtn.href = `https://www.google.com/maps/dir/${gmapsCoords}/data=!4m2!4m1!3e${gmapsTravelMode === "driving" ? "0" : "2"}`;

  // Render Horizontal Stop Chips
  routeStopsList.innerHTML = `
    <div class="route-stop-chip" onclick="focusOnCoordinate(${state.lat}, ${state.lng})">
      <span class="stop-num-badge origin">📍</span>
      <div class="stop-info">
        <span class="stop-name">Start</span>
        <span class="stop-meta">Origin Location</span>
      </div>
    </div>
  ` + orderedPlaces.map((p, idx) => `
    <div class="route-stop-chip" onclick="focusOnCoordinate(${p.location.latitude}, ${p.location.longitude})">
      <span class="stop-num-badge">${idx + 1}</span>
      <div class="stop-info">
        <span class="stop-name">${escapeHtml(p.name)}</span>
        <span class="stop-meta">${p.category || 'Spot'} • ⭐ ${p.rating || 'N/A'}</span>
      </div>
    </div>
  `).join("");

  // Show Route Panel
  routeTourPanel.classList.remove("hidden");
}

window.focusOnCoordinate = function(lat, lng) {
  if (state.map) {
    state.map.setView([lat, lng], 16, { animate: true });
  }
};

function clearActiveRoute() {
  if (state.routeLayer) {
    state.routeLayer.clearLayers();
  }
  state.activeRoutePlaces = [];
  state.activeRouteTitle = "";
  if (routeTourPanel) {
    routeTourPanel.classList.add("hidden");
  }
}

// --- Render Places Cards ---
function renderPlacesList() {
  if (state.filteredPlaces.length === 0) {
    placesList.innerHTML = "";
    emptyState.classList.remove("hidden");
    return;
  }

  emptyState.classList.add("hidden");

  placesList.innerHTML = state.filteredPlaces
    .map((p, idx) => {
      const pid = p.id || `place_${idx}`;
      const isSaved = !!state.savedPlaces[pid];
      const score = p.price_score ?? 1;
      const budgetClass = score === 0 ? "badge-free" : score === 1 ? "badge-inexpensive" : "badge-moderate";
      const openBadge = p.open_now === true
        ? '<span class="badge badge-open">🟢 Open Now</span>'
        : p.open_now === false
        ? '<span class="badge badge-closed">🔴 Closed</span>'
        : '';
      const gmapsUrl = p.google_maps_url || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.name)}`;

      return `
        <div class="place-card" data-id="${pid}">
          <div class="card-top">
            <h4 class="card-title">#${idx + 1}. ${escapeHtml(p.name)}</h4>
            <div class="card-rating">⭐ ${p.rating || 'N/A'} <small>(${p.user_rating_count || 0})</small></div>
          </div>
          <div class="card-badges">
            ${p.ai_badge ? `<span class="badge badge-ai">✨ ${escapeHtml(p.ai_badge)}</span>` : ''}
            <span class="badge ${budgetClass}">${p.price_symbol || '$'} ${p.price_level || 'Budget'}</span>
            <span class="badge badge-category">${p.category || 'Place'}</span>
            ${openBadge}
          </div>
          <div class="card-address">
            <i class="fa-solid fa-location-dot"></i>
            <span>${escapeHtml(p.address || 'No address available')}</span>
          </div>
          ${p.ai_reason ? `
            <div class="card-ai-reason">
              <i class="fa-solid fa-lightbulb"></i>
              <span>${escapeHtml(p.ai_reason)}</span>
            </div>
          ` : ''}
          <div class="card-actions">
            <a href="${gmapsUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-card">
              <i class="fa-solid fa-location-arrow"></i> Directions
            </a>
            ${p.website_url ? `<a href="${p.website_url}" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-card"><i class="fa-solid fa-globe"></i> Website</a>` : ''}
            <button type="button" class="btn btn-outline btn-card btn-save ${isSaved ? 'saved' : ''}" onclick="toggleSavePlace('${pid}')">
              <i class="fa-${isSaved ? 'solid' : 'regular'} fa-heart"></i> ${isSaved ? 'Saved' : 'Save'}
            </button>
          </div>
        </div>
      `;
    })
    .join("");
}

// --- Save / Trip Bucket List ---
window.toggleSavePlace = function (pid) {
  const place = state.places.find((p) => (p.id || `place_${state.places.indexOf(p)}`) === pid);
  if (!place && !state.savedPlaces[pid]) return;

  const isRemoving = !!state.savedPlaces[pid];
  if (isRemoving) {
    delete state.savedPlaces[pid];
  } else {
    state.savedPlaces[pid] = place;
  }

  localStorage.setItem("bt_saved_places", JSON.stringify(state.savedPlaces));
  updateSavedBadge();
  renderSavedPlaces();
  renderPlacesList();

  if (authToken) {
    if (isRemoving) {
      fetch(`/api/bucket-list/item?place_id=${encodeURIComponent(pid)}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${authToken}` },
      }).catch(() => {});
    } else {
      fetch("/api/bucket-list/item", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ place_id: pid, place }),
      }).catch(() => {});
    }
  }
};

function updateSavedBadge() {
  const count = Object.keys(state.savedPlaces).length;
  savedCountBadge.textContent = count;
  if (savedActionsBar) {
    savedActionsBar.classList.toggle("hidden", count === 0);
  }
}

function renderSavedPlaces() {
  const keys = Object.keys(state.savedPlaces);
  if (keys.length === 0) {
    savedPlacesList.innerHTML = `<p class="drawer-empty">No places saved yet. Click the heart icon on any card to save places for your trip.</p>`;
    if (savedActionsBar) savedActionsBar.classList.add("hidden");
    return;
  }

  if (savedActionsBar) savedActionsBar.classList.remove("hidden");

  savedPlacesList.innerHTML = keys
    .map((k) => {
      const p = state.savedPlaces[k];
      const gmapsUrl = p.google_maps_url || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.name)}`;
      return `
        <div class="place-card" style="margin-bottom: 0.8rem;">
          <div class="card-top">
            <h4 class="card-title">${escapeHtml(p.name)}</h4>
            <span class="card-rating">⭐ ${p.rating || 'N/A'}</span>
          </div>
          <div class="card-address">📍 ${escapeHtml(p.address || '')}</div>
          <div class="card-actions" style="margin-top: 0.5rem;">
            <a href="${gmapsUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-card btn-full">
              🧭 Directions
            </a>
            <button type="button" class="btn btn-outline btn-card" onclick="toggleSavePlace('${k}')">
              🗑️
            </button>
          </div>
        </div>
      `;
    })
    .join("");
}

function openDrawer() {
  savedDrawer.classList.add("open");
  drawerBackdrop.classList.remove("hidden");
}

function closeDrawer() {
  savedDrawer.classList.remove("open");
  drawerBackdrop.classList.add("hidden");
}

// --- Loading UI Helpers ---
function showLoading(msg = "Loading...") {
  document.getElementById("loading-text").textContent = msg;
  loadingOverlay.classList.remove("hidden");
}

function hideLoading() {
  loadingOverlay.classList.add("hidden");
}

function escapeHtml(str) {
  if (!str) return "";
  return str.replace(/[&<>"']/g, (m) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;",
  }[m]));
}

// --- User Accounts & Cloud Bucket List Sync ---
function initAuth() {
  const openBtn = document.getElementById("auth-open-btn");
  const logoutBtn = document.getElementById("auth-logout-btn");
  const closeBtn = document.getElementById("auth-close-btn");
  const backdrop = document.getElementById("auth-modal-backdrop");
  const tabLogin = document.getElementById("tab-login");
  const tabRegister = document.getElementById("tab-register");
  const authForm = document.getElementById("auth-form");

  if (!openBtn || !backdrop || !authForm) return;

  openBtn.addEventListener("click", () => {
    setAuthMode("login");
    hideAuthError();
    backdrop.classList.remove("hidden");
  });

  if (closeBtn) {
    closeBtn.addEventListener("click", () => backdrop.classList.add("hidden"));
  }

  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) backdrop.classList.add("hidden");
  });

  if (tabLogin) tabLogin.addEventListener("click", () => setAuthMode("login"));
  if (tabRegister) tabRegister.addEventListener("click", () => setAuthMode("register"));

  if (logoutBtn) {
    logoutBtn.addEventListener("click", () => {
      authToken = null;
      authUser = null;
      localStorage.removeItem(AUTH_TOKEN_KEY);
      localStorage.removeItem(AUTH_USER_KEY);
      renderAuthNavbar();
      loadTrackedPlans();
    });
  }

  authForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    hideAuthError();

    const name = document.getElementById("auth-name")?.value.trim() || "";
    const email = document.getElementById("auth-email")?.value.trim() || "";
    const password = document.getElementById("auth-password")?.value || "";
    const submitBtn = document.getElementById("auth-submit-btn");

    if (authMode === "register" && name.length < 2) {
      showAuthError("Please enter your name (at least 2 characters).");
      return;
    }

    const endpoint = authMode === "register" ? "/api/auth/register" : "/api/auth/login";
    const body = authMode === "register" ? { name, email, password } : { email, password };

    if (submitBtn) submitBtn.disabled = true;
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        showAuthError(data.detail || "Authentication failed.");
        return;
      }

      if (data.verification_required) {
        setAuthMode("login");
        const emailField = document.getElementById("auth-email");
        if (emailField && data.user?.email) emailField.value = data.user.email;
        showAuthSuccess(
          data.message ||
            "Verification email sent! Please open your inbox, click the link, and then sign in."
        );
        return;
      }

      authToken = data.access_token;
      authUser = data.user;
      localStorage.setItem(AUTH_TOKEN_KEY, authToken);
      localStorage.setItem(AUTH_USER_KEY, JSON.stringify(authUser));

      renderAuthNavbar();
      await syncBucketListWithCloud();
      backdrop.classList.add("hidden");
      authForm.reset();
    } catch (err) {
      showAuthError("Network error while signing in. Please try again.");
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });

  renderAuthNavbar();
  if (authToken) {
    verifyAndSyncExistingSession();
  }
}

function setAuthMode(mode) {
  authMode = mode;
  const tabLogin = document.getElementById("tab-login");
  const tabRegister = document.getElementById("tab-register");
  const nameGroup = document.getElementById("auth-name-group");
  const submitBtn = document.getElementById("auth-submit-btn");
  const nameInput = document.getElementById("auth-name");

  if (tabLogin) tabLogin.classList.toggle("active", mode === "login");
  if (tabRegister) tabRegister.classList.toggle("active", mode === "register");
  if (nameGroup) nameGroup.classList.toggle("hidden", mode === "login");
  if (nameInput) nameInput.required = mode === "register";
  if (submitBtn) {
    submitBtn.innerHTML =
      mode === "register"
        ? '<i class="fa-solid fa-user-plus"></i> <span>Create Account & Sync</span>'
        : '<i class="fa-solid fa-right-to-bracket"></i> <span>Sign In & Sync</span>';
  }
  hideAuthError();
}

function showAuthError(msg) {
  hideAuthSuccess();
  const errEl = document.getElementById("auth-error");
  if (!errEl) return;
  errEl.textContent = msg;
  errEl.classList.remove("hidden");
}

function hideAuthError() {
  const errEl = document.getElementById("auth-error");
  if (errEl) errEl.classList.add("hidden");
}

function showAuthSuccess(msg) {
  hideAuthError();
  const okEl = document.getElementById("auth-success");
  if (!okEl) return;
  okEl.textContent = msg;
  okEl.classList.remove("hidden");
}

function hideAuthSuccess() {
  const okEl = document.getElementById("auth-success");
  if (okEl) okEl.classList.add("hidden");
}

function renderAuthNavbar() {
  const openBtn = document.getElementById("auth-open-btn");
  const userPill = document.getElementById("user-pill");
  const nameEl = document.getElementById("user-display-name");
  if (!openBtn || !userPill) return;

  if (authToken && authUser) {
    openBtn.classList.add("hidden");
    userPill.classList.remove("hidden");
    if (nameEl) nameEl.textContent = authUser.name || authUser.email;
  } else {
    openBtn.classList.remove("hidden");
    userPill.classList.add("hidden");
  }
}

async function verifyAndSyncExistingSession() {
  try {
    const res = await fetch("/api/auth/me", {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (!res.ok) {
      authToken = null;
      authUser = null;
      localStorage.removeItem(AUTH_TOKEN_KEY);
      localStorage.removeItem(AUTH_USER_KEY);
      renderAuthNavbar();
      return;
    }
    const data = await res.json();
    authUser = data.user;
    localStorage.setItem(AUTH_USER_KEY, JSON.stringify(authUser));
    renderAuthNavbar();
    await syncBucketListWithCloud();
  } catch (e) {
    // Offline: keep existing token and local places silently
  }
}

async function syncBucketListWithCloud() {
  if (!authToken) return;
  try {
    const res = await fetch("/api/bucket-list/sync", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ places: state.savedPlaces }),
    });
    if (!res.ok) return;
    const data = await res.json();
    if (data.places) {
      state.savedPlaces = data.places;
      localStorage.setItem("bt_saved_places", JSON.stringify(state.savedPlaces));
      updateSavedBadge();
      renderSavedPlaces();
      renderPlacesList();
    }
  } catch (e) {
    // Offline: localStorage remains intact
  }
  await syncLocalItinerariesToCloud();
  loadTrackedPlans();
}

async function syncLocalItinerariesToCloud() {
  if (!authToken) return;
  const localPlans = JSON.parse(localStorage.getItem(LOCAL_PLANS_KEY) || "[]");
  if (!Array.isArray(localPlans) || localPlans.length === 0) return;

  const remaining = [];
  for (const plan of localPlans) {
    try {
      const res = await fetch("/api/itineraries", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          title: plan.title || "My Saved Plan",
          location_name: plan.location_name || "Selected Area",
          trip_date: plan.trip_date,
          start_time: plan.start_time || "09:00",
          stops: plan.stops || [],
          completed_stops: plan.completed_stops || [],
        }),
      });
      if (!res.ok) {
        remaining.push(plan);
      }
    } catch (e) {
      remaining.push(plan);
    }
  }
  localStorage.setItem(LOCAL_PLANS_KEY, JSON.stringify(remaining));
}

// --- Full Day Itinerary Planner, Calendar & 36h/12h/4h Reminders ---
const LOCAL_PLANS_KEY = "bt_local_itineraries";
let currentGeneratedPlan = null;
let trackedPlans = [];

function initItineraries() {
  const openPlansBtn = document.getElementById("open-plans-btn");
  const genBtn = document.getElementById("generate-day-plan-btn");
  const quickGenBtn = document.getElementById("itin-quick-gen-btn");
  const regenBtn = document.getElementById("itin-regenerate-btn");
  const savePlanBtn = document.getElementById("itin-save-plan-btn");
  const closeBtn = document.getElementById("itinerary-close-btn");
  const backdrop = document.getElementById("itinerary-modal-backdrop");
  const tabBuild = document.getElementById("itin-tab-build");
  const tabTrack = document.getElementById("itin-tab-track");
  const dateInput = document.getElementById("plan-trip-date");

  if (!backdrop) return;

  // Default calendar date to 2 days ahead so 36h/12h/4h reminders are active
  if (dateInput && !dateInput.value) {
    const dt = new Date(Date.now() + 2 * 24 * 3600 * 1000);
    dateInput.value = dt.toISOString().split("T")[0];
  }

  if (openPlansBtn) {
    openPlansBtn.addEventListener("click", () => {
      backdrop.classList.remove("hidden");
      switchItinTab("track");
      loadTrackedPlans();
    });
  }

  if (closeBtn) {
    closeBtn.addEventListener("click", () => backdrop.classList.add("hidden"));
  }

  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) backdrop.classList.add("hidden");
  });

  if (tabBuild) tabBuild.addEventListener("click", () => switchItinTab("build"));
  if (tabTrack) {
    tabTrack.addEventListener("click", () => {
      switchItinTab("track");
      loadTrackedPlans();
    });
  }

  const triggerGenerate = async (randomize = false) => {
    const resolved = await ensureCoordinatesForLocation();
    if (!resolved) return;

    backdrop.classList.remove("hidden");
    switchItinTab("build");
    showLoading(
      randomize
        ? `Picking fresh nearby places for ${state.locationName || "your area"}...`
        : `Building full day itinerary for ${state.locationName || "your area"}...`
    );

    const startTime = document.getElementById("plan-start-time")?.value || "09:00";
    const maxBudget = parseInt(budgetSelect.value, 10);
    const radiusMeters = Math.round(state.radiusKm * 1000);
    const excludeIds =
      randomize && currentGeneratedPlan && Array.isArray(currentGeneratedPlan.stops)
        ? currentGeneratedPlan.stops.map((s) => s.id).filter(Boolean)
        : [];

    try {
      const res = await fetch("/api/itineraries/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lat: state.lat,
          lng: state.lng,
          radius: radiusMeters,
          max_budget_level: maxBudget,
          start_time: startTime,
          location_name: state.locationName || "Selected Area",
          randomize,
          exclude_ids: excludeIds,
        }),
      });
      if (!res.ok) throw new Error("Failed to generate day itinerary");
      const data = await res.json();
      currentGeneratedPlan = data;
      renderGeneratedItinerary(data);
    } catch (err) {
      alert(`Could not generate itinerary: ${err.message}`);
    } finally {
      hideLoading();
    }
  };

  if (genBtn) genBtn.addEventListener("click", () => triggerGenerate(false));
  if (quickGenBtn) quickGenBtn.addEventListener("click", () => triggerGenerate(false));
  if (regenBtn) regenBtn.addEventListener("click", () => triggerGenerate(true));

  const addCustomBtn = document.getElementById("itin-add-custom-btn");
  if (addCustomBtn) {
    addCustomBtn.addEventListener("click", addCustomStopToItinerary);
  }

  if (savePlanBtn) {
    savePlanBtn.addEventListener("click", saveCurrentItineraryPlan);
  }

  const startTimeInput = document.getElementById("plan-start-time");
  if (startTimeInput) {
    startTimeInput.addEventListener("change", () => {
      if (currentGeneratedPlan && Array.isArray(currentGeneratedPlan.stops)) {
        recalculateItinerarySchedule(currentGeneratedPlan);
        renderGeneratedItinerary(currentGeneratedPlan);
      }
    });
  }

  loadTrackedPlans();
}

async function ensureCoordinatesForLocation() {
  const placeText = locationInput.value.trim();
  if (state.lat && state.lng && (!placeText || placeText === state.locationName)) {
    return true;
  }
  if (!placeText) {
    alert("Please enter a location or click GPS first.");
    return false;
  }
  showLoading("Resolving location...");
  try {
    const res = await fetch(`/api/geocode?place=${encodeURIComponent(placeText)}`);
    const data = await res.json();
    hideLoading();
    if (data.matches && data.matches.length > 0) {
      const match = data.matches[0];
      setLocation(match.lat, match.lng, match.formatted_address);
      return true;
    }
    alert("Location not found. Please pick from suggested matches or use GPS.");
    return false;
  } catch (e) {
    hideLoading();
    alert("Error locating place. Please try again.");
    return false;
  }
}

function switchItinTab(tab) {
  const tabBuild = document.getElementById("itin-tab-build");
  const tabTrack = document.getElementById("itin-tab-track");
  const buildView = document.getElementById("itin-build-view");
  const trackView = document.getElementById("itin-track-view");

  if (tabBuild) tabBuild.classList.toggle("active", tab === "build");
  if (tabTrack) tabTrack.classList.toggle("active", tab === "track");
  if (buildView) buildView.classList.toggle("hidden", tab !== "build");
  if (trackView) trackView.classList.toggle("hidden", tab !== "track");
}

function renderGeneratedItinerary(plan) {
  const emptyBox = document.getElementById("itin-empty-generate");
  const contentBox = document.getElementById("itin-builder-content");
  const titleInput = document.getElementById("plan-title-input");
  const timeline = document.getElementById("itin-generated-stops");
  const statusEl = document.getElementById("itin-save-status");

  if (emptyBox) emptyBox.classList.add("hidden");
  if (contentBox) contentBox.classList.remove("hidden");
  if (statusEl) statusEl.classList.add("hidden");
  if (titleInput) titleInput.value = plan.title || "My Budget Day Plan";

  if (!timeline) return;
  if (!plan.stops || plan.stops.length === 0) {
    timeline.innerHTML = `<p class="drawer-empty">No matching budget spots found for a full-day plan here. Try increasing your radius or budget tier.</p>`;
    return;
  }

  timeline.innerHTML = plan.stops
    .map((s, idx) => {
      const alts = Array.isArray(s.alternatives) ? s.alternatives : [];
      const altSelectHtml =
        alts.length > 1
          ? `<select class="itin-alt-select" onchange="swapItineraryStop(${idx}, this.value)" title="Swap with another nearby place">
              ${alts
                .map(
                  (alt) =>
                    `<option value="${escapeHtml(alt.id)}" ${alt.id === s.id ? "selected" : ""}>🔄 Swap: ${escapeHtml(alt.name)} (⭐ ${alt.rating || "N/A"})</option>`
                )
                .join("")}
            </select>`
          : "";

      return `
      <div class="itin-stop-row" draggable="true" data-stop-idx="${idx}"
           ondragstart="onItinDragStart(event, ${idx})"
           ondragover="onItinDragOver(event)"
           ondragleave="onItinDragLeave(event)"
           ondrop="onItinDrop(event, ${idx})"
           ondragend="onItinDragEnd(event)">
        <div class="itin-drag-handle" title="Drag to reorder">
          <i class="fa-solid fa-grip-vertical"></i>
        </div>
        <div style="flex:1;min-width:0;">
          <div class="itin-stop-time">${s.slot_icon || "📍"} ${escapeHtml(s.time_slot)} • ${escapeHtml(s.slot_title)}</div>
          <div class="itin-stop-name">${idx + 1}. ${escapeHtml(s.name)}</div>
          <div class="itin-stop-meta">
            ${escapeHtml(s.category || "Place")} • ${s.price_symbol || "$"} • ⭐ ${s.rating || "N/A"}
            ${s.travel_from_prev_mins > 0 ? ` • 🚗 ~${s.travel_from_prev_mins} min (${s.travel_from_prev_km} km from prev)` : ""}
          </div>
          ${altSelectHtml}
        </div>
        <div class="itin-stop-actions">
          ${s.google_maps_url ? `<a href="${s.google_maps_url}" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-sm">Maps ↗</a>` : ""}
          <button type="button" class="btn btn-outline btn-sm" onclick="removeItineraryStop(${idx})" title="Remove this stop">
            <i class="fa-solid fa-trash"></i>
          </button>
        </div>
      </div>
    `;
    })
    .join("");
}

const SERIAL_SLOT_TEMPLATE = [
  { slot_title: "Morning Breakfast & Coffee", slot_icon: "☕", duration_mins: 60 },
  { slot_title: "Morning Sightseeing", slot_icon: "🏛️", duration_mins: 120 },
  { slot_title: "Budget Lunch", slot_icon: "🍽️", duration_mins: 75 },
  { slot_title: "Afternoon Local Gem", slot_icon: "💎", duration_mins: 90 },
  { slot_title: "Evening Dinner", slot_icon: "🌙", duration_mins: 90 },
];

let draggedItinIndex = null;

window.onItinDragStart = function (e, idx) {
  if (e.target.closest("select, button, a, input")) {
    e.preventDefault();
    return;
  }
  draggedItinIndex = idx;
  e.dataTransfer.effectAllowed = "move";
  e.dataTransfer.setData("text/plain", String(idx));
  e.currentTarget.classList.add("dragging");
};

window.onItinDragOver = function (e) {
  e.preventDefault();
  e.dataTransfer.dropEffect = "move";
  e.currentTarget.classList.add("drag-over");
};

window.onItinDragLeave = function (e) {
  e.currentTarget.classList.remove("drag-over");
};

window.onItinDrop = function (e, targetIdx) {
  e.preventDefault();
  e.currentTarget.classList.remove("drag-over");
  if (draggedItinIndex === null || draggedItinIndex === targetIdx) return;
  if (!currentGeneratedPlan || !Array.isArray(currentGeneratedPlan.stops)) return;

  const stops = currentGeneratedPlan.stops;
  const [moved] = stops.splice(draggedItinIndex, 1);
  stops.splice(targetIdx, 0, moved);
  draggedItinIndex = null;

  recalculateItinerarySchedule(currentGeneratedPlan);
  renderGeneratedItinerary(currentGeneratedPlan);
};

window.onItinDragEnd = function (e) {
  draggedItinIndex = null;
  document.querySelectorAll(".itin-stop-row").forEach((el) => {
    el.classList.remove("dragging", "drag-over");
  });
};

function formatMinutesTo12h(totalMinutes) {
  const wrapped = ((totalMinutes % 1440) + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  const period = h < 12 ? "AM" : "PM";
  const displayH = h % 12 || 12;
  return `${String(displayH).padStart(2, "0")}:${String(m).padStart(2, "0")} ${period}`;
}

function haversineKmJs(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371.0;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function recalculateItinerarySchedule(plan) {
  if (!plan || !Array.isArray(plan.stops)) return;
  const startTimeStr = document.getElementById("plan-start-time")?.value || "09:00";
  const [sh, sm] = startTimeStr.split(":").map((n) => parseInt(n, 10));
  let currentMinutes = Number.isFinite(sh) && Number.isFinite(sm) ? sh * 60 + sm : 9 * 60;

  let prevLat = state.lat;
  let prevLng = state.lng;
  let totalDist = 0;

  plan.stops.forEach((stop, i) => {
    const slotMeta = SERIAL_SLOT_TEMPLATE[i] || {
      slot_title: stop.slot_title === "Custom Stop" ? "Custom Stop" : `Stop ${i + 1}`,
      slot_icon: stop.slot_icon || "📍",
      duration_mins: stop.duration_mins || 60,
    };

    const loc = stop.location || {};
    const cLat = loc.latitude;
    const cLng = loc.longitude;
    let distKm = 0;
    let travelMins = 0;

    if (i > 0 && cLat != null && cLng != null && prevLat != null && prevLng != null) {
      distKm = Math.round(haversineKmJs(prevLat, prevLng, cLat, cLng) * 100) / 100;
      travelMins = distKm > 0.3 ? Math.max(5, Math.round((distKm / 18.0) * 60)) : 5;
      currentMinutes += travelMins;
      totalDist += distKm;
    }

    const dur = slotMeta.duration_mins;
    stop.step = i + 1;
    stop.slot_title = slotMeta.slot_title;
    stop.slot_icon = slotMeta.slot_icon;
    stop.duration_mins = dur;
    stop.travel_from_prev_km = distKm;
    stop.travel_from_prev_mins = travelMins;
    stop.time_slot = `${formatMinutesTo12h(currentMinutes)} – ${formatMinutesTo12h(currentMinutes + dur)}`;

    currentMinutes += dur;
    if (cLat != null && cLng != null) {
      prevLat = cLat;
      prevLng = cLng;
    }
  });

  plan.total_distance_km = Math.round(totalDist * 100) / 100;
}

window.swapItineraryStop = function (stopIndex, altId) {
  if (!currentGeneratedPlan || !currentGeneratedPlan.stops[stopIndex]) return;
  const stop = currentGeneratedPlan.stops[stopIndex];
  const chosen = (stop.alternatives || []).find((a) => a.id === altId);
  if (!chosen) return;

  currentGeneratedPlan.stops[stopIndex] = {
    ...stop,
    id: chosen.id,
    name: chosen.name,
    address: chosen.address,
    category: chosen.category,
    rating: chosen.rating,
    price_symbol: chosen.price_symbol || "$",
    price_level: chosen.price_level || "Budget",
    google_maps_url: chosen.google_maps_url,
    location: chosen.location || stop.location,
  };
  renderGeneratedItinerary(currentGeneratedPlan);
};

window.removeItineraryStop = function (stopIndex) {
  if (!currentGeneratedPlan || !Array.isArray(currentGeneratedPlan.stops)) return;
  currentGeneratedPlan.stops.splice(stopIndex, 1);
  recalculateItinerarySchedule(currentGeneratedPlan);
  renderGeneratedItinerary(currentGeneratedPlan);
};

function addCustomStopToItinerary() {
  if (!currentGeneratedPlan) {
    currentGeneratedPlan = {
      title: `Day Plan in ${state.locationName || "My Area"}`,
      location_name: state.locationName || "My Area",
      stops: [],
    };
  }
  const nameInput = document.getElementById("custom-stop-name");
  const timeInput = document.getElementById("custom-stop-time");
  const name = nameInput?.value.trim();
  const timeSlot = timeInput?.value.trim() || "Custom Time";
  if (!name) {
    alert("Please enter a custom place or activity name.");
    return;
  }

  currentGeneratedPlan.stops.push({
    step: currentGeneratedPlan.stops.length + 1,
    slot_title: "Custom Stop",
    slot_icon: "✨",
    time_slot: timeSlot,
    duration_mins: 60,
    travel_from_prev_km: 0,
    travel_from_prev_mins: 0,
    id: `custom_${Date.now()}`,
    name,
    address: state.locationName || "Custom Location",
    category: "Custom",
    rating: "Custom",
    price_symbol: "$",
    price_level: "Budget",
    google_maps_url: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name)}`,
    location: state.lat && state.lng ? { latitude: state.lat, longitude: state.lng } : null,
    alternatives: [],
  });
  if (nameInput) nameInput.value = "";
  renderGeneratedItinerary(currentGeneratedPlan);
}

async function saveCurrentItineraryPlan() {
  if (!currentGeneratedPlan || !currentGeneratedPlan.stops || currentGeneratedPlan.stops.length === 0) {
    alert("Generate a day plan first before saving.");
    return;
  }

  const title = document.getElementById("plan-title-input")?.value.trim() || currentGeneratedPlan.title;
  const tripDate = document.getElementById("plan-trip-date")?.value;
  const startTime = document.getElementById("plan-start-time")?.value || "09:00";
  const statusEl = document.getElementById("itin-save-status");

  if (!tripDate) {
    alert("Please pick a calendar date for your plan.");
    return;
  }

  if (authToken) {
    try {
      const res = await fetch("/api/itineraries", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          title,
          location_name: currentGeneratedPlan.location_name || state.locationName || "Selected Area",
          trip_date: tripDate,
          start_time: startTime,
          stops: currentGeneratedPlan.stops,
          completed_stops: [],
        }),
      });
      if (!res.ok) throw new Error("Failed to save itinerary");
      const data = await res.json();
      if (statusEl) {
        const confSent = data.confirmation_email && data.confirmation_email.sent;
        const modeNote = confSent
          ? "Confirmation email sent & 3 reminders (36h, 12h, 4h before) scheduled to your login email!"
          : "Saved! Confirmation & 3 reminders (36h, 12h, 4h before) scheduled (configure SMTP in .env for live email delivery).";
        statusEl.textContent = `✅ ${modeNote}`;
        statusEl.classList.remove("hidden");
      }
      await loadTrackedPlans();
      return;
    } catch (e) {
      alert("Could not save to cloud right now. Saving locally instead.");
    }
  }

  // Local fallback if not signed in
  const localPlans = JSON.parse(localStorage.getItem(LOCAL_PLANS_KEY) || "[]");
  localPlans.push({
    id: `local_${Date.now()}`,
    title,
    location_name: currentGeneratedPlan.location_name || state.locationName || "Selected Area",
    trip_date: tripDate,
    start_time: startTime,
    stops: currentGeneratedPlan.stops,
    completed_stops: [],
    reminders: [
      { hours_before: 36, status: "sign_in_for_email" },
      { hours_before: 12, status: "sign_in_for_email" },
      { hours_before: 4, status: "sign_in_for_email" },
    ],
  });
  localStorage.setItem(LOCAL_PLANS_KEY, JSON.stringify(localPlans));
  if (statusEl) {
    statusEl.textContent = "✅ Saved locally for tracking! Sign in anytime to enable 36h/12h/4h email reminders.";
    statusEl.classList.remove("hidden");
  }
  loadTrackedPlans();
}

async function loadTrackedPlans() {
  const localPlans = JSON.parse(localStorage.getItem(LOCAL_PLANS_KEY) || "[]");
  let cloudPlans = [];

  if (authToken) {
    try {
      const res = await fetch("/api/itineraries", {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        const data = await res.json();
        cloudPlans = data.itineraries || [];
      }
    } catch (e) {
      // Offline
    }
  }

  trackedPlans = [...cloudPlans, ...localPlans];
  const badge = document.getElementById("plans-count-badge");
  if (badge) badge.textContent = trackedPlans.length;
  renderTrackedPlans();
}

function renderTrackedPlans() {
  const container = document.getElementById("tracked-plans-list");
  if (!container) return;

  if (trackedPlans.length === 0) {
    container.innerHTML = `<p class="drawer-empty">No saved plans yet. Click "Plan Full Day" to build a schedule and pick a calendar date!</p>`;
    return;
  }

  container.innerHTML = trackedPlans
    .map((plan) => {
      const total = (plan.stops || []).length;
      const doneList = plan.completed_stops || [];
      const pct = total > 0 ? Math.round((doneList.length / total) * 100) : 0;
      const isCloud = typeof plan.id === "number";

      const reminderBadges = (plan.reminders || [])
        .map((r) => `<span class="itin-rem-pill">🔔 ${r.hours_before}h: ${r.status}</span>`)
        .join(" ");

      const stopsHtml = (plan.stops || [])
        .map((s) => {
          const checked = doneList.includes(s.step);
          return `
            <label class="tracked-stop-check ${checked ? "done" : ""}">
              <input type="checkbox" ${checked ? "checked" : ""} onchange="togglePlanStopProgress('${plan.id}', ${s.step}, this.checked)" />
              <span><strong>${escapeHtml(s.time_slot)}</strong> — ${escapeHtml(s.name)}</span>
            </label>
          `;
        })
        .join("");

      return `
        <div class="tracked-plan-card">
          <div class="tracked-plan-header">
            <div>
              <div class="tracked-plan-date">📅 ${escapeHtml(plan.trip_date)} at ${escapeHtml(plan.start_time)} • ${isCloud ? "☁️ Cloud Synced" : "📱 Local"}</div>
              <h4 style="color:#f8fafc;margin-top:0.2rem;">${escapeHtml(plan.title)}</h4>
            </div>
            <span class="badge badge-category">${doneList.length}/${total} done (${pct}%)</span>
          </div>
          <div class="tracked-progress-bar">
            <div class="tracked-progress-fill" style="width:${pct}%"></div>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:0.4rem;margin-bottom:0.65rem;">
            ${reminderBadges}
          </div>
          <div>${stopsHtml}</div>
          <div class="tracked-plan-actions">
            ${isCloud ? `<button type="button" class="btn btn-outline btn-sm" onclick="sendTestPlanReminder(${plan.id})"><i class="fa-solid fa-envelope"></i> Test Reminder</button>` : ""}
            <button type="button" class="btn btn-outline btn-sm" onclick="deleteTrackedPlan('${plan.id}')"><i class="fa-solid fa-trash"></i> Delete</button>
          </div>
        </div>
      `;
    })
    .join("");
}

window.togglePlanStopProgress = async function (planId, stepNum, isDone) {
  const plan = trackedPlans.find((p) => String(p.id) === String(planId));
  if (!plan) return;

  const set = new Set(plan.completed_stops || []);
  if (isDone) set.add(stepNum);
  else set.delete(stepNum);
  plan.completed_stops = Array.from(set);

  if (typeof plan.id === "number" && authToken) {
    await fetch(`/api/itineraries/${plan.id}/progress`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ completed_stops: plan.completed_stops }),
    }).catch(() => {});
  } else {
    const localPlans = JSON.parse(localStorage.getItem(LOCAL_PLANS_KEY) || "[]");
    const target = localPlans.find((p) => String(p.id) === String(planId));
    if (target) {
      target.completed_stops = plan.completed_stops;
      localStorage.setItem(LOCAL_PLANS_KEY, JSON.stringify(localPlans));
    }
  }
  renderTrackedPlans();
};

window.sendTestPlanReminder = async function (planId) {
  if (!authToken) return;
  try {
    const res = await fetch(`/api/itineraries/${planId}/test-reminder`, {
      method: "POST",
      headers: { Authorization: `Bearer ${authToken}` },
    });
    const data = await res.json();
    alert(`${data.subject || "Reminder"}\n\nStatus: ${data.status}\n${data.detail}`);
  } catch (e) {
    alert("Could not trigger test reminder.");
  }
};

window.deleteTrackedPlan = async function (planId) {
  const isCloud = !String(planId).startsWith("local_");
  if (isCloud && authToken) {
    await fetch(`/api/itineraries/${planId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${authToken}` },
    }).catch(() => {});
  } else {
    const localPlans = JSON.parse(localStorage.getItem(LOCAL_PLANS_KEY) || "[]").filter(
      (p) => String(p.id) !== String(planId)
    );
    localStorage.setItem(LOCAL_PLANS_KEY, JSON.stringify(localPlans));
  }
  loadTrackedPlans();
};
