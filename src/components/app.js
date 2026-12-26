let allTabs = [];

function copyTab(id, btn) {
  const tab = allTabs.find(t => t.id === id);
  if (!tab) return;
  navigator.clipboard.writeText(tab.tab).then(() => {
    const oldText = btn.textContent;
    btn.textContent = "Copié !";
    setTimeout(() => (btn.textContent = oldText), 1500);
  });
}

function toggleCard(id) {
  const body = document.getElementById(`body-${id}`);
  if (body) body.classList.toggle("hidden");
}

function renderTabs(list) {
  const container = document.getElementById("tabs-container");
  if (!list.length) {
    container.innerHTML = "<p style='color:#6b7280;'>Aucune tablature ne correspond à ta recherche.</p>";
    return;
  }

  container.innerHTML = list.map(tab => `
    <article class="card">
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
        <p class="notes"><strong>Notes :</strong> ${tab.notes.join(" – ")}</p>
        <div class="tab-wrapper">
          <button class="copy-btn" onclick="copyTab('${tab.id}', this)">Copier</button>
          <pre>${tab.tab}</pre>
        </div>
      </div>
    </article>
  `).join("");
}

function applyFilters() {
  const query = document.getElementById("search").value.toLowerCase().trim();
  const cat = document.getElementById("category-filter").value;

  const filtered = allTabs.filter(tab => {
    const matchCat = cat === "all" || tab.category === cat;
    const matchQuery =
      tab.title.toLowerCase().includes(query) ||
      tab.notes.join(" ").toLowerCase().includes(query);
    return matchCat && matchQuery;
  });

  renderTabs(filtered);
}

async function loadTabs() {
  const container = document.getElementById("tabs-container");
  try {
    const res = await fetch("./src/data/sample_tabs.json");
    allTabs = await res.json();
    renderTabs(allTabs);
  } catch (err) {
    container.innerHTML = "<p>Erreur lors du chargement de sample_tabs.json.</p>";
  }
}

window.addEventListener("DOMContentLoaded", () => {
  loadTabs();
  document.getElementById("search").addEventListener("input", applyFilters);
  document.getElementById("category-filter").addEventListener("change", applyFilters);
});
