import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { accountRequest } from "../services/accountService.js";
import { subscriptionDays } from "../utils/subscription.js";
import { AccountContext } from "../accountContext.js";
import logo from "../assets/logo.jpg";

function PasswordField({ id, name, label, ...props }) {
    const { t } = useTranslation();
    const [visible, setVisible] = useState(false);
    return (
        <div className="auth-field">
            <label htmlFor={id}>{label}</label>
            <div className="auth-password">
                <input {...props} id={id} name={name} type={visible ? "text" : "password"} required />
                <button type="button" onClick={() => setVisible(!visible)} aria-controls={id}
                    aria-label={t(visible ? "account.hidePassword" : "account.showPassword")}>
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                        <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
                        <circle cx="12" cy="12" r="3" />
                        {visible && <path d="m3 3 18 18" />}
                    </svg>
                </button>
            </div>
        </div>
    );
}

export default function AccountGate({ children }) {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const [account, setAccount] = useState(undefined);
    const [status, setStatus] = useState("");
    const [busy, setBusy] = useState(false);
    const [attempt, setAttempt] = useState(0);
    const [loginUsername, setLoginUsername] = useState("");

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
            const profile = await accountRequest("me");
            navigate(profile.isAdmin ? "/admin" : "/", { replace: true });
            setAccount(profile);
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
            setLoginUsername(account.username);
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
            <main className="app auth-page">
                <section className="account-card auth-card">
                    <h1>{t("account.changePassword")}</h1>
                    {status && <p role="alert">{t("account." + status)}</p>}
                    <form key="password-change" onSubmit={changePassword}>
                        <input name="username" type="text" autoComplete="username" value={account.username} readOnly hidden />
                        <PasswordField id="new-password" name="password" label={t("account.newPassword")} autoComplete="new-password" minLength={8} maxLength={256} />
                        <PasswordField id="confirm-password" name="confirmPassword" label={t("account.confirmPassword")} autoComplete="new-password" maxLength={256} />
                        <button className="nav-button account-action account-action--primary" disabled={busy}>{t("account.save")}</button>
                    </form>
                    <button type="button" className="nav-button account-action" onClick={logout}>{t("account.logout")}</button>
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
        <main className="app auth-page">
            <section className="account-card auth-card">
                <header className="auth-header">
                    <img src={logo} alt="" />
                    <h1>{t("account.welcome")}</h1>
                    <p>{t("account.welcomeMessage")}</p>
                </header>
                {status && <p role="alert">{t("account." + status)}</p>}
                {account === undefined ? (status
                    ? <button type="button" onClick={() => { setStatus(""); setAttempt(attempt + 1); }}>{t("times.retry")}</button>
                    : <p role="status">{t("account.loading")}</p>
                ) : (
                    <form key="sign-in" onSubmit={login}>
                        <label htmlFor="login-username">{t("account.username")}
                            <input id="login-username" name="username" type="text" autoComplete="username" autoCapitalize="none"
                                spellCheck={false} defaultValue={loginUsername} maxLength={64} required />
                        </label>
                        <PasswordField id="login-password" name="password" label={t("account.password")} autoComplete="current-password" maxLength={256} />
                        <label className="account-check"><input type="checkbox" name="remember" />{t("account.remember")}</label>
                        <button className="nav-button account-action account-action--primary" disabled={busy}>{t("account.enter")}</button>
                    </form>
                )}
            </section>
        </main>
    );
}
