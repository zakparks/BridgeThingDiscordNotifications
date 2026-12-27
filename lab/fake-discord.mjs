// A pretend Discord for the lab: the desktop app's local socket, and its picture server.
// POST a NOTIFICATION_CREATE payload to http://127.0.0.1:47400/ to make a message arrive.
import { Buffer } from 'node:buffer'
import { readFileSync, rmSync } from 'node:fs'
import http from 'node:http'
import https from 'node:https'
import net from 'node:net'
import process from 'node:process'

const SOCKET = `${process.env.XDG_RUNTIME_DIR}/discord-ipc-0`
const clients = new Set()
const frame = (op, data) => {
  const body = Buffer.from(JSON.stringify(data))
  const head = Buffer.alloc(8)
  head.writeInt32LE(op, 0)
  head.writeInt32LE(body.length, 4)
  return Buffer.concat([head, body])
}

rmSync(SOCKET, { force: true })
net.createServer((socket) => {
  let buffer = Buffer.alloc(0)
  socket.on('error', () => {})
  socket.on('close', () => clients.delete(socket))
  socket.on('data', (chunk) => {
    buffer = Buffer.concat([buffer, chunk])
    while (buffer.length >= 8 && buffer.length >= 8 + buffer.readInt32LE(4)) {
      const end = 8 + buffer.readInt32LE(4)
      const op = buffer.readInt32LE(0)
      const m = JSON.parse(buffer.subarray(8, end).toString())
      buffer = buffer.subarray(end)
      if (op === 0) socket.write(frame(1, { cmd: 'DISPATCH', evt: 'READY', data: {} }))
      else if (op === 1) {
        socket.write(frame(1, { cmd: m.cmd, evt: null, nonce: m.nonce, data: {} }))
        if (m.cmd === 'SUBSCRIBE') clients.add(socket)
      }
    }
  })
}).listen(SOCKET)

http.createServer((req, res) => {
  const chunks = []
  req.on('data', (c) => chunks.push(c))
  req.on('end', () => {
    if (req.method === 'POST') {
      const data = JSON.parse(Buffer.concat(chunks).toString())
      for (const c of clients) c.write(frame(1, { cmd: 'DISPATCH', evt: 'NOTIFICATION_CREATE', data }))
    }
    res.end(String(clients.size))
  })
}).listen(47400, '127.0.0.1')

// cdn.discordapp.com points here in the container's hosts file.
const tls = { key: readFileSync('/tmp/key.pem'), cert: readFileSync('/tmp/cert.pem') }
https.createServer(tls, (req, res) => {
  const name = new URL(req.url, 'https://x').pathname.split('/').pop()
  try {
    const body = readFileSync(`/tmp/art/${name.replace(/\.\w+$/, '')}.png`)
    res.writeHead(200, { 'content-type': 'image/png' }).end(body)
  } catch {
    res.writeHead(404).end()
  }
}).listen(443, '127.0.0.1')
