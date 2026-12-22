// Giờ Việt Nam cho hóa đơn và danh sách hóa đơn hôm nay.
const TZ = "Asia/Ho_Chi_Minh";

const DATE_KEY = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });
const TIME = new Intl.DateTimeFormat("vi-VN", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false });
const DATE_TIME = new Intl.DateTimeFormat("vi-VN", {
  timeZone: TZ,
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

/** Đọc thời điểm (mili giây) từ Timestamp, số hoặc chuỗi ISO; không đọc được thì null. */
export function toMillis(v: unknown): number | null {
  if (v && typeof v === "object" && "toMillis" in v && typeof v.toMillis === "function") {
    return (v as { toMillis(): number }).toMillis();
  }
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string") {
    const t = Date.parse(v);
    return Number.isNaN(t) ? null : t;
  }
  return null;
}

const DAY_MONTH = new Intl.DateTimeFormat("vi-VN", { timeZone: TZ, day: "2-digit", month: "2-digit" });

/** "22/12". */
export function formatDayMonth(ms: number): string {
  return DAY_MONTH.format(new Date(ms)).replace("-", "/");
}

/** "08:15". */
export function formatTime(ms: number): string {
  return TIME.format(new Date(ms));
}

/** "08:15 22/12/2026". */
export function formatDateTime(ms: number): string {
  return DATE_TIME.format(new Date(ms)).replace(",", "");
}

/** 0 giờ hôm nay theo giờ Việt Nam (mili giây). */
export function startOfTodayMs(): number {
  return Date.parse(`${DATE_KEY.format(new Date())}T00:00:00+07:00`);
}
