export const timerPhases = ["removal", "cuticle_prep", "application_finishing", "polish_art"];

export const formatDuration = (elapsedMs) => {
    const seconds = Math.floor(elapsedMs / 1000);

    return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
        .map((part) => String(part).padStart(2, "0"))
        .join(":");
};
