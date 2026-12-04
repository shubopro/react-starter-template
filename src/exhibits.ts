export type Room = "gallery" | "studio";

export interface Exhibit {
	id: string;
	room: Room;
	name: string;
	title: string;
	category: string;
	description: string;
}

export const exhibits: readonly Exhibit[] = [
	{
		id: "tide-vessel", room: "gallery", name: "Tide Vessel", title: "潮汐瓶",
		category: "当前作品",
		description: "起伏的青绿釉面上绕着几道浅色水纹，细窄的瓶口微微偏向一侧。",
	},
	{
		id: "folded-form", room: "gallery", name: "Folded Form", title: "折叠形体",
		category: "当前作品",
		description: "五道褶脊从赤陶底部向上扭转，琥珀色釉聚在折痕里。从上方看，瓶口像一朵折起的花。",
	},
	{
		id: "ash-bowl", room: "gallery", name: "Ash Bowl", title: "灰釉碗",
		category: "往期作品",
		description: "浅灰釉碗有一道起伏的手塑碗沿。一条金色细纹跨过碗口，沿着内外两侧延伸。",
	},
	{
		id: "blue-study", room: "gallery", name: "Blue Study", title: "蓝釉习作",
		category: "往期作品",
		description: "钴蓝色瓶身围出一个可以看穿的圆孔，小瓶口偏在上方。转到侧面，可以看到环壁的厚度。",
	},
	{
		id: "wheel", room: "studio", name: "Pottery Wheel", title: "拉坯机",
		category: "成型",
		description: "先把泥团在转盘上定中心，再用手指打开泥团，慢慢提起坯壁。转盘上放着一只正在成型的小器皿。",
	},
	{
		id: "kiln", room: "studio", name: "Kiln", title: "窑炉",
		category: "烧制",
		description: "干燥的泥坯在这里完成素烧，上釉后再进行釉烧。开窑之前，需要等窑内逐渐冷却。",
	},
	{
		id: "workbench", room: "studio", name: "Worktable", title: "工作台",
		category: "准备",
		description: "揉泥、擀泥片、修坯和试釉都可以在这张桌上完成。桌面留给还需要继续加工的坯体和工具。",
	},
	{
		id: "tools", room: "studio", name: "Tool Rack", title: "工具架",
		category: "工具",
		description: "修坯刀、木刮板、画笔和海绵各有位置。工具集中在手边，处理泥坯时随时能取用。",
	},
	{
		id: "sketchbook", room: "studio", name: "Sketchbook", title: "随身速写本",
		category: "个人物件",
		description: "记录器物轮廓、釉色搭配和工作室里随手想到的点子。这本速写本是第一版工作室里的个人物件占位。",
	},
];
