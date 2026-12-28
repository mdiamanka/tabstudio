import hmac
import os
import json
import hashlib
import secrets
import cgi
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse

TABS_DIR = "tabs"
DATA_DIR = "data"
USERS_FILE = os.path.join(DATA_DIR, "users.json")
EXTS = (".gp", ".gp3", ".gp4", ".gp5", ".gpx", ".xml", ".musicxml")

os.makedirs(TABS_DIR, exist_ok=True)
os.makedirs(DATA_DIR, exist_ok=True)

import time

SESSIONS_FILE = os.path.join(DATA_DIR, "sessions.json")
SESSION_TTL = 7 * 24 * 3600  # 7 jours

def load_sessions():
    if not os.path.exists(SESSIONS_FILE):
        return {}
    try:
        with open(SESSIONS_FILE, "r", encoding="utf-8") as f:
            data = json.load(f)
    except Exception:
        return {}
    now = time.time()
    # Nettoie automatiquement les sessions expirées
    valid = {tok: info for tok, info in data.items() if info.get("expires", 0) > now}
    if len(valid) != len(data):
        save_sessions(valid)
    return valid

def save_sessions(sessions):
    with open(SESSIONS_FILE, "w", encoding="utf-8") as f:
        json.dump(sessions, f, ensure_ascii=False, indent=2)

def create_session(username):
    sessions = load_sessions()
    token = secrets.token_hex(24)
    sessions[token] = {
        "username": username,
        "created": time.time(),
        "expires": time.time() + SESSION_TTL
    }
    save_sessions(sessions)
    return token

def delete_session(token):
    sessions = load_sessions()
    if token in sessions:
        sessions.pop(token, None)
        save_sessions(sessions)

def load_users():
    if not os.path.exists(USERS_FILE):
        return {}
    with open(USERS_FILE, "r", encoding="utf-8") as f:
        return json.load(f)

def save_users(users):
    with open(USERS_FILE, "w", encoding="utf-8") as f:
        json.dump(users, f, ensure_ascii=False, indent=2)

def hash_password(password, salt=None):
    if salt is None:
        salt = secrets.token_hex(16)
    h = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        salt.encode("utf-8"),
        200_000
    ).hex()
    return f"pbkdf2${salt}${h}"

def verify_password(password, stored):
    parts = stored.split("$")
    if len(parts) == 3 and parts[0] == "pbkdf2":
        _, salt, _ = parts
        return hmac.compare_digest(hash_password(password, salt), stored)
    # Compatibilité avec les anciens mots de passe en sha256 simple (salt$hash)
    if len(parts) == 2:
        salt, old_hash = parts
        check = hashlib.sha256((salt + password).encode("utf-8")).hexdigest()
        return hmac.compare_digest(check, old_hash)
    return False

def update_index():
    files = sorted(f for f in os.listdir(TABS_DIR) if f.lower().endswith(EXTS))
    with open(os.path.join(TABS_DIR, "index.json"), "w", encoding="utf-8") as f:
        json.dump(files, f, ensure_ascii=False, indent=2)
    return files

