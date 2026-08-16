/**
 * Host half of dsh-sidebar-preview: serves file contents to the browser
 * sidebar panel through the DSH fs service, so reads honour the sandbox
 * policy of the deployment.
 *
 * Route family: GET /sidebar-preview/read?path=<p>&cwd=<c>
 * Returns { kind, path, content?, base64?, mime?, entries?, size?, truncated?, message? }
 */

import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Context } from '@deepseek-ai/cordis'
import type { WebRoute } from '@deepseek-ai/dsh-host-webserver'
import type { FileSystem, FsTarget } from '@deepseek-ai/dsh-fs'

/** Required host services. */
export const inject = ['webServer']

export const READ_PREFIX = '/sidebar-preview/read'

const TEXT_CAP = 300000
const MAX_FILE = 2 * 1024 * 1024
const IMAGE_EXT = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'ico', 'avif'])
const IMAGE_MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  bmp: 'image/bmp',
  ico: 'image/x-icon',
  avif: 'image/avif',
}

function extOf(path: string): string {
  const at = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'))
  const base = at === -1 ? path : path.slice(at + 1)
  const dot = base.lastIndexOf('.')
  return dot === -1 ? '' : base.slice(dot + 1).toLowerCase()
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + chunk)))
  }
  return btoa(binary)
}

function writeJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'referrer-policy': 'no-referrer' })
  res.end(JSON.stringify(body))
}

/** Localhost-only guard: the GUI origin and nothing else. */
function isTrustedRequest(req: IncomingMessage): boolean {
  const address = req.socket.remoteAddress
  if (address !== '127.0.0.1' && address !== '::1' && address !== '::ffff:127.0.0.1') return false
  if (req.headers['sec-fetch-site'] === 'cross-site') return false
  return true
}

async function readFile(fs: FileSystem, path: string, cwd: string | undefined): Promise<unknown> {
  try {
    const target: FsTarget = await fs.resolve(path, cwd === undefined ? undefined : { cwd })
    const info = await fs.stat(target)
    if (info === undefined) return { kind: 'error', path, message: 'file not found' }
    const display = typeof target.displayPath === 'string' ? target.displayPath : path
    if (info.type === 'directory') {
      const entries = await fs.listDir(target)
      return {
        kind: 'dir',
        path: display,
        entries: entries.map(e => ({ name: e.name, type: e.type, size: e.size })),
      }
    }
    if (info.type !== 'file') return { kind: 'error', path: display, message: 'not a regular file' }
    const size = info.size
    if (size !== undefined && size > MAX_FILE) {
      return { kind: 'too-large', path: display, size }
    }
    if (size !== undefined && size > TEXT_CAP) {
      const bytes = await fs.readBytes(target, undefined, TEXT_CAP)
      const text = new TextDecoder('utf-8').decode(bytes)
      return { kind: 'text', path: display, content: text, truncated: true, size }
    }
    try {
      const text = await fs.readText(target)
      return { kind: 'text', path: display, content: text, truncated: false, size }
    } catch {
      const ext = extOf(path)
      if (IMAGE_EXT.has(ext)) {
        const bytes = await fs.readBytes(target, undefined, MAX_FILE)
        return {
          kind: 'image',
          path: display,
          mime: IMAGE_MIME[ext],
          base64: bytesToBase64(bytes),
          size,
        }
      }
      return { kind: 'binary', path: display, size }
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return { kind: 'error', path, message }
  }
}

/** Mount the sidebar-preview host half. */
export function apply(ctx: Context): void {
  const routes: WebRoute[] = [{
    kind: 'exact',
    path: READ_PREFIX,
    handler: async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
      if (!isTrustedRequest(req)) {
        writeJson(res, 403, { kind: 'error', message: 'forbidden' })
        return
      }
      if (req.method !== 'GET') {
        writeJson(res, 405, { kind: 'error', message: `method not allowed: ${req.method}` })
        return
      }
      const fs = ctx.get('fs') as FileSystem | undefined
      if (fs === undefined) {
        writeJson(res, 503, { kind: 'error', message: 'filesystem service unavailable' })
        return
      }
      const requestUrl = new URL(req.url ?? '/', 'http://127.0.0.1')
      const path = requestUrl.searchParams.get('path') ?? ''
      if (path === '') {
        writeJson(res, 400, { kind: 'error', message: 'missing path' })
        return
      }
      const cwd = requestUrl.searchParams.get('cwd')
      const payload = await readFile(fs, path, cwd === null || cwd === '' ? undefined : cwd)
      writeJson(res, 200, payload)
    },
  }]

  for (const route of routes) {
    ctx.effect(() => ctx.webServer.register(route))
  }
}

export { READ_PREFIX }
