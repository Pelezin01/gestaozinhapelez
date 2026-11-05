/**
 * Backups: a full copy of the panel data as a JSON file the user can download and restore,
 * plus one automatic copy per day kept in this device's IndexedDB (last 14 days).
 */
import { sincroniza } from "@/lib/cloud-sync";

export const APP_BACKUP = "gestao-gastos-lucros";
export const VERSAO_BACKUP = 1;
export const DIAS_COPIAS = 14;

export type Backup = {
  app: typeof APP_BACKUP; versao: number; criadoEm: string; usuario: string;
  dados: Record<string, string>;
  /** Data that lives in Cloud tables (marketing, pedidos); kept for reference, not restored. */
  extras?: Record<string, unknown> | undefined;
};

/** Keys that belong in a backup: every synced panel key. */
export const chaveDoBackup = (k: string) => sincroniza(k);

export function coletarBackup(storage: Pick<Storage, "length" | "key" | "getItem">, usuario: string, agora: string, extras?: Record<string, unknown>): Backup {
  const dados: Record<string, string> = {};
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i);
    if (k && chaveDoBackup(k)) { const v = storage.getItem(k); if (v !== null) dados[k] = v; }
  }
  return { app: APP_BACKUP, versao: VERSAO_BACKUP, criadoEm: agora, usuario, dados, extras };
}

/** Checks a file before restoring it; returns the backup or a readable error. */
export function validarBackup(txt: string): { ok: true; backup: Backup } | { ok: false; erro: string } {
  let d: unknown;
  try { d = JSON.parse(txt); } catch { return { ok: false, erro: "O arquivo não é um backup válido (não foi possível ler)." }; }
  const b = d as Partial<Backup>;
  if (!b || b.app !== APP_BACKUP || typeof b.dados !== "object" || b.dados === null) return { ok: false, erro: "Este arquivo não é um backup do painel." };
  if ((b.versao ?? 0) > VERSAO_BACKUP) return { ok: false, erro: "Backup feito por uma versão mais nova do painel." };
  for (const [k, v] of Object.entries(b.dados)) {
    if (!chaveDoBackup(k) || typeof v !== "string") return { ok: false, erro: `Backup com dado inválido (${k}).` };
    try { JSON.parse(v); } catch { return { ok: false, erro: `Backup corrompido (${k}).` }; }
  }
  return { ok: true, backup: b as Backup };
}

/** Counts records per list for a summary ("123 vendas, 45 despesas…"). */
export function resumoBackup(b: Backup) {
  const conta = (k: string, campo?: string) => {
    try { const v: unknown = JSON.parse(b.dados[k] ?? "null"); const l = campo ? (v as Record<string, unknown> | null)?.[campo] : v; return Array.isArray(l) ? l.length : 0; } catch { return 0; }
  };
  return {
    vendas: conta("painel-financeiro-v1", "vendas"), despesas: conta("painel-financeiro-v1", "despesas"), produtos: conta("painel-estoque-receber-v1", "estoque"),
    receber: conta("painel-estoque-receber-v1", "receber"), contas: conta("painel-contas-v1", "contas"), pagar: conta("painel-contas-pagar-v1"), emprestimos: conta("painel-emprestimos-v1"),
  };
}

/** Writes the backup's keys back and removes panel keys the backup does not have. */
export function aplicarBackup(storage: Pick<Storage, "length" | "key" | "getItem" | "setItem" | "removeItem">, b: Backup) {
  const atuais: string[] = [];
  for (let i = 0; i < storage.length; i++) { const k = storage.key(i); if (k && chaveDoBackup(k)) atuais.push(k); }
  for (const k of atuais) if (!(k in b.dados)) storage.removeItem(k);
  for (const [k, v] of Object.entries(b.dados)) storage.setItem(k, v);
}

/* ---------- automatic daily copy in IndexedDB ---------- */
const DB = "painel-copias", STORE = "copias";
export type CopiaAuto = { id: string; criadoEm: string; usuario: string; tamanho: number; backup: Backup };

function abrir(): Promise<IDBDatabase | null> {
  return new Promise((ok) => {
    if (typeof indexedDB === "undefined") return ok(null);
    try {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE, { keyPath: "id" }); };
      r.onsuccess = () => ok(r.result);
      r.onerror = () => ok(null);
    } catch { ok(null); }
  });
}
const pedido = <T,>(r: IDBRequest<T>) => new Promise<T>((ok, erro) => { r.onsuccess = () => ok(r.result); r.onerror = () => erro(r.error); });

export async function listarCopias(usuario: string): Promise<CopiaAuto[]> {
  const db = await abrir(); if (!db) return [];
  try { const todas = await pedido(db.transaction(STORE).objectStore(STORE).getAll() as IDBRequest<CopiaAuto[]>); return todas.filter((c) => c.usuario === usuario).sort((a, b) => b.criadoEm.localeCompare(a.criadoEm)); }
  catch { return []; } finally { db.close(); }
}

/** Keeps an extra copy (e.g. right before a restore); it is listed with the daily ones. */
export async function guardarCopia(backup: Backup, rotulo: string): Promise<boolean> {
  const db = await abrir(); if (!db) return false;
  try {
    const json = JSON.stringify(backup);
    await pedido(db.transaction(STORE, "readwrite").objectStore(STORE).put({ id: `${backup.usuario}|${rotulo}`, criadoEm: backup.criadoEm, usuario: backup.usuario, tamanho: json.length, backup } satisfies CopiaAuto));
    return true;
  } catch { return false; } finally { db.close(); }
}

/** Saves today's copy once per day per user and keeps the last DIAS_COPIAS. Returns true when a copy was saved. */
export async function copiaDiaria(backup: Backup, hoje: string): Promise<boolean> {
  if (!Object.keys(backup.dados).length) return false;
  const db = await abrir(); if (!db) return false;
  try {
    const st = () => db.transaction(STORE, "readwrite").objectStore(STORE);
    const id = `${backup.usuario}|${hoje}`;
    const ja = await pedido(st().get(id) as IDBRequest<CopiaAuto | undefined>);
    if (ja) return false;
    const json = JSON.stringify(backup);
    await pedido(st().put({ id, criadoEm: backup.criadoEm, usuario: backup.usuario, tamanho: json.length, backup } satisfies CopiaAuto));
    const todas = (await pedido(st().getAll() as IDBRequest<CopiaAuto[]>)).filter((c) => c.usuario === backup.usuario).sort((a, b) => b.criadoEm.localeCompare(a.criadoEm));
    for (const velha of todas.slice(DIAS_COPIAS)) await pedido(st().delete(velha.id));
    return true;
  } catch { return false; } finally { db.close(); }
}
