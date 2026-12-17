# Diario Cinematográfico (Minecraft Bedrock) — paso 1

Add-on que **solo registra** lo que pasa mientras jugás. Después una herramienta externa
(paso 2) usa ese diario para decidir los mejores momentos y reconstruir/filmar la escena.

> Estado: escrito pero **no probado dentro del juego** (no hay Minecraft en este entorno).
> Verificado: manifest JSON válido, sintaxis JS, parser Python con log de ejemplo.

## Instalar
1. Copiá la carpeta `BP/` a `.../com.mojang/development_behavior_packs/DiarioCine/`.
2. En el mundo: Ajustes → Experimentos → activá **Beta APIs** (por si tu versión lo requiere) y el pack.
3. Ajustes → Creador → activá **Content Log File** (así el diario se escribe en un archivo).
   Si falla `@minecraft/server 1.16.0`, bajá la versión en `manifest.json` a la que acepte tu juego.

## Comandos en el juego
- `/scriptevent diario:inicio` · `diario:fin` · `diario:marca mi nota` (marca un momento a mano)
- `/scriptevent diario:volcar` vuelca el respaldo guardado en el mundo al log · `diario:borrar`

## Qué registra
Posición/rotación/estado cada 0,5 s, bloques rotos/puestos, daño, muertes, mobs grandes que aparecen,
cambios de dimensión y explosiones. Líneas `[DIARIO] {json}` en el content log.

## Resumir
```bash
python3 tools/resumir.py ruta/al/ContentLog.txt --json diario.json
```
Da los 5 momentos con más acción (ventanas de 5 s, puntaje por tipo de evento).

## Límites (importante)
- Un add-on **no puede grabar video**. El video sale en el paso 2: reproducir la escena con cámara
  (API de cámara `player.camera` para travellings) y grabarla, o usar un replay mod.
- La IA no corre dentro del add-on; decide fuera, leyendo el diario.
- El mundo/bloques no se guardan en el diario: para reconstruir hay que usar el mismo mundo (copia).

## Paso 2: cámara cinematográfica
```bash
python3 tools/planificar.py ruta/al/ContentLog.txt --top 5   # escribe BP/scripts/plan.js
```
Volvé a cargar el mundo y en el juego: `/scriptevent diario:filmar` (todas las tomas) o `diario:filmar 2`
(solo la 2); `diario:cortar` para parar. Cada toma entra con fundido a negro y es un travelling que sigue
tu ruta grabada (4 bloques detrás, 2,5 arriba). Grabá la pantalla con Xbox Game Bar u OBS.

- Corre sobre el mundo **tal como está ahora**: no re-simula mobs ni peleas. Sirve mejor para recorridos,
  construcciones y paisajes; para pelear de nuevo hace falta un replay mod (paso 3).
- La "decisión de IA" hoy son reglas (`planificar.py`). Es el punto para enchufar Claude: darle el JSON
  del diario y que devuelva el plan (qué momentos, qué tipo de toma, en qué orden).
- Sin probar en el juego: `player.camera.setCamera/fade` son de @minecraft/server ≥1.9; ajustá la versión del manifest si hace falta.
