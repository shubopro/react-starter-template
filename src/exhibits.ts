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
		id: "tide-vessel", room: "gallery", name: "Tide Vessel", title: "潮汐瓶",
		category: "自作展区 · 当前作品",
		description: "起伏的青绿釉面上绕着几道浅色水纹，细窄的瓶口微微偏向一侧。",
	},
	{
		id: "folded-form", room: "gallery", name: "Folded Form", title: "折叠形体",
		category: "自作展区 · 当前作品",
		description: "五道褶脊从赤陶底部向上扭转，琥珀色釉聚在折痕里。从上方看，瓶口像一朵折起的花。",
	},
	{
		id: "ash-bowl", room: "gallery", name: "Ash Bowl", title: "灰釉碗",
		category: "自作展区 · 往期作品",
		description: "浅灰釉碗有一道起伏的手塑碗沿。一条金色细纹跨过碗口，沿着内外两侧延伸。",
	},
	{
		id: "blue-study", room: "gallery", name: "Blue Study", title: "蓝釉习作",
		category: "自作展区 · 往期作品",
		description: "钴蓝色瓶身围出一个可以看穿的圆孔，小瓶口偏在上方。转到侧面，可以看到环壁的厚度。",
	},
	{
		id: "reed-bottle", room: "gallery", name: "Reed Bottle", title: "芦苇瓶",
		category: "自作展区 · 示例",
		description: "细长的青釉瓶立在上层搁板，瓶身的纹路取自池边的芦苇。",
	},
	{
		id: "copper-cup", room: "gallery", name: "Copper Cup", title: "铜釉杯",
		category: "自作展区 · 示例",
		description: "铜色釉面随杯身的弧线转折，杯口和杯足保留了更深的色调。",
	},
	{
		id: "seed-pod", room: "gallery", name: "Seed Pod", title: "种荚小器",
		category: "自作展区 · 小件示例",
		description: "这件小器皿放在最高的透明托架上，轮廓取自种荚。",
	},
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
		id: "petal-dish", room: "gallery", name: "Petal Dish", title: "花瓣碟",
		category: "自作展区 · 小件示例",
		description: "浅碟的边沿像一圈花瓣，放在最低的透明托架上，可以从上方看清形状。",
	},
	{
		id: "collection-amber", room: "gallery", name: "Amber Stone", title: "琥珀矿石",
		category: "收藏展区 · 示例",
		description: "放在展厅右后角展示柜里的收藏示例。暖色矿石的切面在不同角度下会反光。",
	},
	{
		id: "collection-shell", room: "gallery", name: "Spiral Shell", title: "螺壳",
		category: "收藏展区 · 示例",
		description: "放在展厅右后角展示柜里的收藏示例。螺壳外侧的凸纹沿着开口向里收拢。",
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
