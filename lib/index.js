//#region src/index.ts
/** Required host services. */
const inject = ["webServer"];
const READ_PREFIX = "/sidebar-preview/read";
const TEXT_CAP = 3e5;
const MAX_FILE = 2097152;
const IMAGE_EXT = /* @__PURE__ */ new Set([
	"png",
	"jpg",
	"jpeg",
	"gif",
	"webp",
	"svg",
	"bmp",
	"ico",
	"avif"
]);
const IMAGE_MIME = {
	png: "image/png",
	jpg: "image/jpeg",
	jpeg: "image/jpeg",
	gif: "image/gif",
	webp: "image/webp",
	svg: "image/svg+xml",
	bmp: "image/bmp",
	ico: "image/x-icon",
	avif: "image/avif"
};
function extOf(path) {
	const at = Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\"));
	const base = at === -1 ? path : path.slice(at + 1);
	const dot = base.lastIndexOf(".");
	return dot === -1 ? "" : base.slice(dot + 1).toLowerCase();
}
function bytesToBase64(bytes) {
	let binary = "";
	const chunk = 32768;
	for (let i = 0; i < bytes.length; i += chunk) binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + chunk)));
	return btoa(binary);
}
function writeJson(res, status, body) {
	res.writeHead(status, {
		"content-type": "application/json; charset=utf-8",
		"referrer-policy": "no-referrer"
	});
	res.end(JSON.stringify(body));
}
/** Localhost-only guard: the GUI origin and nothing else. */
function isTrustedRequest(req) {
	const address = req.socket.remoteAddress;
	if (address !== "127.0.0.1" && address !== "::1" && address !== "::ffff:127.0.0.1") return false;
	if (req.headers["sec-fetch-site"] === "cross-site") return false;
	return true;
}
async function readFile(fs, path, cwd) {
	try {
		const target = await fs.resolve(path, cwd === void 0 ? void 0 : { cwd });
		const info = await fs.stat(target);
		if (info === void 0) return {
			kind: "error",
			path,
			message: "file not found"
		};
		const display = typeof target.displayPath === "string" ? target.displayPath : path;
		if (info.type === "directory") return {
			kind: "dir",
			path: display,
			entries: (await fs.listDir(target)).map((e) => ({
				name: e.name,
				type: e.type,
				size: e.size
			}))
		};
		if (info.type !== "file") return {
			kind: "error",
			path: display,
			message: "not a regular file"
		};
		const size = info.size;
		if (size !== void 0 && size > MAX_FILE) return {
			kind: "too-large",
			path: display,
			size
		};
		if (size !== void 0 && size > TEXT_CAP) {
			const bytes = await fs.readBytes(target, void 0, TEXT_CAP);
			return {
				kind: "text",
				path: display,
				content: new TextDecoder("utf-8").decode(bytes),
				truncated: true,
				size
			};
		}
		try {
			return {
				kind: "text",
				path: display,
				content: await fs.readText(target),
				truncated: false,
				size
			};
		} catch {
			const ext = extOf(path);
			if (IMAGE_EXT.has(ext)) {
				const bytes = await fs.readBytes(target, void 0, MAX_FILE);
				return {
					kind: "image",
					path: display,
					mime: IMAGE_MIME[ext],
					base64: bytesToBase64(bytes),
					size
				};
			}
			return {
				kind: "binary",
				path: display,
				size
			};
		}
	} catch (error) {
		return {
			kind: "error",
			path,
			message: error instanceof Error ? error.message : String(error)
		};
	}
}
/** Mount the sidebar-preview host half. */
function apply(ctx) {
	const routes = [{
		kind: "exact",
		path: READ_PREFIX,
		handler: async (req, res) => {
			if (!isTrustedRequest(req)) {
				writeJson(res, 403, {
					kind: "error",
					message: "forbidden"
				});
				return;
			}
			if (req.method !== "GET") {
				writeJson(res, 405, {
					kind: "error",
					message: `method not allowed: ${req.method}`
				});
				return;
			}
			const fs = ctx.get("fs");
			if (fs === void 0) {
				writeJson(res, 503, {
					kind: "error",
					message: "filesystem service unavailable"
				});
				return;
			}
			const requestUrl = new URL(req.url ?? "/", "http://127.0.0.1");
			const path = requestUrl.searchParams.get("path") ?? "";
			if (path === "") {
				writeJson(res, 400, {
					kind: "error",
					message: "missing path"
				});
				return;
			}
			const cwd = requestUrl.searchParams.get("cwd");
			writeJson(res, 200, await readFile(fs, path, cwd === null || cwd === "" ? void 0 : cwd));
		}
	}];
	for (const route of routes) ctx.effect(() => ctx.webServer.register(route));
}
//#endregion
export { READ_PREFIX, apply, inject };
