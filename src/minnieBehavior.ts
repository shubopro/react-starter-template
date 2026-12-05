import type { Group } from 'three';
import { minnieBowlDistance, minnieScaleFactor, minnieSitDuration, minnieSitTransition, type MinnieMotion } from './minnieModel';
import { minnieGaits } from './minnieGait';
import { minnieMat, minnieMatRise } from './minnieMat';
import { minnieBowlPositions, type MinnieBowl } from './minnieMeal';

type Movement = Extract<MinnieMotion, 'idle' | 'walk' | 'run'>;
type Action = Exclude<MinnieMotion, Movement | 'sleep' | 'wake'>;

interface FloorPoint {
	x: number;
	z: number;
}

interface GridPoint extends FloorPoint {
	id: number;
	open: boolean;
}

type WakeRequest = { kind: 'summon'; target: FloorPoint } | { kind: 'pet' };
type MealCall = { kind: 'walk' | 'summon'; target: FloorPoint };

type Nap =
	| { phase: 'walking' }
	| { phase: 'sleeping'; elapsed: number }
	| { phase: 'waking'; endsAt: number; request?: WakeRequest };

const clearance = 0.27 * minnieScaleFactor;
const additionalClearance = clearance - 0.27;
const floor = {
	minX: -6.92 + additionalClearance, maxX: 6.92 - additionalClearance,
	minZ: -2.76 + additionalClearance, maxZ: 4.04 - additionalClearance,
};
const doorway = { minZ: -0.594, maxZ: 0.966 };
const step = 0.26;
const runDuration = 950;
const runCooldown = 8_500;
const { water, food } = minnieBowlPositions;
const mealSpots = { food: { x: food.x - minnieBowlDistance, z: food.z }, water: { x: water.x - minnieBowlDistance, z: water.z } };
const mealApproachOffset = 0.40;
const mealMotions = { food: 'eat', water: 'drink' } as const;
const drinkingSpot = mealSpots.water;
const galleryRestSpot = { x: 3.53, z: 2.52 };
const napSeconds = 18;
const wakeDuration = 550;
const settledSleep = 0.90;
const sleepHeading = Math.PI / 2;
const idleGestures = ['sit', 'scratch', 'yawn'] as const;

// Floor footprints in the mirrored scene's world coordinates.
const obstacles: [minX: number, maxX: number, minZ: number, maxZ: number][] = [
	[-0.17, 0.20, -3.33, doorway.minZ], // Divider behind the arch.
	[-0.17, 0.20, doorway.maxZ, 1.356], // Divider in front of the arch.
	[-2.27, -0.75, -2.52, -0.54], // Pottery wheel and pedal.
	[-1.52, -0.72, -0.93, -0.12], // Bucket seat in front of the wheel.
	[-6.89, -5.51, -1.65, -0.14], // Kiln.
	[-0.41, -0.13, -3.04, -1.05], // Bats resting against the partition.
	[-5.10, -2.62, -0.10, 1.40], // Center island.
	[-1.17, -0.03, 2.05, 4.41], // Standing desk.
	[-2.11, -1.25, 3.05, 3.97], // Aeron chair and casters.
	[-7.39, -5.98, 3.39, 4.44], // Chinchilla cage in the front corner.
	[2.39, 3.69, -0.88, 0.41], // Folded Form plinth.
	[4.64, 6.15, 0.37, 1.67], // Tide Vessel plinth.
	[1.28, 3.04, 2.12, 3.64], // Acrylic display plinth.
	[4.92, 7.04, -3.11, -2.23], // Collection cabinet.
	[6.95, 7.26, -0.83, 1.94], // Low sill at the right Gallery window.
];

const waypoints = [
	{ x: 4.42, z: 3.58 },
	{ x: 1.20, z: -0.66 },
	{ x: -3.82, z: -1.51 },
	{ x: -5.11, z: 2.43 },
	{ x: -0.82, z: 1.14 },
	galleryRestSpot,
	drinkingSpot,
];

const durations: Record<Action, number> = {
	sit: minnieSitDuration,
	scratch: 1850,
	yawn: 1500,
	pet: 1450,
	snack: 1850,
	eat: 2250,
	drink: 2110,
	pant: 1100,
};

