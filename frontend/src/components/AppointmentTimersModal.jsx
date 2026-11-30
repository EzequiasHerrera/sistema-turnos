import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import Modal from "./Modal.jsx";
import { getAppointmentTimers, updateAppointmentTimer } from "../services/appointmentService.js";

const phases = ["removal", "cuticle_prep", "application_finishing", "polish_art"];
const idleTimer = { status: "idle", elapsed_ms: 0, started_at: null, version: 0 };
const primaryActions = { idle: "start", running: "pause", paused: "resume" };

const formatDuration = (elapsedMs) => {
    const seconds = Math.floor(elapsedMs / 1000);

    return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
        .map((part) => String(part).padStart(2, "0"))
        .join(":");
};

const AppointmentTimersModal = ({ appointment, onClose }) => {
    const { t, i18n } = useTranslation();
    const locale = i18n.resolvedLanguage === "pt-BR" ? "pt-BR" : "es-AR";
    const [snapshot, setSnapshot] = useState(null);
    const [now, setNow] = useState(0);
    const [error, setError] = useState(null);
    const [loadAttempt, setLoadAttempt] = useState(0);
    const [saving, setSaving] = useState(false);
    const [resetPhase, setResetPhase] = useState(null);

    const applySnapshot = useCallback((data) => {
        const receivedAt = Date.now();
        setNow(receivedAt);
        setSnapshot({ ...data, clockOffset: Date.parse(data.server_now) - receivedAt });
    }, []);

    useEffect(() => {
        const controller = new AbortController();

        getAppointmentTimers(appointment.id, controller.signal)
            .then(applySnapshot)
            .catch(() => {
                if (!controller.signal.aborted) setError("loadError");
            });

        return () => controller.abort();
    }, [appointment.id, loadAttempt, applySnapshot]);

    const hasRunningTimer = Object.values(snapshot?.timers ?? {}).some((timer) => timer.started_at);

    useEffect(() => {
        if (!hasRunningTimer) return;

        const tick = () => setNow(Date.now());
        const interval = window.setInterval(tick, 250);
        document.addEventListener("visibilitychange", tick);

        return () => {
            window.clearInterval(interval);
            document.removeEventListener("visibilitychange", tick);
        };
    }, [hasRunningTimer]);

    const handleAction = async (phase, action, version) => {
        setError(null);
        setResetPhase(null);
        setSaving(true);

        try {
            const result = await updateAppointmentTimer(appointment.id, phase, action, version);
            applySnapshot(result.snapshot);
            if (result.conflict) setError("conflict");
        } catch {
            setError("saveError");
        } finally {
            setSaving(false);
        }
    };

    const needsReload = error === "loadError" || error === "saveError";
    const controlsDisabled = saving || needsReload;
    const date = new Date(appointment.start_time).toLocaleDateString(locale);

    return (
        <Modal title={t("timers.title")} onClose={onClose} disabled={saving}>
            <p className="appointment-timers-context">
                <strong>{appointment.name}</strong>
                <span>{date} · {appointment.start_time.slice(11, 16)}</span>
            </p>

            {error && <p className="appointment-timers-message" role="alert">{t(`timers.${error}`)}</p>}
            {needsReload && (
                <button
                    type="button"
                    className="appointment-timers-button appointment-timers-button--primary"
                    onClick={() => {
                        setError(null);
                        setSnapshot(null);
                        setLoadAttempt((attempt) => attempt + 1);
                    }}
                >
                    {t("timers.retry")}
                </button>
            )}

            {!snapshot && !error && <p role="status">{t("timers.loading")}</p>}

            {snapshot && (
                <ul className="appointment-timers" aria-busy={saving}>
                    {phases.map((phase) => {
                        const timer = snapshot.timers[phase] ?? idleTimer;
                        const action = primaryActions[timer.status];
                        const canFinish = timer.status === "running" || timer.status === "paused";
                        const phaseName = t(`timers.phases.${phase}`);
                        const runningMs = timer.started_at
                            ? Math.max(0, now + snapshot.clockOffset - Date.parse(timer.started_at))
                            : 0;

                        return (
                            <li key={phase} className={`appointment-timer appointment-timer--${timer.status}`}>
                                <div className="appointment-timer__header">
                                    <div>
                                        <h3>{phaseName}</h3>
                                        <span className="appointment-timer__status">
                                            {t(`timers.status.${timer.status}`)}
                                        </span>
                                    </div>
                                    <span className="appointment-timer__time" role="timer" aria-label={phaseName}>
                                        {formatDuration(timer.elapsed_ms + runningMs)}
                                    </span>
                                </div>

                                <div className="appointment-timer__actions" role="group" aria-label={phaseName}>
                                    {action && (
                                        <button
                                            type="button"
                                            className="appointment-timers-button appointment-timers-button--primary"
                                            disabled={controlsDisabled}
                                            onClick={() => handleAction(phase, action, timer.version)}
                                        >
                                            {t(`timers.actions.${action}`)}
                                        </button>
                                    )}
                                    {canFinish && (
                                        <button
                                            type="button"
                                            className="appointment-timers-button"
                                            disabled={controlsDisabled}
                                            onClick={() => handleAction(phase, "finish", timer.version)}
                                        >
                                            {t("timers.actions.finish")}
                                        </button>
                                    )}
                                    {timer.status !== "idle" && (
                                        <button
                                            type="button"
                                            className="appointment-timers-button"
                                            disabled={controlsDisabled}
                                            aria-expanded={resetPhase === phase}
                                            onClick={() => setResetPhase(resetPhase === phase ? null : phase)}
                                        >
                                            {t("timers.actions.reset")}
                                        </button>
                                    )}
                                </div>

                                {resetPhase === phase && (
                                    <div className="appointment-timer__confirmation">
                                        <p>{t("timers.resetWarning")}</p>
                                        <div className="appointment-timer__actions">
                                            <button
                                                type="button"
                                                className="appointment-timers-button"
                                                onClick={() => setResetPhase(null)}
                                            >
                                                {t("cancel")}
                                            </button>
                                            <button
                                                type="button"
                                                className="appointment-timers-button appointment-timers-button--danger"
                                                onClick={() => {
                                                    if (window.confirm(t("timers.confirmReset", { phase: phaseName }))) {
                                                        handleAction(phase, "reset", timer.version);
                                                    }
                                                }}
                                            >
                                                {t("timers.confirmResetAction")}
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </li>
                        );
                    })}
                </ul>
            )}
        </Modal>
    );
};

export default AppointmentTimersModal;
