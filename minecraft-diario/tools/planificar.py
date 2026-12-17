#!/usr/bin/env python3
"""Paso 2: del diario a un plan de cámara.
Uso: python3 planificar.py ContentLog.txt [--out ../BP/scripts/plan.js] [--top 5]
Elige los momentos destacados (resumir.py) y para cada uno arma una toma "travelling":
la cámara sigue la ruta que hiciste, 4 bloques detrás y 2,5 arriba, mirando a tu cabeza.
Las decisiones son reglas simples; este es el punto donde después se puede enchufar una IA
(p. ej. pedirle a Claude que reordene/elija tomas a partir del JSON del diario).
"""
import json, math, sys, os
sys.path.insert(0, os.path.dirname(__file__))
from resumir import leer, destacados

ATRAS, ARRIBA, MAX_KF, MIN_DT = 4.0, 2.5, 24, 0.4

def toma(ev, d):
    pts = [e for e in ev if e["tipo"] == "pos" and d["desde_ms"] <= e["t"] <= d["hasta_ms"]]
    if len(pts) < 2: return None
    paso = max(1, len(pts) // MAX_KF)
    pts = pts[::paso]
    kf, t_prev = [], pts[0]["t"]
    for p in pts:
        yaw = math.radians(p["yaw"])
        dx, dz = -math.sin(yaw), math.cos(yaw)  # dirección en que mira el jugador
        kf.append({"dt": round(max(MIN_DT, (p["t"] - t_prev) / 1000), 2) if kf else 0,
                   "x": round(p["x"] - dx * ATRAS, 2), "y": round(p["y"] + ARRIBA, 2), "z": round(p["z"] - dz * ATRAS, 2),
                   "mx": p["x"], "my": round(p["y"] + 1.6, 2), "mz": p["z"], "dim": p.get("dim", "minecraft:overworld")})
        t_prev = p["t"]
    return {"tipo": "travelling", "puntaje": d["puntaje"], "keyframes": kf}

if __name__ == "__main__":
    if len(sys.argv) < 2: sys.exit(__doc__)
    a = sys.argv
    out = a[a.index("--out") + 1] if "--out" in a else os.path.join(os.path.dirname(__file__), "..", "BP", "scripts", "plan.js")
    top = int(a[a.index("--top") + 1]) if "--top" in a else 5
    ev = leer(a[1])
    shots = [s for s in (toma(ev, d) for d in sorted(destacados(ev, top), key=lambda d: d["desde_ms"])) if s]
    open(out, "w").write("// Generado por tools/planificar.py\nexport const PLAN = " + json.dumps({"shots": shots}, indent=1) + ";\n")
    print(f"{len(shots)} tomas -> {out}")