function distance(a: FloorPoint, b: FloorPoint) {
	return Math.hypot(b.x - a.x, b.z - a.z);
}

function onFloor(point: FloorPoint) {
	const { x, z } = point;
	if (x < floor.minX || x > floor.maxX || z < floor.minZ || z > floor.maxZ) return false;
	if (distance(point, water) < 0.405 + additionalClearance || distance(point, food) < 0.45 + additionalClearance) return false;
	return !obstacles.some(([minX, maxX, minZ, maxZ]) => (
		x >= minX - clearance && x <= maxX + clearance && z >= minZ - clearance && z <= maxZ + clearance
	));
}

function usesDoorway(from: FloorPoint, to: FloorPoint) {
	if ((from.x < 0) === (to.x < 0)) return true;
	const crossingZ = from.z - from.x * (to.z - from.z) / (to.x - from.x);
	return crossingZ > doorway.minZ + clearance && crossingZ < doorway.maxZ - clearance;
}

function clearSegment(from: FloorPoint, to: FloorPoint, viaDoor = false) {
	if (viaDoor && !usesDoorway(from, to)) return false;
	const count = Math.ceil(distance(from, to) / (step / 3));
	for (let segment = 1; segment < count; segment++) {
		const ratio = segment / count;
		if (!onFloor({ x: from.x + (to.x - from.x) * ratio, z: from.z + (to.z - from.z) * ratio })) return false;
	}
	return onFloor(to);
}

const columns = Math.floor((floor.maxX - floor.minX) / step) + 1;
const rows = Math.floor((floor.maxZ - floor.minZ) / step) + 1;
const grid: GridPoint[] = Array.from({ length: columns * rows }, (_, id) => {
	const point = { x: floor.minX + (id % columns) * step, z: floor.minZ + Math.floor(id / columns) * step };
	return { ...point, id, open: onFloor(point) };
});

const neighbors = grid.map((point) => {
	if (!point.open) return [];
	const column = point.id % columns;
	const row = Math.floor(point.id / columns);
	const adjacent: GridPoint[] = [];
	for (let dz = -1; dz <= 1; dz++) {
		for (let dx = -1; dx <= 1; dx++) {
			const x = column + dx;
			const z = row + dz;
			if ((!dx && !dz) || x < 0 || x >= columns || z < 0 || z >= rows) continue;
			const candidate = grid[z * columns + x];
			if (candidate.open && clearSegment(point, candidate)) adjacent.push(candidate);
		}
	}
	return adjacent;
});

function nearestNode(point: FloorPoint, connected: boolean, viaDoor = false) {
	let closest: GridPoint | undefined;
	let best = Infinity;
	for (const candidate of grid) {
		if (!candidate.open) continue;
		const gap = distance(point, candidate);
		if (gap >= best || (connected && !clearSegment(point, candidate, viaDoor))) continue;
		closest = candidate;
		best = gap;
	}
	return closest;
}

