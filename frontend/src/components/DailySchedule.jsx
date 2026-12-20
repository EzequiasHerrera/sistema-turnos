import { useAccount } from "../accountContext.js";
import { useTranslation } from "react-i18next";
import { dateAtHour, parseAppointmentTime } from "../utils/dateUtils.js";

const hourLabel = (hour) => `${String(hour).padStart(2, "0")}:00`;

const DailySchedule = ({ date, appointments, renderAppointment }) => {
    const { t } = useTranslation();
    const { workHours } = useAccount();
    const slot = workHours?.[date.getDay()];
    const openingHour = slot ? Math.min(8, Number(slot.start.slice(0, 2))) : 8;
    const closingHour = slot ? Math.max(20, Math.ceil(Number(slot.end.slice(0, 2)) + Number(slot.end.slice(3)) / 60)) : 20;
    const hours = Array.from({ length: closingHour - openingHour }, (_, index) => openingHour + index);
    const opening = dateAtHour(date, openingHour);
    const closing = dateAtHour(date, closingHour);
    const nextDay = dateAtHour(date, 24);
    const entries = appointments.map((appointment) => ({
        appointment,
        start: parseAppointmentTime(appointment.start_time),
        end: parseAppointmentTime(appointment.end_time),
    }));
    const beforeOpening = entries.filter(({ start }) => start < opening);
    const afterClosing = entries.filter(({ start }) => start >= closing);

    return (
        <section className="daily-schedule" aria-label={t("dailySchedule.title")}>
            {beforeOpening.length > 0 && (
                <section className="daily-schedule__outside">
                    <h2>{t("dailySchedule.before", { time: hourLabel(openingHour) })}</h2>
                    {beforeOpening.map(({ appointment }) => renderAppointment(appointment))}
                </section>
            )}

            <ol className="daily-schedule__hours">
                {hours.map((hour) => {
                    const startOfHour = dateAtHour(date, hour);
                    const endOfHour = dateAtHour(date, hour + 1);
                    const blocked = workHours && (!slot || hourLabel(hour + 1) <= slot.start || hourLabel(hour) >= slot.end);
                    const starting = entries.filter(({ start }) => start >= startOfHour && start < endOfHour);
                    const continuing = entries.filter(({ appointment, start, end }) =>
                        appointment.status !== "cancelled" && start < startOfHour && end > startOfHour
                    );

                    return (
                        <li className={blocked ? "daily-schedule__hour day-closed" : "daily-schedule__hour"} key={hour}>
                            <time dateTime={hourLabel(hour)}>{hourLabel(hour)}</time>
                            <div className="daily-schedule__entries">
                                {starting.length === 0 && continuing.length === 0 && (
                                    <span className="daily-schedule__empty">{t(blocked ? "account.closed" : "dailySchedule.empty")}</span>
                                )}
                                {continuing.map(({ appointment, end }) => (
                                    <div key={appointment.id} className="daily-schedule__continuing">
                                        <strong>{appointment.name}</strong>
                                        <span>{end > nextDay
                                            ? t("dailySchedule.overnight")
                                            : t("dailySchedule.continuesUntil", { time: appointment.end_time.slice(11, 16) })}</span>
                                    </div>
                                ))}
                                {starting.map(({ appointment }) => renderAppointment(appointment))}
                            </div>
                        </li>
                    );
                })}
                <li className="daily-schedule__hour">
                    <time dateTime={hourLabel(closingHour)}>{hourLabel(closingHour)}</time>
                    <span className="daily-schedule__empty">{t("dailySchedule.end")}</span>
                </li>
            </ol>

            {afterClosing.length > 0 && (
                <section className="daily-schedule__outside">
                    <h2>{t("dailySchedule.after", { time: hourLabel(closingHour) })}</h2>
                    {afterClosing.map(({ appointment }) => renderAppointment(appointment))}
                </section>
            )}
        </section>
    );
};

export default DailySchedule;
