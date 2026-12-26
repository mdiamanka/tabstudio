let allTabs = [];

function renderTabs(list) {
  const container = document.getElementById("tabs-container");
  if (!list.length) {
    container.innerHTML = "<p>Aucune tablature trouvée.</p>";
    return;
  }

  container.innerHTML = list.map(tab => `
    <article style="background:#fff; border:1px solid #e5e7eb; border-radius:8px; padding:1.25rem; margin-bottom:1rem;">
      <div style="display:flex; justify-content:space-between; align-items:center;">
        <h2 style="margin:0;">${tab.title}</h2>
        <span style="font-size:0.85rem; background:#e5e7eb; padding:0.2rem 0.6rem; border-radius:999px;">${tab.category}</span>
      </div>
      <p style="margin:0.5rem 0; color:#4b5563;">
        <strong>Instrument :</strong> ${tab.instrument} |
        <strong>Accordage :</strong> ${tab.tuning} |
        <strong>Tempo :</strong> ${tab.tempo} BPM
      </p>
      <p style="margin:0.5rem 0;"><strong>Notes :</strong> ${tab.notes.join(" – ")}</p>
      <pre style="background:#111827; color:#f9fafb; padding:0.9rem; border-radius:6px; overflow-x:auto; font-size:0.9rem; line-height:1.4;">${tab.tab}</pre>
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
