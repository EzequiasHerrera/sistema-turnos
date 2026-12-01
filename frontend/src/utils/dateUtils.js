export const isSameDate = (firstDate, secondDate) =>
    firstDate?.toDateString() === secondDate?.toDateString();

export const parseAppointmentTime = (value) => new Date(value.replace(" ", "T"));

export const dateAtHour = (date, hour) => {
    const result = new Date(date);
    result.setHours(hour, 0, 0, 0);
    return result;
};

export const appointmentOverlapsDate = (appointment, date) =>
    parseAppointmentTime(appointment.start_time) < dateAtHour(date, 24) &&
    parseAppointmentTime(appointment.end_time) > dateAtHour(date, 0);
