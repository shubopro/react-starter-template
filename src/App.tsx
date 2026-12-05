import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { exhibits } from "./exhibits";
import type { Exhibit } from "./exhibits";
import "./App.css";

const Diorama = lazy(() => import("./Diorama"));
const ArtworkViewer = lazy(() => import("./ArtworkViewer"));

function App() {
	const [available, setAvailable] = useState<boolean | null>(null);
	const [item, setItem] = useState<Exhibit | null>(null);
	const dialogRef = useRef<HTMLDialogElement>(null);

	const selectExhibit = useCallback((id: string) => {
		const exhibit = exhibits.find((entry) => entry.id === id);
		if (exhibit) setItem(exhibit);
	}, []);

	useEffect(() => {
		const dialog = dialogRef.current;
		if (!dialog) return;
		if (item && !dialog.open) {
			dialog.showModal();
			dialog.scrollTop = 0;
		} else if (!item && dialog.open) {
			dialog.close();
		}
	}, [item]);

	const hasModel = item?.room === "gallery" || item?.id === "workbench";

	return (
		<div className="site">
			<header className="site-header">
				<h1>Shubo's Wonderland</h1>
			</header>

			<main className="stage" aria-label="Pottery studio and gallery" data-viewer-unavailable={available === false}>
				<Suspense fallback={null}>
					<Diorama items={exhibits} onSelect={selectExhibit} onAvailabilityChange={setAvailable} />
				</Suspense>
				{available === false && <p className="stage-fallback" role="status">This browser can’t display the 3D space.</p>}
			</main>

			<dialog
				ref={dialogRef}
				className={hasModel ? "space-dialog artwork-dialog" : "space-dialog"}
				aria-labelledby="dialog-title"
				onCancel={(event) => { event.preventDefault(); setItem(null); }}
				onClick={(event) => { if (event.target === event.currentTarget) setItem(null); }}
			>
				{item && (
					<div className="dialog-content">
						<button type="button" className="close-button" autoFocus aria-label="Close details" title="Close" onClick={() => setItem(null)}>
							<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" aria-hidden="true">
								<path d="m6 6 12 12M18 6 6 18" />
							</svg>
						</button>
						<div className={hasModel ? "artwork-layout" : "object-details"}>
							{hasModel && (
								<div className="artwork-media" role="region" aria-label={`3D view of ${item.title}`}>
									<Suspense fallback={<p className="artwork-loading" role="status">Loading 3D model…</p>}>
										<ArtworkViewer key={item.id} item={item} />
									</Suspense>
								</div>
							)}
							<section className="details">
								<p className="detail-category">{item.category}</p>
								<h2 id="dialog-title">{item.title}</h2>
								<p className="detail-description">{item.description}</p>
							</section>
						</div>
					</div>
				)}
			</dialog>
		</div>
	);
}

export default App;
