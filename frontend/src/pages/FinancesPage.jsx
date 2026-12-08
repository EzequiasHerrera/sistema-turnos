import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { getAppointments } from "../services/appointmentService.js";
import { formatoReales } from "../utils/currencyUtils.js";
import { isSameDate, parseAppointmentTime } from "../utils/dateUtils.js";

const balanceDue = ({ status, expected_amount, received_amount }) =>
    status === "cancelled" ? 0 : Math.max(0, Math.round(100 * (Number(expected_amount ?? 0) - Number(received_amount ?? 0))) / 100);

const sameMonth = (date, month) => date.getMonth() === month.getMonth() && date.getFullYear() === month.getFullYear();

const FinancesPage = () => {
    const { t, i18n } = useTranslation();
    const locale = i18n.resolvedLanguage === "pt-BR" ? "pt-BR" : "es-AR";

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(false);
    const [appointments, setAppointments] = useState([]);
    const [period, setPeriod] = useState("month");

    const [monthOffset, setMonthOffset] = useState(0);
    const [paymentView, setPaymentView] = useState(0);
    const today = new Date();
    const selectedMonth = new Date(today.getFullYear(), today.getMonth() + monthOffset, 1);
    const previousMonth = new Date(today.getFullYear(), today.getMonth() + monthOffset - 1, 1);
    const monthLabel = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" });
    const previousRevenue = appointments.reduce((sum, row) =>
        sum + (sameMonth(parseAppointmentTime(row.start_time), previousMonth) ? Number(row.received_amount ?? 0) : 0), 0);


    const filteredAppointments = appointments.filter((appointment) => {
        const appointmentDate = parseAppointmentTime(appointment.start_time);

        if (period === "day") {
            return isSameDate(appointmentDate, today);
        }

        if (period === "month") {
            return sameMonth(appointmentDate, selectedMonth);
        }

        if (period === "week") {
            const monday = new Date(today);
            monday.setDate(today.getDate() - (today.getDay() + 6) % 7);
            monday.setHours(0, 0, 0, 0);

            const nextMonday = new Date(monday);
            nextMonday.setDate(monday.getDate() + 7);

            return appointmentDate >= monday && appointmentDate < nextMonday;
        }

        return true;
    });

    const fetchAppointments = async () => {
        try {
            setError(false);
            setLoading(true);

            const appointments = await getAppointments();
            setAppointments(appointments);
        } catch (error) {
            setError(true);
            console.error("Error al obtener los turnos", error);
        } finally {
            setLoading(false);
        }
    };

    const totalExpected = filteredAppointments
        .filter(appointment => appointment.status !== "cancelled")
        .reduce((acc, appointment) => {
            return acc + Number(appointment.expected_amount ?? 0);
        }, 0);

    const totalReceived = filteredAppointments.reduce((acc, appointment) => {
        return acc + Number(appointment.received_amount ?? 0);
    }, 0);

    const totalReceivedOnPix = filteredAppointments
        .filter(appointment => appointment.payment_method === "pix")
        .reduce((acc, appointment) => {
            return acc + Number(appointment.received_amount ?? 0);
        }, 0);

    const totalReceivedOnCash = filteredAppointments
        .filter(appointment => appointment.payment_method === "cash")
        .reduce((acc, appointment) => {
            return acc + Number(appointment.received_amount ?? 0);
        }, 0);

    const totalPending = filteredAppointments.reduce((total, appointment) => total + balanceDue(appointment), 0);

    const totalAppointments = filteredAppointments.length;

    const completedAppointments = filteredAppointments
        .filter(appointment => appointment.status === "completed").length;

    const cancelledAppointments = filteredAppointments
        .filter(appointment => appointment.status === "cancelled").length;

    const scheduledAppointments = filteredAppointments
        .filter(appointment => appointment.status === "scheduled").length;

    const pixPercentage = totalReceived > 0
        ? (totalReceivedOnPix / totalReceived) * 100
        : 0;

    const cashPercentage = totalReceived > 0
        ? (totalReceivedOnCash / totalReceived) * 100
        : 0;

    const sortedAppointments = [...filteredAppointments]
        .sort((a, b) => parseAppointmentTime(b.start_time) - parseAppointmentTime(a.start_time));
    const groups = [
        { title: "paidPayments", empty: "noPayments", rows: sortedAppointments.filter(row => Number(row.received_amount) > 0 && balanceDue(row) === 0), pending: false },
        { title: "pendingPayment", empty: "noPendingPayments", rows: sortedAppointments.filter(row => balanceDue(row) > 0), pending: true },
    ];

    const { empty, rows, pending } = groups[paymentView];

    const formatPercentage = (value) => {
        return new Intl.NumberFormat(locale, {
            style: "percent",
            minimumFractionDigits: 1,
            maximumFractionDigits: 1
        }).format(value / 100);
    };

    useEffect(() => {
        fetchAppointments();
    }, []);

    return (
        <section className="finances-page">
            <header className="finances-page__header">
                <h1>{t("finances")}</h1>

                <div className="finances-period">
                    <button
                        className={period === "day" ? "active" : ""}
                        onClick={() => setPeriod("day")}
                    >
                        {t("today")}
                    </button>

                    <button
                        className={period === "week" ? "active" : ""}
                        onClick={() => setPeriod("week")}
                    >
                        {t("week")}
                    </button>

                    <button
                        className={period === "month" ? "active" : ""}
                        onClick={() => setPeriod("month")}
                    >
                        {t("month")}
                    </button>
                </div>
                {period === "month" && (
                    <div className="finances-period finances-month">
                        <button type="button" aria-label={t("previousMonth")} onClick={() => setMonthOffset(offset => offset - 1)}>‹</button>
                        <strong aria-live="polite">{monthLabel.format(selectedMonth)}</strong>
                        <button type="button" aria-label={t("nextMonth")} disabled={monthOffset === 0}
                            onClick={() => setMonthOffset(offset => Math.min(0, offset + 1))}>›</button>
                    </div>
                )}
            </header>

            {loading ? (
                <p>{t("loadingFinances")}</p>
            ) : error ? (
                <p>{t("financesError")}</p>
            ) : (
                <>
                    <div className="finances-summary">
                        <article className="finance-card received">
                            <span>{t("totalReceived")}</span>
                            <strong>{formatoReales.format(totalReceived)}</strong>
                            {period === "month" && (
                                <small>{t("previousMonth")}, {monthLabel.format(previousMonth)} · {formatoReales.format(previousRevenue)}</small>
                            )}
                        </article>

                        <article className="finance-card">
                            <span>{t("totalExpected")}</span>
                            <strong>{formatoReales.format(totalExpected)}</strong>
                        </article>

                        <article className="finance-card pending">
                            <span>{t("pendingPayment")}</span>
                            <strong>{formatoReales.format(totalPending)}</strong>
                        </article>
                    </div>

                    <article className="finance-card">
                        <h2>{t("paymentMethods")}</h2>

                        <div className="payment-bar">
                            <div
                                className="payment-bar__pix"
                                style={{ width: `${pixPercentage}%` }}
                            />
                            <div
                                className="payment-bar__cash"
                                style={{ width: `${cashPercentage}%` }}
                            />
                        </div>

                        <div className="payment-details">
                            <div>
                                <span className="pix-label">PIX</span>
                                <strong>{formatoReales.format(totalReceivedOnPix)}</strong>
                                <small>{formatPercentage(pixPercentage)}</small>
                            </div>

                            <div>
                                <span className="cash-label">{t("cash")}</span>
                                <strong>{formatoReales.format(totalReceivedOnCash)}</strong>
                                <small>{formatPercentage(cashPercentage)}</small>
                            </div>
                        </div>
                    </article>

                    <article className="finance-card">
                        <h2>{t("appointmentStatistics")}</h2>

                        <div className="finances-stats">
                            <div>
                                <strong>{totalAppointments}</strong>
                                <span>{t("total")}</span>
                            </div>

                            <div>
                                <strong>{completedAppointments}</strong>
                                <span>{t("completed")}</span>
                            </div>

                            <div>
                                <strong>{scheduledAppointments}</strong>
                                <span>{t("pending")}</span>
                            </div>

                            <div>
                                <strong>{cancelledAppointments}</strong>
                                <span>{t("cancelled")}</span>
                            </div>
                        </div>
                    </article>

                    <article className="finance-card">
                        <h2>{t("paymentDetails")}</h2>

                        <div className="finances-period" role="group" aria-label={t("paymentDetails")}>
                            {groups.map(({ title }, index) => (
                                <button type="button" key={title} aria-pressed={paymentView === index}
                                    className={paymentView === index ? "active" : ""}
                                    onClick={() => setPaymentView(index)}>{t(title)}</button>
                            ))}
                        </div>
                        <section className="finances-history" aria-label={t(groups[paymentView].title)}>
                                {rows.length === 0 && <p className="finances-empty">{t(empty)}</p>}
                                {rows.map(row => (
                                    <div className="finance-transaction" key={row.id}>
                                        <div>
                                            <strong>{row.name}</strong>
                                            <small>{parseAppointmentTime(row.start_time).toLocaleDateString(locale)}</small>
                                        </div>
                                        <div>
                                            <strong>{formatoReales.format(pending ? balanceDue(row) : row.received_amount)}</strong>
                                            {pending && Number(row.received_amount) > 0 && (
                                                <small>{t("paymentAlreadyReceived", { amount: formatoReales.format(row.received_amount) })}</small>
                                            )}
                                            {!pending && row.payment_method && (
                                                <small>{row.payment_method === "pix" ? "PIX" : t("cash")}</small>
                                            )}
                                        </div>
                                    </div>
                                ))}
                        </section>
                    </article>
                    {period === "month" && (
                        <article className="finance-card">
                            <h2>{t("monthAppointments")}</h2>
                            {sortedAppointments.length === 0 && <p className="finances-empty">{t("noAppointments")}</p>}
                            <div className="finances-history">
                                {sortedAppointments.map((row) => (
                                    <div className="finance-transaction" key={row.id}>
                                        <div>
                                            <strong>{row.name}</strong>
                                            <small>{parseAppointmentTime(row.start_time).toLocaleDateString(locale)} · {row.start_time.slice(11, 16)}</small>
                                        </div>
                                        <div>
                                            <strong>{t("status." + row.status)}</strong>
                                            <small>{t("received")} · {formatoReales.format(row.received_amount ?? 0)}</small>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </article>
                    )}
                </>
            )}
        </section>
    );
};

export default FinancesPage;