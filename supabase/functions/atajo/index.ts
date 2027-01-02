// Caudal · función "atajo": recibe lo que mandan los atajos del iPhone (notificaciones del banco, Apple Pay, Siri)
// y lo deja en la bandeja "Por revisar". Se identifica con la llave personal, no con sesión.
// Las notificaciones y el dictado se leen con Claude (Haiku): descarta lo que no es un movimiento de dinero
// y separa bien los movimientos dictados. memoria.ts le da lo que ya se sabe de cada comercio y, cuando la costumbre es clara,
// pone la categoría y la cuenta. Cada lectura del banco deja el comercio original en ia_notas (kind rec, id lec-...) para aprender
// de lo que él corrija. Si la IA falla o tarda, el texto se guarda igual y la app lo lee con sus reglas. Si el mismo texto llega dos veces seguidas, se guarda una sola vez.
// IMPORTANTE: al crearla, desactiva "Verify JWT" / "Enforce JWT verification".
import { createClient } from "npm:@supabase/supabase-js@2";
import { type Cuenta, cuentaDe, delComercio, destinoRetiro, elige, enTexto, type Lectura, type Mov, type Recuerdo, recuerdos, tipoReal } from "./memoria.ts";

const adminKey = (): string => {
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (legacy) return legacy;
  try { const o = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}"); return o.default ?? Object.values(o)[0] as string; } catch { return ""; }
};
const out = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const bogotaNow = () => new Date(Date.now() - 5 * 3600_000);
const bogota = () => bogotaNow().toISOString().slice(0, 10);
const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

type Item = { type: string; amount: number; date: string; note: string; comercio?: string; categoryId: string | null; accountId: string | null; toAccountId?: string | null; pending?: boolean };

