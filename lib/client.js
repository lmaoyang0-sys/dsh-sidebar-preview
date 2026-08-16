window.__ModuleLoader__.load({
	id: "@linxin666/dsh-sidebar-preview",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		let react = require("react");
		//#region src/client/index.ts
		/** Required client services. */
		const inject = [
			"slots",
			"conversationEvents",
			"sessions"
		];
		const READ_URL = "/sidebar-preview/read";
		const settings = {
			width: 440,
			chipLimit: 5,
			autoOpen: true
		};
		const store = {
			filesBySession: /* @__PURE__ */ new Map(),
			drawerOpen: false,
			opened: null,
			listeners: /* @__PURE__ */ new Set()
		};
		/**
		* Sessions service handle bound by apply() and read by module-level
		* components (root-scoped overlay slots have no session-scoped props).
		*/
		let sessionsService = void 0;
		function emitStore() {
			for (const fn of store.listeners) try {
				fn();
			} catch (error) {
				console.warn("[sidebar-preview] listener error:", error);
			}
		}
		function addFiles(sessionId, paths) {
			let list = store.filesBySession.get(sessionId);
			if (list === void 0) {
				list = [];
				store.filesBySession.set(sessionId, list);
			}
			let changed = false;
			for (const p of paths) if (!list.includes(p)) {
				list.push(p);
				changed = true;
			}
			if (changed) emitStore();
		}
		function openFile(sessionId, path) {
			store.opened = {
				sessionId,
				path
			};
			if (settings.autoOpen) store.drawerOpen = true;
			emitStore();
		}
		function clearOpened() {
			store.opened = null;
			emitStore();
		}
		function toggleDrawer() {
			store.drawerOpen = !store.drawerOpen;
			emitStore();
		}
		function closeDrawer() {
			store.drawerOpen = false;
			emitStore();
		}
		function setSettings(patch) {
			Object.assign(settings, patch);
			emitStore();
		}
		/**
		* Squeeze the shell's center conversation column so the fixed drawer never
		* covers the chat: the drawer stays position:fixed on the right, and the
		* center grid item yields exactly the drawer's rendered width via
		* margin-right. The center column has no React-managed style, so this inline
		* margin survives re-renders; the drawer's own rendered width (clamped by
		* max-width on narrow viewports) is read live so the squeeze always matches.
		*/
		function applySqueeze() {
			const frame = document.querySelector("[data-shell-overlay]")?.parentElement;
			if (frame === void 0 || frame === null) return;
			const center = frame.querySelector("[class*=\"centerCol\"]");
			if (center === void 0 || center === null) return;
			const el = center;
			if (!store.drawerOpen) {
				if (el.style.marginRight !== "") el.style.marginRight = "";
				return;
			}
			const drawer = document.querySelector(".wb-drawer");
			const width = drawer !== null ? drawer.getBoundingClientRect().width : settings.width;
			el.style.marginRight = width + "px";
		}
		function useStore() {
			const [, force] = (0, react.useState)(0);
			(0, react.useEffect)(() => {
				const fn = () => force((x) => x + 1);
				store.listeners.add(fn);
				return () => {
					store.listeners.delete(fn);
				};
			}, []);
		}
		const PATH_TAG_RE = /<path>([^<]*)<\/path>/g;
		const PRODUCING_DISPATCH_NAMES = /* @__PURE__ */ new Set(["write", "edit"]);
		const rootTurnByCallId = /* @__PURE__ */ new Map();
		function isAppendSurfaceEvent(event) {
			return (event.type === "user/message" || event.type === "assistant/message" || event.type === "tool/result") && event.surfaceOp === "append";
		}
		function producedPaths(view) {
			if (view === null || view === void 0) return [];
			if (view.card === "diff") return (view.locations ?? []).map((l) => l.path);
			if (view.card === "generic" && view.kind === "edit") return (view.locations ?? []).map((l) => l.path);
			return [];
		}
		function dispatchProducedPaths(data) {
			if (!PRODUCING_DISPATCH_NAMES.has(data.name)) return [];
			const paths = [];
			for (const block of data.content ?? []) {
				if (block === null || typeof block !== "object" || block.type !== "text") continue;
				const text = block.text;
				if (typeof text !== "string") continue;
				PATH_TAG_RE.lastIndex = 0;
				let m = null;
				while ((m = PATH_TAG_RE.exec(text)) !== null) {
					const p = (m[1] ?? "").trim();
					if (p !== "" && !paths.includes(p)) paths.push(p);
				}
			}
			if (paths.length === 0 && data.arguments !== null && typeof data.arguments === "object") {
				const fp = data.arguments.file_path;
				if (typeof fp === "string" && fp !== "") paths.push(fp);
			}
			return paths;
		}
		const WORKBODY_DEFINITION = {
			kind: "workbody-files",
			match(event) {
				if (event.type === "turn/start") return {
					id: String(event.data.turn),
					role: "start"
				};
				if (event.type === "tool/call") {
					rootTurnByCallId.set(String(event.data.callId), event.data.turn);
					return {
						id: String(event.data.turn),
						role: "update"
					};
				}
				if (event.type === "tool/result" && isAppendSurfaceEvent(event)) return {
					id: String(event.data.turn),
					role: "update"
				};
				if (event.type === "tool/code-dispatch") {
					const turn = rootTurnByCallId.get(String(event.data.rootCallId));
					return turn === void 0 ? null : {
						id: String(turn),
						role: "update"
					};
				}
				return null;
			},
			start(_context, match) {
				if (match.event.type !== "turn/start") throw new Error("workbody-files start requires turn/start");
				return {
					turn: match.event.data.turn,
					calls: /* @__PURE__ */ new Map(),
					produced: []
				};
			},
			update(context, match) {
				if (match.event.type === "tool/code-dispatch") {
					if (match.event.data.isError === true) return context.state;
					const additions = dispatchProducedPaths(match.event.data).map((p) => ({
						seq: match.event.seq,
						path: p
					}));
					return additions.length === 0 ? context.state : {
						...context.state,
						produced: [...context.state.produced, ...additions]
					};
				}
				if (match.event.type === "tool/call") {
					const calls = new Map(context.state.calls);
					calls.set(String(match.event.data.callId), match.view !== void 0 && match.view.for === "call" ? match.view.view : null);
					return {
						...context.state,
						calls
					};
				}
				if (match.event.type !== "tool/result") return context.state;
				if (match.event.data.message.content[0].isError === true) return context.state;
				const callId = String(match.event.data.message.source.callId);
				const additions = producedPaths(context.state.calls.get(callId) ?? null).map((p) => ({
					seq: match.event.seq,
					path: p
				}));
				return additions.length === 0 ? context.state : {
					...context.state,
					produced: [...context.state.produced, ...additions]
				};
			},
			buildLocationData(context, scope) {
				if (scope !== "turn" || context.state === void 0) return null;
				return {
					kind: "turn",
					turn: context.state.turn,
					key: "workbody-files",
					value: { produced: context.state.produced }
				};
			}
		};
		function producedForClosing(data, seq) {
			if (data === void 0 || data === null || typeof data !== "object") return [];
			const produced = data.produced;
			if (!Array.isArray(produced)) return [];
			const paths = [];
			const seen = /* @__PURE__ */ new Set();
			for (const item of produced) {
				if (item.seq > seq || seen.has(item.path)) continue;
				seen.add(item.path);
				paths.push(item.path);
			}
			return paths;
		}
		function selectWorkbodyFiles(owner) {
			let data = void 0;
			if (owner.turn !== void 0 && owner.turn.data !== void 0) {
				data = owner.turn.data.get("workbody-files");
				if (data === void 0) data = owner.turn.data.get("deliverables");
			}
			const paths = producedForClosing(data, owner.seq);
			return paths.length === 0 ? null : paths;
		}
		function basename(path) {
			const at = Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\"));
			return at === -1 ? path : path.slice(at + 1);
		}
		function extOf(path) {
			const base = basename(path);
			const dot = base.lastIndexOf(".");
			return dot === -1 ? "" : base.slice(dot + 1).toLowerCase();
		}
		function extIcon(path) {
			const ext = extOf(path);
			if ([
				"png",
				"jpg",
				"jpeg",
				"gif",
				"webp",
				"svg",
				"bmp",
				"ico",
				"avif"
			].includes(ext)) return "🖼️";
			if ([
				"md",
				"markdown",
				"txt",
				"rst"
			].includes(ext)) return "📝";
			if ([
				"json",
				"yaml",
				"yml",
				"toml",
				"ini",
				"conf"
			].includes(ext)) return "⚙️";
			if ([
				"js",
				"ts",
				"jsx",
				"tsx",
				"py",
				"go",
				"rs",
				"java",
				"c",
				"cpp",
				"h",
				"css",
				"html",
				"sh",
				"vue",
				"sql"
			].includes(ext)) return "💻";
			return "📄";
		}
		/** A collapsible section header used inside the drawer. */
		function SectionHead(props) {
			return (0, react.createElement)("button", {
				type: "button",
				className: "wb-sec-head",
				"aria-expanded": props.open,
				onClick: props.onToggle
			}, (0, react.createElement)("span", { className: "wb-sec-chevron" }, props.open ? "▾" : "▸"), (0, react.createElement)("span", { className: "wb-sec-title" }, props.title), props.count !== void 0 && props.count !== "" ? (0, react.createElement)("span", { className: "wb-sec-count" }, props.count) : null);
		}
		function WorkbodyFilesRow(props) {
			const paths = props.matched ?? [];
			const sessionId = props.sessionId;
			(0, react.useEffect)(() => {
				addFiles(sessionId, paths);
			}, [sessionId, paths.join("\0")]);
			const limit = Math.max(1, settings.chipLimit);
			const shown = paths.slice(0, limit);
			const hidden = paths.length - shown.length;
			return (0, react.createElement)("div", { className: "wb-row" }, (0, react.createElement)("span", { className: "wb-row-label" }, "产出文件"), (0, react.createElement)("div", { className: "wb-row-chips" }, shown.map((p) => (0, react.createElement)("button", {
				key: p,
				type: "button",
				className: "wb-chip",
				title: p,
				"aria-label": "在侧边栏查看 " + p,
				onClick: () => openFile(sessionId, p)
			}, basename(p))), hidden > 0 && (0, react.createElement)("span", {
				className: "wb-row-more",
				key: "more"
			}, "+" + hidden)));
		}
		function WorkbodyToggle() {
			useStore();
			return (0, react.createElement)("button", {
				type: "button",
				className: "wb-toggle" + (store.drawerOpen ? " wb-toggle-active" : ""),
				onClick: () => toggleDrawer(),
				title: "打开/关闭侧边栏",
				"aria-label": "打开/关闭侧边栏"
			}, (0, react.createElement)("span", { className: "wb-toggle-icon" }, "📂"), (0, react.createElement)("span", null, "侧边栏"));
		}
		function escapeHtml(text) {
			return String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
		}
		function inlineMd(text) {
			const escaped = escapeHtml(text);
			const parts = [];
			const re = /(`[^`]+`)|(\*\*[^*]+\*\*)|(\*[^*]+\*)|(\[[^\]]+\]\([^)\s]+\))/g;
			let last = 0;
			let m = null;
			while ((m = re.exec(escaped)) !== null) {
				if (m.index > last) parts.push(escaped.slice(last, m.index));
				if (m[1] !== void 0) parts.push((0, react.createElement)("code", { key: parts.length }, m[1].slice(1, -1)));
				else if (m[2] !== void 0) parts.push((0, react.createElement)("strong", { key: parts.length }, m[2].slice(2, -2)));
				else if (m[3] !== void 0) parts.push((0, react.createElement)("em", { key: parts.length }, m[3].slice(1, -1)));
				else {
					const mm = m[4].match(/^\[([^\]]+)\]\(([^)\s]+)\)$/);
					if (mm !== null) parts.push((0, react.createElement)("a", {
						key: parts.length,
						href: mm[2],
						target: "_blank",
						rel: "noreferrer"
					}, mm[1]));
					else parts.push(m[4]);
				}
				last = re.lastIndex;
			}
			if (last < escaped.length) parts.push(escaped.slice(last));
			return parts;
		}
		function renderBlock(block, index) {
			if (block.type === "h") return (0, react.createElement)("h" + Math.min(block.level, 4), { key: index }, inlineMd(block.text));
			if (block.type === "p") return (0, react.createElement)("p", { key: index }, inlineMd(block.text));
			if (block.type === "quote") return (0, react.createElement)("blockquote", { key: index }, inlineMd(block.text));
			if (block.type === "hr") return (0, react.createElement)("hr", { key: index });
			if (block.type === "code") return (0, react.createElement)("pre", { key: index }, (0, react.createElement)("code", null, escapeHtml(block.text)));
			if (block.type === "ul" || block.type === "ol") return (0, react.createElement)(block.type, { key: index }, block.items.map((item, i) => (0, react.createElement)("li", { key: i }, inlineMd(item))));
			return null;
		}
		function markdownToReact(text) {
			const blocks = [];
			const lines = String(text).split("\n");
			let i = 0;
			let inFence = false;
			let fenceLang = "";
			let fence = [];
			while (i < lines.length) {
				const line = lines[i];
				const fenceMatch = line.match(/^```(\w*)/);
				if (fenceMatch !== null) {
					if (!inFence) {
						inFence = true;
						fenceLang = fenceMatch[1] ?? "";
						fence = [];
					} else {
						blocks.push({
							type: "code",
							lang: fenceLang,
							text: fence.join("\n")
						});
						inFence = false;
					}
					i++;
					continue;
				}
				if (inFence) {
					fence.push(line);
					i++;
					continue;
				}
				const h = line.match(/^(#{1,6})\s+(.*)$/);
				if (h !== null) {
					blocks.push({
						type: "h",
						level: h[1].length,
						text: h[2]
					});
					i++;
					continue;
				}
				if (/^\s*([-*])\s+/.test(line)) {
					const items = [];
					while (i < lines.length && /^\s*([-*])\s+/.test(lines[i])) {
						items.push(lines[i].replace(/^\s*([-*])\s+/, ""));
						i++;
					}
					blocks.push({
						type: "ul",
						items
					});
					continue;
				}
				if (/^\s*(\d+)\.\s+/.test(line)) {
					const items = [];
					while (i < lines.length && /^\s*(\d+)\.\s+/.test(lines[i])) {
						items.push(lines[i].replace(/^\s*\d+\.\s+/, ""));
						i++;
					}
					blocks.push({
						type: "ol",
						items
					});
					continue;
				}
				if (/^\s*([-*_]{3,})\s*$/.test(line)) {
					blocks.push({ type: "hr" });
					i++;
					continue;
				}
				if (/^\s*>\s?/.test(line)) {
					const items = [];
					while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
						items.push(lines[i].replace(/^\s*>\s?/, ""));
						i++;
					}
					blocks.push({
						type: "quote",
						text: items.join("\n")
					});
					continue;
				}
				if (line.trim() === "") {
					i++;
					continue;
				}
				const para = [];
				while (i < lines.length) {
					const cur = lines[i];
					if (cur.trim() === "" || /^```/.test(cur) || /^(#{1,6})\s/.test(cur) || /^\s*([-*])\s+/.test(cur) || /^\s*(\d+)\.\s+/.test(cur) || /^\s*([-*_]{3,})\s*$/.test(cur) || /^\s*>\s?/.test(cur)) break;
					para.push(cur);
					i++;
				}
				blocks.push({
					type: "p",
					text: para.join(" ")
				});
			}
			if (inFence) blocks.push({
				type: "code",
				lang: fenceLang,
				text: fence.join("\n")
			});
			return blocks.map((b, index) => renderBlock(b, index));
		}
		async function readRemote(cwd, path) {
			const url = `${READ_URL}?path=${encodeURIComponent(path)}${cwd ? `&cwd=${encodeURIComponent(cwd)}` : ""}`;
			const res = await fetch(url);
			if (!res.ok) throw new Error(`HTTP ${res.status}`);
			return res.json();
		}
		function CodeView(props) {
			const shown = String(props.content).split("\n").slice(0, 4e3);
			return (0, react.createElement)("div", { className: "wb-code" }, shown.map((line, idx) => (0, react.createElement)("div", {
				key: idx,
				className: "wb-code-line"
			}, (0, react.createElement)("span", { className: "wb-code-num" }, String(idx + 1)), (0, react.createElement)("span", { className: "wb-code-text" }, line === "" ? "\xA0" : line))));
		}
		function FileViewer(props) {
			const { sessionId, path, cwd, onBack } = props;
			const [data, setData] = (0, react.useState)(null);
			const [loading, setLoading] = (0, react.useState)(true);
			const [tick, setTick] = (0, react.useState)(0);
			(0, react.useEffect)(() => {
				let alive = true;
				setLoading(true);
				readRemote(cwd, path).then((res) => {
					if (!alive) return;
					setData(res);
					setLoading(false);
				}).catch((err) => {
					if (!alive) return;
					setData({
						kind: "error",
						message: err instanceof Error ? err.message : String(err)
					});
					setLoading(false);
				});
				return () => {
					alive = false;
				};
			}, [
				sessionId,
				path,
				cwd,
				tick
			]);
			const ext = extOf(path);
			const isMarkdown = ext === "md" || ext === "markdown";
			const note = data !== null && data.truncated === true ? "文件较大，仅显示前 300KB" : null;
			let body = null;
			if (loading) body = (0, react.createElement)("div", { className: "wb-loading" }, "加载中…");
			else if (data === null) body = (0, react.createElement)("div", { className: "wb-loading" }, "无内容");
			else if (data.kind === "text") body = isMarkdown ? (0, react.createElement)("div", { className: "wb-md" }, markdownToReact(data.content ?? "")) : (0, react.createElement)(CodeView, { content: data.content ?? "" });
			else if (data.kind === "image") body = (0, react.createElement)("div", { className: "wb-img-wrap" }, (0, react.createElement)("img", {
				className: "wb-img",
				alt: path,
				src: "data:" + data.mime + ";base64," + data.base64
			}));
			else if (data.kind === "dir") body = (0, react.createElement)("div", { className: "wb-dir" }, (0, react.createElement)("div", { className: "wb-note" }, "目录（" + (data.entries ?? []).length + " 项）"), (data.entries ?? []).map((entry, idx) => (0, react.createElement)("div", {
				key: idx,
				className: "wb-dir-entry"
			}, (0, react.createElement)("span", null, entry.type === "directory" ? "📁" : "📄"), (0, react.createElement)("span", null, entry.name))));
			else if (data.kind === "too-large") body = (0, react.createElement)("div", { className: "wb-error" }, "文件过大（>2MB），已停止读取");
			else if (data.kind === "binary") body = (0, react.createElement)("div", { className: "wb-error" }, "二进制文件，暂不支持预览");
			else body = (0, react.createElement)("div", { className: "wb-error" }, "无法读取文件：" + (data.message ?? "未知错误"));
			return (0, react.createElement)("div", { className: "wb-viewer" }, (0, react.createElement)("div", { className: "wb-viewer-head" }, (0, react.createElement)("button", {
				type: "button",
				className: "wb-back",
				onClick: onBack
			}, "← 返回列表"), (0, react.createElement)("div", { className: "wb-viewer-title" }, (0, react.createElement)("div", { className: "wb-viewer-name" }, extIcon(path) + " " + basename(path)), (0, react.createElement)("div", { className: "wb-viewer-path" }, path)), (0, react.createElement)("button", {
				type: "button",
				className: "wb-refresh",
				onClick: () => setTick((t) => t + 1),
				title: "重新读取"
			}, "刷新")), note !== null && (0, react.createElement)("div", { className: "wb-note" }, note), (0, react.createElement)("div", { className: "wb-viewer-body" }, body));
		}
		/**
		* Root-scoped slots (shell.overlay) have no `useProjection` standard prop,
		* so the panel reads session projections through the sessions service's
		* identity-stable projection faces (useSyncExternalStore style).
		*/
		function useProjectionFace(sessions, sessionId, key) {
			return (0, react.useSyncExternalStore)((0, react.useCallback)((cb) => {
				if (sessionId === void 0) return () => {};
				const face = sessions?.binding?.(sessionId)?.session.projections.faceOf(key);
				if (face === void 0) return () => {};
				return face.subscribe(cb);
			}, [
				sessions,
				sessionId,
				key
			]), (0, react.useCallback)(() => {
				if (sessionId === void 0) return null;
				const face = sessions?.binding?.(sessionId)?.session.projections.faceOf(key);
				return face === void 0 ? null : face.getSnapshot();
			}, [
				sessions,
				sessionId,
				key
			]));
		}
		const GOAL_PHASE_LABEL = {
			active: "进行中",
			paused: "已暂停",
			blocked: "受阻",
			complete: "已完成"
		};
		function WorkbodyPanel(props) {
			useStore();
			const useSessions = props.useSessions;
			const current = useSessions((s) => s === void 0 ? void 0 : s.current);
			const [view, setView] = (0, react.useState)(null);
			const [query, setQuery] = (0, react.useState)("");
			const [tasksOpen, setTasksOpen] = (0, react.useState)(false);
			const [filesOpen, setFilesOpen] = (0, react.useState)(true);
			const cwd = useSessions((s) => s === void 0 || s.byId === void 0 || view === null ? void 0 : s.byId[view.sessionId] && s.byId[view.sessionId].cwd);
			const displayTitle = useSessions((s) => s === void 0 || s.byId === void 0 || view === null ? void 0 : s.byId[view.sessionId] && s.byId[view.sessionId].displayTitle);
			const activeSessionId = view !== null ? view.sessionId : current;
			const todos = useProjectionFace(sessionsService, activeSessionId, "todos");
			const goal = useProjectionFace(sessionsService, activeSessionId, "goal");
			(0, react.useEffect)(() => {
				applySqueeze();
			});
			(0, react.useEffect)(() => {
				const fn = () => {
					if (store.opened !== null) setView({
						sessionId: store.opened.sessionId,
						path: store.opened.path
					});
				};
				store.listeners.add(fn);
				return () => {
					store.listeners.delete(fn);
				};
			}, []);
			(0, react.useEffect)(() => {
				if (current === void 0) return;
				setView((prev) => {
					if (prev !== null && prev.sessionId === current && prev.path === void 0) return prev;
					return { sessionId: current };
				});
			}, [current]);
			(0, react.useEffect)(() => {
				if (!store.drawerOpen) return;
				const onDocClick = (e) => {
					const target = e.target;
					if (target instanceof Element && target.closest(".wb-drawer, .wb-toggle, .wb-set-open, .wb-handle, .wb-chip, .wb-card")) return;
					closeDrawer();
				};
				document.addEventListener("click", onDocClick, true);
				return () => {
					document.removeEventListener("click", onDocClick, true);
				};
			}, [store.drawerOpen]);
			if (!store.drawerOpen) return (0, react.createElement)("button", {
				type: "button",
				className: "wb-handle",
				onClick: () => toggleDrawer(),
				title: "展开侧边栏",
				"aria-label": "展开侧边栏"
			}, (0, react.createElement)("span", { className: "wb-handle-icon" }, "◀"), (0, react.createElement)("span", { className: "wb-handle-text" }, "侧边栏"));
			let body = null;
			if (view === null) body = (0, react.createElement)("div", { className: "wb-drawer-body" }, (0, react.createElement)("div", { className: "wb-empty-small" }, "打开一个会话后，这里会显示任务进程与产出文件。"));
			else if (view.path !== void 0) body = (0, react.createElement)(FileViewer, {
				sessionId: view.sessionId,
				path: view.path,
				cwd,
				onBack: () => {
					clearOpened();
					setView({ sessionId: view.sessionId });
				}
			});
			else {
				const todoList = todos ?? [];
				const total = todoList.length;
				const done = todoList.filter((t) => t.status === "completed").length;
				const doing = todoList.filter((t) => t.status === "in_progress").length;
				const goalView = goal !== null && goal !== void 0 && goal.goal !== void 0 ? goal.goal : void 0;
				let tasksBody = null;
				if (total === 0 && goalView === void 0) tasksBody = (0, react.createElement)("div", { className: "wb-empty-small" }, "暂无任务");
				else {
					const rows = [];
					if (goalView !== void 0) rows.push((0, react.createElement)("div", {
						className: "wb-goal-row",
						key: "goal"
					}, (0, react.createElement)("span", { className: "wb-goal-badge" }, "目标"), (0, react.createElement)("span", { className: "wb-goal-text" }, goalView.objective), (0, react.createElement)("span", { className: "wb-goal-phase wb-goal-phase-" + goalView.phase }, GOAL_PHASE_LABEL[goalView.phase] ?? goalView.phase)));
					for (const [idx, item] of todoList.entries()) {
						const glyph = item.status === "completed" ? "✓" : item.status === "in_progress" ? "●" : "○";
						rows.push((0, react.createElement)("div", {
							className: "wb-task-row wb-task-" + item.status,
							key: "task-" + idx
						}, (0, react.createElement)("span", { className: "wb-task-glyph" }, glyph), (0, react.createElement)("span", { className: "wb-task-text" }, item.content)));
					}
					tasksBody = (0, react.createElement)("div", { className: "wb-sec-body" }, (0, react.createElement)("div", { className: "wb-task-stats" }, "共 " + total + " · 进行中 " + doing + " · 已完成 " + done), rows);
				}
				const files = store.filesBySession.get(view.sessionId) ?? [];
				const q = query.trim().toLowerCase();
				const filtered = q === "" ? files : files.filter((p) => p.toLowerCase().includes(q));
				const filesBody = (0, react.createElement)("div", { className: "wb-sec-body" }, (0, react.createElement)("input", {
					className: "wb-search",
					type: "text",
					placeholder: "搜索文件…",
					value: query,
					onChange: (e) => setQuery(e.target.value)
				}), files.length === 0 ? (0, react.createElement)("div", { className: "wb-empty-small" }, "这个会话还没有产出文件。\n当对话中写入了文件后，它们会出现在这里，点击即可预览。") : (0, react.createElement)("div", { className: "wb-list" }, filtered.map((p) => (0, react.createElement)("button", {
					key: p,
					type: "button",
					className: "wb-file-row",
					onClick: () => setView({
						sessionId: view.sessionId,
						path: p
					})
				}, (0, react.createElement)("span", { className: "wb-file-icon" }, extIcon(p)), (0, react.createElement)("span", { className: "wb-file-meta" }, (0, react.createElement)("span", { className: "wb-file-name" }, basename(p)), (0, react.createElement)("span", { className: "wb-file-path" }, p))))));
				body = (0, react.createElement)("div", { className: "wb-drawer-body" }, (0, react.createElement)("div", { className: "wb-sec" }, (0, react.createElement)(SectionHead, {
					title: "任务进程",
					count: total === 0 ? void 0 : String(total),
					open: tasksOpen,
					onToggle: () => setTasksOpen(!tasksOpen)
				}), tasksOpen ? tasksBody : null), (0, react.createElement)("div", { className: "wb-sec" }, (0, react.createElement)(SectionHead, {
					title: "产物",
					count: files.length === 0 ? void 0 : String(files.length),
					open: filesOpen,
					onToggle: () => setFilesOpen(!filesOpen)
				}), filesOpen ? filesBody : null));
			}
			return (0, react.createElement)("div", {
				className: "wb-drawer",
				tabIndex: 0,
				style: { width: settings.width + "px" },
				onKeyDown: (e) => {
					if (e.key === "Escape") closeDrawer();
				}
			}, (0, react.createElement)("div", { className: "wb-drawer-header" }, (0, react.createElement)("span", { className: "wb-drawer-title" }, "📂 侧边栏"), (0, react.createElement)("span", { className: "wb-drawer-sub" }, displayTitle ?? ""), (0, react.createElement)("button", {
				type: "button",
				className: "wb-close",
				onClick: () => closeDrawer(),
				"aria-label": "关闭侧边栏",
				title: "关闭 (Esc)"
			}, "✕")), body);
		}
		function ChevronIcon(props) {
			return (0, react.createElement)("svg", {
				width: 14,
				height: 14,
				viewBox: "0 0 14 14",
				"aria-hidden": true,
				className: "wb-card-chevron" + (props.open ? " wb-card-chevron-open" : ""),
				fill: "none",
				stroke: "currentColor",
				strokeWidth: 1.4,
				strokeLinecap: "round",
				strokeLinejoin: "round"
			}, (0, react.createElement)("path", { d: "M3.5 5.25L7 8.75L10.5 5.25" }));
		}
		function WorkbodySettings() {
			useStore();
			const [open, setOpen] = (0, react.useState)(false);
			const rows = [];
			if (open) {
				rows.push((0, react.createElement)("div", {
					className: "wb-card-desc",
					key: "desc"
				}, "在对话中点击「产出文件」即可在右侧面板查看文件内容。面板默认关闭，点击会话头部「📂 侧边栏」按钮、消息下的文件标签或右侧边缘的「侧边栏」把手即可打开；点击对话区域会自动收起。"));
				rows.push((0, react.createElement)("div", {
					className: "wb-card-row",
					key: "width"
				}, (0, react.createElement)("label", {
					className: "wb-card-label",
					htmlFor: "wb-set-width"
				}, "面板宽度：" + settings.width + "px"), (0, react.createElement)("input", {
					id: "wb-set-width",
					className: "wb-set-range",
					type: "range",
					min: "320",
					max: "720",
					step: "20",
					value: String(settings.width),
					onChange: (e) => setSettings({ width: Number(e.target.value) })
				})));
				rows.push((0, react.createElement)("div", {
					className: "wb-card-row",
					key: "limit"
				}, (0, react.createElement)("span", { className: "wb-card-label" }, "消息底部显示的文件数："), (0, react.createElement)("div", { className: "wb-set-group" }, [
					3,
					5,
					8,
					10
				].map((n) => (0, react.createElement)("button", {
					key: n,
					type: "button",
					className: "wb-set-pill" + (settings.chipLimit === n ? " wb-set-pill-on" : ""),
					onClick: () => setSettings({ chipLimit: n })
				}, String(n))))));
				rows.push((0, react.createElement)("div", {
					className: "wb-card-row",
					key: "auto"
				}, (0, react.createElement)("label", {
					className: "wb-card-label",
					htmlFor: "wb-set-auto"
				}, "点击文件时自动打开面板"), (0, react.createElement)("input", {
					id: "wb-set-auto",
					type: "checkbox",
					className: "wb-set-check",
					checked: settings.autoOpen,
					onChange: (e) => setSettings({ autoOpen: e.target.checked })
				})));
				rows.push((0, react.createElement)("div", {
					className: "wb-card-row",
					key: "open"
				}, (0, react.createElement)("button", {
					type: "button",
					className: "wb-set-open",
					onClick: () => toggleDrawer()
				}, store.drawerOpen ? "关闭面板" : "打开面板")));
			}
			return (0, react.createElement)("li", { className: "wb-card" + (open ? " wb-card-open" : "") }, (0, react.createElement)("button", {
				type: "button",
				className: "wb-card-head",
				"aria-expanded": open,
				onClick: () => setOpen(!open)
			}, (0, react.createElement)("span", { className: "wb-card-head-text" }, (0, react.createElement)("span", { className: "wb-card-name" }, "侧边栏"), (0, react.createElement)("span", { className: "wb-card-desc" }, "文件侧边栏设置")), (0, react.createElement)(ChevronIcon, { open })), open ? (0, react.createElement)("div", { className: "wb-card-body" }, rows) : null);
		}
		const CSS = `
.wb-toggle { display: inline-flex; align-items: center; gap: 4px; padding: 4px 10px; border-radius: 8px; font-size: 12px; color: var(--dsw-alias-label-secondary, #8a8f98); background: transparent; border: 1px solid transparent; cursor: pointer; transition: all .15s ease; }
.wb-toggle:hover { background: var(--dsw-alias-bg-layer-1, #f5f5f5); color: var(--dsw-alias-label-primary, #1f2329); }
.wb-toggle-active { background: var(--dsw-alias-bg-layer-2, #ececec); color: var(--dsw-alias-brand-primary, #2563eb); border-color: var(--dsw-alias-border-l1, #e5e6eb); }

.wb-row { display: flex; align-items: flex-start; gap: 8px; padding: 2px 16px 10px; flex-wrap: wrap; }
.wb-row-label { font-size: 12px; color: var(--dsw-alias-label-secondary, #8a8f98); line-height: 24px; white-space: nowrap; }
.wb-row-chips { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.wb-chip { display: inline-flex; align-items: center; max-width: 240px; padding: 2px 10px; border-radius: 999px; border: 1px solid var(--dsw-alias-border-l1, #e5e6eb); background: var(--dsw-alias-bg-layer-1, #fafafa); color: var(--dsw-alias-label-primary, #1f2329); font-size: 12px; cursor: pointer; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; transition: all .15s ease; }
.wb-chip:hover { border-color: var(--dsw-alias-brand-primary, #2563eb); color: var(--dsw-alias-brand-primary, #2563eb); background: var(--dsw-alias-bg-overlay, #ffffff); }
.wb-row-more { font-size: 12px; color: var(--dsw-alias-label-secondary, #8a8f98); line-height: 24px; }

.wb-handle { position: fixed; top: 50%; right: 0; transform: translateY(-50%); z-index: 999; pointer-events: auto; display: flex; flex-direction: column; align-items: center; gap: 4px; width: 26px; padding: 14px 0; border: none; border-left: 1px solid var(--dsw-alias-border-l1, #e5e6eb); border-radius: 8px 0 0 8px; background: var(--dsw-alias-bg-layer-1, #fafafa); color: var(--dsw-alias-label-secondary, #8a8f98); cursor: pointer; box-shadow: -4px 0 12px rgba(0, 0, 0, .06); transition: all .15s ease; }
.wb-handle:hover { background: var(--dsw-alias-bg-layer-2, #ececec); color: var(--dsw-alias-brand-primary, #2563eb); }
.wb-handle-icon { font-size: 10px; line-height: 1; }
.wb-handle-text { writing-mode: vertical-rl; font-size: 11px; letter-spacing: 2px; }

.wb-drawer { position: fixed; top: 0; right: 0; bottom: 0; width: 440px; max-width: 94vw; display: flex; flex-direction: column; background: var(--dsw-alias-bg-base, #ffffff); border-left: 1px solid var(--dsw-alias-border-l1, #e5e6eb); box-shadow: -12px 0 32px rgba(0, 0, 0, .10); z-index: 999; pointer-events: auto; animation: wb-slide-in .18s ease; color: var(--dsw-alias-label-primary, #1f2329); font-size: 13px; outline: none; }
@keyframes wb-slide-in { from { transform: translateX(24px); opacity: .4; } to { transform: none; opacity: 1; } }

/* The center conversation column yields its right edge to the drawer (the
   squeeze width is set inline by applySqueeze); easing mirrors the drawer's
   slide-in and is disabled under reduced motion. */
[class*="centerCol"] { transition: margin-right .18s ease; }
@media (prefers-reduced-motion: reduce) {
  [class*="centerCol"] { transition: none; }
  .wb-drawer { animation: none; }
}

.wb-drawer-header { display: flex; align-items: center; gap: 8px; padding: 12px 14px; border-bottom: 1px solid var(--dsw-alias-border-l1, #e5e6eb); flex: none; }
.wb-drawer-title { font-weight: 600; font-size: 14px; white-space: nowrap; }
.wb-drawer-sub { font-size: 12px; color: var(--dsw-alias-label-secondary, #8a8f98); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1; min-width: 0; }
.wb-close { border: none; background: transparent; color: var(--dsw-alias-label-secondary, #8a8f98); cursor: pointer; font-size: 15px; padding: 2px 6px; border-radius: 6px; }
.wb-close:hover { background: var(--dsw-alias-bg-layer-2, #ececec); color: var(--dsw-alias-label-primary, #1f2329); }

.wb-drawer-body { flex: 1; overflow-y: auto; min-height: 0; padding-bottom: 12px; }

.wb-sec { border-bottom: 1px solid var(--dsw-alias-border-l1, #e5e6eb); }
.wb-sec-head { display: flex; align-items: center; gap: 6px; width: 100%; padding: 10px 14px; border: none; background: transparent; cursor: pointer; color: var(--dsw-alias-label-primary, #1f2329); font-size: 13px; font-weight: 600; text-align: left; }
.wb-sec-head:hover { background: var(--dsw-alias-bg-layer-1, #fafafa); }
.wb-sec-chevron { font-size: 10px; color: var(--dsw-alias-label-secondary, #8a8f98); width: 12px; flex: none; }
.wb-sec-title { flex: 1; min-width: 0; }
.wb-sec-count { font-size: 11px; font-weight: 400; color: var(--dsw-alias-label-secondary, #8a8f98); background: var(--dsw-alias-bg-layer-2, #ececec); border-radius: 999px; padding: 1px 8px; }
.wb-sec-body { padding: 4px 12px 12px; }

.wb-task-stats { font-size: 12px; color: var(--dsw-alias-label-secondary, #8a8f98); margin: 4px 2px 8px; }
.wb-goal-row { display: flex; align-items: flex-start; gap: 8px; padding: 6px 8px; border-radius: 8px; background: var(--dsw-alias-bg-layer-1, #fafafa); border: 1px solid var(--dsw-alias-border-l1, #e5e6eb); margin-bottom: 8px; }
.wb-goal-badge { flex: none; font-size: 11px; color: var(--dsw-alias-brand-primary, #2563eb); border: 1px solid var(--dsw-alias-border-l1, #e5e6eb); border-radius: 6px; padding: 1px 6px; margin-top: 1px; }
.wb-goal-text { flex: 1; min-width: 0; font-size: 12px; line-height: 1.6; overflow-wrap: anywhere; }
.wb-goal-phase { flex: none; font-size: 11px; border-radius: 999px; padding: 1px 8px; margin-top: 1px; white-space: nowrap; }
.wb-goal-phase-active { color: var(--dsw-alias-state-success-primary, #16a34a); background: color-mix(in srgb, var(--dsw-alias-state-success-primary, #16a34a) 12%, transparent); }
.wb-goal-phase-paused { color: var(--dsw-alias-state-warn-primary, #d97706); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary, #d97706) 12%, transparent); }
.wb-goal-phase-blocked { color: var(--dsw-alias-state-error-primary, #dc2626); background: color-mix(in srgb, var(--dsw-alias-state-error-primary, #dc2626) 12%, transparent); }
.wb-goal-phase-complete { color: var(--dsw-alias-label-secondary, #8a8f98); background: var(--dsw-alias-bg-layer-2, #ececec); }
.wb-task-row { display: flex; align-items: flex-start; gap: 8px; padding: 5px 8px; border-radius: 6px; font-size: 12px; line-height: 1.5; }
.wb-task-row:hover { background: var(--dsw-alias-bg-layer-1, #fafafa); }
.wb-task-glyph { flex: none; width: 14px; text-align: center; margin-top: 1px; }
.wb-task-completed .wb-task-glyph { color: var(--dsw-alias-state-success-primary, #16a34a); }
.wb-task-completed .wb-task-text { color: var(--dsw-alias-label-secondary, #8a8f98); text-decoration: line-through; }
.wb-task-in_progress .wb-task-glyph { color: var(--dsw-alias-brand-primary, #2563eb); }
.wb-task-pending .wb-task-glyph { color: var(--dsw-alias-label-secondary, #8a8f98); }
.wb-task-text { flex: 1; min-width: 0; overflow-wrap: anywhere; }

.wb-search { margin: 4px 0 8px; padding: 6px 10px; width: 100%; box-sizing: border-box; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l1, #e5e6eb); background: var(--dsw-alias-bg-layer-1, #fafafa); color: var(--dsw-alias-label-primary, #1f2329); font-size: 12px; outline: none; }
.wb-search:focus { border-color: var(--dsw-alias-brand-primary, #2563eb); }
.wb-list { padding: 0; }
.wb-file-row { display: flex; align-items: center; gap: 8px; width: 100%; padding: 7px 10px; border: none; background: transparent; border-radius: 8px; cursor: pointer; text-align: left; color: var(--dsw-alias-label-primary, #1f2329); }
.wb-file-row:hover { background: var(--dsw-alias-bg-layer-1, #fafafa); }
.wb-file-icon { font-size: 14px; flex: none; }
.wb-file-meta { min-width: 0; flex: 1; display: flex; flex-direction: column; }
.wb-file-name { font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.wb-file-path { font-size: 11px; color: var(--dsw-alias-label-secondary, #8a8f98); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.wb-empty-small { padding: 20px 10px; text-align: center; color: var(--dsw-alias-label-secondary, #8a8f98); font-size: 12px; line-height: 1.8; white-space: pre-line; }

.wb-viewer { display: flex; flex-direction: column; height: 100%; }
.wb-viewer-head { display: flex; align-items: center; gap: 8px; padding: 8px 12px; border-bottom: 1px solid var(--dsw-alias-border-l1, #e5e6eb); flex: none; }
.wb-back { border: 1px solid var(--dsw-alias-border-l1, #e5e6eb); background: var(--dsw-alias-bg-layer-1, #fafafa); color: var(--dsw-alias-label-primary, #1f2329); border-radius: 6px; padding: 3px 8px; font-size: 12px; cursor: pointer; white-space: nowrap; }
.wb-back:hover { border-color: var(--dsw-alias-brand-primary, #2563eb); color: var(--dsw-alias-brand-primary, #2563eb); }
.wb-viewer-title { flex: 1; min-width: 0; }
.wb-viewer-name { font-weight: 600; font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.wb-viewer-path { font-size: 11px; color: var(--dsw-alias-label-secondary, #8a8f98); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.wb-refresh { border: 1px solid var(--dsw-alias-border-l1, #e5e6eb); background: transparent; color: var(--dsw-alias-label-secondary, #8a8f98); border-radius: 6px; padding: 3px 8px; font-size: 12px; cursor: pointer; }
.wb-refresh:hover { color: var(--dsw-alias-label-primary, #1f2329); }
.wb-viewer-body { flex: 1; overflow: auto; min-height: 0; }
.wb-loading { padding: 40px; text-align: center; color: var(--dsw-alias-label-secondary, #8a8f98); }
.wb-note { padding: 8px 12px; font-size: 12px; color: var(--dsw-alias-state-warn-primary, #d97706); background: var(--dsw-alias-bg-layer-1, #fafafa); border-bottom: 1px solid var(--dsw-alias-border-l1, #e5e6eb); }

.wb-code { width: 100%; min-width: 0; padding: 8px 0; }
.wb-code-line { display: flex; align-items: flex-start; gap: 14px; padding: 0 14px; }
.wb-code-line:hover { background: var(--dsw-alias-bg-layer-1, #fafafa); }
.wb-code-num { flex: none; min-width: 34px; text-align: right; color: var(--dsw-alias-label-secondary, #8a8f98); font-size: 12px; line-height: 1.6; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; user-select: none; }
.wb-code-text { flex: 1; min-width: 0; white-space: pre-wrap; overflow-wrap: anywhere; word-break: break-word; font-size: 12px; line-height: 1.6; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; color: var(--dsw-alias-label-primary, #1f2329); }

.wb-md { padding: 14px 18px; line-height: 1.75; font-size: 13px; word-break: break-word; }
.wb-md h1 { font-size: 20px; } .wb-md h2 { font-size: 17px; } .wb-md h3 { font-size: 15px; } .wb-md h4 { font-size: 14px; }
.wb-md h1, .wb-md h2, .wb-md h3, .wb-md h4 { margin: 14px 0 8px; font-weight: 600; }
.wb-md p { margin: 8px 0; }
.wb-md code { background: var(--dsw-alias-bg-layer-2, #ececec); border-radius: 4px; padding: 1px 5px; font-size: 12px; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
.wb-md pre { background: var(--dsw-alias-bg-layer-1, #fafafa); border: 1px solid var(--dsw-alias-border-l1, #e5e6eb); border-radius: 8px; padding: 10px 12px; overflow-x: auto; }
.wb-md pre code { background: transparent; padding: 0; white-space: pre-wrap; overflow-wrap: anywhere; word-break: break-word; }
.wb-md ul, .wb-md ol { margin: 8px 0; padding-left: 22px; }
.wb-md li { margin: 3px 0; }
.wb-md a { color: var(--dsw-alias-brand-primary, #2563eb); }
.wb-md blockquote { margin: 8px 0; padding: 2px 12px; border-left: 3px solid var(--dsw-alias-border-l2, #d0d3d9); color: var(--dsw-alias-label-secondary, #8a8f98); }
.wb-md hr { border: none; border-top: 1px solid var(--dsw-alias-border-l1, #e5e6eb); margin: 14px 0; }
.wb-img-wrap { padding: 16px; text-align: center; }
.wb-img { max-width: 100%; border-radius: 8px; }
.wb-error { padding: 32px 20px; text-align: center; color: var(--dsw-alias-state-error-primary, #dc2626); font-size: 12px; line-height: 1.8; }
.wb-dir-entry { display: flex; align-items: center; gap: 8px; padding: 6px 12px; font-size: 12px; color: var(--dsw-alias-label-primary, #1f2329); }

.wb-card { list-style: none; border: 1px solid var(--dsw-alias-border-l2, #d0d3d9); border-radius: 12px; background: var(--dsw-alias-bg-layer-3, #ffffff); transition: border-color .16s, background .16s; }
.wb-card:hover { border-color: var(--dsw-alias-label-dimmed, #a8abb2); }
.wb-card-open { background: var(--dsw-alias-bg-layer-2, #ececec); border-color: var(--dsw-alias-label-dimmed, #a8abb2); }
.wb-card-head { width: 100%; appearance: none; border: 0; background: none; font: inherit; color: inherit; text-align: left; cursor: pointer; display: flex; align-items: center; gap: 12px; padding: 14px 16px; border-radius: 12px; }
.wb-card-head:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary, #2563eb); outline-offset: -2px; }
.wb-card-head-text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
.wb-card-name { font-size: 15px; font-weight: 600; line-height: 1.4; color: var(--dsw-alias-label-primary, #1f2329); }
.wb-card-desc { font-size: 13px; line-height: 1.5; color: var(--dsw-alias-label-tertiary, #6b7280); }
.wb-card-chevron { flex: none; color: var(--dsw-alias-label-tertiary, #6b7280); transition: transform .16s; }
.wb-card-chevron-open { transform: rotate(180deg); }
.wb-card-body { border-top: 1px solid var(--dsw-alias-border-l2, #d0d3d9); margin: 0 16px; padding: 12px 0 8px; display: flex; flex-direction: column; gap: 12px; }
.wb-card-desc { font-size: 12px; line-height: 1.5; color: var(--dsw-alias-label-tertiary, #6b7280); }
.wb-card-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.wb-card-label { font-size: 13px; line-height: 1.5; color: var(--dsw-alias-label-primary, #1f2329); white-space: nowrap; }
.wb-set-range { flex: 1; max-width: 240px; accent-color: var(--dsw-alias-brand-primary, #2563eb); }
.wb-set-group { display: flex; gap: 6px; }
.wb-set-pill { border: 1px solid var(--dsw-alias-border-l2, #d0d3d9); background: none; color: var(--dsw-alias-label-secondary, #8a8f98); border-radius: 8px; padding: 4px 10px; font-size: 13px; line-height: 1.5; cursor: pointer; }
.wb-set-pill:hover { color: var(--dsw-alias-label-primary, #1f2329); border-color: var(--dsw-alias-label-dimmed, #a8abb2); }
.wb-set-pill-on { border-color: var(--dsw-alias-label-primary, #1f2329); color: var(--dsw-alias-label-primary, #1f2329); background: var(--dsw-alias-bg-layer-3, #ffffff); }
.wb-set-check { accent-color: var(--dsw-alias-brand-primary, #2563eb); }
.wb-set-open { appearance: none; border: 1px solid var(--dsw-alias-border-l2, #d0d3d9); border-radius: 8px; padding: 5px 14px; font: inherit; font-size: 13px; line-height: 1.5; background: none; color: var(--dsw-alias-label-secondary, #8a8f98); cursor: pointer; }
.wb-set-open:hover { color: var(--dsw-alias-label-primary, #1f2329); border-color: var(--dsw-alias-label-dimmed, #a8abb2); }
`;
		/** Mount the sidebar-preview browser half. */
		function apply(ctx) {
			sessionsService = ctx.get("sessions");
			const style = document.createElement("style");
			style.dataset.plugin = "sidebar-preview";
			style.textContent = CSS;
			document.head.appendChild(style);
			ctx.effect(() => () => {
				style.remove();
			}, "sidebar-preview: stylesheet");
			ctx.effect(() => ctx.conversationEvents.register(WORKBODY_DEFINITION), "sidebar-preview: definition");
			ctx.slots.inject("conversation.chat.turnTail", () => ctx.slots.register({
				name: "conversation.chat.turnTail",
				priority: -1,
				select: selectWorkbodyFiles
			}, WorkbodyFilesRow));
			ctx.slots.inject("conversation.session.header.actions", () => ctx.slots.register({
				name: "conversation.session.header.actions",
				id: "sidebar-preview-toggle",
				order: 30,
				label: () => "侧边栏"
			}, WorkbodyToggle));
			ctx.slots.inject("shell.overlay", () => ctx.slots.register({
				name: "shell.overlay",
				id: "sidebar-preview-panel",
				order: 100
			}, WorkbodyPanel));
			ctx.slots.inject("settings.plugin.item", () => ctx.slots.register({
				name: "settings.plugin.item",
				id: "sidebar-preview",
				order: 30,
				label: () => "侧边栏"
			}, WorkbodySettings));
		}
		//#endregion
		exports.apply = apply;
		exports.inject = inject;
		return module.exports;
	}
});

//# sourceMappingURL=client.js.map