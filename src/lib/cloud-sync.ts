import { supabase } from "@/integrations/supabase/client";

/** Browser keys mirrored to the user's account. Theme stays per device; marketing already lives in its own tables. */
export const sincroniza = (k: string) =>
  k.startsWith("painel-") && k !== "painel-tema-v1" && k !== "painel-marketing-v1" && !k.includes("-backup");

const META = "sync-dispositivo-v1";

/**
 * Decide which copy wins for one key. The account copy wins, except on a device that never synced
 * whose local copy holds more data (protects real entries from an empty copy saved on another device).
 */
export function escolher(local: string | null, nuvem: string | undefined, jaSincronizado: boolean): "baixar" | "subir" | "nada" {
  if (nuvem === undefined) return local === null ? "nada" : "subir";
  if (local === null || local === nuvem) return local === nuvem ? "nada" : "baixar";
  if (!jaSincronizado && local.length > nuvem.length) return "subir";
  return "baixar";
}

type J = unknown;
const temId = (a: J): a is { id: string }[] => Array.isArray(a) && a.every((x) => x && typeof x === "object" && "id" in (x as object));
const igual = (a: J, b: J) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Three-way merge of one saved value: base = copy this device last saw from the account,
 * nuvem = account copy now, local = this device's copy. Lists of records merge by id so entries
 * made on another device are kept, and deletions on either side stay deleted.
 */
export function mesclar(base: J, nuvem: J, local: J): J {
  if (temId(nuvem) && temId(local)) {
    const b = new Map((temId(base) ? base : []).map((x) => [x.id, x]));
    const n = new Map(nuvem.map((x) => [x.id, x]));
    const l = new Map(local.map((x) => [x.id, x]));
    const out = local.filter((x) => n.has(x.id) || !b.has(x.id) || !igual(b.get(x.id), x));
    for (const x of nuvem) if (!l.has(x.id) && !b.has(x.id)) out.push(x);
    return out;
  }
  const obj = (v: J): v is Record<string, J> => !!v && typeof v === "object" && !Array.isArray(v);
  if (obj(nuvem) && obj(local)) {
    const bb = obj(base) ? base : {};
    const out: Record<string, J> = {};
    for (const k of new Set([...Object.keys(nuvem), ...Object.keys(local)])) out[k] = k in local ? (k in nuvem ? mesclar(bb[k], nuvem[k], local[k]) : local[k]) : nuvem[k];
    return out;
  }
  return igual(local, base) ? nuvem : local;
}

const pendentes = new Map<string, string | null>();
const conhecido = new Map<string, { value: string; at: string }>();
let timer: ReturnType<typeof setTimeout> | undefined;
let instalado = false;
let setOriginal: (k: string, v: string) => void = (k, v) => localStorage.setItem(k, v);
const parse = (s: string | undefined) => { try { return s === undefined ? undefined : JSON.parse(s); } catch { return s; } };

async function enviar() {
  const itens = [...pendentes]; pendentes.clear();
  let mudouDeFora = false;
  for (const [key, value] of itens) {
    if (value === null) { await supabase.from("user_storage").delete().eq("key", key); conhecido.delete(key); continue; }
    let final = value;
    const { data: atual } = await supabase.from("user_storage").select("value,updated_at").eq("key", key).maybeSingle();
    const visto = conhecido.get(key);
    if (atual && atual.value !== visto?.value && atual.value !== value) {
      final = JSON.stringify(mesclar(parse(visto?.value), parse(atual.value), parse(value)));
      if (final !== value) { setOriginal(key, final); mudouDeFora = true; }
    }
    const at = new Date().toISOString();
    await supabase.from("user_storage").upsert({ key, value: final, updated_at: at }, { onConflict: "user_id,key" });
    conhecido.set(key, { value: final, at });
  }
  if (mudouDeFora) location.reload();
}
const agendar = (k: string, v: string | null) => { pendentes.set(k, v); clearTimeout(timer); timer = setTimeout(enviar, 600); };

/** Sends pending saves right away and waits for the account to have them (used before reloading the page). */
export async function enviarAgora() {
  clearTimeout(timer);
  if (pendentes.size) await enviar();
}

/** When the user comes back to this tab, pick up changes saved on other devices. */
async function puxarSeMudou() {
  if (pendentes.size || document.visibilityState !== "visible") return;
  const { data } = await supabase.from("user_storage").select("key,value,updated_at");
  if (!data || pendentes.size) return;
  let mudou = false;
  for (const r of data) if (r.value !== conhecido.get(r.key)?.value && r.value !== localStorage.getItem(r.key)) { setOriginal(r.key, r.value); conhecido.set(r.key, { value: r.value, at: r.updated_at }); mudou = true; }
  if (mudou) location.reload();
}

function instalarEspelho() {
  if (instalado) return; instalado = true;
  const set = Storage.prototype.setItem, rem = Storage.prototype.removeItem;
  setOriginal = (k, v) => set.call(localStorage, k, v);
  Storage.prototype.setItem = function (k: string, v: string) { const antes = this === localStorage ? this.getItem(k) : null; set.call(this, k, v); if (this === localStorage && sincroniza(k) && antes !== v) agendar(k, v); };
  Storage.prototype.removeItem = function (k: string) { rem.call(this, k); if (this === localStorage && sincroniza(k)) agendar(k, null); };
  window.addEventListener("pagehide", () => { if (pendentes.size) void enviar(); });
  document.addEventListener("visibilitychange", () => void puxarSeMudou());
  window.addEventListener("focus", () => void puxarSeMudou());
}

/** Pull the account copy into this browser (uploading local data the account lacks), then mirror every later save. */
export async function sincronizarConta(userId: string) {
  const { data, error } = await supabase.from("user_storage").select("key,value,updated_at");
  if (error) throw error;
  const nuvem = new Map(data.map((r) => [r.key, r.value]));
  const meta = localStorage.getItem(META) === userId;
  const chaves = new Set([...nuvem.keys(), ...Object.keys(localStorage).filter(sincroniza)]);
  const subir: { key: string; value: string }[] = [];
  for (const k of chaves) {
    const local = localStorage.getItem(k), acao = escolher(local, nuvem.get(k), meta);
    if (acao === "baixar") { if (local !== null) localStorage.setItem(k + "-backup-antes-sync", local); localStorage.setItem(k, nuvem.get(k)!); }
    if (acao === "subir") subir.push({ key: k, value: local! });
  }
  if (subir.length) { const r = await supabase.from("user_storage").upsert(subir, { onConflict: "user_id,key" }); if (r.error) throw r.error; }
  for (const k of chaves) { const v = localStorage.getItem(k); if (v !== null) conhecido.set(k, { value: v, at: "" }); }
  localStorage.setItem(META, userId);
  instalarEspelho();
}
