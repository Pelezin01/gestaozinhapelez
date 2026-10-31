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

const pendentes = new Map<string, string | null>();
let timer: ReturnType<typeof setTimeout> | undefined;
let instalado = false;

async function enviar() {
  const itens = [...pendentes]; pendentes.clear();
  for (const [key, value] of itens) {
    if (value === null) await supabase.from("user_storage").delete().eq("key", key);
    else await supabase.from("user_storage").upsert({ key, value, updated_at: new Date().toISOString() }, { onConflict: "user_id,key" });
  }
}
const agendar = (k: string, v: string | null) => { pendentes.set(k, v); clearTimeout(timer); timer = setTimeout(enviar, 600); };

function instalarEspelho() {
  if (instalado) return; instalado = true;
  const set = Storage.prototype.setItem, rem = Storage.prototype.removeItem;
  Storage.prototype.setItem = function (k: string, v: string) { set.call(this, k, v); if (this === localStorage && sincroniza(k)) agendar(k, v); };
  Storage.prototype.removeItem = function (k: string) { rem.call(this, k); if (this === localStorage && sincroniza(k)) agendar(k, null); };
  window.addEventListener("pagehide", () => { if (pendentes.size) void enviar(); });
}

/** Pull the account copy into this browser (uploading local data the account lacks), then mirror every later save. */
export async function sincronizarConta(userId: string) {
  const { data, error } = await supabase.from("user_storage").select("key,value");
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
  localStorage.setItem(META, userId);
  instalarEspelho();
}
