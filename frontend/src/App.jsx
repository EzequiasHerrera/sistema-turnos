import { Navigate, NavLink, Route, Routes } from "react-router-dom";
import { useTranslation } from "react-i18next";
import CalendarPage from "./pages/CalendarPage.jsx";
import ClientsPage from "./pages/ClientsPage.jsx";
import FinancesPage from "./pages/FinancesPage.jsx";
import TimesPage from "./pages/TimesPage.jsx";
import AdminPage from "./pages/AdminPage.jsx";
import SettingsPage from "./pages/SettingsPage.jsx";
import { useAccount } from "./accountContext.js";
import { accentTextColor } from "./utils/accentTextColor.js";
import logo from "./assets/logo.jpg";

function App() {
    const { t, i18n } = useTranslation();

    const { accent, accentText, avatar, isAdmin } = useAccount();
    const links = isAdmin
        ? [["/admin", "account.admin"]]
        : [["/", "calendar"], ["/clients", "clients"], ["/finances", "finances"], ["/times", "times.navigation"]];

    return (
        <main className="app" style={{ "--account-accent": accent, "--account-accent-ink": accentTextColor(accent, accentText) }}>
            <nav className="main-navigation" aria-label={t("navigation")}>
                <NavLink to="/settings" className="profile-link" aria-label={t("account.settings")}>
                    <img src={avatar || logo} alt="" className="nav-logo" />
                </NavLink>

                {links.map(([path, label]) => (
                    <NavLink key={path} to={path} end className={({ isActive }) =>
                        `nav-button ${isActive ? "is-active" : ""}`
                    }>
                        {t(label)}
                    </NavLink>
                ))}
            </nav>

            <div className="language-selector">
                <button
                    className={i18n.resolvedLanguage === "es" ? "active" : ""}
                    onClick={() => i18n.changeLanguage("es")}
                >
                    ES
                </button>

                <button
                    className={i18n.resolvedLanguage === "pt-BR" ? "active" : ""}
                    onClick={() => i18n.changeLanguage("pt-BR")}
                >
                    PT
                </button>
            </div>

            <Routes>
                <Route path="/settings" element={<SettingsPage />} />
                {isAdmin ? (
                    <>
                        <Route path="/admin" element={<AdminPage />} />
                        <Route path="*" element={<Navigate to="/admin" replace />} />
                    </>
                ) : (
                    <>
                        <Route path="/" element={<CalendarPage />} />
                        <Route path="/clients" element={<ClientsPage />} />
                        <Route path="/finances" element={<FinancesPage />} />
                        <Route path="/times" element={<TimesPage />} />
                        <Route path="*" element={<Navigate to="/" replace />} />
                    </>
                )}
            </Routes>
        </main>
    );
}

export default App;
