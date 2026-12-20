import { useTranslation } from "react-i18next";

const clockOptions = (size) => Array.from({ length: size }, (_, index) => String(index).padStart(2, "0"));
const hours = clockOptions(24);
const minutes = clockOptions(60);

export default function TimeSelect({ label, value, disabled, onChange }) {
    const { t } = useTranslation();
    const [hour = "", minute = ""] = value.split(":");

    return (
        <fieldset className="appointment-modal__time">
            <legend>{label}</legend>
            <div className="appointment-modal__hours">
                <select aria-label={label + " · " + t("clockHour")} value={hour}
                    onChange={(event) => onChange(event.target.value + ":" + (minute || "00"))}
                    required disabled={disabled}>
                    <option value="" disabled>{t("clockHour")}</option>
                    {hours.map((option) => <option key={option}>{option}</option>)}
                </select>
                <select aria-label={label + " · " + t("clockMinute")} value={minute}
                    onChange={(event) => onChange(hour + ":" + event.target.value)}
                    required disabled={disabled}>
                    <option value="" disabled>{t("clockMinute")}</option>
                    {minutes.map((option) => <option key={option}>{option}</option>)}
                </select>
            </div>
        </fieldset>
    );
}
