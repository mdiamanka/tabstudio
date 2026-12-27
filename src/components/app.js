// ============================================================================
// 1. VARIABLES GLOBALES (l'état de l'application)
// ============================================================================
let allTabs = [];            // Toutes les données chargées depuis sample_tabs.json
let currentDisplayed = [];   // Liste actuellement affichée après recherche/filtres
let activeTabId = null;      // ID de la carte sélectionnée (encadrée en bleu)
let activePosIndex = {};     // Mémorise la position active (0 à 4) pour chaque gamme

// Variables du métronome (API Web Audio)
let audioCtx = null;         // Contexte audio du navigateur (créé au premier clic)
let metroTimer = null;       // Identifiant du setInterval pour pouvoir l'arrêter
let activeMetroId = null;    // ID de la fiche dont le métronome joue actuellement
let beatCount = 0;           // Compteur de temps (pour accentuer le 1er temps sur 4)


// ============================================================================
// 2. MÉTRONOME AUDIO (Web Audio API — sans fichier MP3 externe)
// ============================================================================

// Génère un petit clic synthétique. isAccent = true -> son plus aigu (1er temps)
function playClick(isAccent) {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();

  osc.type = "triangle";
  osc.frequency.value = isAccent ? 1000 : 750; // Fréquence en Hz

  // Enveloppe courte pour un son sec type métronome
  gain.gain.setValueAtTime(0.35, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.05);

  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + 0.05);
}

// Arrête proprement le métronome en cours et réinitialise le bouton et le point
function stopMetronome() {
  if (metroTimer) {
    clearInterval(metroTimer);
    metroTimer = null;
  }
  if (activeMetroId) {
    const oldBtn = document.getElementById(`metro-btn-${activeMetroId}`);
    const oldDot = document.getElementById(`metro-dot-${activeMetroId}`);
    const oldTab = allTabs.find(t => t.id === activeMetroId);
    if (oldBtn && oldTab) {
      oldBtn.innerHTML = `<i class="bi bi-play-fill"></i> Métronome (${oldTab.tempo} BPM)`;
      oldBtn.classList.remove("playing");
    }
    if (oldDot) oldDot.classList.remove("beat", "accent");
    activeMetroId = null;
  }
  beatCount = 0;
}

// Démarre ou arrête le métronome pour une fiche donnée
function toggleMetronome(id, bpm) {
  // Si on reclique sur le métronome déjà actif -> on l'arrête
  if (activeMetroId === id) {
    stopMetronome();
    return;
  }
  // Sinon, on arrête tout autre métronome et on démarre celui-ci
  stopMetronome();
  activeMetroId = id;
  beatCount = 0;

  const btn = document.getElementById(`metro-btn-${id}`);
  const dot = document.getElementById(`metro-dot-${id}`);
  if (btn) {
    btn.innerHTML = `<i class="bi bi-stop-fill"></i> Arrêter (${bpm} BPM)`;
    btn.classList.add("playing");
  }

  // Calcul de l'intervalle en millisecondes entre chaque temps (ex: 60 BPM = 1000 ms)
  const intervalMs = (60 / bpm) * 1000;

  const tick = () => {
    const isAccent = beatCount % 4 === 0; // Mesure 4/4 : accent sur 1, 5, 9...
    playClick(isAccent);
    if (dot) {
      dot.classList.remove("beat", "accent");
      void dot.offsetWidth; // Force le navigateur à relancer l'animation CSS
      dot.classList.add(isAccent ? "accent" : "beat");
    }
    beatCount++;
  };

  tick(); // Joue le 1er temps immédiatement sans attendre
  metroTimer = setInterval(tick, intervalMs);
}


// ============================================================================
// 3. SÉLECTION DE LA CARTE ACTIVE ET DES POSITIONS
// ============================================================================

