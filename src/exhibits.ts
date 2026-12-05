export type Room = "gallery" | "studio";

export interface Exhibit {
	id: string;
	room: Room;
	title: string;
	category: string;
	description: string;
	detailViews?: "cup";
}

export const exhibits: readonly Exhibit[] = [
	{
		id: "blue-flower-cup", room: "gallery", title: "Blue Flower Cup",
		category: "Pottery Collection",
		description: "Raised cobalt-blue petals and hand-painted pink blooms decorate the ivory glaze. A sea-green glaze lines the cup, and a handwritten blue signature marks the base.",
		detailViews: "cup",
	},
	{
		id: "scaled-chain-cup", room: "gallery", title: "Layered Chain-Foot Cup",
		category: "Pottery Collection",
		description: "Four staggered rows of colorful glazed scales wrap around the cup, with a band of blue chain links circling the foot. The inside has a speckled cream glaze, and the underside shows a ring of gray-brown marks.",
		detailViews: "cup",
	},
	{
		id: "wheel", room: "studio", title: "Brent CXC Pottery Wheel",
		category: "Wheel Throwing",
		description: "The black Brent CXC has a silver wheel head and a foot pedal. A mint-green YETI bucket serves as a seat, and throwing bats lean against the arched partition.",
	},
	{
		id: "kiln", room: "studio", title: "Skutt Kiln",
		category: "Firing",
		description: "The electric Skutt kiln on the left side of the studio has a red control box and a KilnMaster touchscreen.",
	},
	{
		id: "workbench", room: "studio", title: "Herman Miller Sit-to-Stand Desk",
		category: "Workspace",
		description: "A pink keyboard with sculpted keycaps and a matching Razer mouse sit below the curved monitor. The pink PC case has a round NZXT display and illuminated cables. A silver-gray Aeron chair in size B faces the desk.",
	},
	{
		id: "tools", room: "studio", title: "Clay Tools",
		category: "Studio Tools",
		description: "Trimming tools, ribs, and brushes are kept within reach on the central worktable.",
	},
	{
		id: "sketchbook", room: "studio", title: "Sketchbook",
		category: "Personal Objects",
		description: "A sketchbook on the black-framed oak worktable holds studies of vessel shapes and glaze combinations.",
	},
];
