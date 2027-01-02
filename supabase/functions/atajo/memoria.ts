// Caudal · memoria del lector: lo que ya se sabe de cada comercio, sin IA (2 ene 2027, pedido de Yeferson: corregir menos la
// categoría, la cuenta y la nota). Solo cálculos, sin red: index.ts trae los datos y esto decide.
// Aprende de dos lados:
//   1. los movimientos guardados: su nota, categoría, cuenta y valor;
//   2. las lecturas anteriores: el comercio tal como lo escribió el banco, unido al movimiento en que quedó. Así, aunque cambie
//      "COMERCIO X" por "Almuerzo", la próxima vez se reconoce.

export type Mov = { id: string; date: string; type: string; amount: number; note: string | null; category_id: string | null; account_id: string | null; to_account_id: string | null; fund: string | null; src: string | null; grp: string | null };
export type Lectura = { date: string; comercio: string; amount: number; type: string };
export type Recuerdo = { clave: string; comercio: string; nota: string; type: string; cat: string | null; acc: string | null; amount: number; date: string; leido: boolean };
export type Cuenta = { id: string; name: string; grp: string | null; hidden: boolean; card: { pocket?: string } | null; debt: string | null };

export const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
/** el comercio sin lo que cambia de un mensaje a otro: formas de pago, números y tipo de empresa */
export const clave = (s: string) => norm(s.replace(/\(.*?\)/g, " ")).replace(/\b(bre b a|bre b|transferencia a|transferencia|pago a|pago de|pago|pse|s ?a ?s|s ?a|esp|ltda|\d+)\b/g, " ").replace(/\s+/g, " ").trim();
const dias = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 864e5;
/** lo que registra la app sola no enseña */
const SOLO_APP = new Set(["gmf", "cuadre", "asumida", "intereses", "tarjeta", "omitido", "diapago", "plan", "sobrante", "extra", "deuda", "ajena"]);

/** une cada lectura con el movimiento en que quedó: mismo valor (o el total, si lo dividió) y fecha cercana; cada movimiento, una vez */
export function recuerdos(movs: Mov[], lecturas: Lectura[]): Recuerdo[] {
  const utiles = movs.filter((m) => m.type !== "ajuste" && !SOLO_APP.has(m.src ?? "") && m.amount > 0);
  const total = new Map<string, number>(); for (const m of movs) if (m.grp) total.set(m.grp, (total.get(m.grp) ?? 0) + m.amount);
  const usado = new Map<string, Lectura>();
  for (const l of lecturas) {
    const c = utiles.filter((m) => !usado.has(m.id) && m.src === "banco" && dias(m.date, l.date) <= 2 && (m.amount === l.amount || (!!m.grp && total.get(m.grp) === l.amount)));
    c.sort((a, b) => dias(a.date, l.date) - dias(b.date, l.date) || b.amount - a.amount); if (c[0]) usado.set(c[0].id, l);
  }
  const out: Recuerdo[] = [];
  for (const m of utiles) { const l = usado.get(m.id), comercio = l?.comercio || m.note || "", k = clave(comercio); if (k.length < 3) continue;
    out.push({ clave: k, comercio, nota: (m.note ?? "").trim(), type: m.type, cat: m.category_id, acc: m.account_id, amount: m.amount, date: m.date, leido: !!l }); }
  return out;
}

/** los recuerdos del comercio que nombra un texto. El banco corta los nombres largos: basta con que uno empiece como el otro */
export function delComercio(rs: Recuerdo[], comercio: string): Recuerdo[] {
  const k = clave(comercio); if (k.length < 3) return [];
  return rs.filter((r) => r.clave === k || (Math.min(k.length, r.clave.length) >= 8 && (k.startsWith(r.clave) || r.clave.startsWith(k))));
}
export function enTexto(rs: Recuerdo[], texto: string): Recuerdo[] { const n = " " + norm(texto) + " "; return rs.filter((r) => r.clave.length >= 4 && n.includes(" " + r.clave + " ")); }