async function leer(admin: ReturnType<typeof createClient>, uid: string, texto: string, kind: "sms" | "texto"): Promise<{ mov: boolean; items: Item[] } | null> {
  const key = Deno.env.get("ANTHROPIC_API_KEY"); if (!key) return null;
  const desde = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10), dia = bogota();
  const [{ data: cats }, { data: accs }, { data: hist }, { data: lecs }, { data: planes }, { data: recibos }] = await Promise.all([
    admin.from("categories").select("id,name,type,parent_id,hidden").eq("user_id", uid),
    admin.from("accounts").select("id,name,grp,hidden,card,debt").eq("user_id", uid),
    admin.from("transactions").select("id,date,type,amount,note,category_id,account_id,to_account_id,fund,src,grp").eq("user_id", uid).gte("date", desde).order("date", { ascending: false }).limit(1000),
    admin.from("ia_notas").select("date,data").eq("user_id", uid).eq("kind", "rec").like("id", "lec-%").gte("date", desde).order("date", { ascending: false }).limit(500),
    admin.from("plans").select("from_account,start,borrador").eq("user_id", uid).lte("start", dia).order("start", { ascending: false }),
    admin.from("bills").select("name,estimate,due_day,category_id").eq("user_id", uid).eq("active", true),
  ]);
  const movs = (hist ?? []).map((t: Mov) => ({ ...t, amount: Number(t.amount) })) as Mov[], cuentas = (accs ?? []) as Cuenta[];
  const M = recuerdos(movs, (lecs ?? []).map((l: { date: string; data: Lectura }) => ({ ...l.data, date: l.data.date ?? l.date })));
  const delPlan = (planes ?? []).find((p: { borrador: boolean }) => !p.borrador)?.from_account ?? null;
  const siri = movs.filter((t) => t.src === "siri").slice(0, 12).map((t) => t.account_id), deSiri = siri.sort((a, b) => siri.filter((x) => x === b).length - siri.filter((x) => x === a).length)[0] ?? null;
  const byId = new Map((cats ?? []).map((c: { id: string }) => [c.id, c]));
  const ruta = (id: string | null) => { const c = byId.get(id) as { name: string; parent_id: string | null } | undefined, p = c?.parent_id ? byId.get(c.parent_id) as { name: string } | undefined : undefined; return c ? (p ? p.name + " > " : "") + c.name : "sin categoría"; };
  const cta = (id: string | null) => cuentas.find((c) => c.id === id)?.name ?? "";
  const catTxt = (cats ?? []).filter((c: { hidden: boolean }) => !c.hidden).map((c: { id: string; type: string }) => c.id + " | " + c.type + " | " + ruta(c.id)).join("\n");
  const accTxt = cuentas.filter((a) => !a.hidden && !a.debt).map((a) => a.id + " | " + a.name + " | " + (a.card?.pocket ? "tarjeta de crédito" : a.grp)).join("\n");
  // lo que más repite, con cuántas veces, valor y cuenta; y, aparte, todo lo que se sabe del comercio que nombra este mensaje
  const linea = (r: Recuerdo) => (r.leido && r.comercio !== r.nota ? r.comercio + " → nota \"" + r.nota + "\"" : r.nota) + " → " + ruta(r.cat) + " | $" + r.amount + " | " + cta(r.acc);
  const g = new Map<string, { r: Recuerdo; n: number }>();
  for (const r of M) if (r.type !== "transferencia" && r.cat) { const k = r.clave + "|" + r.cat, x = g.get(k); if (x) x.n++; else g.set(k, { r, n: 1 }); }
  const hints = [...g.values()].sort((a, b) => b.n - a.n).slice(0, 70).map((x) => linea(x.r) + " | " + x.n + (x.n === 1 ? " vez" : " veces"));
  const antes = enTexto(M, texto).slice(0, 12).map((r) => r.date + " | " + linea(r));
  const recTxt = (recibos ?? []).map((b: { name: string; estimate: number; due_day: number; category_id: string }) => b.name + " | cerca de $" + Number(b.estimate ?? 0) + " | vence el " + b.due_day + " | " + b.category_id).join("\n");
  const hoy = bogotaNow();
  const prompt = "Eres el lector de movimientos de una app personal de gastos en Colombia (pesos COP). Hoy es " + DIAS[hoy.getUTCDay()] + " " + bogota() + ".\n" +
    (kind === "sms"
      ? "Te llega el texto de una NOTIFICACIÓN del banco (Lulo Bank u otro). Decide si informa un movimiento de dinero real del usuario: una compra o pago con tarjeta, un pago de servicio, una transferencia enviada o recibida, un retiro, un ingreso o un abono. NO son movimientos: promociones, publicidad, códigos de seguridad, inicios de sesión, avisos de corte o de pago próximo, recordatorios, cambios de clave, rendimientos informativos, movimientos entre bolsillos propios del mismo banco, ni rechazos o compras declinadas.\n" +
        "Si es un movimiento: un solo item con el monto del movimiento (nunca el saldo disponible ni el cupo), note = comercio o concepto corto, date = fecha del texto o hoy. Una compra con tarjeta de crédito va con accountId de la tarjeta de crédito si está en la lista.\n"
      : "Te llega lo que el usuario DICTÓ por voz. Conviértelo en movimientos. Ojo: el dictado no trae comas; un solo gasto con varias palabras es UN movimiento. Solo separa cuando claramente nombra varios gastos con su propio valor. Un número que no es un valor de dinero (cantidades, horas, días) no crea un movimiento.\n" +
        "Valores: \"25 mil\" = 25000; un número pequeño sin unidad en un contexto de miles se lee en miles. pending=true si el usuario no está seguro del valor (\"como\", \"más o menos\", \"aprox\").\n") +
    "type: gasto, ingreso o transferencia. transferencia es SOLO entre dos cuentas suyas de la lista (un retiro en cajero va hacia el efectivo). Si le envía, pasa o transfiere plata a una persona o a un negocio (Bre-B, Nequi, llave, cuenta de otro), es un gasto aunque el texto diga transferencia: casi siempre le paga un servicio o una compra. Si otra persona le envía plata, es un ingreso.\n" +
    "En un pago a una persona, la categoría es la de para qué fue, si el texto lo dice (\"le pasé 30 mil a Juan para el agua\" va en agua, con note \"Agua, Juan\"); si no, la que usó antes con esa persona; si no hay ninguna pista, categoryId null para que él la elija.\n" +
    "categoryId: SOLO un id de la lista, el más específico. Guíate primero por lo que hizo antes con ese comercio y un valor parecido: un mismo comercio puede ir a categorías distintas según el valor. Hay subcategorías con el mismo nombre en grupos distintos: mira la ruta completa. Si es el pago de uno de sus recibos, usa la categoría de ese recibo.\n" +
    "accountId: id de la lista solo si el texto lo dice (por ejemplo, compra con tarjeta de crédito); si no, null.\n" +
    "comercio: el comercio o la persona exactamente como aparece en el texto, sin el valor. En un dictado, null.\n" +
    "note: cómo la escribiría él, para entenderla de un vistazo en unos meses. Reglas: si antes le puso su propia nota a ese comercio y era fija, usa esa; si cada vez fue distinta, no la copies. Máximo 40 letras, normal y no todo en mayúsculas, con tildes. Quita SAS, S.A., ESP, PSE, Bre-B, números de local y códigos, y completa los nombres que el banco cortó solo si es evidente. Di qué fue cuando sea seguro, con el comercio después: \"Gasolina, EDS Las Flores\", \"Gas, Vanti\", \"Parqueadero, Centro Norte\". A una persona: \"Pago a Nombre Apellido\". Si no se sabe qué compró, solo el comercio: \"Tiendas Ara\". No inventes productos, motivos ni personas. En un dictado, conserva sus palabras y corrige solo la escritura.\n\n" +
    "Categorías (id | tipo | nombre):\n" + catTxt + "\n\nCuentas (id | nombre | grupo):\n" + accTxt + (recTxt ? "\n\nSus recibos (nombre | valor | vencimiento | categoryId):\n" + recTxt : "") + "\n\nAsí suele anotar (nota → categoría | último valor | cuenta | veces):\n" + hints.join("\n") +
    (antes.length ? "\n\nAntes, con este mismo comercio (fecha | nota → categoría | valor | cuenta):\n" + antes.join("\n") : "") +
    '\n\nResponde SOLO con JSON: {"movimiento":true,"items":[{"type":"gasto","amount":0,"date":"YYYY-MM-DD","categoryId":"","accountId":null,"toAccountId":null,"comercio":"","note":"","pending":false}]}' +
    "\nSi no es un movimiento: {\"movimiento\":false,\"items\":[]}\n\nTexto:\n<<<\n" + texto + "\n>>>";
  const body = { model: Deno.env.get("CLAUDE_MODEL") ?? "claude-haiku-5-5", max_tokens: 4000, messages: [{ role: "user", content: prompt }] };
  const call = (extra: Record<string, unknown>) => fetch("https://api.anthropic.com/v1/messages", { method: "POST", signal: AbortSignal.timeout(25_000), headers: { "Content-Type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" }, body: JSON.stringify({ ...body, ...extra }) });
  let r = await call({ thinking: { type: "adaptive" }, output_config: { effort: "low" } });
  if (r.status === 400) r = await call({});
  const d = await r.json().catch(() => ({}));
  const P: Record<string, [number, number]> = { "claude-haiku-5-5": [0.10, 0.50], "claude-sonnet-5-5": [2, 10] }, pr = P[body.model] ?? [0.10, 0.50];
  if (!r.ok) { if (/credit balance|billing|purchase credits|insufficient/i.test(d?.error?.message ?? "")) await admin.from("ia_usage").insert({ user_id: uid, task: "atajo", model: body.model, error: "sin_creditos" }); return null; }
  await admin.from("ia_usage").insert({ user_id: uid, task: "atajo", model: body.model, inp: d?.usage?.input_tokens ?? 0, outp: d?.usage?.output_tokens ?? 0, usd: ((d?.usage?.input_tokens ?? 0) * pr[0] + (d?.usage?.output_tokens ?? 0) * pr[1]) / 1e6 });
  const txt = (d?.content ?? []).map((p: { type: string; text?: string }) => (p.type === "text" ? p.text ?? "" : "")).join("");
  const m = txt.match(/\{[\s\S]*\}/); if (!m) return null;
  try {
    const j = JSON.parse(m[0]);
    const items = (j.items ?? []).map((x: Item) => ({ ...x, amount: Math.round(Math.abs(Number(x.amount) || 0)) })).filter((x: Item) => x.amount > 0);
    for (const x of items as Item[]) { // la costumbre clara manda sobre lo que suponga la IA
      const tipo = tipoReal(x, texto, kind, cuentas);
      if (tipo !== x.type) { if (tipo === "ingreso") x.accountId = x.toAccountId ?? null; x.type = tipo; x.toAccountId = null; }
      const rs = delComercio(M, x.comercio || x.note || "").filter((r) => r.type === x.type);
      if (x.type === "gasto") { const c = elige(rs, "cat", x.amount, dia); if (c.seguro && byId.has(c.v!)) x.categoryId = c.v; }
      if (x.type !== "transferencia" || !x.accountId) x.accountId = cuentaDe({ type: x.type, ia: x.accountId, texto, kind }, rs, x.amount, dia, cuentas, delPlan, deSiri);
      if (x.type === "transferencia" && /retiro|cajero/i.test(texto)) { x.accountId = delPlan ?? x.accountId; x.toAccountId = destinoRetiro(movs, cuentas) ?? x.toAccountId; }
      x.note = String(x.note ?? "").trim().slice(0, 60) || String(x.comercio ?? "");
    }
    return { mov: !!j.movimiento && items.length > 0, items };
  } catch { return null; }
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return out({ ok: false, mensaje: "Usa POST" }, 405);
  let b: Record<string, unknown> = {};
  try {
    const ct = req.headers.get("content-type") ?? "";
    b = ct.includes("json") ? await req.json() : Object.fromEntries((await req.formData()).entries());
  } catch { return out({ ok: false, mensaje: "No entendí el contenido" }, 400); }

  const token = String(b.token ?? new URL(req.url).searchParams.get("k") ?? "").trim();
  if (token.length < 20) return out({ ok: false, mensaje: "Falta la llave" }, 401);
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, adminKey());
  const { data: tk } = await admin.from("shortcut_tokens").select("user_id").eq("token", token).maybeSingle();
  if (!tk) return out({ ok: false, mensaje: "Llave inválida" }, 401);

  const s = (k: string) => (b[k] == null ? "" : String(b[k]).slice(0, 2000));
  let item: Record<string, unknown>, raw: string;
  if (s("monto")) { item = { kind: "applepay", monto: s("monto"), comercio: s("comercio"), tarjeta: s("tarjeta") }; raw = "Apple Pay · " + s("comercio"); }
  else if (s("n")) { item = { kind: "sms", n: s("n") }; raw = s("n").slice(0, 160); }
  else if (s("t")) { item = { kind: "texto", t: s("t") }; raw = s("t").slice(0, 160); }
  else return out({ ok: false, mensaje: "No llegó ningún dato (usa monto, n o t)" }, 400);
  item.date = bogota();

  // el mismo texto dos veces en 3 minutos: se guarda una sola vez
  const since = new Date(Date.now() - 3 * 60_000).toISOString();
  const { data: dup } = await admin.from("inbox").select("id").eq("user_id", tk.user_id).eq("raw", raw).gte("created_at", since).limit(1);
  if (dup && dup.length) return out({ ok: true, mensaje: "Ya estaba anotado" });

  if (item.kind === "sms" || item.kind === "texto") {
    const texto = String(item.kind === "sms" ? item.n : item.t);
    let r: Awaited<ReturnType<typeof leer>> = null;
    try { r = await leer(admin, tk.user_id, texto, item.kind as "sms" | "texto"); } catch (e) { console.log("lectura sin IA", String(e).slice(0, 200)); }
    if (r && !r.mov && item.kind === "sms") return out({ ok: true, ignorado: true, mensaje: "No es un movimiento: no se anotó" });
    if (r && r.mov) item.items = r.items; // la app usa esta lectura; si falla, la app lee el texto como antes
  }

  const { error } = await admin.from("inbox").insert({ user_id: tk.user_id, raw, item });
  if (error) return out({ ok: false, mensaje: "No se pudo guardar" }, 500);
  // el comercio original, para reconocerlo aunque él cambie la nota. Si esto falla, el movimiento ya quedó guardado
  if (item.kind === "sms" && Array.isArray(item.items)) {
    try {
      const filas = (item.items as Item[]).filter((x) => x.comercio).map((x) => ({ user_id: tk.user_id, id: "lec-" + crypto.randomUUID(), kind: "rec", date: bogota(), data: { date: /^\d{4}-\d{2}-\d{2}$/.test(x.date ?? "") ? x.date : bogota(), comercio: String(x.comercio).slice(0, 80), amount: x.amount, type: x.type, cat: x.categoryId, acc: x.accountId, nota: x.note } }));
      if (filas.length) await admin.from("ia_notas").insert(filas);
    } catch (e) { console.log("sin recordar", String(e).slice(0, 200)); }
  }
  const n = Array.isArray(item.items) ? (item.items as Item[]).length : 1;
  return out({ ok: true, mensaje: "Anotado en Caudal: " + raw + (n > 1 ? " (" + n + " movimientos)" : "") });
});
