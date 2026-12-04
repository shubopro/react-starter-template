export const minnieGaits = {
	walk: { speed: 1.28, cadence: 2.55, stance: 0.53, lift: 0.032 },
	run: { speed: 2.18, cadence: 2.80, stance: 0.245, lift: 0.073 },
} as const;

type Gait = keyof typeof minnieGaits;

const rotary = {
	hindFirst: 0,
	hindSecond: 0.10,
	foreFirst: 0.46,
	foreSecond: 0.58,
	hindStance: 0.235,
};

function cyclePhase(cycles: number) {
	return cycles - Math.floor(cycles);
}

function flightCurve(phase: number, takeoff: number, landing: number) {
	if (phase <= takeoff || phase >= landing) return 0;
	return Math.sin(Math.PI * (phase - takeoff) / (landing - takeoff)) ** 2;
}

export function sampleMinnieGallop(seconds: number) {
	const phase = cyclePhase(seconds * minnieGaits.run.cadence);
	const hindTakeoff = rotary.hindSecond + rotary.hindStance;
	const foreTakeoff = rotary.foreSecond + minnieGaits.run.stance;
	return {
		phase,
		extended: flightCurve(phase, hindTakeoff, rotary.foreFirst),
		gathered: flightCurve(phase, foreTakeoff, 1),
		airborne: (phase >= hindTakeoff && phase < rotary.foreFirst) || phase >= foreTakeoff,
	};
}

export function sampleMinnieGait(motion: Gait, seconds: number, rear: boolean, side: number, modelScale = 0.97) {
	const { speed, cadence, stance: foreStance, lift } = minnieGaits[motion];
	const positiveSide = side > 0;
	const running = motion === 'run';
	// The walk alternates sides. At gallop the hind pair lands first and the front pair reverses its lead.
	let footfall = (positiveSide ? 0 : 0.5) + (rear ? 0 : 0.25);
	if (running) {
		if (rear) footfall = positiveSide ? rotary.hindFirst : rotary.hindSecond;
		else footfall = positiveSide ? rotary.foreSecond : rotary.foreFirst;
	}
	const stance = running && rear ? rotary.hindStance : foreStance;
	const cycles = seconds * cadence;
	const phase = cyclePhase(cycles - footfall);
	const localSpeed = speed / modelScale;
	const halfStride = localSpeed * stance / cadence / 2;
	if (phase < stance) {
		// Backward travel exactly cancels the actor's nominal forward motion during contact.
		return { forward: halfStride - localSpeed * phase / cadence, lift: 0, stance: true, phase };
	}

	const swing = (phase - stance) / (1 - stance);
	const tangent = -localSpeed * (1 - stance) / cadence;
	const smooth = swing * swing * (3 - 2 * swing);
	const swingTangent = swing * (1 - swing) * (1 - 2 * swing);
	const arch = Math.sin(Math.PI * swing) ** 2;
	let strideAccent = 0;
	let clearance = 0;
	if (running) {
		const gallop = sampleMinnieGallop(seconds);
		const gather = -Math.cos((gallop.phase - 0.40) * 2 * Math.PI);
		strideAccent = (rear ? 1 : -1) * 0.081 * gather;
		clearance = 0.027 * Math.max(gallop.extended, gallop.gathered);
	}
	return {
		forward: halfStride * (2 * smooth - 1) + tangent * swingTangent + strideAccent * arch,
		lift: (lift + clearance) * arch,
		stance: false,
		phase,
	};
}

interface LegTarget {
	anchorY: number;
	anchorZ: number;
	pawY: number;
	pawZ: number;
	upperLength: number;
	middleLength: number;
	distalLength: number;
	rear: boolean;
	distalLean?: number;
}

function angleDelta(to: number, from: number) {
	return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

export function solveMinnieLeg({
	anchorY, anchorZ, pawY, pawZ, upperLength, middleLength, distalLength, rear,
	distalLean = rear ? 0.10 : 0.055,
}: LegTarget) {
	const distalY = -Math.cos(distalLean) * distalLength;
	const distalZ = Math.sin(distalLean) * distalLength;
	let dy = pawY - distalY - anchorY;
	let dz = pawZ - distalZ - anchorZ;
	const extension = upperLength + middleLength - 0.00001;
	const compression = Math.abs(upperLength - middleLength) + 0.00001;
	const desiredReach = Math.hypot(dy, dz);
	const clamped = desiredReach > extension || desiredReach < compression;

	if (desiredReach > extension && Math.abs(dy) < extension) {
		// Keep a planted paw at the requested height when only its forward reach is too long.
		dz = Math.sign(dz) * Math.sqrt(extension ** 2 - dy ** 2);
	} else if (clamped) {
		const reach = Math.max(compression, Math.min(extension, desiredReach));
		dz = desiredReach > 0 ? dz * reach / desiredReach : 0;
		dy = desiredReach > 0 ? dy * reach / desiredReach : -reach;
	}

	const reach = Math.hypot(dy, dz);
	const along = (upperLength ** 2 - middleLength ** 2 + reach ** 2) / (2 * reach);
	const bend = (rear ? 1 : -1) * Math.sqrt(Math.max(0, upperLength ** 2 - along ** 2));
	const kneeY = anchorY + (dy * along + dz * bend) / reach;
	const kneeZ = anchorZ + (dz * along - dy * bend) / reach;
	const jointY = anchorY + dy;
	const jointZ = anchorZ + dz;
	const upperPitch = Math.atan2(anchorZ - kneeZ, anchorY - kneeY);
	const middleAngle = Math.atan2(kneeZ - jointZ, kneeY - jointY);
	return {
		upperPitch,
		middlePitch: angleDelta(middleAngle, upperPitch),
		distalPitch: angleDelta(-distalLean, middleAngle),
		kneeY, kneeZ, jointY, jointZ,
		pawY: jointY + distalY,
		pawZ: jointZ + distalZ,
		clamped,
	};
}
