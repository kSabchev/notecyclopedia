import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { get } from 'node:http'
import type { AddressInfo } from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { brotliCompressSync, brotliDecompressSync, gunzipSync, gzipSync } from 'node:zlib'
import express from 'express'
import { errorHandler } from './http'
import { webFiles } from './web-files'

test('built files are sent compressed when the browser accepts it, and as they are otherwise', async (t) => {
  const dist = await mkdtemp(path.join(os.tmpdir(), 'nc-web-'))
  const script = 'console.log("the app")\n'.repeat(100)
  await mkdir(path.join(dist, 'assets'))
  await writeFile(path.join(dist, 'index.html'), '<h1>App</h1>')
  await writeFile(path.join(dist, 'assets/app-1a2b.js'), script)
  await writeFile(path.join(dist, 'assets/app-1a2b.js.br'), brotliCompressSync(script))
  await writeFile(path.join(dist, 'assets/app-1a2b.js.gz'), gzipSync(script))
  await writeFile(path.join(dist, 'assets/small-3c4d.js'), 'x')
  const server = express().use(webFiles(dist)).use(errorHandler).listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(async () => {
    server.close()
    await rm(dist, { recursive: true, force: true })
  })
  // node:http, as fetch would decompress by itself.
  const ask = (url: string, accept?: string) =>
    new Promise<{ status?: number; headers: Record<string, unknown>; body: Buffer }>((resolve, reject) => {
      const { port } = server.address() as AddressInfo
      const headers = accept ? { 'accept-encoding': accept } : {}
      get({ host: '127.0.0.1', port, path: url, headers }, (res) => {
        const chunks: Buffer[] = []
        res.on('data', (c) => chunks.push(c))
        res.on('end', () =>
          resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }),
        )
      }).on('error', reject)
    })

  const brotli = await ask('/assets/app-1a2b.js', 'gzip, deflate, br')
  assert.equal(brotli.headers['content-encoding'], 'br')
  assert.match(String(brotli.headers['content-type']), /javascript/)
  assert.match(String(brotli.headers['cache-control']), /immutable/)
  assert.equal(brotli.headers.vary, 'Accept-Encoding')
  assert.equal(brotliDecompressSync(brotli.body).toString(), script)

  const gzip = await ask('/assets/app-1a2b.js', 'gzip')
  assert.equal(gzip.headers['content-encoding'], 'gzip')
  assert.equal(gunzipSync(gzip.body).toString(), script)

  const plain = await ask('/assets/app-1a2b.js')
  assert.equal(plain.headers['content-encoding'], undefined)
  assert.equal(plain.headers.vary, 'Accept-Encoding')
  assert.equal(plain.body.toString(), script)

  // Too small to have copies, missing, and outside the folder.
  assert.equal((await ask('/assets/small-3c4d.js', 'br')).body.toString(), 'x')
  assert.equal((await ask('/assets/gone.js', 'br')).status, 404)
  assert.notEqual((await ask('/assets/..%2f..%2fetc%2fpasswd', 'br')).status, 200)
  assert.equal((await ask('/lectures', 'br')).body.toString(), '<h1>App</h1>')
})
