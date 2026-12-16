// Times are shown in Melbourne time, where the team works.
const fmt = new Intl.DateTimeFormat("en-AU", {
  timeZone: "Australia/Melbourne",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

export const formatWhen = (iso: string | null | undefined) => (iso ? fmt.format(new Date(iso)) : "—");

const dayFmt = new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Melbourne", day: "numeric", month: "short" });
/** "23 Dec" in Melbourne time. */
export const formatDay = (d: Date | string) => dayFmt.format(new Date(d));