/** lo más probable de un campo: pesa más lo reciente y lo de un valor parecido. seguro: 2 veces o más y casi siempre igual */
export function elige(rs: Recuerdo[], campo: "cat" | "acc" | "nota", amount: number, hoy: string): { v: string | null; seguro: boolean } {
  const p = new Map<string, { s: number; n: number }>(); let t = 0;
  for (const r of rs) { const v = r[campo]; if (!v) continue;
    const s = Math.pow(0.5, dias(hoy, r.date) / 90) / (1 + 3 * Math.abs(Math.log(Math.max(1, amount) / r.amount))), x = p.get(v) ?? { s: 0, n: 0 }; x.s += s; x.n++; p.set(v, x); t += s; }
  const [v, x] = [...p].sort((a, b) => b[1].s - a[1].s)[0] ?? []; if (!v || !x) return { v: null, seguro: false };
  return { v, seguro: x.n >= 2 && x.s / t >= 0.7 };
}

/** a qué cuenta de efectivo suele ir un retiro */
export function destinoRetiro(movs: Mov[], cuentas: Cuenta[]): string | null {
  const ef = new Set(cuentas.filter((c) => !c.hidden && /efectivo/i.test(c.grp ?? "")).map((c) => c.id));
  const m = movs.filter((x) => x.type === "transferencia" && ef.has(x.to_account_id ?? "") && /retiro|cajero/i.test(x.note ?? "")).sort((a, b) => b.date.localeCompare(a.date))[0];
  return m?.to_account_id ?? [...ef][0] ?? null;
}

const corto = (n: string) => norm(n.match(/^\(([^)]+)\)/)?.[1] ?? n);
/** la cuenta de un movimiento. Manda lo que diga el texto; luego la costumbre y, si no hay, de donde sale la plata del mes */
export function cuentaDe(x: { type: string; ia: string | null; texto: string; kind: string }, rs: Recuerdo[], amount: number, hoy: string, cuentas: Cuenta[], delPlan: string | null, deSiri: string | null): string | null {
  const vis = cuentas.filter((c) => !c.hidden && !c.debt), ia = vis.find((c) => c.id === x.ia), n = " " + norm(x.texto) + " ";
  const esTc = (id: string | null) => !!cuentas.find((c) => c.id === id)?.card?.pocket;
  if (ia && (esTc(ia.id) || n.includes(" " + corto(ia.name) + " "))) return ia.id;
  if (x.kind === "texto" && /\b(efectivo|tarjeta|credito|lulo|nequi)\b/.test(n) && ia) return ia.id;
  const h = elige(rs.filter((r) => r.acc && vis.some((c) => c.id === r.acc) && !(x.kind === "sms" && esTc(r.acc))), "acc", amount, hoy);
  if (h.v && h.seguro) return h.v;
  if (x.type === "ingreso") return ia?.id ?? h.v ?? delPlan;
  return (x.kind === "texto" ? deSiri : delPlan) ?? ia?.id ?? null;
}

/** transferencia es solo entre cuentas suyas. Lo que le pasa a otra persona es un gasto y lo que recibe de otra, un ingreso
    (2 ene 2027, pedido de Yeferson: le pasa plata a alguien para pagar un servicio y salía como transferencia) */
export function tipoReal(x: { type: string; accountId: string | null; toAccountId?: string | null }, texto: string, kind: string, cuentas: Cuenta[]): string {
  if (x.type !== "transferencia") return x.type;
  const n = " " + norm(texto) + " "; if (/ (retiro|retiraste|cajero) /.test(n)) return x.type;
  const a = cuentas.find((c) => c.id === x.toAccountId && !c.hidden && !c.debt);
  if (a && a.id !== x.accountId && (kind === "texto" || n.includes(" " + corto(a.name) + " ") || (!!a.card?.pocket && / tarjeta /.test(n)))) return x.type;
  return / (recibiste|recibida|recibido|recibi|te (envio|transfirio|paso|pago|consigno)|me (envio|transfirio|paso|pago|consigno)) /.test(n) ? "ingreso" : "gasto";
}
