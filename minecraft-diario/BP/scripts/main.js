// Diario Cinematográfico - paso 1: solo REGISTRA eventos.
// Cada línea sale por el content log con el prefijo "[DIARIO]" y JSON.
// Además se guarda una copia (acotada) en el mundo como respaldo.
import { world, system } from "@minecraft/server";
import { PLAN } from "./plan.js";

const PREFIJO = "[DIARIO]";
const INTERVALO_POS = 10;      // ticks entre muestras de posición (0.5 s)
const MAX_RESPALDO = 20000;    // bytes máx. de respaldo en dynamic property (límite ~32 KB)
const REC = { activo: true, t0: Date.now() };

let respaldo = world.getDynamicProperty("diario:respaldo") ?? "";

function r(n) { return Math.round(n * 100) / 100; }
function pos(v) { return { x: r(v.x), y: r(v.y), z: r(v.z) }; }

function log(tipo, datos) {
  if (!REC.activo) return;
  const linea = JSON.stringify({ t: Date.now() - REC.t0, tick: system.currentTick, tipo, ...datos });
  console.warn(`${PREFIJO} ${linea}`);
  respaldo += linea + "\n";
  if (respaldo.length > MAX_RESPALDO) respaldo = respaldo.slice(respaldo.length - MAX_RESPALDO);
}

// Posición, rotación y estado del jugador (base para reconstruir la cámara)
system.runInterval(() => {
  for (const p of world.getAllPlayers()) {
    const rot = p.getRotation();
    log("pos", {
      jugador: p.name,
      ...pos(p.location),
      yaw: r(rot.y), pitch: r(rot.x),
      dim: p.dimension.id,
      corre: p.isSprinting, vuela: p.isGliding, nada: p.isSwimming, agacha: p.isSneaking,
      vida: r(p.getComponent("health")?.currentValue ?? 0),
    });
  }
}, INTERVALO_POS);

world.afterEvents.playerBreakBlock.subscribe((e) => {
  log("rompe_bloque", { jugador: e.player.name, bloque: e.brokenBlockPermutation.type.id, ...pos(e.block.location) });
});

world.afterEvents.playerPlaceBlock.subscribe((e) => {
  log("pone_bloque", { jugador: e.player.name, bloque: e.block.typeId, ...pos(e.block.location) });
});

world.afterEvents.entityHurt.subscribe((e) => {
  log("danio", {
    entidad: e.hurtEntity.typeId, nombre: e.hurtEntity.nameTag || undefined,
    danio: r(e.damage), causa: e.damageSource.cause,
    atacante: e.damageSource.damagingEntity?.typeId,
    ...pos(e.hurtEntity.location),
  });
});

world.afterEvents.entityDie.subscribe((e) => {
  log("muere", {
    entidad: e.deadEntity.typeId, causa: e.damageSource.cause,
    atacante: e.damageSource.damagingEntity?.typeId,
    ...pos(e.deadEntity.location),
  });
});

world.afterEvents.entitySpawn.subscribe((e) => {
  // Solo mobs "interesantes" para no inundar el log
  const id = e.entity.typeId;
  if (/ender_dragon|wither|warden|creeper|ravager|elder_guardian/.test(id)) {
    log("aparece", { entidad: id, ...pos(e.entity.location) });
  }
});

world.afterEvents.playerDimensionChange.subscribe((e) => {
  log("cambia_dimension", { jugador: e.player.name, de: e.fromDimension.id, a: e.toDimension.id });
});

world.afterEvents.explosion.subscribe((e) => {
  log("explosion", { ...pos(e.source?.location ?? { x: 0, y: 0, z: 0 }), bloques: e.getImpactedBlocks().length });
});

// Comandos: /scriptevent diario:inicio | diario:fin | diario:marca | diario:volcar | diario:borrar
system.afterEvents.scriptEventReceive.subscribe((e) => {
  if (!e.id.startsWith("diario:")) return;
  const aviso = (m) => world.sendMessage(`§e[Diario]§r ${m}`);
  switch (e.id) {
    case "diario:inicio": REC.activo = true; REC.t0 = Date.now(); log("inicio", {}); aviso("grabando"); break;
    case "diario:fin": log("fin", {}); REC.activo = false; aviso("pausado"); break;
    case "diario:marca": log("marca", { nota: e.message }); aviso("marca guardada"); break;
    case "diario:volcar": console.warn(`${PREFIJO}-RESPALDO\n${respaldo}`); aviso("respaldo volcado al log"); break;
    case "diario:filmar": filmar(e.sourceEntity, e.message); break;
    case "diario:cortar": cortar(e.sourceEntity); break;
    case "diario:borrar": respaldo = ""; aviso("respaldo borrado"); break;
  }
  world.setDynamicProperty("diario:respaldo", respaldo);
});

system.runInterval(() => world.setDynamicProperty("diario:respaldo", respaldo), 200);

log("inicio", {});

// ---- Paso 2: cámara cinematográfica -------------------------------------
// /scriptevent diario:filmar [n]  -> reproduce la toma n (o todas) sobre el mundo actual.
// La cámara recorre la ruta registrada; el mundo/mobs son los de AHORA (no se re-simulan).
// Grabá la pantalla con Xbox Game Bar / OBS mientras corre.
let filmando = false;
const esperar = (s) => new Promise((ok) => system.runTimeout(ok, Math.max(1, Math.round(s * 20))));

function cortar(p) { filmando = false; p?.camera?.clear(); }

async function filmar(p, arg) {
  if (!p || p.typeId !== "minecraft:player") return world.sendMessage("§c[Diario] ejecutalo vos con /scriptevent");
  if (filmando) return;
  const n = parseInt(arg);
  const tomas = Number.isInteger(n) ? PLAN.shots.slice(n - 1, n) : PLAN.shots;
  if (!tomas.length) return world.sendMessage("§e[Diario]§r no hay plan: corré tools/planificar.py y recargá el mundo");
  filmando = true;
  REC.activo = false; // no grabar mientras filmamos
  try {
    for (const t of tomas) {
      if (!filmando) break;
      const [k0, ...resto] = t.keyframes;
      p.camera.fade({ fadeColor: { red: 0, green: 0, blue: 0 }, fadeTime: { fadeInTime: 0.5, holdTime: 0.2, fadeOutTime: 0.5 } });
      await esperar(0.5);
      p.camera.setCamera("minecraft:free", { location: { x: k0.x, y: k0.y, z: k0.z }, facingLocation: { x: k0.mx, y: k0.my, z: k0.mz } });
      await esperar(0.7);
      for (const k of resto) {
        if (!filmando) break;
        p.camera.setCamera("minecraft:free", {
          location: { x: k.x, y: k.y, z: k.z }, facingLocation: { x: k.mx, y: k.my, z: k.mz },
          easeOptions: { easeTime: k.dt, easeType: "Linear" },
        });
        await esperar(k.dt);
      }
    }
  } finally { filmando = false; p.camera.clear(); REC.activo = true; }
}
