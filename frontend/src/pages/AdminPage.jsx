import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { accountRequest } from "../services/accountService.js";
import { useAccount } from "../accountContext.js";

import { subscriptionDays } from "../utils/subscription.js";

export default function AdminPage() {
    const { t, i18n } = useTranslation();
    const account = useAccount();
    const [users, setUsers] = useState(null);
    const [issued, setIssued] = useState(null);
    const [status, setStatus] = useState("");
    const [busy, setBusy] = useState(false);
    const [attempt, setAttempt] = useState(0);
    const displayDate = new Intl.DateTimeFormat(i18n.resolvedLanguage, { dateStyle: "short", timeZone: "UTC" });

    useEffect(() => {
        if (!account.isAdmin) return;
        const controller = new AbortController();
        accountRequest("admin", "GET", undefined, controller.signal).then(setUsers).catch(() => {
            if (!controller.signal.aborted) setStatus("error");
        });
        return () => controller.abort();
    }, [account.isAdmin, attempt]);

    async function run(path, method, data) {
        setBusy(true);
        setStatus("");
        try {
            const result = await accountRequest(path, method, data);
            if (result?.temporaryPassword) setIssued(result);
            setAttempt((value) => value + 1);
            setStatus("saved");
            return true;
        } catch (error) {
            setStatus(error.status === 409 ? "duplicateUser" : "error");
            return false;
        } finally {
            setBusy(false);
        }
    }

    if (!account.isAdmin) return <p role="alert">{t("account.adminDenied")}</p>;

    return (
        <section className="account-settings">
            <h1>{t("account.admin")}</h1>
            <form className="finance-card account-card" onSubmit={async (event) => {
                event.preventDefault();
                const form = event.currentTarget;
                if (await run("admin", "POST", { username: new FormData(form).get("username") })) form.reset();
            }}>
                <label>{t("account.username")}
                    <input name="username" required minLength={3} maxLength={64} pattern="[A-Za-z0-9][A-Za-z0-9_.\-]{2,63}" autoComplete="off" />
                </label>
                <button className="appointment-timers-button" disabled={busy}>{t("account.createUser")}</button>
            </form>
            {issued && (
                <section className="finance-card account-card" aria-live="polite">
                    <h2>{t("account.temporaryPassword")}</h2>
                    <strong>{issued.username}</strong>
                    <label>{t("account.temporaryPassword")}<input value={issued.temporaryPassword} readOnly onFocus={(event) => event.target.select()} /></label>
                    <p>{t("account.temporaryInstructions")}</p>
                    <button className="appointment-timers-button" type="button" onClick={() => setIssued(null)}>{t("account.hidePassword")}</button>
                </section>
            )}
            {status && <p role="status">{t("account." + status)}</p>}
            {!users && !status && <p role="status">{t("account.loading")}</p>}
            {!users && status === "error" && <button type="button" onClick={() => { setStatus(""); setAttempt(attempt + 1); }}>{t("times.retry")}</button>}
            {users?.map((user) => {
                const days = subscriptionDays(user.subscription_due_on);
                const billing = days === null ? "noDueDate" : days < 0 ? "overdue" : days <= 7 ? "dueSoon" : "currentSubscription";
                return (
                    <article className="finance-card account-card" key={user.id}>
                        <h2>{user.username}</h2>
                        <p>{t(user.suspended ? "account.suspended" : user.pending_setup ? "account.pendingSetup" : "account.activeUser")} · {t("account." + billing, { count: days ?? 0 })}</p>
                        {user.subscription_due_on && <small>{t("account.dueOn")} · {displayDate.format(new Date(user.subscription_due_on))}</small>}
                        <form key={String(user.last_paid_on) + user.subscription_due_on} onSubmit={(event) => {
                            event.preventDefault();
                            const values = new FormData(event.currentTarget);
                            return run("admin/" + user.id + "/subscription", "PUT", {
                                lastPaidOn: values.get("lastPaidOn") || null,
                                dueOn: values.get("dueOn") || null,
                            });
                        }}>
                            <label>{t("account.lastPaidOn")}<input name="lastPaidOn" type="date" defaultValue={user.last_paid_on ?? ""} /></label>
                            <label>{t("account.dueOn")}<input name="dueOn" type="date" defaultValue={user.subscription_due_on ?? ""} /></label>
                            <button className="appointment-timers-button" disabled={busy}>{t("account.save")}</button>
                        </form>
                        <button type="button" className="appointment-timers-button" disabled={busy}
                            onClick={() => run("admin/" + user.id + "/status", "PATCH", { suspended: !user.suspended })}>
                            {t(user.suspended ? "account.reactivate" : "account.suspend")}
                        </button>
                        {!user.suspended && <button type="button" className="appointment-timers-button" disabled={busy}
                            onClick={() => {
                                if (window.confirm(t("account.confirmResetPassword"))) run("admin/" + user.id + "/temporary-password", "POST");
                            }}>{t("account.resetPassword")}</button>}
                    </article>
                );
            })}
        </section>
    );
}
