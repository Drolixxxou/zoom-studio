"""Fabrique les 30 sons de Zoom Studio (whooshs, risers, impacts, pops…) — 100 % synthèse maison.

Méthode : bruit blanc filtré dans le domaine fréquentiel (STFT) avec une bande qui bouge dans le temps,
enveloppes douces (jamais de départ sec), panoramique stéréo animé, petite réverb maison.
Sortie : WAV 48 kHz 24 bits stéréo dans zoom-studio/studio/sons/ + sons.json (catalogue).
"""
import json
import os
import wave

import numpy as np

SR = 48000
RNG = np.random.default_rng(7)
ICI = os.path.dirname(os.path.abspath(__file__))
SORTIE = os.path.join(ICI, "_synthese")  # puis organiser-sons.py range tout dans studio/sons


# ------------------------------------------------------------------ outils
def t_axe(dur):
    return np.arange(int(dur * SR)) / SR


def smooth(x):
    """courbe 0→1 en S (smoothstep)"""
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def enveloppe(n, pic=0.5, attaque=2.0, relache=2.5):
    """montée puis descente douces ; pic = position relative du maximum"""
    x = np.linspace(0, 1, n)
    a = np.clip(x / max(pic, 1e-3), 0, 1) ** attaque
    r = np.clip((1 - x) / max(1 - pic, 1e-3), 0, 1) ** relache
    env = np.where(x <= pic, a, r)
    # micro-fondus anti-clic
    f = min(n // 2, int(0.004 * SR))
    env[:f] *= np.linspace(0, 1, f)
    env[-f:] *= np.linspace(1, 0, f)
    return env


def bruit_filtre(dur, centre, largeur, nfft=2048):
    """bruit blanc dont la bande passante suit centre(t)/largeur(t) (fonctions de x ∈ [0,1] en Hz / octaves)."""
    n = int(dur * SR)
    hop = nfft // 4
    bruit = RNG.standard_normal(n + nfft)
    fen = np.hanning(nfft)
    freqs = np.fft.rfftfreq(nfft, 1 / SR)
    lf = np.log2(np.maximum(freqs, 1.0))
    out = np.zeros(n + nfft)
    norm = np.zeros(n + nfft)
    for debut in range(0, n, hop):
        x = debut / max(n - 1, 1)
        c = np.log2(max(centre(x), 20.0))
        w = max(largeur(x), 0.15)
        masque = np.exp(-0.5 * ((lf - c) / w) ** 2)
        spec = np.fft.rfft(bruit[debut:debut + nfft] * fen) * masque
        bloc = np.fft.irfft(spec, nfft) * fen
        out[debut:debut + nfft] += bloc
        norm[debut:debut + nfft] += fen ** 2
    out = out / np.maximum(norm, 1e-3)
    return out[:n]


def sinus(dur, f_debut, f_fin, courbe=1.0):
    t = t_axe(dur)
    x = (t / dur) ** courbe
    f = f_debut * (f_fin / f_debut) ** x
    return np.sin(2 * np.pi * np.cumsum(f) / SR)


def reverb(sig, duree=1.2, mix=0.25, clair=6000):
    n = int(duree * SR)
    ir = RNG.standard_normal(n) * np.exp(-np.linspace(0, 7, n))
    # assombrir l'IR
    spec = np.fft.rfft(ir)
    fr = np.fft.rfftfreq(n, 1 / SR)
    ir = np.fft.irfft(spec / (1 + (fr / clair) ** 2), n)
    ir /= np.sqrt(np.sum(ir ** 2)) + 1e-9
    taille = len(sig) + n
    nf = 1 << (taille - 1).bit_length()
    wet = np.fft.irfft(np.fft.rfft(sig, nf) * np.fft.rfft(ir, nf), nf)[:taille]
    dry = np.concatenate([sig, np.zeros(n)])
    return dry * (1 - mix) + wet * mix * 0.6


def stereo(mono, pan=None, largeur=0.25):
    """pan : fonction x∈[0,1] → -1 (gauche) … +1 (droite). Ajoute une légère décorrélation."""
    n = len(mono)
    x = np.linspace(0, 1, n)
    p = np.full(n, 0.0) if pan is None else np.array([pan(v) for v in x[:: max(1, n // 400)]])
    if pan is not None:
        p = np.interp(x, np.linspace(0, 1, len(p)), p)
    ang = (p + 1) * np.pi / 4
    g, d = np.cos(ang) * np.sqrt(2), np.sin(ang) * np.sqrt(2)
    delai = int(0.0007 * SR)
    retarde = np.concatenate([np.zeros(delai), mono[:-delai]])
    gauche = mono * (1 - largeur) + retarde * largeur
    droite = mono * (1 - largeur) + np.roll(mono, delai // 2) * largeur
    return np.stack([gauche * g, droite * d], axis=1)


def finir(st, cible_db=-1.0, queue=0.05):
    st = np.asarray(st, dtype=np.float64)
    if st.ndim == 1:
        st = stereo(st)
    # coupe-bas doux à 25 Hz (évite le DC) en fréquentiel
    for c in range(2):
        spec = np.fft.rfft(st[:, c])
        fr = np.fft.rfftfreq(len(st), 1 / SR)
        spec *= (fr / 25) ** 2 / (1 + (fr / 25) ** 2)
        st[:, c] = np.fft.irfft(spec, len(st))
    # saturation très légère pour la densité
    st = np.tanh(st * 1.2 / (np.max(np.abs(st)) + 1e-9))
    st /= np.max(np.abs(st)) + 1e-9
    st *= 10 ** (cible_db / 20)
    f = int(queue * SR)
    st = np.concatenate([st, np.zeros((f, 2))])
    fin = int(0.01 * SR)
    st[-fin - f:-f] *= np.linspace(1, 0, fin)[:, None]
    return st


def ecrire(nom, st):
    os.makedirs(SORTIE, exist_ok=True)
    data = np.clip(st, -1, 1)
    i24 = (data * (2 ** 23 - 1)).astype(np.int32)
    octets = np.zeros((i24.size, 3), dtype=np.uint8)
    flat = i24.reshape(-1)
    octets[:, 0] = flat & 0xFF
    octets[:, 1] = (flat >> 8) & 0xFF
    octets[:, 2] = (flat >> 16) & 0xFF
    with wave.open(os.path.join(SORTIE, nom), "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(3)
        w.setframerate(SR)
        w.writeframes(octets.tobytes())


# ------------------------------------------------------------------ recettes
def whoosh(dur=0.8, pic=0.55, f0=300, f1=2500, f_fin=600, bande=(1.2, 0.6), pan=None, corps=0.0,
           air=0.0, rev=0.18, att=2.2, rel=2.8):
    """whoosh générique : la bande monte jusqu'au pic puis redescend (effet de passage / doppler)."""
    def centre(x):
        if x < pic:
            return f0 * (f1 / f0) ** smooth(x / pic)
        return f1 * (f_fin / f1) ** smooth((x - pic) / (1 - pic))

    def largeur(x):
        return bande[0] + (bande[1] - bande[0]) * smooth(x / pic if x < pic else 1 - (x - pic) / (1 - pic))

    n = int(dur * SR)
    sig = bruit_filtre(dur, centre, largeur)
    if air:
        sig += air * bruit_filtre(dur, lambda x: 9000, lambda x: 0.8)
    if corps:
        sig += corps * sinus(dur, 70, 45) * enveloppe(n, pic, 2, 3)
    sig *= enveloppe(n, pic, att, rel)
    if rev:
        sig = reverb(sig, 0.9, rev)
    return stereo(sig, pan)


def riser(dur=2.0, f0=250, f1=7000, ton=True):
    n = int(dur * SR)
    sig = bruit_filtre(dur, lambda x: f0 * (f1 / f0) ** (x ** 1.6), lambda x: 1.0 - 0.5 * x)
    if ton:
        for k, det in enumerate([1.0, 1.007, 0.993]):
            sig += 0.12 * sinus(dur, 180 * det, 900 * det, 1.8) * (k + 1) / 3
    env = np.linspace(0, 1, n) ** 2.4
    env[-int(0.06 * SR):] *= np.linspace(1, 0, int(0.06 * SR)) ** 0.5
    sig *= env
    return stereo(reverb(sig, 1.0, 0.2), lambda x: 0.0, largeur=0.2 + 0.5 * 1)


def downlifter(dur=1.8):
    n = int(dur * SR)
    sig = bruit_filtre(dur, lambda x: 7000 * (180 / 7000) ** (x ** 0.7), lambda x: 1.1)
    sig += 0.35 * sinus(dur, 900, 60, 0.6)
    sig *= enveloppe(n, 0.05, 1.5, 1.6)
    return stereo(reverb(sig, 1.4, 0.25))


def impact(dur=1.6, f_sub=55, poids=1.0, bruit_ratio=0.6, rev=0.3, clair=2500):
    n = int(dur * SR)
    t = t_axe(dur)
    sub = sinus(dur, f_sub * 1.8, f_sub, 0.15) * np.exp(-t * 3.2 / poids)
    choc = bruit_filtre(dur, lambda x: clair * (300 / clair) ** smooth(x * 4), lambda x: 1.4) * np.exp(-t * 14)
    sig = sub + bruit_ratio * choc
    # attaque rapide mais douce (3 ms) : un impact doit claquer sans cliquer
    a = int(0.003 * SR)
    sig[:a] *= np.linspace(0, 1, a)
    return stereo(reverb(sig, 1.8, rev, 4000), largeur=0.35)


def sub_drop(dur=1.8):
    n = int(dur * SR)
    t = t_axe(dur)
    sig = sinus(dur, 110, 32, 0.5) * np.exp(-t * 1.6)
    sig += 0.15 * np.tanh(3 * sig)
    a = int(0.006 * SR)
    sig[:a] *= np.linspace(0, 1, a)
    return stereo(sig, largeur=0.0)


def pop(dur=0.18, f0=900, f1=300, decay=28, harm=0.25, rev=0.1):
    t = t_axe(dur)
    sig = sinus(dur, f0, f1, 0.4) + harm * sinus(dur, f0 * 2, f1 * 2, 0.4)
    sig *= np.exp(-t * decay)
    a = int(0.0015 * SR)
    sig[:a] *= np.linspace(0, 1, a)
    return stereo(reverb(sig, 0.4, rev) if rev else sig, largeur=0.1)


def clic(dur=0.06, f=3200):
    t = t_axe(dur)
    sig = bruit_filtre(dur, lambda x: f, lambda x: 0.7) * np.exp(-t * 120)
    sig += 0.5 * np.sin(2 * np.pi * f * 0.6 * t) * np.exp(-t * 160)
    a = int(0.0008 * SR)
    sig[:a] *= np.linspace(0, 1, a)
    return stereo(sig, largeur=0.05)


def concat(*morceaux, ecarts=()):
    blocs = []
    for i, m in enumerate(morceaux):
        blocs.append(m)
        if i < len(ecarts):
            blocs.append(np.zeros((int(ecarts[i] * SR), 2)))
    return np.concatenate(blocs)


def superpose(a, b, decalage=0.0):
    d = int(decalage * SR)
    n = max(len(a), len(b) + d)
    out = np.zeros((n, 2))
    out[: len(a)] += a
    out[d: d + len(b)] += b
    return out


def obturateur():
    c1 = clic(0.05, 2600)
    c2 = clic(0.07, 1800)
    souffle = whoosh(0.08, 0.5, 2000, 5000, 3000, rev=0)
    return superpose(concat(c1, c2, ecarts=(0.055,)), souffle * 0.4, 0.02)


def glitch(dur=0.35, morceaux=7):
    n = int(dur * SR)
    out = np.zeros(n)
    pos = 0
    for k in range(morceaux):
        lg = int(n / morceaux * RNG.uniform(0.5, 1.3))
        lg = min(lg, n - pos)
        if lg <= 64:
            break
        f = RNG.choice([220, 440, 880, 1760, 3520])
        t = np.arange(lg) / SR
        seg = np.sign(np.sin(2 * np.pi * f * t)) * 0.4 + RNG.standard_normal(lg) * 0.3
        seg = np.round(seg * 4) / 4  # bit crush
        fondu = min(64, lg // 4)
        seg[:fondu] *= np.linspace(0, 1, fondu)
        seg[-fondu:] *= np.linspace(1, 0, fondu)
        out[pos:pos + lg] += seg * RNG.uniform(0.5, 1.0)
        pos += lg
    return stereo(out, lambda x: np.sin(x * 25) * 0.6, largeur=0.2)


def reverse_swell(dur=1.6):
    """souffle inversé : cymbale + réverb à l'envers, monte vers le point de coupe."""
    base = impact(dur, 60, 0.6, 1.2, 0.6, 7000)
    inv = base[::-1].copy()
    f = int(0.03 * SR)
    inv[-f:] *= np.linspace(1, 0, f)[:, None]
    inv[: int(0.02 * SR)] *= np.linspace(0, 1, int(0.02 * SR))[:, None]
    return inv


# ------------------------------------------------------------------ le catalogue
G = lambda x: -0.8 + 1.6 * smooth(x)   # gauche → droite
D = lambda x: 0.8 - 1.6 * smooth(x)    # droite → gauche

SONS = [
    # --- Whooshs
    ("whoosh", "Whoosh doux court",     "Passage léger, parfait sur un punch doux.",      lambda: whoosh(0.45, 0.6, 400, 2600, 900)),
    ("whoosh", "Whoosh doux moyen",     "Le whoosh à tout faire pour un zoom classique.", lambda: whoosh(0.8, 0.62, 300, 2200, 600)),
    ("whoosh", "Whoosh aérien",         "Très souffle, beaucoup d'air, sans grave.",       lambda: whoosh(0.9, 0.55, 1200, 6000, 2500, bande=(1.5, 0.9), air=0.25)),
    ("whoosh", "Whoosh profond",        "Avec du corps et un grave qui passe.",           lambda: whoosh(1.0, 0.55, 150, 1200, 250, corps=0.5)),
    ("whoosh", "Swish aigu",            "Petit coup de vent aigu et rapide.",             lambda: whoosh(0.3, 0.5, 1800, 7000, 3000, bande=(0.9, 0.5), rev=0.08)),
    ("whoosh", "Fouet",                 "Whip rapide qui claque en fin de passage.",      lambda: whoosh(0.35, 0.78, 600, 5000, 1800, bande=(1.0, 0.45), att=3.5, rel=1.6)),
    ("whoosh", "Double whoosh",         "Deux passages, pour les zooms en deux crans.",  lambda: concat(whoosh(0.4, 0.6, 400, 2600, 800, rev=0), whoosh(0.45, 0.6, 500, 3200, 900), ecarts=(0.02,))),
    ("whoosh", "Whoosh gauche → droite", "Le son traverse l'image de gauche à droite.",  lambda: whoosh(0.8, 0.55, 300, 2500, 700, pan=G)),
    ("whoosh", "Whoosh droite → gauche", "Le son traverse l'image de droite à gauche.",  lambda: whoosh(0.8, 0.55, 300, 2500, 700, pan=D)),
    ("whoosh", "Whoosh lourd",          "Passage massif pour un zoom dramatique.",        lambda: whoosh(1.3, 0.6, 120, 900, 180, bande=(1.4, 0.8), corps=0.8, rev=0.3)),
    ("whoosh", "Vent long",             "Souffle lent pour un push-in cinéma.",           lambda: whoosh(2.6, 0.5, 300, 1500, 400, bande=(1.3, 1.0), att=1.6, rel=1.8, rev=0.3)),
    ("whoosh", "Whoosh synchro zoom",   "Culmine à la fin : se cale sur la fin du zoom.", lambda: whoosh(0.7, 0.88, 300, 3000, 1500, att=2.6, rel=1.4)),
    # --- Transitions
    ("transition", "Riser court",       "Montée de tension de 1 s avant un zoom.",        lambda: riser(1.0, 400, 7000)),
    ("transition", "Riser long",        "Grande montée de 3 s.",                          lambda: riser(3.0, 200, 8000)),
    ("transition", "Souffle inversé",   "Reverse qui aspire vers le point de coupe.",    reverse_swell),
    ("transition", "Downlifter",        "Descente après un impact ou un dézoom.",          downlifter),
    ("transition", "Aspiration",        "Le son est aspiré vers l'avant (zoom in).",      lambda: whoosh(0.9, 0.9, 200, 5000, 4000, bande=(1.2, 0.6), att=2.8, rel=1.2, rev=0.1)),
    ("transition", "Expiration",        "Le son s'échappe vers l'arrière (zoom out).",    lambda: whoosh(0.9, 0.12, 4000, 4500, 200, bande=(0.7, 1.2), att=1.3, rel=2.0)),
    # --- Impacts
    ("impact", "Impact sourd",          "Coup grave et feutré à l'arrivée du zoom.",     lambda: impact(1.4, 55, 1.0, 0.4, 0.2, 1800)),
    ("impact", "Impact cinéma",         "Boom ample avec une longue queue de réverb.",    lambda: impact(2.8, 45, 1.6, 0.8, 0.45, 3500)),
    ("impact", "Sub drop",              "Chute de grave pour poser un moment fort.",      sub_drop),
    ("impact", "Thud doux",             "Petit coup discret pour un punch.",              lambda: impact(0.7, 80, 0.4, 0.3, 0.08, 1500)),
    ("impact", "Hit claquant",          "Impact brillant qui claque.",                    lambda: impact(1.6, 65, 0.8, 1.4, 0.35, 6000)),
    # --- Petits sons UI
    ("ui", "Pop",                       "Pop rond pour un texte ou un emoji qui apparaît.", lambda: pop()),
    ("ui", "Pop grave",                 "Pop plus bas et plus doux.",                     lambda: pop(0.25, 420, 140, 18)),
    ("ui", "Bloop",                     "Bulle montante.",                                lambda: pop(0.22, 300, 1100, 16, 0.1)),
    ("ui", "Clic",                      "Clic sec de souris ou d'interface.",             lambda: clic()),
    ("ui", "Déclencheur photo",         "Obturateur d'appareil photo (freeze frame).",    obturateur),
    ("ui", "Glitch court",              "Petit bug numérique.",                           lambda: glitch(0.25, 5)),
    ("ui", "Glitch long",               "Bug numérique prolongé pour une transition.",    lambda: glitch(0.7, 12)),
]

CATS = {"whoosh": "Whooshs", "transition": "Transitions", "impact": "Impacts", "ui": "Pops & UI"}


def nom_fichier(i, nom):
    import unicodedata
    s = unicodedata.normalize("NFD", nom).encode("ascii", "ignore").decode()
    s = s.replace("→", "-").replace(">", "").replace("  ", " ")
    s = "".join(ch for ch in s if ch.isalnum() or ch in " -_").strip()
    return f"{i + 1:02d} - {s}.wav"


def main():
    os.makedirs(SORTIE, exist_ok=True)
    for f in os.listdir(SORTIE):
        if f.endswith(".wav"):
            os.remove(os.path.join(SORTIE, f))
    cat = []
    for i, (c, nom, desc, fab) in enumerate(SONS):
        st = finir(fab())
        fichier = nom_fichier(i, nom)
        ecrire(fichier, st)
        pic = int(np.argmax(np.abs(st).sum(axis=1)))
        cat.append({"id": f"s{i + 1:02d}", "cat": c, "nom": nom, "desc": desc, "fichier": fichier,
                    "duree": round(len(st) / SR, 3), "pic": round(pic / SR, 3)})
        print(f"{fichier:40s} {len(st) / SR:5.2f} s  pic {pic / SR:4.2f} s")
    with open(os.path.join(SORTIE, "sons.json"), "w", encoding="utf-8") as f:
        json.dump({"categories": CATS, "sons": cat}, f, ensure_ascii=False, indent=1)
    print(len(cat), "sons")


if __name__ == "__main__":
    main()
