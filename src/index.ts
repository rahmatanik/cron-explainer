export interface FieldSpec { name: string; min: number; max: number; names?: string[] }

export const FIELDS: FieldSpec[] = [
  { name: "minute", min: 0, max: 59 },
  { name: "hour", min: 0, max: 23 },
  { name: "day of month", min: 1, max: 31 },
  { name: "month", min: 1, max: 12, names: ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"] },
  { name: "day of week", min: 0, max: 6, names: ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"] },
];

const MACROS: Record<string, string> = {
  "@yearly": "0 0 1 1 *", "@annually": "0 0 1 1 *", "@monthly": "0 0 1 * *",
  "@weekly": "0 0 * * 0", "@daily": "0 0 * * *", "@midnight": "0 0 * * *", "@hourly": "0 * * * *",
};

export interface CronField { values: number[]; wildcard: boolean; raw: string }
export interface Cron { minute: CronField; hour: CronField; dom: CronField; month: CronField; dow: CronField; source: string }

function toNumber(token: string, spec: FieldSpec): number {
  const upper = token.toUpperCase();
  const idx = spec.names?.indexOf(upper) ?? -1;
  if (idx >= 0) return idx + (spec.name === "month" ? 1 : 0);
  if (!/^\d+$/.test(token)) throw new SyntaxError(`Invalid ${spec.name} value "${token}"`);
  let n = Number(token);
  if (spec.name === "day of week" && n === 7) n = 0; // 7 is also Sunday
  if (n < spec.min || n > spec.max) throw new RangeError(`${spec.name} ${n} out of range ${spec.min}-${spec.max}`);
  return n;
}

function parseField(raw: string, spec: FieldSpec): CronField {
  const set = new Set<number>();
  for (const part of raw.split(",")) {
    const [range, stepStr] = part.split("/");
    const step = stepStr === undefined ? 1 : Number(stepStr);
    if (!Number.isInteger(step) || step < 1) throw new SyntaxError(`Invalid step in "${part}"`);
    let lo: number, hi: number;
    if (range === "*") { lo = spec.min; hi = spec.max; }
    else if (range.includes("-")) {
      const [a, b] = range.split("-");
      lo = toNumber(a, spec); hi = toNumber(b, spec);
      if (spec.name === "day of week" && b === "7") hi = 6, set.add(0);
      if (lo > hi) throw new RangeError(`Invalid range "${range}"`);
    } else {
      lo = toNumber(range, spec);
      hi = stepStr === undefined ? lo : spec.max;
    }
    for (let v = lo; v <= hi; v += step) set.add(v);
  }
  return { values: [...set].sort((a, b) => a - b), wildcard: raw === "*", raw };
}

export function parse(expression: string): Cron {
  const source = expression.trim();
  const expanded = MACROS[source.toLowerCase()] ?? source;
  const parts = expanded.split(/\s+/);
  if (parts.length !== 5) throw new SyntaxError(`Expected 5 fields, got ${parts.length}`);
  const [minute, hour, dom, month, dow] = parts.map((p, i) => parseField(p, FIELDS[i]));
  return { minute, hour, dom, month, dow, source };
}

interface DateParts { get(d: Date): [number, number, number, number, number]; make(y: number, mo: number, d: number, h: number, mi: number): Date }

function dateApi(utc: boolean): DateParts {
  return utc
    ? { get: (d) => [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes()],
        make: (y, mo, d, h, mi) => new Date(Date.UTC(y, mo - 1, d, h, mi)) }
    : { get: (d) => [d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes()],
        make: (y, mo, d, h, mi) => new Date(y, mo - 1, d, h, mi) };
}

function dayMatches(c: Cron, date: Date, utc: boolean): boolean {
  const dom = utc ? date.getUTCDate() : date.getDate();
  const dow = utc ? date.getUTCDay() : date.getDay();
  const domOk = c.dom.values.includes(dom);
  const dowOk = c.dow.values.includes(dow);
  // Vixie cron: if both fields are restricted, either may match.
  if (!c.dom.wildcard && !c.dow.wildcard) return domOk || dowOk;
  return domOk && dowOk;
}

/** Next `count` run times strictly after `from`. */
export function nextRuns(expr: string | Cron, count = 5, from: Date = new Date(), opts: { utc?: boolean } = {}): Date[] {
  const c = typeof expr === "string" ? parse(expr) : expr;
  const api = dateApi(!!opts.utc);
  const out: Date[] = [];
  let [y, mo, d, h, mi] = api.get(from);
  let t = api.make(y, mo, d, h, mi + 1);
  const limit = from.getTime() + 5 * 366 * 24 * 3600 * 1000;
  while (out.length < count && t.getTime() < limit) {
    [y, mo, d, h, mi] = api.get(t);
    if (!c.month.values.includes(mo)) { t = api.make(y, mo + 1, 1, 0, 0); continue; }
    if (!dayMatches(c, t, !!opts.utc)) { t = api.make(y, mo, d + 1, 0, 0); continue; }
    if (!c.hour.values.includes(h)) { t = api.make(y, mo, d, h + 1, 0); continue; }
    if (!c.minute.values.includes(mi)) { t = api.make(y, mo, d, h, mi + 1); continue; }
    out.push(t);
    t = api.make(y, mo, d, h, mi + 1);
  }
  return out;
}

const pad = (n: number) => String(n).padStart(2, "0");
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function list(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return items.slice(0, -1).join(", ") + " and " + items[items.length - 1];
}

function contiguous(v: number[]): boolean {
  return v.length > 2 && v.every((x, i) => i === 0 || x === v[i - 1] + 1);
}

function stepOf(f: CronField): number | null {
  const m = /^\*\/(\d+)$/.exec(f.raw);
  return m ? Number(m[1]) : null;
}

/** Plain-English description, e.g. "At 09:30, Monday through Friday". */
export function describe(expr: string | Cron): string {
  const c = typeof expr === "string" ? parse(expr) : expr;
  let time: string;
  const mStep = stepOf(c.minute);
  const hStep = stepOf(c.hour);
  if (c.minute.wildcard && c.hour.wildcard) time = "Every minute";
  else if (mStep && c.hour.wildcard) time = `Every ${mStep} minutes`;
  else if (c.hour.wildcard && c.minute.values.length === 1) time = `At minute ${c.minute.values[0]} past every hour`;
  else if (hStep && c.minute.values.length === 1) time = `At minute ${c.minute.values[0]} past every ${hStep} hours`;
  else if (c.minute.values.length * c.hour.values.length <= 6 && !c.minute.wildcard) {
    const times: string[] = [];
    for (const h of c.hour.values) for (const m of c.minute.values) times.push(`${pad(h)}:${pad(m)}`);
    time = `At ${list(times)}`;
  } else {
    time = `At minute ${c.minute.wildcard ? "every" : c.minute.raw} of hour ${c.hour.wildcard ? "every" : c.hour.raw}`;
  }

  const parts = [time];
  if (!c.dow.wildcard) {
    const v = c.dow.values;
    parts.push(contiguous(v) ? `${DAY_NAMES[v[0]]} through ${DAY_NAMES[v[v.length - 1]]}` : `only on ${list(v.map((d) => DAY_NAMES[d]))}`);
  }
  if (!c.dom.wildcard) {
    const s = stepOf(c.dom);
    parts.push(s ? `every ${s} days` : `on day ${list(c.dom.values.map(String))} of the month`);
  }
  if (!c.month.wildcard) parts.push(`in ${list(c.month.values.map((m) => MONTH_NAMES[m - 1]))}`);
  return parts.join(", ");
}
