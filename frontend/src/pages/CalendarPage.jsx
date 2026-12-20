import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAccount } from "../accountContext.js";
import Calendar from "../components/Calendar.jsx";
import AppointmentPanel from "../components/AppointmentPanel.jsx";
import { getAppointments } from "../services/appointmentService.js";
import AppointmentModal from "../components/AppointmentModal.jsx";
import AppointmentTimersModal from "../components/AppointmentTimersModal.jsx";
import { appointmentOverlapsDate, isSameDate } from "../utils/dateUtils.js";

const CalendarPage = () => {
    const { t } = useTranslation();
    const { username } = useAccount();
    const [editingAppointment, setEditingAppointment] = useState(null);
    const [isAppointmentModalOpen, setIsAppointmentModalOpen] = useState(false);
    const [timedAppointment, setTimedAppointment] = useState(null);
    const [selectedDate, setSelectedDate] = useState(null);
    const [appointments, setAppointments] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(false);
    const [panelState, setPanelState] = useState("closed");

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

    const handleSetSelectedDate = (clickedDate) => {
        if (isSameDate(clickedDate, selectedDate)) {
            setPanelState("half");
        } else {
            setSelectedDate(clickedDate);
        }
    };

    useEffect(() => {
        fetchAppointments();
    }, []);

    useEffect(() => {
        document.body.classList.add("calendar-page-active");

        return () => {
            document.body.classList.remove("calendar-page-active");
        };
    }, []);

    const dailyAppointments = selectedDate
        ? appointments.filter((appointment) => appointmentOverlapsDate(appointment, selectedDate))
        : appointments;

    return (
        <>
            {isAppointmentModalOpen && (
                <AppointmentModal
                    selectedDate={selectedDate}
                    appointment={editingAppointment}
                    onClose={() => {
                        setIsAppointmentModalOpen(false);
                        setEditingAppointment(null);
                    }}
                    onCreated={() => {
                        fetchAppointments();
                        setIsAppointmentModalOpen(false);
                        setEditingAppointment(null);
                    }}
                />
            )}

            {timedAppointment && (
                <AppointmentTimersModal
                    appointment={timedAppointment}
                    onClose={() => setTimedAppointment(null)}
                />
            )}

            <h1 className="calendar-welcome">{t("account.calendarWelcome", { username })}</h1>
            <Calendar
                selectedDate={selectedDate}
                onSelectedDate={handleSetSelectedDate}
                appointments={appointments}
                setEditingAppointment={setEditingAppointment}
                setIsAppointmentModalOpen={setIsAppointmentModalOpen}

            />

            <AppointmentPanel
                selectedDate={selectedDate}
                appointments={dailyAppointments}
                loading={loading}
                error={error}
                onStatusChanged={fetchAppointments}
                panelState={panelState}
                setPanelState={setPanelState}
                onOpenTimers={setTimedAppointment}
                onEditAppointment={(appointment) => {
                    setEditingAppointment(appointment);
                    setIsAppointmentModalOpen(true);
                }}
            />
        </>
    )
}

export default CalendarPage
