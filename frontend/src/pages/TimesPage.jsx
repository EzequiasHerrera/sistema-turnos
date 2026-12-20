import { useAccount } from "../accountContext.js";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { getAppointmentTimerHistory } from "../services/appointmentService.js";
import { formatDuration } from "../utils/appointmentTimers.js";
import { parseAppointmentTime } from "../utils/dateUtils.js";

const TimesPage = () => {
    const { phases: definitions } = useAccount();
    const hasPhases = definitions.length > 0;
    const { t, i18n } = useTranslation();
    const locale = i18n.resolvedLanguage === "pt-BR" ? "pt-BR" : "es-AR";
    const [measurements, setMeasurements] = useState(null);
    const [loadError, setLoadError] = useState(false);
    const [loadAttempt, setLoadAttempt] = useState(0);
    const [selectedPhase, setSelectedPhase] = useState(null);

    useEffect(() => {
        if (!hasPhases) return;
        const controller = new AbortController();

        getAppointmentTimerHistory(controller.signal)
            .then(setMeasurements)
            .catch(() => {
                if (!controller.signal.aborted) setLoadError(true);
            });

        return () => controller.abort();
    }, [hasPhases, loadAttempt]);

    const phases = definitions.map(({ id: key, name }) => {
        const history = measurements?.filter((row) => row.phase === key) ?? [];
        const sum = history.reduce((total, row) => total + row.elapsed_ms, 0);

        return { key, name: name ?? t("timers.phases." + key), history, average: history.length ? sum / history.length : null };
    });
    const activePhase = phases.find(({ key }) => key === selectedPhase)
        ?? phases.find(({ history }) => history.length) ?? phases[0];
    const recent = (activePhase?.history ?? []).slice(-8);
    const chartMaximum = Math.max(1, ...recent.map(({ elapsed_ms }) => elapsed_ms));
    const shortDate = new Intl.DateTimeFormat(locale, { day: "2-digit", month: "2-digit" });
    const fullDate = new Intl.DateTimeFormat(locale, { dateStyle: "short" });

    const historyWithChanges = (activePhase?.history ?? []).map((row, index, history) => {
        const previous = history[index - 1];
        const changeSeconds = previous
            ? Math.floor(row.elapsed_ms / 1000) - Math.floor(previous.elapsed_ms / 1000)
            : null;

        return { ...row, changeSeconds };
    }).reverse();

    return (
        <section className="times-page">
            <header className="times-page__header">
                <h1>{t("times.title")}</h1>
                <p>{t("times.description")}</p>
            </header>

            {!hasPhases && (
                <div className="times-page__panel">
                    <p>{t("account.noPhases")}</p>
                    <Link className="nav-button account-action" to="/settings">{t("account.settings")}</Link>
                </div>
            )}
            {hasPhases && loadError && (
                <div className="times-page__panel">
                    <p role="alert">{t("times.error")}</p>
                    <button
                        type="button"
                        className="appointment-timers-button"
                        onClick={() => {
                            setLoadError(false);
                            setLoadAttempt((attempt) => attempt + 1);
                        }}
                    >
                        {t("times.retry")}
                    </button>
                </div>
            )}
            {hasPhases && !measurements && !loadError && <p role="status">{t("times.loading")}</p>}

            {measurements && activePhase && (
                <>
                    <section aria-labelledby="phase-averages">
                        <h2 id="phase-averages">{t("times.averages")}</h2>
                        <div className="times-page__phases">
                            {phases.map(({ key, name, average, history }) => (
                                <button
                                    type="button"
                                    className="times-page__phase"
                                    key={key}
                                    aria-pressed={key === activePhase.key}
                                    aria-controls="phase-history"
                                    onClick={() => setSelectedPhase(key)}
                                >
                                    <span>{name}</span>
                                    <strong>{average === null ? "—" : formatDuration(average)}</strong>
                                    <small>{t("times.appointmentCount", { count: history.length })}</small>
                                </button>
                            ))}
                        </div>
                    </section>

                    <section className="times-page__panel" id="phase-history" aria-labelledby="history-title">
                        <h2 id="history-title">{t("times.history", { phase: activePhase.name })}</h2>
                        {recent.length > 1 && (
                            <figure className="times-page__chart" aria-hidden="true">
                                <figcaption>{t("times.recent", { count: recent.length })}</figcaption>
                                <div className="times-page__bars">
                                    {recent.map(({ appointment_id, elapsed_ms }) => (
                                        <div key={appointment_id} style={{ "--elapsed": `${100 * elapsed_ms / chartMaximum}%` }} />
                                    ))}
                                </div>
                                <div className="times-page__axis">
                                    <span>{shortDate.format(parseAppointmentTime(recent[0].start_time))}</span>
                                    <span>{shortDate.format(parseAppointmentTime(recent.at(-1).start_time))}</span>
                                </div>
                            </figure>
                        )}

                        {historyWithChanges.length ? (
                            <table className="times-page__history">
                                <thead>
                                    <tr>
                                        <th scope="col">{t("times.appointment")}</th>
                                        <th scope="col">{t("times.duration")}</th>
                                        <th scope="col">{t("times.change")}</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {historyWithChanges.map(({ appointment_id, start_time, elapsed_ms, changeSeconds }) => (
                                        <tr key={appointment_id}>
                                            <td>
                                                <time dateTime={start_time.replace(" ", "T")}>
                                                    {fullDate.format(parseAppointmentTime(start_time))}
                                                    <small>{start_time.slice(11, 16)}</small>
                                                </time>
                                            </td>
                                            <td>{formatDuration(elapsed_ms)}</td>
                                            <td>
                                                {changeSeconds === null && "—"}
                                                {changeSeconds === 0 && t("times.noChange")}
                                                {changeSeconds !== null && changeSeconds !== 0 && (
                                                    <span className={changeSeconds < 0 ? "time-change--faster" : "time-change--slower"}>
                                                        {changeSeconds < 0 ? "−" : "+"}{formatDuration(Math.abs(changeSeconds) * 1000)}
                                                    </span>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        ) : (
                            <p>{t("times.emptyPhase")}</p>
                        )}
                    </section>
                </>
            )}
        </section>
    );
};

export default TimesPage;
