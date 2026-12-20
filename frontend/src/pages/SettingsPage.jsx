import TimeSelect from "../components/TimeSelect.jsx";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useAccount } from "../accountContext.js";
import { accountRequest } from "../services/accountService.js";
import { accentTextColor } from "../utils/accentTextColor.js";
import logo from "../assets/logo.jpg";

const defaultSlot = { start: "08:00", end: "20:00" };
const defaultSchedule = () => [null, defaultSlot, defaultSlot, defaultSlot, defaultSlot, defaultSlot, null];

async function readAvatar(file) {
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 8 * 1024 * 1024) {
        throw new Error("Invalid image");
    }
    const bitmap = await createImageBitmap(file);
    try {
        const canvas = document.createElement("canvas");
        canvas.width = 256;
        canvas.height = 256;
        const context = canvas.getContext("2d");
        context.fillStyle = "#ffffff";
        context.fillRect(0, 0, 256, 256);
        const scale = 256 / Math.max(bitmap.width, bitmap.height);
        const width = bitmap.width * scale;
        const height = bitmap.height * scale;
        context.drawImage(bitmap, (256 - width) / 2, (256 - height) / 2, width, height);
        return canvas.toDataURL("image/jpeg", 0.85);
    } finally {
        bitmap.close();
    }
}

export default function SettingsPage() {
    const { t, i18n } = useTranslation();
    const account = useAccount();
    const [color, setColor] = useState(account.accent);
    const [accentText, setAccentText] = useState(account.accentText ?? "auto");
    const [avatar, setAvatar] = useState(account.avatar);
    const [limited, setLimited] = useState(account.workHours !== null);
    const [schedule, setSchedule] = useState(account.workHours ?? defaultSchedule);
    const [phase, setPhase] = useState("");
    const [status, setStatus] = useState("");
    const [busy, setBusy] = useState(false);
    const weekdays = new Intl.DateTimeFormat(i18n.resolvedLanguage, { weekday: "long", timeZone: "UTC" });

    const setDay = (index, value) => setSchedule((current) => current.map((day, key) => key === index ? value : day));

    async function save(event) {
        event.preventDefault();
        setStatus("");
        if (!account.isAdmin && limited && schedule.some((day) => day && day.start >= day.end)) {
            setStatus("invalidHours");
            return;
        }
        setBusy(true);
        try {
            const workHours = account.isAdmin ? account.workHours : limited ? schedule : null;
            account.setAccount(await accountRequest("settings", "PUT", { accent: color, accentText, avatar, workHours }));
            setStatus("saved");
        } catch {
            setStatus("error");
        } finally {
            setBusy(false);
        }
    }

    async function addPhase(event) {
        event.preventDefault();
        if (!phase.trim()) return;
        setBusy(true);
        try {
            account.setAccount(await accountRequest("phases", "POST", { name: phase }));
            setPhase("");
            setStatus("saved");
        } catch {
            setStatus("error");
        } finally {
            setBusy(false);
        }
    }

    return (
        <section className="account-settings">
            <h1>{t("account.settings")}</h1>
            <form className="finance-card account-card" onSubmit={save}>
                <label className="account-avatar">
                    <img src={avatar || logo} alt="" />
                    {t("account.photo")}
                    <input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={async (event) => {
                        const file = event.target.files[0];
                        if (!file) return;
                        setBusy(true);
                        try { setAvatar(await readAvatar(file)); setStatus(""); }
                        catch { setStatus("invalidImage"); }
                        finally { setBusy(false); }
                    }} />
                </label>
                {avatar && <button type="button" onClick={() => setAvatar(null)}>{t("account.removePhoto")}</button>}
                <label>{t("account.color")}<input type="color" value={color} onChange={(event) => setColor(event.target.value)} /></label>
                <label>
                    {t("account.accentText")}
                    <select className="account-accent-select" value={accentText} onChange={(event) => setAccentText(event.target.value)}>
                        <option value="auto">{t("account.accentTextAuto")}</option>
                        <option value="light">{t("account.accentTextLight")}</option>
                        <option value="dark">{t("account.accentTextDark")}</option>
                    </select>
                </label>
                <span className="nav-button account-action account-action--primary" style={{
                    "--account-accent": color,
                    "--account-accent-ink": accentTextColor(color, accentText),
                }}>{t("account.accentPreview")}</span>
                {!account.isAdmin && <fieldset>
                    <legend>{t("account.workHours")}</legend>
                    <label className="account-check"><input type="checkbox" checked={limited} onChange={(event) => setLimited(event.target.checked)} />{t("account.limitHours")}</label>
                    {limited && schedule.map((day, index) => {
                        const label = weekdays.format(new Date(Date.UTC(2026, 0, 4 + index)));
                        return (
                            <div className="account-work-day" key={index}>
                                <label className="account-check"><input type="checkbox" checked={day !== null} onChange={(event) => setDay(index, event.target.checked ? defaultSlot : null)} />{label}</label>
                                {day && <div className="account-work-times">
                                    <TimeSelect label={t("from")} value={day.start} onChange={(start) => setDay(index, { ...day, start })} />
                                    <TimeSelect label={t("to")} value={day.end} onChange={(end) => setDay(index, { ...day, end })} />
                                </div>}
                            </div>
                        );
                    })}
                </fieldset>}
                <button className="appointment-timers-button appointment-timers-button--primary" disabled={busy}>{t("account.save")}</button>
            </form>
            {!account.isAdmin && <form className="finance-card account-card" onSubmit={addPhase}>
                <h2>{t("account.phases")}</h2>
                {account.phases.length > 0 && <ul>{account.phases.map(({ id, name }) => <li key={id}>{name ?? t("timers.phases." + id)}</li>)}</ul>}
                <label>{t("account.phaseName")}<input required maxLength={80} value={phase} onChange={(event) => setPhase(event.target.value)} /></label>
                <button className="appointment-timers-button" disabled={busy}>{t("account.addPhase")}</button>
            </form>}
            {status && <p role="status">{t("account." + status)}</p>}
            <button className="appointment-timers-button" type="button" onClick={account.logout}>{t("account.logout")}</button>
        </section>
    );
}
