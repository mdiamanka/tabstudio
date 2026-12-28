(async function () {
  const zone = document.getElementById("account-zone");
  if (!zone) return;

  zone.dataset.accountBarManaged = "1";
  const token = localStorage.getItem("tabstudio_token") || "";
  const headers = token ? { "Authorization": "Bearer " + token } : {};

  try {
    const res = await fetch("/api/me", {
      headers,
      credentials: "same-origin",
      cache: "no-store"
    });

    if (res.ok) {
      const data = await res.json();
      const name = data.username || data.display_name || "Mon compte";
      zone.innerHTML = `
        <a href="uploads.html" title="Mes partitions" aria-label="Mes partitions"
           style="color:#cbd5e1; text-decoration:none; margin-right:0.9rem; display:inline-flex; align-items:center;">
          <i class="bi bi-folder2-open" style="font-size:1.15rem;"></i>
        </a>
        <a href="profile.html" title="Profil (${name})" aria-label="Profil"
           style="color:#cbd5e1; text-decoration:none; margin-right:0.9rem; display:inline-flex; align-items:center;">
          <i class="bi bi-person-fill" style="font-size:1.2rem;"></i>
        </a>
        <button id="btn-logout-bar" type="button" title="Se déconnecter" aria-label="Se déconnecter"
           style="background:none; border:none; color:#cbd5e1; cursor:pointer; padding:0; display:inline-flex; align-items:center;">
          <i class="bi bi-box-arrow-right" style="font-size:1.2rem;"></i>
        </button>`;

      const logoutBtn = document.getElementById("btn-logout-bar");
      if (logoutBtn) {
        logoutBtn.addEventListener("click", async () => {
          try {
            await fetch("/api/logout", {
              method: "POST",
              headers,
              credentials: "same-origin"
            });
          } catch (e) {}
          localStorage.removeItem("tabstudio_token");
          window.location.href = "profile.html";
        });
      }
    } else {
      zone.innerHTML = `
        <a href="profile.html" title="Se connecter" aria-label="Se connecter"
           style="color:#cbd5e1; text-decoration:none; display:inline-flex; align-items:center;">
          <i class="bi bi-box-arrow-in-right" style="font-size:1.2rem;"></i>
        </a>`;
    }
  } catch (e) {
    zone.innerHTML = `
      <a href="profile.html" title="Se connecter" aria-label="Se connecter"
         style="color:#cbd5e1; text-decoration:none; display:inline-flex; align-items:center;">
        <i class="bi bi-box-arrow-in-right" style="font-size:1.2rem;"></i>
      </a>`;
  }
})();
