import { asJson, defineExtension, json } from '@bridgething/extension'
declare const Deno: any
defineExtension({
  start(ctx: any) {
    const socks = new Set<any>(), events: any[] = []
    const say = (e: any) => { events.push({ at: Date.now(), ...e }); ctx.log.info(JSON.stringify(e)) }
    ctx.on('device', (e: any) => say({ type: 'device-' + e.type, active: e.device.active }))
    Deno.serve({ port: 47391, hostname: '127.0.0.1', onListen() {} }, async (req: Request) => {
      const url = new URL(req.url)
      if (req.headers.get('upgrade') === 'websocket') {
        const headers = [...req.headers.keys()]
        if (req.headers.has('origin')) { say({ type: 'refused-origin' }); return new Response('no', { status: 403 }) }
        const { socket, response } = Deno.upgradeWebSocket(req)
        socket.onopen = () => { socks.add(socket); say({ type: 'ws-open', headers, n: socks.size }) }
        socket.onclose = () => { socks.delete(socket); say({ type: 'ws-close', n: socks.size }) }
        socket.onmessage = (m: any) => { const d = JSON.parse(m.data); say({ ...d, roundTripMs: d.sent ? Date.now() - d.sent : undefined }) }
        return response
      }
      if (url.pathname === '/popup') {
        const bytes = new Uint8Array(await req.arrayBuffer())
        let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768))
        const msg = JSON.stringify({ type: 'popup', id: url.searchParams.get('id'), title: 'Test sender 🎉', body: 'Unicode é & <tags>', sent: Date.now(), image: 'data:image/png;base64,' + btoa(s) })
        const C = 65536, n = Math.ceil(msg.length / C), g = crypto.randomUUID()
        for (const k of socks) for (let i = 0; i < n; i++) k.send(JSON.stringify({ g, i, n, d: msg.slice(i * C, (i + 1) * C) }))
        return new Response(`sent ${msg.length} to ${socks.size}`)
      }
      if (url.pathname === '/forward') { ctx.broadcast(json({ hi: 1 })); return new Response('ok') }
      return Response.json(events)
    })
  }, stop() {}
})
