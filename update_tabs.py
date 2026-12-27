import os, json

folder = "tabs"
exts = (".gp", ".gp3", ".gp4", ".gp5", ".gpx", ".xml", ".musicxml")
files = sorted([f for f in os.listdir(folder) if f.lower().endswith(exts)])

with open(os.path.join(folder, "index.json"), "w", encoding="utf-8") as f:
    json.dump(files, f, ensure_ascii=False, indent=2)

print(f"OK : {len(files)} fichier(s) indexé(s) dans tabs/index.json")