function navigate(from: FloorPoint, destination: FloorPoint, preferDoor = false) {
	const target = onFloor(destination) ? destination : nearestNode(destination, false);
	if (!target || distance(from, target) < 0.12) return [];
	const viaDoor = preferDoor && ((from.x < 0) !== (target.x < 0));
	if (clearSegment(from, target, viaDoor)) return [target];

	const start = nearestNode(from, true, viaDoor);
	const goal = nearestNode(target, true, viaDoor);
	if (!start || !goal) return [];
	const costs = new Float64Array(grid.length).fill(Infinity);
	const previous = new Int32Array(grid.length).fill(-1);
	const queued = new Uint8Array(grid.length);
	const closed = new Uint8Array(grid.length);
	const frontier = [start];
	queued[start.id] = 1;
	costs[start.id] = 0;
	let closest = start;

	while (frontier.length) {
		let next = 0;
		for (let index = 1; index < frontier.length; index++) {
			const candidate = frontier[index];
			const current = frontier[next];
			if (costs[candidate.id] + distance(candidate, goal) < costs[current.id] + distance(current, goal)) next = index;
		}
		const [current] = frontier.splice(next, 1);
		if (distance(current, goal) < distance(closest, goal)) closest = current;
		if (current === goal) break;
		closed[current.id] = 1;
		for (const neighbor of neighbors[current.id]) {
			if (viaDoor && !usesDoorway(current, neighbor)) continue;
			const cost = costs[current.id] + distance(current, neighbor);
			if (closed[neighbor.id] || cost >= costs[neighbor.id]) continue;
			costs[neighbor.id] = cost;
			previous[neighbor.id] = current.id;
			if (queued[neighbor.id]) continue;
			queued[neighbor.id] = 1;
			frontier.push(neighbor);
		}
	}

	const route: FloorPoint[] = closest === goal ? [target] : [];
	for (let node = closest.id; node >= 0; node = previous[node]) route.push(grid[node]);
	route.reverse();
	const smooth: FloorPoint[] = [];
	let position = from;
	for (let index = 0; index < route.length;) {
		let farthest = route.length - 1;
		while (farthest > index && !clearSegment(position, route[farthest], viaDoor)) farthest--;
		position = route[farthest];
		smooth.push(position);
		index = farthest + 1;
	}
	return smooth;
}

