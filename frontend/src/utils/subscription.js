export function subscriptionDays(dueOn) {
    if (!dueOn) return null;
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Cuiaba", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
    const parts = Object.fromEntries(today.map(({ type, value }) => [type, value]));
    return (Date.parse(dueOn) - Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day))) / 86400000;
}