// Met en surbrillance (bordure bleue) la carte sélectionnée
// Si scroll = true, fait défiler la page pour la garder bien visible
function setActiveCard(tabId, scroll = false) {
  activeTabId = tabId;

  // On réinitialise le style de toutes les cartes
  document.querySelectorAll(".card").forEach(c => {
    c.style.borderColor = "#e5e7eb";
    c.style.boxShadow = "0 1px 2px rgba(0,0,0,0.04)";
  });

  // On met en avant la carte active
  const card = document.getElementById(`card-${tabId}`);
  if (card) {
    card.style.borderColor = "#2563eb";
    card.style.boxShadow = "0 0 0 2px rgba(37,99,235,0.18)";
    if (scroll) {
      // Si c'est la toute première gamme, on remonte proprement tout en haut de la page
      if (currentDisplayed.length > 0 && currentDisplayed[0].id === tabId) {
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else {
        card.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }
  }
}

// Change la position affichée (0 à 4) sur une gamme donnée
function selectPosition(tabId, posIdx) {
  const tab = allTabs.find(t => t.id === tabId);
  if (!tab || !tab.positions || !tab.positions[posIdx]) return;

  setActiveCard(tabId);
  activePosIndex[tabId] = posIdx; // Sauvegarde la position choisie

  // Met à jour la tablature affichée dans le bloc <pre>
  const pre = document.getElementById(`pre-${tabId}`);
  if (pre) pre.textContent = tab.positions[posIdx].tab;

  // Met à jour la couleur des boutons de position (bleu = actif)
  const posBar = document.getElementById(`pos-bar-${tabId}`);
  if (posBar) {
    posBar.querySelectorAll(".pos-btn").forEach((b, i) => {
      b.style.background = i === posIdx ? "#2563eb" : "#e5e7eb";
      b.style.color = i === posIdx ? "#fff" : "#1f2937";
    });
  }
}

// Copie la tablature actuellement visible dans le presse-papiers
function copyTab(id, btn) {
  const pre = document.getElementById(`pre-${id}`);
  if (!pre) return;
  navigator.clipboard.writeText(pre.textContent).then(() => {
    const oldText = btn.textContent;
    btn.textContent = "Copié !";
    setTimeout(() => (btn.textContent = oldText), 1500);
  });
}

// Replie ou déplie le contenu d'une carte quand on clique sur son en-tête
function toggleCard(id) {
  const body = document.getElementById(`body-${id}`);
  if (body) body.classList.toggle("hidden");
}


// ============================================================================
// 4. LISTE DÉROULANTE, FILTRAGE ET AFFICHAGE DES CARTES
// ============================================================================

// Remplit le menu déroulant #item-select en regroupant les fiches par catégorie
function populateItemSelect(list) {
  const select = document.getElementById("item-select");
  if (!select) return;
  const current = select.value;

  const groups = {};
  list.forEach(tab => {
    const cat = tab.category || "Autres";
    if (!groups[cat]) groups[cat] = [];
    groups[cat].push(tab);
  });

  let html = `<option value="all">-- Choisir un exercice / Tout afficher --</option>`;
  Object.keys(groups).forEach(cat => {
    html += `<optgroup label="${cat}">`;
    groups[cat].forEach(tab => {
      html += `<option value="${tab.id}">${tab.title}</option>`;
    });
    html += `</optgroup>`;
  });

  select.innerHTML = html;
  // Conserve la sélection actuelle si elle existe toujours dans la liste filtrée
  if ([...select.options].some(o => o.value === current)) {
    select.value = current;
  }
}

// Génère le code HTML de toutes les cartes à afficher
function renderTabs(list) {
  stopMetronome();
  currentDisplayed = list; // Mémorise la liste visible pour les flèches ↑ / ↓

  const container = document.getElementById("tabs-container");
  if (!list.length) {
    container.innerHTML = "<p style='color:#6b7280;'>Aucune tablature ne correspond à ta sélection.</p>";
    return;
  }

  container.innerHTML = list.map(tab => {
    const currentIdx = activePosIndex[tab.id] || 0;
    const currentTab = tab.positions ? tab.positions[currentIdx].tab : tab.tab;

    // Boutons de positions uniquement si la fiche possède un tableau "positions"
    const posButtons = tab.positions
      ? `<div style="margin:0.6rem 0;">
          <p style="margin:0 0 0.35rem; font-size:0.8rem; color:#6b7280;">
            Clavier : <strong>← / →</strong> changer de position • <strong>↑ / ↓</strong> changer de gamme
          </p>
          <div id="pos-bar-${tab.id}" style="display:flex; gap:0.4rem; flex-wrap:wrap;">
            ${tab.positions.map((p, i) => `
              <button
                class="pos-btn"
                onclick="event.stopPropagation(); selectPosition('${tab.id}', ${i})"
                style="border:none; border-radius:6px; padding:0.35rem 0.65rem; font-size:0.8rem; font-weight:600; cursor:pointer; background:${i === currentIdx ? '#2563eb' : '#e5e7eb'}; color:${i === currentIdx ? '#fff' : '#1f2937'};"
              >${p.name}</button>
            `).join("")}
          </div>
        </div>`
      : "";

    return `
      <article id="card-${tab.id}" class="card" onclick="setActiveCard('${tab.id}')">
        <div class="card-header" onclick="toggleCard('${tab.id}')">
          <h2>${tab.title}</h2>
          <span class="badge">${tab.category}</span>
        </div>
        <div id="body-${tab.id}" class="card-body">
          <p class="meta">
            <strong>Instrument :</strong> ${tab.instrument} •
            <strong>Accordage :</strong> ${tab.tuning} •
            <strong>Tempo :</strong> ${tab.tempo} BPM
          </p>
          <div class="metro-bar">
            ${!tab.isCustom ? `<button id="metro-btn-${tab.id}" class="metro-btn" onclick="event.stopPropagation(); toggleMetronome('${tab.id}', ${tab.tempo})">
              <i class="bi bi-play-fill"></i> Métronome (${tab.tempo} BPM)
            </button>` : ""}
            <span id="metro-dot-${tab.id}" class="metro-dot" title="Indicateur de temps"></span>
          </div>
          ${(tab.notes && tab.notes.length) ? `<p class="notes"><strong>Notes :</strong> ${tab.notes.join(" – ")}</p>` : ""}
          ${posButtons}
          <div class="tab-wrapper">
            ${(!tab.isCustom && currentTab && currentTab.trim()) ? `<button class="copy-btn" onclick="event.stopPropagation(); copyTab('${tab.id}', this)"><i class="bi bi-clipboard"></i> Copier</button>
            <pre id="pre-${tab.id}">${currentTab}</pre>` : ""}
        ${tab.gp_file ? `<div style="margin-top:0.75rem;">
          <a href="player.html?file=${encodeURIComponent(tab.gp_file)}" style="display:inline-flex; align-items:center; gap:0.4rem; padding:0.5rem 0.9rem; background:#2563eb; color:#fff; border-radius:6px; text-decoration:none; font-weight:600; font-size:0.9rem;">
            ▶ Jouer dans alphaTab
          </a>
        </div>` : ""}
          </div>
        </div>
      </article>
    `;
  }).join("");

  // Active automatiquement la première carte affichée
  if (list.length > 0) {
    setActiveCard(list[0].id);
  }
}

// Applique la recherche texte, le filtre catégorie et le choix du menu déroulant
function applyFilters() {
  const query = document.getElementById("search").value.toLowerCase().trim();
  const cat = document.getElementById("category-filter").value;
  const selectedId = document.getElementById("item-select").value;

  const byCatAndSearch = allTabs.filter(tab => {
    const matchCat = cat === "all" || tab.category === cat;
    const matchQuery =
      tab.title.toLowerCase().includes(query) ||
      tab.notes.join(" ").toLowerCase().includes(query);
    return matchCat && matchQuery;
  });

  populateItemSelect(byCatAndSearch);

  const finalList =
    selectedId === "all"
      ? byCatAndSearch
      : byCatAndSearch.filter(tab => tab.id === selectedId);

  renderTabs(finalList);
}


// ============================================================================
// 5. CHARGEMENT INITIAL & NAVIGATION AU CLAVIER
// ============================================================================

// Charge le fichier JSON local au démarrage de la page
async function loadTabs() {
  const container = document.getElementById("tabs-container");
  try {
      const res = await fetch("./src/data/sample_tabs.json");
  const baseTabs = await res.json();
  let customTabs = [];
  try {
    const customRes = await fetch("/api/custom-scales");
    if (customRes.ok) {
      const customData = await customRes.json();
      customTabs = (customData.scales || []).map(s => ({
        id: s.id,
        title: s.name,
        name: s.name,
        category: "Mes gammes téléchargées",
        instrument: s.instrument || "Guitar",
        tempo: s.tempo || s.bpm || 80,
        tuning: s.tuning || "E A D G B E",
        notes: Array.isArray(s.notes) ? s.notes : (typeof s.notes === "string" && s.notes.trim() ? s.notes.split(/[-–—,;\s]+/).filter(Boolean) : []),
        tab: s.tab_ascii || "",
        gp_file: s.gp_file || "",
        isCustom: true
      }));
    }
  } catch (err) {
    console.warn("Impossible de charger /api/custom-scales :", err);
  }
  allTabs = [...baseTabs, ...customTabs];
    populateItemSelect(allTabs);
    renderTabs(allTabs);
  } catch (err) {
    console.error("Erreur loadTabs:", err); container.innerHTML = "<p>Erreur: " + err.message + "</p>";
  }
}

// Initialise les écouteurs d'événements une fois le DOM prêt
window.addEventListener("DOMContentLoaded", () => {
  loadTabs();

  // Recherche & filtres
  document.getElementById("search").addEventListener("input", () => {
    document.getElementById("item-select").value = "all";
    applyFilters();
  });
  document.getElementById("category-filter").addEventListener("change", () => {
    document.getElementById("item-select").value = "all";
    applyFilters();
  });
  document.getElementById("item-select").addEventListener("change", applyFilters);

  // Navigation au clavier avec les 4 flèches
  document.addEventListener("keydown", (e) => {
    // On ignore les flèches si l'utilisateur écrit dans la barre de recherche ou un menu
    if (e.target.tagName === "INPUT" || e.target.tagName === "SELECT") return;

    // --- Flèches GAUCHE / DROITE : changer de position (1 à 5) ---
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      const targetTab =
        allTabs.find(t => t.id === activeTabId && t.positions) ||
        currentDisplayed.find(t => t.positions);

      if (!targetTab) return;

      const total = targetTab.positions.length;
      const cur = activePosIndex[targetTab.id] || 0;
      // Le modulo (%) permet de boucler de la position 5 à 1 (et inversement)
      const next =
        e.key === "ArrowRight"
          ? (cur + 1) % total
          : (cur - 1 + total) % total;

      selectPosition(targetTab.id, next);
    }

    // --- Flèches HAUT / BAS : passer à la gamme / carte précédente ou suivante ---
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (!currentDisplayed.length) return;
      e.preventDefault(); // Empêche le scroll brusque par défaut du navigateur

      const currentIdx = currentDisplayed.findIndex(t => t.id === activeTabId);
      const safeIdx = currentIdx === -1 ? 0 : currentIdx;
      const total = currentDisplayed.length;

      const nextIdx =
        e.key === "ArrowDown"
          ? Math.min(safeIdx + 1, total - 1)
          : Math.max(safeIdx - 1, 0);

      setActiveCard(currentDisplayed[nextIdx].id, true);
    }
  });
});

