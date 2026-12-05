export type Room = "gallery" | "studio";

export interface Exhibit {
	id: string;
	room: Room;
	name: string;
	title: string;
	category: string;
	description: string;
	detailViews?: "cup";
}

export const exhibits: readonly Exhibit[] = [
	{
		id: "blue-flower-cup", room: "gallery", name: "Blue Flower Cup", title: "蓝花陶杯",
		category: "自作展区 · 当前作品",
		description: "米白釉外壁有凸起的钴蓝花瓣和手绘粉花。杯内是青绿色釉，杯底留有蓝色手写落款。",
		detailViews: "cup",
	},
	{
		id: "scaled-chain-cup", room: "gallery", name: "Layered Chain-Foot Cup", title: "彩鳞链足杯",
		category: "自作展区 · 当前作品",
		description: "四排错落的彩色釉片围住杯身，杯脚绕着一圈蓝色链环。杯内是带细点的米色釉，杯底留有一圈灰褐色印痕。",
		detailViews: "cup",
	},
	{
		id: "wheel", room: "studio", name: "Brent CXC Pottery Wheel", title: "拉坯机",
		category: "成型",
		description: "黑色 Brent CXC 拉坯机配有银色转盘和脚踏，旁边放着薄荷绿 YETI 桶。几块拉坯板靠在带拱门的隔墙边。",
	},
	{
		id: "kiln", room: "studio", name: "Skutt Kiln", title: "窑炉",
		category: "烧制",
		description: "工作室左侧的 Skutt 电窑配有红色控制盒和 KilnMaster 触屏。",
	},
	{
		id: "workbench", room: "studio", name: "Herman Miller Sit-to-Stand Desk", title: "升降电脑桌",
		category: "个人工作区",
		description: "曲面屏前摆着粉色键盘和鼠标，键盘上有立体键帽。粉色机箱里有圆形 NZXT 屏和紫色发光线束，桌前是银灰色 Aeron Size B。",
	},
	{
		id: "tools", room: "studio", name: "Clay Tools", title: "陶艺工具",
		category: "工具",
		description: "修坯刀、刮板和画笔收在中央岛台上，处理泥坯时随手可取。",
	},
	{
		id: "sketchbook", room: "studio", name: "Sketchbook", title: "随身速写本",
		category: "个人物件",
		description: "摆在黑框橡木岛台上的速写本，用来记录器物轮廓和釉色搭配。",
	},
];
