"""Range la bibliothèque de sons de Zoom Studio dans studio/sons/ :
  - mes-sons/ : TES whooshs (convertis en WAV 48 kHz 24 bits), affichés en premier ; jamais publiés sur GitHub
  - racine    : les souffles maison (Whoosh aérien, Souffle inversé)
  - surplus/  : tous les autres sons maison, gardés au cas où
Usage : python organiser-sons.py
"""
import json
import os
import re
import shutil
import subprocess
import sys
import wave

import numpy as np

ICI = os.path.dirname(os.path.abspath(__file__))
SONS = os.path.join(ICI, "..", "studio", "sons")
SURPLUS = os.path.join(SONS, "surplus")
SYNTHESE = os.path.join(ICI, "_synthese")
MES_SONS = os.path.join(SONS, "mes-sons")            # tes whooshs (non publiés sur GitHub)
SOURCES_LOCALES = os.path.join(ICI, "sources.local.json")  # liste perso : [[chemin, catégorie, nom], ...]
DOSSIER_SOURCES = os.path.join(ICI, "..", "mes-sons-sources")  # ou : un sous-dossier par catégorie
GARDES = {"Whoosh aérien", "Souffle inversé"}
SR = 48000


def lire_wav24(chemin):
    with wave.open(chemin) as w:
        n, ch, sw = w.getnframes(), w.getnchannels(), w.getsampwidth()
        b = np.frombuffer(w.readframes(n), np.uint8)
    assert sw == 3
    b = b.reshape(-1, 3).astype(np.int32)
    v = b[:, 0] | (b[:, 1] << 8) | (b[:, 2] << 16)
    v = np.where(v >= 2 ** 23, v - 2 ** 24, v) / 2 ** 23
    return v.reshape(-1, ch)


def ecrire_wav24(chemin, data):
    i24 = (np.clip(data, -1, 1) * (2 ** 23 - 1)).astype(np.int32).reshape(-1)
    o = np.zeros((i24.size, 3), np.uint8)
    o[:, 0], o[:, 1], o[:, 2] = i24 & 0xFF, (i24 >> 8) & 0xFF, (i24 >> 16) & 0xFF
    with wave.open(chemin, "wb") as w:
        w.setnchannels(data.shape[1]); w.setsampwidth(3); w.setframerate(SR); w.writeframes(o.tobytes())


def rogner_silence(d, seuil_db=-60):
    """retire le silence au début et à la fin (garde 5 ms avant, 30 ms après), sans toucher au son"""
    m = np.abs(d).max(axis=1)
    idx = np.where(m > 10 ** (seuil_db / 20))[0]
    if not len(idx):
        return d
    a = max(0, idx[0] - int(0.005 * SR))
    b = min(len(d), idx[-1] + int(0.03 * SR))
    d = d[a:b].copy()
    f = int(0.005 * SR)
    d[-f:] *= np.linspace(1, 0, f)[:, None]
    return d


def desc_ref(duree):
    if duree < 0.5:
        return "Très court, pour un punch."
    if duree < 1.2:
        return "Passage court et doux."
    return "Long, plusieurs passages."


def infos(d):
    env = np.convolve(np.abs(d).max(axis=1), np.ones(480) / 480, mode="same")
    return round(len(d) / SR, 3), round(int(np.argmax(env)) / SR, 3)


def lister_sources():
    """tes whooshs : depuis sources.local.json, sinon depuis mes-sons-sources/<Catégorie>/"""
    if os.path.exists(SOURCES_LOCALES):
        with open(SOURCES_LOCALES, encoding="utf-8") as f:
            d = json.load(f)
        return d["categories"], [tuple(x) for x in d["sons"]]
    cats, refs = {}, []
    if os.path.isdir(DOSSIER_SOURCES):
        for dossier in sorted(os.listdir(DOSSIER_SOURCES)):
            chemin = os.path.join(DOSSIER_SOURCES, dossier)
            if not os.path.isdir(chemin):
                continue
            cle = re.sub(r"[^a-z0-9]+", "-", dossier.lower()).strip("-")
            cats[cle] = dossier
            for f in sorted(os.listdir(chemin)):
                if f.lower().endswith((".wav", ".mp3", ".aif", ".aiff", ".flac", ".ogg")):
                    refs.append((os.path.join(chemin, f), cle, os.path.splitext(f)[0]))
    return cats, refs


def vider(dossier):
    os.makedirs(dossier, exist_ok=True)
    for f in os.listdir(dossier):
        if f.endswith(".wav"):
            os.remove(os.path.join(dossier, f))


def main():
    for d in (SONS, SURPLUS, MES_SONS):
        vider(d)

    # 1. tes whooshs -> studio/sons/mes-sons/ + mes-sons.json (gardés hors de GitHub)
    cats_perso, refs = lister_sources()
    perso = []
    for k, (chemin, cat, nom) in enumerate(refs, 1):
        fichier = f"{k:02d} - {nom}.wav"
        sortie = os.path.join(MES_SONS, fichier)
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", chemin, "-ar", str(SR), "-ac", "2",
                        "-c:a", "pcm_s24le", sortie], check=True)
        d = rogner_silence(lire_wav24(sortie))
        ecrire_wav24(sortie, d)
        duree, pic = infos(d)
        perso.append({"id": f"r{k:02d}", "cat": cat, "nom": nom, "desc": desc_ref(len(d) / SR),
                      "fichier": "mes-sons/" + fichier, "duree": duree, "pic": pic})
    with open(os.path.join(SONS, "mes-sons.json"), "w", encoding="utf-8") as fj:
        json.dump({"categories": cats_perso, "sons": perso}, fj, ensure_ascii=False, indent=1)

    # 2. sons maison : les souffles restent, le reste part dans surplus/
    if not os.path.exists(os.path.join(SYNTHESE, "sons.json")):
        subprocess.run([sys.executable, os.path.join(ICI, "fabriquer-sons.py")], check=True)
    with open(os.path.join(SYNTHESE, "sons.json"), encoding="utf-8") as fj:
        synth = json.load(fj)["sons"]
    catalogue = []
    k = 0
    for s in synth:
        source = os.path.join(SYNTHESE, s["fichier"])
        if s["nom"] in GARDES:
            k += 1
            fichier = f"{k:02d} - {s['fichier'].split(' - ', 1)[1]}"
            shutil.copy(source, os.path.join(SONS, fichier))
            catalogue.append({**s, "cat": "souffle", "fichier": fichier})
        else:
            shutil.copy(source, os.path.join(SURPLUS, s["fichier"]))
            catalogue.append({**s, "cat": "surplus", "fichier": "surplus/" + s["fichier"], "type": s["cat"]})
    cats = {"souffle": "Souffles", "surplus": "Surplus (au cas où)"}
    with open(os.path.join(SONS, "sons.json"), "w", encoding="utf-8") as fj:
        json.dump({"categories": cats, "sons": catalogue}, fj, ensure_ascii=False, indent=1)
    print(f"{len(perso)} sons perso, {len(catalogue)} sons maison")


if __name__ == "__main__":
    main()
