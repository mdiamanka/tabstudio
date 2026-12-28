
window.isLoggedIn = false;
fetch("/api/me", { credentials: "same-origin" })
  .then(r => (r.ok ? r.json() : null))
  .then(data => {
    window.isLoggedIn = !!(data && (data.loggedIn || data.user || data.username || data.email || data.authenticated));
    document.querySelectorAll(".edit-btn").forEach(btn => {
      btn.style.display = window.isLoggedIn ? "" : "none";
    });
  })
  .catch(() => {
    window.isLoggedIn = false;
    document.querySelectorAll(".edit-btn").forEach(btn => {
      btn.style.display = "none";
    });
  });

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
            ${(!tab.isCustom && currentTab && currentTab.trim()) ? `<button class="copy-btn" title="Copier la tablature" aria-label="Copier" onclick="event.stopPropagation(); copyTab('${tab.id}', this)"><i class="bi bi-clipboard"></i></button> ${window.isLoggedIn ? `<button class="copy-btn edit-btn" title="Éditer la tablature" aria-label="Éditer" onclick="event.stopPropagation(); editTabInline('${tab.id}', this)"><i class="bi bi-pencil"></i></button>` : ""}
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



window.editTabInline = function (tabId, btn) {
  if (!window.isLoggedIn) { alert("Connectez-vous pour éditer une gamme."); return; }
  const pre = document.getElementById("pre-" + tabId);
  if (!pre || document.getElementById("edit-area-" + tabId)) return;

  const originalText = pre.textContent;
  const ta = document.createElement("textarea");
  ta.id = "edit-area-" + tabId;
  ta.value = originalText;
  ta.rows = Math.max(6, originalText.split("\n").length);
  ta.style.cssText = "width:100%; font-family:monospace; font-size:0.95rem; background:#0f172a; color:#f8fafc; border:1px solid #3b82f6; border-radius:6px; padding:0.75rem; line-height:1.4; white-space:pre; overflow-x:auto;";

  const actions = document.createElement("div");
  actions.id = "edit-actions-" + tabId;
  actions.style.cssText = "margin-top:0.5rem; display:flex; gap:0.5rem;";
  actions.innerHTML = `
    <button type="button" title="Sauver" aria-label="Sauver" onclick="event.stopPropagation(); saveTabInline('${tabId}')" style="background:#059669; color:#fff; border:none; border-radius:6px; padding:0.4rem 0.7rem; font-size:1rem; cursor:pointer;"><i class="bi bi-check-lg"></i></button>
    <button type="button" title="Annuler" aria-label="Annuler" onclick="event.stopPropagation(); cancelEditTab('${tabId}')" style="background:#475569; color:#fff; border:none; border-radius:6px; padding:0.4rem 0.7rem; font-size:1rem; cursor:pointer;"><i class="bi bi-x-lg"></i></button>
  `;

  pre.style.display = "none";
  pre.insertAdjacentElement("afterend", ta);
  ta.insertAdjacentElement("afterend", actions);
  if (btn) btn.style.display = "none";
};

window.cancelEditTab = function (tabId) {
  const pre = document.getElementById("pre-" + tabId);
  const ta = document.getElementById("edit-area-" + tabId);
  const actions = document.getElementById("edit-actions-" + tabId);
  if (ta) ta.remove();
  if (actions) actions.remove();
  if (pre) {
    pre.style.display = "";
    const editBtn = pre.parentElement.querySelector(".edit-btn");
    if (editBtn) editBtn.style.display = "";
  }
};

window.saveTabInline = async function (tabId) {
  const ta = document.getElementById("edit-area-" + tabId);
  const pre = document.getElementById("pre-" + tabId);
  if (!ta || !pre) return;

  // Récupérer l'index de la position active s'il existe
  const activePosBtn = pre.closest("article")?.querySelector(".pos-btn.active, .pos-btn[data-active='true']");
  const posIndex = activePosBtn && activePosBtn.dataset.posIndex !== undefined
    ? parseInt(activePosBtn.dataset.posIndex, 10)
    : (typeof currentPos !== "undefined" && currentPos[tabId] !== undefined ? currentPos[tabId] : null);

  const newTab = ta.value;

  const res = await fetch("/api/save-tab", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id: tabId, posIndex, tab: newTab })
  });

  if (res.ok) {
    pre.textContent = newTab;
    window.cancelEditTab(tabId);
  } else {
    alert("Erreur lors de la sauvegarde dans sample_tabs.json");
  }
};


// Ajoute automatiquement le shape CAGED sous les boutons de position
(function () {
  const CAGED_ORDER_MAJOR = ["G shape", "E shape", "D shape", "C shape", "A shape"];
  const CAGED_ORDER_MINOR = ["Em shape", "Dm shape", "Cm shape", "Am shape", "Gm shape"];

  function updateCagedBadges() {
    document.querySelectorAll("article").forEach(card => {
      const titleEl = card.querySelector("h2, h3, .tab-title");
      const title = titleEl ? titleEl.textContent.toLowerCase() : "";
      const isMinor = title.includes("mineur") || title.includes("minor");
      const shapes = isMinor ? CAGED_ORDER_MINOR : CAGED_ORDER_MAJOR;

      const posBtns = card.querySelectorAll(".pos-btn");
      if (!posBtns.length) return;

      posBtns.forEach((btn, idx) => {
        if (btn.querySelector(".caged-sub")) return;
        const shape = shapes[idx % 5];
        const label = document.createElement("span");
        label.className = "caged-sub";
        label.textContent = shape;
        label.style.cssText = "display:block; font-size:0.7rem; font-weight:500; opacity:0.85; margin-top:2px;";
        btn.appendChild(label);
      });
    });
  }

  // Observe le DOM pour mettre à jour dès que renderTabs() affiche les cartes
  const observer = new MutationObserver(() => updateCagedBadges());
  observer.observe(document.body, { childList: true, subtree: true });
  document.addEventListener("DOMContentLoaded", updateCagedBadges);
  setTimeout(updateCagedBadges, 300);
})();


// Coloration automatique de la note fondamentale (root) dans les tablatures <pre>
(function () {
  const NOTE_INDEX = {
    "C": 0, "C#": 1, "Db": 1, "D": 2, "D#": 3, "Eb": 3,
    "E": 4, "F": 5, "F#": 6, "Gb": 6, "G": 7, "G#": 8,
    "Ab": 8, "A": 9, "A#": 10, "Bb": 10, "B": 11
  };
  // Accordage standard EADGBE (du Mi aigu 'e' au Mi grave 'E')
  const STRING_BASE = { "e": 4, "B": 11, "G": 7, "D": 2, "A": 9, "E": 4 };

  function escapeHtml(s) {
    return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function highlightRoots() {
    document.querySelectorAll("article").forEach(card => {
      const pre = card.querySelector('pre[id^="pre-"]');
      if (!pre || pre.style.display === "none") return;

      // Récupère la root depuis "Notes : A - C - ..." ou depuis le titre "(A)"
      const notesEl = card.querySelector(".notes");
      let rootName = null;
      if (notesEl) {
        const m = notesEl.textContent.match(/:\s*([A-G][#b]?)/);
        if (m) rootName = m[1];
      }
      if (!rootName) {
        const titleEl = card.querySelector("h2, h3, .tab-title");
        const m = titleEl ? titleEl.textContent.match(/\(([A-G][#b]?)\)/) : null;
        if (m) rootName = m[1];
      }
      if (!rootName || NOTE_INDEX[rootName] === undefined) return;

      const rootIdx = NOTE_INDEX[rootName];
      const rawText = pre.textContent;
      if (pre.dataset.rootHighlighted === rootName && pre.dataset.rawLen === String(rawText.length)) {
        return;
      }

      const htmlLines = rawText.split("\n").map(line => {
        const m = line.match(/^([eBGDAE])\|(.*)$/);
        if (!m) return escapeHtml(line);
        const stringName = m[1];
        const rest = m[2];
        const base = STRING_BASE[stringName];
        if (base === undefined) return escapeHtml(line);

        const coloredRest = rest.replace(/\d{1,2}/g, fretStr => {
          const fret = parseInt(fretStr, 10);
          if ((base + fret) % 12 === rootIdx) {
            return `<span class="root-note" style="color:#f59e0b; font-weight:800;">${fretStr}</span>`;
          }
          return fretStr;
        });
        return `${stringName}|${coloredRest}`;
      });

      pre.innerHTML = htmlLines.join("\n");
      pre.dataset.rootHighlighted = rootName;
      pre.dataset.rawLen = String(rawText.length);
    });
  }

  const observer = new MutationObserver(() => highlightRoots());
  observer.observe(document.body, { childList: true, subtree: true });
  document.addEventListener("DOMContentLoaded", highlightRoots);
  setTimeout(highlightRoots, 350);
})();
