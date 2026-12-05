export const minnieFoodBowlId = "minnie-food-bowl";
export const minnieWaterBowlId = "minnie-water-bowl";
export const minnieBowlPositions = {
	food: { x: 6.83, z: 3.43 },
	water: { x: 6.83, z: 2.64 },
} as const;
export const minnieFoodLevels = [
	"Food bowl is empty", "One-eighth full", "One-quarter full", "Three-eighths full", "Half full",
	"Five-eighths full", "Three-quarters full", "Seven-eighths full", "Food bowl is full",
] as const;

export const minnieWaterLevels = [
	"Water bowl is empty", "One-eighth full", "One-quarter full", "Three-eighths full", "Half full",
	"Five-eighths full", "Three-quarters full", "Seven-eighths full", "Water bowl is full",
] as const;

export type MinnieBowl = keyof typeof minnieBowlPositions;
const interval = 30 * 60 * 1000;
const quarter = 2;
const maximum = minnieFoodLevels.length - 1;
const empty = { level: 0, nextDropAt: 0 };

interface BowlState {
	level: number;
	nextDropAt: number;
}

function readBowl(storageKey: string): BowlState | undefined {
	try {
		const stored = localStorage.getItem(storageKey);
		if (stored === null) return empty;
		const state = JSON.parse(stored) as (Partial<BowlState> & { version?: number }) | null;
		if (!state || (state.version !== undefined && state.version !== 2)
			|| typeof state.level !== "number" || !Number.isInteger(state.level)
			|| typeof state.nextDropAt !== "number"
			|| !Number.isFinite(state.nextDropAt) || state.nextDropAt <= 0) return empty;
		// Earlier records stored quarters. Keep their expiration schedule while reading them as eighths.
		const level = state.version === 2 ? state.level : state.level * quarter;
		return level > 0 && level <= maximum ? { level, nextDropAt: state.nextDropAt } : empty;
	} catch {
		return undefined;
	}
}

function remaining(state: BowlState, now: number): BowlState {
	if (state.level === 0 || state.nextDropAt > now) return state;
	const elapsedSteps = Math.floor((now - state.nextDropAt) / interval) + 1;
	const level = state.level - quarter * elapsedSteps;
	return level > 0 ? { level, nextDropAt: state.nextDropAt + interval * elapsedSteps } : empty;
}

export function watchMinnieBowl(bowl: MinnieBowl, onLevelChange: (level: number) => void) {
	const storageKey = `wonderland-minnie-${bowl}-bowl`;
	let state = empty;
	let lastLevel = -1;
	let timer: number | undefined;

	function render(now: number) {
		window.clearTimeout(timer);
		if (state.level !== lastLevel) {
			lastLevel = state.level;
			onLevelChange(state.level);
		}
		if (state.level > 0) timer = window.setTimeout(refresh, Math.max(0, state.nextDropAt - now));
	}

	function refresh() {
		const now = Date.now();
		state = remaining(readBowl(storageKey) ?? state, now);
		render(now);
	}

	function changeLevel(delta: number) {
		const now = Date.now();
		state = remaining(readBowl(storageKey) ?? state, now);
		const level = Math.max(0, Math.min(maximum, state.level + delta));
		const changed = state.level !== level;
		if (changed) {
			state = level > 0 ? { level, nextDropAt: state.nextDropAt || now + interval } : empty;
			try {
				localStorage.setItem(storageKey, JSON.stringify({ version: 2, ...state }));
			} catch {
				// Keep the bowl usable in this tab if storage is unavailable.
			}
		}
		render(now);
		return changed;
	}

	function onStorage(event: StorageEvent) {
		if (event.key === storageKey || event.key === null) refresh();
	}

	window.addEventListener("storage", onStorage);
	document.addEventListener("visibilitychange", refresh);
	refresh();

	return {
		add: () => changeLevel(quarter),
		consume: () => changeLevel(-1),
		dispose() {
			window.clearTimeout(timer);
			window.removeEventListener("storage", onStorage);
			document.removeEventListener("visibilitychange", refresh);
		},
	};
}