class TabStudioHandler(SimpleHTTPRequestHandler):
    def send_json(self, code, payload):
        data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def get_current_user(self):
        auth = self.headers.get("Authorization", "")
        if auth.startswith("Bearer "):
            token = auth[7:].strip()
            sessions = load_sessions()
            info = sessions.get(token)
            if info:
                return info.get("username")
        return None

    def read_json_body(self):
        length = int(self.headers.get("Content-Length", 0))
        if length == 0:
            return {}
        return json.loads(self.rfile.read(length).decode("utf-8"))

    def do_GET(self):
        path = urlparse(self.path).path
        if path == "/tabs/index.json":
            return self.send_json(200, update_index())

        if path == "/api/custom-scales":
            return self.send_json(200, {"scales": load_custom_scales()})
        if path == "/api/midi":
            midi_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "midi")
            os.makedirs(midi_dir, exist_ok=True)
            files = sorted([f for f in os.listdir(midi_dir) if f.lower().endswith((".mid", ".midi"))])
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(json.dumps({"files": files}).encode("utf-8"))
            return

        if path == "/api/me":
            username = self.get_current_user()
            if not username:
                return self.send_json(401, {"error": "Non connecté"})
            users = load_users()
            u = users.get(username, {})
            return self.send_json(200, {
                "username": username,
                "displayName": u.get("displayName", username),
                "bio": u.get("bio", ""),
                "uploads": u.get("uploads", []),
                "favorites": u.get("favorites", [])
            })

        super().do_GET()

    def do_POST(self):

        if self.path == "/api/save-tab":
            # Vérification de session utilisateur (compte requis)
            cookie_header = self.headers.get("Cookie", "")
            user_logged = False
            if hasattr(self, "get_current_user"):
                user_logged = bool(self.get_current_user())
            elif "session=" in cookie_header or "user=" in cookie_header or "auth=" in cookie_header:
                user_logged = True
            if not user_logged:
                import json
                self.send_response(401)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                self.wfile.write(json.dumps({"ok": False, "error": "Connexion requise pour éditer une gamme"}).encode("utf-8"))
                return
            import json
            length = int(self.headers.get("Content-Length", 0))
            body = json.loads(self.rfile.read(length).decode("utf-8"))
            tab_id = str(body.get("id", ""))
            pos_index = body.get("posIndex", None)
            new_tab = body.get("tab", "")

            data_path = "src/data/sample_tabs.json"
            with open(data_path, "r", encoding="utf-8") as df:
                items = json.load(df)

            updated = False
            for item in items:
                if str(item.get("id", "")) == tab_id:
                    if pos_index is not None and isinstance(item.get("positions"), list) and 0 <= int(pos_index) < len(item["positions"]):
                        item["positions"][int(pos_index)]["tab"] = new_tab
                    else:
                        item["tab"] = new_tab
                    updated = True
                    break

            if updated:
                with open(data_path, "w", encoding="utf-8") as df:
                    json.dump(items, df, ensure_ascii=False, indent=2)
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                self.wfile.write(json.dumps({"ok": True}).encode("utf-8"))
            else:
                self.send_response(404)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                self.wfile.write(json.dumps({"ok": False, "error": "Gamme introuvable"}).encode("utf-8"))
            return

        path = urlparse(self.path).path

        # Inscription
        if path == "/api/register":
            body = self.read_json_body()
            username = body.get("username", "").strip().lower()
            password = body.get("password", "")
            display_name = body.get("displayName", username).strip() or username
            if not username or len(password) < 4:
                return self.send_json(400, {"error": "Pseudo requis et mot de passe de 4 caractères minimum."})
            users = load_users()
            if username in users:
                return self.send_json(409, {"error": "Ce pseudo existe déjà."})
            users[username] = {
                "password": hash_password(password),
                "displayName": display_name,
                "bio": "Guitariste & créateur sur TabStudio",
                "uploads": [],
                "favorites": []
            }
            save_users(users)
            token = create_session(username)
            return self.send_json(200, {"token": token, "username": username, "displayName": display_name})

        # Connexion
        if path == "/api/login":
            body = self.read_json_body()
            username = body.get("username", "").strip().lower()
            password = body.get("password", "")
            users = load_users()
            u = users.get(username)
            if not u or not verify_password(password, u["password"]):
                return self.send_json(401, {"error": "Pseudo ou mot de passe incorrect."})
            token = create_session(username)
            return self.send_json(200, {"token": token, "username": username, "displayName": u.get("displayName", username)})

        # Déconnexion
        if path == "/api/logout":
            auth = self.headers.get("Authorization", "")
            if auth.startswith("Bearer "):
                delete_session(auth[7:].strip())
            return self.send_json(200, {"ok": True})


        # Admin : lister les utilisateurs (réservé à moussa)
        if path == "/api/admin/users":
            username = self.get_current_user()
            if username != "moussa":
                return self.send_json(403, {"error": "Accès réservé à l'administrateur."})
            users = load_users()
            items = []
            for uname, udata in users.items():
                items.append({
                    "username": uname,
                    "displayName": udata.get("displayName", uname),
                    "bio": udata.get("bio", ""),
                    "favoritesCount": len(udata.get("favorites", [])),
                    "role": "admin" if uname == "moussa" else udata.get("role", "user")
                })
            return self.send_json(200, {"users": items})


        # Admin : modifier le rôle d'un utilisateur (réservé à moussa)
        if path == "/api/admin/users/role":
            username = self.get_current_user()
            if username != "moussa":
                return self.send_json(403, {"error": "Accès réservé à l'administrateur."})
            body = self.read_json_body()
            target = (body.get("username") or "").strip()
            new_role = (body.get("role") or "").strip().lower()
            if not target or new_role not in ("user", "admin"):
                return self.send_json(400, {"error": "Paramètres invalides."})
            if target == "moussa":
                return self.send_json(400, {"error": "Impossible de modifier le rôle du super-admin."})
            users = load_users()
            if target not in users:
                return self.send_json(404, {"error": "Utilisateur introuvable."})
            users[target]["role"] = new_role
            save_users(users)
            return self.send_json(200, {"ok": True, "username": target, "role": new_role})

        # Admin : supprimer un utilisateur (réservé à moussa)
        if path == "/api/admin/users/delete":
            username = self.get_current_user()
            if username != "moussa":
                return self.send_json(403, {"error": "Accès réservé à l'administrateur."})
            body = self.read_json_body()
            target = (body.get("username") or "").strip()
            if not target:
                return self.send_json(400, {"error": "Pseudo manquant."})
            if target == "moussa":
                return self.send_json(400, {"error": "Impossible de supprimer le compte admin."})
            users = load_users()
            if target not in users:
                return self.send_json(404, {"error": "Utilisateur introuvable."})
            del users[target]
            save_users(users)
            return self.send_json(200, {"ok": True, "deleted": target})


        # Mise à jour de la photo de profil (avatar en base64 Data URL)
        if path == "/api/profile/avatar":
            username = self.get_current_user()
            if not username:
                return self.send_json(401, {"error": "Connexion requise"})
            body = self.read_json_body()
            avatar = (body.get("avatar") or "").strip()
            if not avatar.startswith("data:image/"):
                return self.send_json(400, {"error": "Format d'image invalide."})
            if len(avatar) > 2_000_000:
                return self.send_json(400, {"error": "Image trop lourde (max ~1.5 Mo)."})
            users = load_users()
            if username not in users:
                return self.send_json(404, {"error": "Utilisateur introuvable"})
            users[username]["avatar"] = avatar
            save_users(users)
            return self.send_json(200, {"ok": True, "avatar": avatar})

        # Mise à jour du profil
        if path == "/api/profile":
            username = self.get_current_user()
            if not username:
                return self.send_json(401, {"error": "Connexion requise"})
            body = self.read_json_body()
            users = load_users()
            if "displayName" in body:
                users[username]["displayName"] = body["displayName"].strip() or username
            if "bio" in body:
                users[username]["bio"] = body["bio"].strip()
            save_users(users)
            return self.send_json(200, {"ok": True})

        # Toggle Favori
        if path == "/api/favorites":
            username = self.get_current_user()
            if not username:
                return self.send_json(401, {"error": "Connexion requise"})
            body = self.read_json_body()
            filename = body.get("file", "")
            users = load_users()
            favs = users[username].setdefault("favorites", [])
            if filename in favs:
                favs.remove(filename)
            elif filename:
                favs.append(filename)
            save_users(users)
            return self.send_json(200, {"favorites": favs})

        # Upload d'un fichier .gp / .xml (réservé aux connectés)
        if path == "/api/midi/upload":
            midi_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "midi")
            os.makedirs(midi_dir, exist_ok=True)
            form = cgi.FieldStorage(
                fp=self.rfile,
                headers=self.headers,
                environ={"REQUEST_METHOD": "POST", "CONTENT_TYPE": self.headers.get("Content-Type", "")},
            )
            if "file" not in form:
                self.send_response(400)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                self.wfile.write(json.dumps({"error": "Aucun fichier"}).encode("utf-8"))
                return
            item = form["file"]
            fname = os.path.basename(item.filename or "").strip()
            if not fname.lower().endswith((".mid", ".midi")):
                self.send_response(400)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                self.wfile.write(json.dumps({"error": "Format .mid ou .midi requis"}).encode("utf-8"))
                return
            dest = os.path.join(midi_dir, fname)
            with open(dest, "wb") as out:
                out.write(item.file.read())
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(json.dumps({"ok": True, "filename": fname, "url": f"/midi/{fname}"}).encode("utf-8"))
            return



        if path == "/api/midi/delete":
            length = int(self.headers.get("Content-Length", 0))
            body = json.loads(self.rfile.read(length).decode("utf-8") or "{}")
            fname = os.path.basename(body.get("filename", "")).strip()
            midi_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "midi")
            target = os.path.join(midi_dir, fname)
            if fname and os.path.isfile(target):
                os.remove(target)
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                self.wfile.write(json.dumps({"ok": True}).encode("utf-8"))
            else:
                self.send_response(404)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                self.wfile.write(json.dumps({"error": f"Introuvable: {fname}"}).encode("utf-8"))
            return

        if path == "/api/upload/delete":
            length = int(self.headers.get("Content-Length", 0))
            body = json.loads(self.rfile.read(length).decode("utf-8") or "{}")
            fname = os.path.basename(body.get("filename", "")).strip()
            tabs_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "tabs")
            target = os.path.join(tabs_dir, fname)
            if fname and os.path.isfile(target):
                os.remove(target)
                idx_path = os.path.join(tabs_dir, "index.json")
                if os.path.isfile(idx_path):
                    try:
                        with open(idx_path, "r", encoding="utf-8") as jf:
                            idx_data = json.load(jf)
                        if isinstance(idx_data, list):
                            idx_data = [x for x in idx_data if x != fname and (not isinstance(x, dict) or x.get("file") != fname)]
                            with open(idx_path, "w", encoding="utf-8") as jf:
                                json.dump(idx_data, jf, ensure_ascii=False, indent=2)
                    except Exception:
                        pass
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                self.wfile.write(json.dumps({"ok": True}).encode("utf-8"))
            else:
                self.send_response(404)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                self.wfile.write(json.dumps({"error": f"Introuvable: {fname}"}).encode("utf-8"))
            return

        if path == "/api/upload":
            username = self.get_current_user()
            if not username:
                return self.send_json(401, {"error": "Connecte-toi pour uploader une partition."})
            ctype, pdict = cgi.parse_header(self.headers.get("Content-Type", ""))
            if ctype != "multipart/form-data":
                return self.send_json(400, {"error": "Format multipart/form-data attendu."})
            form = cgi.FieldStorage(
                fp=self.rfile,
                headers=self.headers,
                environ={"REQUEST_METHOD": "POST", "CONTENT_TYPE": self.headers["Content-Type"]}
            )
            if "file" not in form:
                return self.send_json(400, {"error": "Aucun fichier reçu."})
            fileitem = form["file"]
            filename = os.path.basename(fileitem.filename or "")
            if not filename.lower().endswith(EXTS):
                return self.send_json(400, {"error": "Extension non supportée (.gp, .gp3-.gp5, .gpx, .xml, .musicxml)."})
            dest = os.path.join(TABS_DIR, filename)
            with open(dest, "wb") as out:
                out.write(fileitem.file.read())
            update_index()
            users = load_users()
            ups = users[username].setdefault("uploads", [])
            if filename not in ups:
                ups.append(filename)
            save_users(users)
            return self.send_json(200, {"ok": True, "file": filename})

        if path == "/api/custom-scales/delete":
            username = self.get_current_user()
            if not username:
                return self.send_json(401, {"error": "Connecte-toi pour supprimer une gamme."})
            length = int(self.headers.get("Content-Length", 0))
            body = json.loads(self.rfile.read(length).decode("utf-8") or "{}")
            scale_id = (body.get("id") or "").strip()
            if not scale_id:
                return self.send_json(400, {"error": "ID manquant."})
            scales = load_custom_scales()
            new_scales = [s for s in scales if s.get("id") != scale_id]
            if len(new_scales) == len(scales):
                return self.send_json(404, {"error": "Gamme introuvable."})
            save_custom_scales(new_scales)
            return self.send_json(200, {"ok": True})

        if path == "/api/custom-scales":
            username = self.get_current_user()
            if not username:
                return self.send_json(401, {"error": "Connecte-toi pour ajouter une gamme."})
            ctype, _ = cgi.parse_header(self.headers.get("Content-Type", ""))
            if ctype != "multipart/form-data":
                return self.send_json(400, {"error": "Format multipart/form-data attendu."})
            form = cgi.FieldStorage(
                fp=self.rfile,
                headers=self.headers,
                environ={"REQUEST_METHOD": "POST", "CONTENT_TYPE": self.headers["Content-Type"]},
            )
            name = (form.getvalue("name") or "").strip()
            if not name:
                return self.send_json(400, {"error": "Le nom de la gamme est obligatoire."})
            category = (form.getvalue("category") or "Gammes Perso").strip()
            root = (form.getvalue("root") or "C").strip()
            tuning = (form.getvalue("tuning") or "E A D G B E").strip()
            notes = (form.getvalue("notes") or "").strip()
            tab_ascii = (form.getvalue("tab_ascii") or "").strip()

            gp_filename = ""
            if "file" in form and getattr(form["file"], "filename", ""):
                fileitem = form["file"]
                filename = os.path.basename(fileitem.filename)
                if not filename.lower().endswith(EXTS):
                    return self.send_json(400, {"error": "Extension non supportée (.gp, .gp3-.gp5, .gpx, .xml)."})
                dest = os.path.join(TABS_DIR, filename)
                with open(dest, "wb") as out:
                    out.write(fileitem.file.read())
                update_index()
                gp_filename = filename

            import time
            entry = {
                "id": f"custom-{int(time.time())}",
                "name": name,
                "category": category,
                "root": root,
                "tuning": tuning,
                "notes": notes,
                "tab_ascii": tab_ascii,
                "gp_file": gp_filename,
                "author": username,
            }
            scales = load_custom_scales()
            scales.append(entry)
            save_custom_scales(scales)
            return self.send_json(200, {"ok": True, "scale": entry})

        self.send_json(404, {"error": "Route introuvable"})


CUSTOM_SCALES_FILE = os.path.join("data", "custom_scales.json")

def load_custom_scales():
    if not os.path.exists(CUSTOM_SCALES_FILE):
        return []
    with open(CUSTOM_SCALES_FILE, "r", encoding="utf-8") as f:
        try:
            return json.load(f)
        except Exception:
            return []

def save_custom_scales(items):
    os.makedirs(os.path.dirname(CUSTOM_SCALES_FILE), exist_ok=True)
    with open(CUSTOM_SCALES_FILE, "w", encoding="utf-8") as f:
        json.dump(items, f, ensure_ascii=False, indent=2)

if __name__ == "__main__":
    files = update_index()
    print(f"OK : {len(files)} fichier(s) indexé(s) dans {TABS_DIR}/index.json")
    print("Serveur TabStudio (avec Comptes & Upload) actif sur http://127.0.0.1:8000/")
    ThreadingHTTPServer(("0.0.0.0", 8000), TabStudioHandler).serve_forever()
