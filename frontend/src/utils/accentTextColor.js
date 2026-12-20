export function accentTextColor(accent, mode = "auto") {
    if (mode === "light") return "#fff";
    if (mode === "dark" || !accent) return "#000";

    const channels = [1, 3, 5].map((offset) => {
        const value = parseInt(accent.slice(offset, offset + 2), 16) / 255;
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    const luminance = 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
    return luminance > 0.179 ? "#000" : "#fff";
}
