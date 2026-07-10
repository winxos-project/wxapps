// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

export interface CreateWindowOptions {
	title: string;
	width: number;
	height: number;
	minWidth?: number;
	minHeight?: number;
	icon?: string;
	theme?: "light" | "dark" | "system";
	resizable?: boolean;
	alwaysOnTop?: boolean;
}

export interface WinXWindow {
	/** DOM container where React should mount. */
	container: HTMLElement;
	close(): void;
	setTitle(title: string): void;
	minimize(): void;
	maximize(): void;
	isVisible(): boolean;
	on(event: "close" | "focus" | "blur" | "resize", handler: () => void): void;
}

// The winx-jr host injects a native window factory and lifecycle controller as
// globals at load time. Earlier these were `declare`d (no runtime value), which
// broke bundling with stock `bun build`. The implementations below delegate to
// the injected host when present and fall back to a DOM-based window so the
// package bundles and runs standalone (web mode / dev).

interface HostWindowing {
	createWindow?(opts: CreateWindowOptions): Promise<WinXWindow>;
	lifecycle?: AppLifecycle;
}

function host(): HostWindowing | undefined {
	return (globalThis as { __winxWindowing?: HostWindowing }).__winxWindowing;
}

/** DOM fallback window used when no native host is injected (web/standalone). */
function domWindow(opts: CreateWindowOptions): WinXWindow {
	const handlers: Record<string, Array<() => void>> = {};
	const emit = (ev: string): void => {
		for (const h of handlers[ev] ?? []) h();
	};

	const container =
		document.getElementById("root") ?? document.createElement("div");
	if (!container.isConnected) {
		container.id = "root";
		document.body.appendChild(container);
	}
	if (opts.title) document.title = opts.title;

	let visible = true;
	return {
		container,
		close() {
			visible = false;
			emit("close");
		},
		setTitle(title: string) {
			document.title = title;
		},
		minimize() {
			emit("blur");
		},
		maximize() {
			emit("resize");
		},
		isVisible() {
			return visible;
		},
		on(event, handler) {
			if (!handlers[event]) handlers[event] = [];
			handlers[event].push(handler);
		},
	};
}

/** Create the app's top-level window (native via host, or DOM fallback). */
export function createWindow(opts: CreateWindowOptions): Promise<WinXWindow> {
	const injected = host()?.createWindow;
	if (injected) return injected(opts);
	return Promise.resolve(domWindow(opts));
}

export interface AppLifecycle {
	onSuspend(handler: () => void | Promise<void>): void;
	onResume(handler: () => void | Promise<void>): void;
	onBeforeQuit(handler: () => void | Promise<void>): void;
}

/** DOM fallback lifecycle wired to page visibility / unload events. */
function domLifecycle(): AppLifecycle {
	const guard = typeof globalThis.addEventListener === "function";
	return {
		onSuspend(handler) {
			if (guard) {
				globalThis.addEventListener("visibilitychange", () => {
					if (document.visibilityState === "hidden") void handler();
				});
			}
		},
		onResume(handler) {
			if (guard) {
				globalThis.addEventListener("visibilitychange", () => {
					if (document.visibilityState === "visible") void handler();
				});
			}
		},
		onBeforeQuit(handler) {
			if (guard)
				globalThis.addEventListener("beforeunload", () => void handler());
		},
	};
}

/** App lifecycle hooks (native via host, or DOM fallback). */
export const lifecycle: AppLifecycle = {
	onSuspend: (h) => (host()?.lifecycle ?? domLifecycle()).onSuspend(h),
	onResume: (h) => (host()?.lifecycle ?? domLifecycle()).onResume(h),
	onBeforeQuit: (h) => (host()?.lifecycle ?? domLifecycle()).onBeforeQuit(h),
};
