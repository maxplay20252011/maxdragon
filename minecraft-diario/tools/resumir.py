#!/usr/bin/env python3
"""Lee el content log de Minecraft, extrae las líneas [DIARIO] y propone momentos destacados.
Uso: python3 resumir.py ruta/al/log.txt [--json salida.json]
"""
import json, re, sys, math
from collections import defaultdict

PESOS = {"muere": 5, "explosion": 4, "aparece": 3, "danio": 1, "cambia_dimension": 4, "marca": 10,
         "rompe_bloque": 0.3, "pone_bloque": 0.3}
VENTANA_MS = 5000

def leer(ruta):
    ev = []
    for linea in open(ruta, encoding="utf-8", errors="ignore"):
        m = re.search(r"\[DIARIO\]\s+(\{.*\})", linea)
        if m:
            try: ev.append(json.loads(m.group(1)))
            except json.JSONDecodeError: pass
    return ev

def destacados(ev, top=5):
    ventanas = defaultdict(float)
    for e in ev:
        ventanas[e["t"] // VENTANA_MS] += PESOS.get(e["tipo"], 0)
    orden = sorted(ventanas.items(), key=lambda kv: -kv[1])
    elegidos, usados = [], []
    for w, score in orden:
        if score <= 0 or any(abs(w - u) < 2 for u in usados): continue
        usados.append(w)
        elegidos.append({"desde_ms": w * VENTANA_MS - VENTANA_MS, "hasta_ms": (w + 2) * VENTANA_MS, "puntaje": round(score, 1)})
        if len(elegidos) == top: break
    return elegidos

if __name__ == "__main__":
    if len(sys.argv) < 2: sys.exit(__doc__)
    ev = leer(sys.argv[1])
    dest = destacados(ev)
    print(f"{len(ev)} eventos; {len(dest)} momentos destacados")
    for d in dest: print(f"  {d['desde_ms']/1000:.0f}s-{d['hasta_ms']/1000:.0f}s  puntaje {d['puntaje']}")
    if "--json" in sys.argv:
        json.dump({"eventos": ev, "destacados": dest}, open(sys.argv[sys.argv.index("--json") + 1], "w"), ensure_ascii=False)