export function createMinnieBehavior(
	model: { root: Group; pose(motion: MinnieMotion, seconds: number, bowlLevel?: number): void },
	onMealComplete?: (kind: MinnieBowl) => void,
) {
	const { root } = model;
	const idleDelay = 5000;
	root.position.set(galleryRestSpot.x, minnieMat.floorY, galleryRestSpot.z);
	root.rotation.y = -0.52;

	let motion: MinnieMotion = 'idle';
	let motionStarted = 0;
	let gaitSeconds = 0;
	let previousUpdate: number | undefined;
	let lastActivity: number | undefined;
	let action: Action | undefined;
	let actionEnds = 0;
	let runEnds = 0;
	let nextRun = 0;
	let route: FloorPoint[] = [];
	let summoning = false;
	let summonRan = false;
	let idleReady = 0;
	let nextGesture = 0;
	let petAfterSit: 'pet' | 'snack' | undefined;
	let roamNext = true;
	let roamGoal: FloorPoint | undefined;
	let waypointIndex = 0;
	const bowlLevels = { food: 0, water: 0 };
	const pendingMeals: MinnieBowl[] = [];
	let mealTarget: MinnieBowl | undefined;
	let mealElapsed = 0;
	let mealCall: MealCall | undefined;
	let walkingAfterMeal = false;
	let nap: Nap | undefined;
	let napDelay = 28_000;
	let retryNapAt = 0;
	let ambientWasEnabled = true;

	function setMotion(next: MinnieMotion, now: number) {
		if (motion === next) return;
		motion = next;
		motionStarted = now;
		gaitSeconds = 0;
	}

	function startAction(next: Action, now: number) {
		action = motion = next;
		motionStarted = now;
		actionEnds = now + durations[next];
		mealElapsed = 0;
		runEnds = 0;
	}

	function startRising(now: number) {
		if (action !== 'sit' || now >= actionEnds - minnieSitTransition) return;
		// The lowering and rising curves mirror one another. Continue from the same posture.
		const timeToStand = Math.min(minnieSitTransition, Math.max(0, now - motionStarted));
		actionEnds = now + timeToStand;
		motionStarted = actionEnds - durations.sit;
	}

	function turnToHeading(desired: number, delta: number) {
		const difference = desired - root.rotation.y;
		const angle = Math.atan2(Math.sin(difference), Math.cos(difference));
		const speed = 9.8 * delta;
		const turn = Math.max(-speed, Math.min(speed, angle));
		root.rotation.y += turn;
		return Math.abs(angle - turn);
	}

	function turnToward(target: FloorPoint, delta: number) {
		return turnToHeading(Math.atan2(target.x - root.position.x, target.z - root.position.z), delta);
	}

	function offerMeal(kind: MinnieBowl, now: number) {
		if (!bowlLevels[kind] || mealTarget === kind || action === mealMotions[kind] || pendingMeals.includes(kind)) return false;
		pendingMeals.push(kind);
		if (nap?.phase === 'sleeping' || nap?.phase === 'waking') return false;
		cancelNapWalk();
		startRising(now);
		lastActivity = now;
		return true;
	}

	function queueMealWalk(x: number, z: number) {
		if (action !== 'eat' && action !== 'drink') return false;
		const target = { x, z };
		if (Number.isFinite(x) && Number.isFinite(z) && onFloor(target)) mealCall = { kind: 'walk', target };
		return true;
	}

	function startMeal(kind: MinnieBowl) {
		const destination = mealSpots[kind];
		let path: FloorPoint[] = [destination];
		if (distance(root.position, destination) >= 0.02) {
			// Approach from the side so the last walking stride clears the bowl.
			const besideBowl = { x: destination.x, z: destination.z - mealApproachOffset };
			path = distance(root.position, besideBowl) < 0.12
				? [besideBowl] : navigate(root.position, besideBowl, true);
			if (!path.length || distance(path[path.length - 1], besideBowl) > 0.02) return;
			path.push(destination);
		}
		mealTarget = kind;
		route = path;
		roamGoal = undefined;
		runEnds = 0;
	}

	function cancelNapWalk() {
		if (nap?.phase !== 'walking') return;
		nap = undefined;
		route = [];
	}

	function planNap(now: number) {
		const path = distance(root.position, minnieMat) < 0.12
			? [minnieMat] : navigate(root.position, minnieMat, true);
		const last = path[path.length - 1];
		if (!last || distance(last, minnieMat) > 0.12) {
			retryNapAt = now + 8_000;
			return;
		}
		nap = { phase: 'walking' };
		route = path;
		roamGoal = undefined;
		runEnds = 0;
	}

	function wakeNap(now: number, request?: WakeRequest) {
		if (nap?.phase === 'waking') {
			nap.request = request;
		} else if (nap?.phase === 'sleeping') {
			nap = { phase: 'waking', endsAt: now + wakeDuration, request };
			setMotion('wake', now);
		} else return false;
		return true;
	}

	function moveAlongRoute(now: number, delta: number, allowRun: boolean) {
		const next = route[0];
		const gap = distance(root.position, next);
		if (gap < 0.02) {
			route.shift();
			runEnds = 0;
			setMotion(route.length ? 'walk' : 'idle', now);
			return;
		}
		const headingBefore = root.rotation.y;
		const angle = turnToward(next, delta);
		const headingError = angle + Math.abs(root.rotation.y - headingBefore);
		const alignedForRun = headingError < 0.09;
		const finalSegment = route.length === 1;
		let running: boolean;
		if (summoning) {
			const brakingDistance = finalSegment ? 0.34 : 0.64;
			running = gap > brakingDistance && alignedForRun;
			summonRan ||= running && delta > 0;
		} else {
			const remaining = distance(root.position, route[route.length - 1]);
			// A playful run needs a clear stretch and enough room to slow before the next turn.
			if (!allowRun || remaining < 1.65 || gap < 0.83 || !alignedForRun) runEnds = 0;
			if (allowRun && remaining > 4.4 && gap > 1.65 && alignedForRun && now >= nextRun) {
				runEnds = now + runDuration;
				nextRun = now + runCooldown;
			}
			running = now < runEnds;
		}
		const movement = running ? 'run' : 'walk';
		const speed = minnieGaits[movement].speed;
		const approach = finalSegment ? Math.min(1, 0.45 + gap / 0.30) : 1;
		const stride = angle < 1.15 ? speed * delta * Math.cos(angle) * approach : 0;
		const fraction = Math.min(1, stride / gap);
		setMotion(movement, now);
		gaitSeconds += Math.max(delta * 0.12, gap * fraction / speed);
		root.position.x += (next.x - root.position.x) * fraction;
		root.position.z += (next.z - root.position.z) * fraction;
		if (fraction === 1) route.shift();
		if (!route.length) setMotion('idle', now);
	}

	function floorTarget(x: number, z: number) {
		if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
		return {
			x: Math.max(floor.minX, Math.min(floor.maxX, x)),
			z: Math.max(floor.minZ, Math.min(floor.maxZ, z)),
		};
	}

	function invite(x: number, z: number, now: number) {
		if (nap?.phase === 'sleeping' || nap?.phase === 'waking' || summoning || action === 'pant') return false;
		if (mealTarget || pendingMeals.length || action === 'eat' || action === 'drink') return false;
		return startInvitation({ x, z }, now);
	}

	function startInvitation(target: FloorPoint, now: number) {
		const { x, z } = target;
		if (!Number.isFinite(x) || !Number.isFinite(z) || !onFloor(target)) return false;
		const path = navigate(root.position, target, true);
		const end = path[path.length - 1];
		if (!end || distance(end, target) > 0.02) return false;
		cancelNapWalk();
		lastActivity = now;
		route = path;
		roamGoal = undefined;
		runEnds = 0;
		if (action === 'sit') startRising(now);
		else if (action && action !== 'pet' && action !== 'snack') action = undefined;
		return true;
	}

	function summon(x: number, z: number, now: number) {
		const target = floorTarget(x, z);
		if (!target) return;
		if (action === 'eat' || action === 'drink') {
			mealCall = { kind: 'summon', target };
			return;
		}
		if (wakeNap(now, { kind: 'summon', target })) return;
		startSummon(target, now);
	}

	function startSummon(target: FloorPoint, now: number) {
		cancelNapWalk();
		lastActivity = now;
		roamGoal = undefined;
		mealTarget = undefined;
		petAfterSit = undefined;
		if (action === 'sit') startRising(now);
		else action = undefined;
		runEnds = 0;
		route = navigate(root.position, target, true);
		summoning = route.length > 0;
		summonRan = false;
	}

	function react(next: 'pet' | 'snack', now: number) {
		if (action === 'eat' || action === 'drink') return;
		if (nap?.phase === 'sleeping' || nap?.phase === 'waking') {
			if (next === 'pet') wakeNap(now, { kind: 'pet' });
			return;
		}
		cancelNapWalk();
		lastActivity = now;
		roamGoal = undefined;
		mealTarget = undefined;
		route = [];
		summoning = false;
		summonRan = false;
		if (action === 'sit') {
			petAfterSit = next;
			startRising(now);
		} else startAction(next, now);
	}

	function planNextIdle(now: number) {
		if (!roamNext) {
			startAction(idleGestures[nextGesture], now);
			nextGesture = (nextGesture + 1) % idleGestures.length;
		} else {
			roamGoal = waypoints[waypointIndex++ % waypoints.length];
			if (!bowlLevels.water && roamGoal === drinkingSpot) roamGoal = waypoints[waypointIndex++ % waypoints.length];
			if (roamGoal === drinkingSpot) {
				roamGoal = undefined;
				startMeal('water');
			} else {
				route = navigate(root.position, roamGoal);
			}
		}
		roamNext = !roamNext;
	}

	function update(now: number, ambientEnabled = true) {
		lastActivity ??= now;
		const delta = previousUpdate === undefined ? 0 : Math.max(0, Math.min(0.06, (now - previousUpdate) / 1000));
		if (previousUpdate === undefined && !action) motionStarted = now;
		previousUpdate = now;
		if (ambientEnabled && !ambientWasEnabled) lastActivity = now;
		ambientWasEnabled = ambientEnabled;
		if (!ambientEnabled) {
			cancelNapWalk();
			if (roamGoal) {
				roamGoal = undefined;
				route = [];
			}
			if (action && action !== 'pet' && action !== 'snack' && action !== 'pant'
				&& action !== 'eat' && action !== 'drink') {
				action = undefined;
				if (petAfterSit) {
					startAction(petAfterSit, now);
					petAfterSit = undefined;
				}
			}
		}
		if (nap?.phase === 'sleeping') {
			nap.elapsed = ambientEnabled ? nap.elapsed + delta : Math.max(nap.elapsed, settledSleep);
			if (nap.elapsed < napSeconds || !ambientEnabled) {
				model.pose('sleep', nap.elapsed);
				return ambientEnabled;
			}
			wakeNap(now);
		}
		if (nap?.phase === 'waking') {
			if (now < nap.endsAt && (ambientEnabled || nap.request)) {
				model.pose('wake', Math.max(0, (now - motionStarted) / 1000));
				return true;
			}
			const request = nap.request;
			nap = undefined;
			lastActivity = now;
			if (request?.kind === 'summon') startSummon(request.target, now);
			if (request?.kind === 'pet') react('pet', now);
		}
		const completingBowl = action === 'eat' ? 'food' : action === 'drink' ? 'water' : undefined;
		if (completingBowl) mealElapsed += delta;
		if (action && (completingBowl ? mealElapsed * 1000 >= durations[action] : now >= actionEnds)) {
			action = undefined;
			idleReady = now + 1050;
			if (petAfterSit) {
				startAction(petAfterSit, now);
				petAfterSit = undefined;
			}
			if (completingBowl) {
				onMealComplete?.(completingBowl);
				const call = mealCall;
				mealCall = undefined;
				if (call?.kind === 'summon') startSummon(call.target, now);
				if (call?.kind === 'walk') walkingAfterMeal = startInvitation(call.target, now);
			}
		}
		if (mealTarget && !bowlLevels[mealTarget]) {
			mealTarget = undefined;
			route = [];
		}
		if (!route.length) walkingAfterMeal = false;
		let nextBowl = !action && !summoning && !mealTarget && !walkingAfterMeal ? pendingMeals.shift() : undefined;
		while (nextBowl && !bowlLevels[nextBowl]) nextBowl = pendingMeals.shift();
		if (nextBowl) startMeal(nextBowl);

		const recentlyActive = now - lastActivity < idleDelay;
		if (!action) {
			if (ambientEnabled && !nap && !recentlyActive && !summoning && !mealTarget && (!route.length || roamGoal)
				&& now >= Math.max(idleReady, retryNapAt) && now - lastActivity >= napDelay) planNap(now);
			if (route.length) {
				moveAlongRoute(now, delta, ambientEnabled && Boolean(roamGoal));
				if (summoning && !route.length) {
					summoning = false;
					lastActivity = now;
					if (summonRan) startAction('pant', now);
					summonRan = false;
				} else if (!route.length && !roamGoal && !nap && !mealTarget) lastActivity = now;
			} else {
				runEnds = 0;
				setMotion('idle', now);
				if (mealTarget) {
					if (turnToward(minnieBowlPositions[mealTarget], delta) < 0.02) {
						startAction(mealMotions[mealTarget], now);
						mealTarget = undefined;
					}
				} else if (nap?.phase === 'walking') {
					if (turnToHeading(sleepHeading, delta) < 0.02) {
						root.rotation.y = sleepHeading;
						root.position.x = minnieMat.x;
						root.position.z = minnieMat.z;
						nap = { phase: 'sleeping', elapsed: 0 };
						napDelay = napDelay === 45_000 ? 52_000 : 45_000;
						setMotion('sleep', now);
					}
				} else if (roamGoal) {
					roamGoal = undefined;
					idleReady = now + 950;
				} else if (ambientEnabled && !recentlyActive && now >= idleReady) planNextIdle(now);
			}
		}
		root.position.y = minnieMat.floorY + minnieMatRise(root.position.x, root.position.z);
		const moving = Boolean(action || route.length || nap || mealTarget || pendingMeals.length);
		const poseTime = motion === 'walk' || motion === 'run' ? gaitSeconds : Math.max(0, (now - motionStarted) / 1000);
		const bowlLevel = motion === 'eat' ? bowlLevels.food : motion === 'drink' ? bowlLevels.water : undefined;
		const elapsed = bowlLevel !== undefined ? mealElapsed : !ambientEnabled && motion === 'idle' ? 0 : poseTime;
		model.pose(motion, elapsed, bowlLevel);
		return moving;
	}

	return {
		update, invite, summon, react, offerMeal, queueMealWalk,
		setBowlLevel(kind: MinnieBowl, level: number) { bowlLevels[kind] = level; },
	};
}
