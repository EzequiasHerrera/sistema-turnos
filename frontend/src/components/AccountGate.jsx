import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { accountRequest } from "../services/accountService.js";
import { subscriptionDays } from "../utils/subscription.js";
import { AccountContext } from "../accountContext.js";

export default function AccountGate({ children }) {
    const { t } = useTranslation();
    const [account, setAccount] = useState(undefined);
    const [status, setStatus] = useState("");
    const [busy, setBusy] = useState(false);
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        const controller = new AbortController();
        accountRequest("me", "GET", undefined, controller.signal).then(setAccount).catch((error) => {
            if (controller.signal.aborted) return;
            if (error.status === 401) setAccount(null);
            else setStatus("error");
        });
        return () => controller.abort();
    }, [attempt]);

    useEffect(() => {
        const clearSession = () => setAccount(null);
        window.addEventListener("booking-session-expired", clearSession);
        return () => window.removeEventListener("booking-session-expired", clearSession);
    }, []);

    async function login(event) {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        setBusy(true);
        setStatus("");
        try {
            await accountRequest("login", "POST", {
                username: form.get("username"),
                password: form.get("password"),
                remember: form.has("remember"),
            });
            setAccount(await accountRequest("me"));
        } catch (error) {
            setStatus(error.status === 401 ? "invalidLogin" : error.status === 429 ? "rateLimit" : "error");
        } finally {
            setBusy(false);
        }
    }

    async function logout() {
        try {
            await accountRequest("logout", "POST");
        } catch (error) {
            if (error.status !== 401) {
                setStatus("error");
                return;
            }
        }
        setStatus("");
        setAccount(null);
    }

    async function changePassword(event) {
        event.preventDefault();
        const values = new FormData(event.currentTarget);
        const password = values.get("password");
        if (password !== values.get("confirmPassword")) {
            setStatus("passwordMismatch");
            return;
        }
        setBusy(true);
        setStatus("");
        try {
            await accountRequest("password", "POST", { password });
            setAccount(null);
            setStatus("passwordChanged");
        } catch (error) {
            if (error.status === 401) setAccount(null);
            setStatus(error.status === 400 ? "invalidNewPassword" : "error");
        } finally {
            setBusy(false);
        }
    }

    if (account?.mustChangePassword) {
        return (
            <main className="app">
                <section className="finance-card account-card">
                    <h1>{t("account.changePassword")}</h1>
                    {status && <p role="alert">{t("account." + status)}</p>}
                    <form onSubmit={changePassword}>
                        <label>{t("account.newPassword")}<input name="password" type="password" autoComplete="new-password" minLength={15} maxLength={256} required /></label>
                        <label>{t("account.confirmPassword")}<input name="confirmPassword" type="password" autoComplete="new-password" required /></label>
                        <button className="appointment-timers-button" disabled={busy}>{t("account.save")}</button>
                    </form>
                    <button type="button" className="appointment-timers-button" onClick={logout}>{t("account.logout")}</button>
                </section>
            </main>
        );
    }

    if (account) {
        const days = subscriptionDays(account.subscription?.dueOn);
        return (
            <AccountContext.Provider value={{ ...account, setAccount, logout }}>
                {status && <p role="alert">{t("account." + status)}</p>}
                {days !== null && days <= 7 && (
                    <p className="subscription-notice" role="status">
                        {t(days < 0 ? "account.overdueNotice" : "account.dueNotice", { count: days })}
                    </p>
                )}
                {children}
            </AccountContext.Provider>
        );
    }

    return (
        <main className="app">
            <section className="finance-card account-card">
                <h1>{t("account.login")}</h1>
                {status && <p role="alert">{t("account." + status)}</p>}
                {account === undefined ? (status
                    ? <button type="button" onClick={() => { setStatus(""); setAttempt(attempt + 1); }}>{t("times.retry")}</button>
                    : <p role="status">{t("account.loading")}</p>
                ) : (
                    <form onSubmit={login}>
                        <label>{t("account.username")}<input name="username" autoComplete="username" maxLength={64} required /></label>
                        <label>{t("account.password")}<input name="password" type="password" autoComplete="current-password" maxLength={256} required /></label>
                        <label className="account-check"><input type="checkbox" name="remember" />{t("account.remember")}</label>
                        <button className="appointment-timers-button appointment-timers-button--primary" disabled={busy}>{t("account.login")}</button>
                    </form>
                )}
            </section>
        </main>
    );
}
