(function () {
  function renderAuthBar() {
    // 1. Supprime tout lien login.html resté par erreur dans la nav de gauche
    document.querySelectorAll('.topbar-nav a[href="login.html"], header nav a[href="login.html"]').forEach(el => el.remove());

    // 2. Récupère ou crée le conteneur #topbar-auth-group tout à droite
    const inner = document.querySelector('.topbar-inner, .nav-inner, header.topbar, header');
    if (!inner) return;

    let group = document.getElementById('topbar-auth-group');
    if (!group) {
      group = document.createElement('div');
      group.id = 'topbar-auth-group';
      group.className = 'topbar-auth-group';
      inner.appendChild(group);
    }

    const token = localStorage.getItem('tabstudio_token') || localStorage.getItem('token');
    const user = localStorage.getItem('tabstudio_user') || localStorage.getItem('username');
    const page = (window.location.pathname.split('/').pop() || 'index.html').toLowerCase();

    if (token && user) {
      group.innerHTML = `
        <a href="profile.html" class="topbar-auth-btn ${page === 'profile.html' ? 'is-active-page' : ''}" title="Mon profil (${user})">
          <i class="bi bi-person-circle"></i>
        </a>
        <a href="uploads.html" class="topbar-auth-btn ${page === 'uploads.html' ? 'is-active-page' : ''}" title="Mes partitions">
          <i class="bi bi-file-earmark-arrow-up"></i>
        </a>
        <a href="users.html" class="topbar-auth-btn ${page === 'users.html' ? 'is-active-page' : ''}" title="Gestion des utilisateurs">
          <i class="bi bi-people"></i>
        </a>
        <button type="button" id="topbar-logout-btn" class="topbar-auth-btn logout" title="Se déconnecter">
          <i class="bi bi-box-arrow-right"></i>
        </button>
      `;
      const logoutBtn = document.getElementById('topbar-logout-btn');
      if (logoutBtn) {
        logoutBtn.addEventListener('click', () => {
          localStorage.removeItem('tabstudio_token');
          localStorage.removeItem('token');
          localStorage.removeItem('tabstudio_user');
          localStorage.removeItem('username');
          window.location.href = 'login.html';
        });
      }
    } else {
      group.innerHTML = `
        <a href="login.html" class="topbar-auth-btn ${page === 'login.html' ? 'is-active-page' : ''}" title="Se connecter">
          <i class="bi bi-box-arrow-in-right"></i>
        </a>
      `;
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', renderAuthBar);
  } else {
    renderAuthBar();
  }
})();
