import { NavLink, Route, Routes } from "react-router-dom";
import { useTranslation } from "react-i18next";
import CalendarPage from "./pages/CalendarPage.jsx";
import ClientsPage from "./pages/ClientsPage.jsx";
import FinancesPage from "./pages/FinancesPage.jsx";
import TimesPage from "./pages/TimesPage.jsx";
import AdminPage from "./pages/AdminPage.jsx";
import SettingsPage from "./pages/SettingsPage.jsx";
import { useAccount } from "./accountContext.js";
import logo from "./assets/logo.jpg";

function App() {
    const { t, i18n } = useTranslation();

    const { accent, avatar, isAdmin } = useAccount();

    return (
        <main className="app" style={{ "--account-accent": accent }}>
            <nav className="main-navigation" aria-label={t("navigation")}>
                <NavLink to="/settings" className="profile-link" aria-label={t("account.settings")}>
                    <img src={avatar || logo} alt="" className="nav-logo" />
                </NavLink>

                <NavLink
                    to="/"
                    end
                    className={({ isActive }) =>
                        `nav-button ${isActive ? "is-active" : ""}`
                    }
                >
                    {t("calendar")}
                </NavLink>

                <NavLink
                    to="/clients"
                    className={({ isActive }) =>
                        `nav-button ${isActive ? "is-active" : ""}`
                    }
                >
                    {t("clients")}
                </NavLink>

                <NavLink
                    to="/finances"
                    end
                    className={({ isActive }) =>
                        `nav-button ${isActive ? "is-active" : ""}`
                    }
                >
                    {t("finances")}
                </NavLink>

                <NavLink
                    to="/times"
                    end
                    className={({ isActive }) =>
                        `nav-button ${isActive ? "is-active" : ""}`
                    }
                >
                    {t("times.navigation")}
                </NavLink>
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

            {isAdmin && <NavLink to="/admin" className="nav-button">{t("account.admin")}</NavLink>}
            <Routes>
                <Route path="/admin" element={<AdminPage />} />
                <Route path="/" element={<CalendarPage />} />
                <Route path="/clients" element={<ClientsPage />} />
                <Route path="/finances" element={<FinancesPage />} />
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="/times" element={<TimesPage />} />
            </Routes>
        </main>
    );
}

export default App;
