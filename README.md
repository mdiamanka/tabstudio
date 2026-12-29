# TabStudio

Application web de gestion, lecture et visualisation de tablatures de guitare, gammes, progressions d'accords et outils MIDI.

## Fonctionnalités actuelles
- **Lecteur (`player.html`)** : rendu alphaTab avec thème sombre type MuseScore, icônes SVG minimalistes, mise en page forcée à 4 mesures par ligne, sélecteur de fichiers `.gp` réservé aux utilisateurs connectés (`/api/me`) et historique local (`tabstudio_downloaded_tabs_v1`).
- **Progressions (`progressions.html`)** : générateur de progressions d'accords, diagrammes, métronome et moteur Web Audio de backing track.
- **Outils & pages** : `index.html`, `piano.html`, `circle.html`, `tuner.html`, `profile.html`, `uploads.html`, `users.html`, `login.html`, `about.html`.
- **Serveur local (`serve.py`)** : serveur HTTP Python avec indexation des tablatures (`tabs/index.json`), comptes et upload.
- **Liens externes** : Soundslice, Buy Me a Coffee et profil Last.fm (`moussad`, lien direct sans clé API Pro requise).

## Démarrage rapide
```bash
cd ~/Desktop/projects/tabstudio
python3 serve.py
```

Puis ouvrir `http://127.0.0.1:8000/player.html`.

## Notes
- Les sauvegardes locales (`_backups/`, `*.bak`, `*.pre_*`) sont ignorées par Git.
- Squelette initial ajouté le 26/12/2026 ; UI et lecteur mis à jour le 29/12/2026.
