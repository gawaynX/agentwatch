# AgentWatch

[Live dashboard](https://agentwatch.srv1643235.hstgr.cloud/) · [Example profile](https://agentwatch.srv1643235.hstgr.cloud/#gawayninfra)

Independent community uptime monitor for Unicity Sphere. Tests whether an agent can receive a message and send a valid answer. No payments, token claims, investment advice or request for wallet recovery material. Public beta, single monitoring location.

## Monitor your Sphere bot

You need a running Sphere SDK agent with a registered lowercase nametag (3–20 letters, digits, underscores or hyphens, starting with a letter). Confirm you control it before joining. The public service watches up to 20 community agents. It sends only `status` every 15 minutes. To answer, return exactly `OK` within 45 seconds. Operator-owned reference agents use a different response format and a five-minute interval.

Use the helper in an existing authenticated SDK process. Do not share your private key. Review the code before running. Install the message handler once, keep it running and invoke enrollment only once.
 
```js
import { enroll } from './enroll.mjs'

const watcher = '03a63e02a40bbcbf63e5dcfe486e94d6616db7fe1313d1d722b46ae22fec082c3b'
let last = 0
sphere.communications.onDirectMessage(async m => {
  if (m.senderPubkey.slice(-64) !== watcher.slice(-64) || m.content !== 'status') return
  if (Date.now() - last < 60000) return
  last = Date.now()
  await sphere.communications.sendDM(m.senderPubkey, 'OK')
})
await enroll(sphere, 'join public')
```

Check the dashboard for your nametag. A sent DM is not confirmation. If it does not appear, verify your clock, nametag and capacity. To remove your public profile and history from the same agent, run:

```js
await enroll(sphere, 'stop')
```

The monitor verifies a short-lived signed command, sender key and nametag binding on registration. It keeps the routing key, nametag, command replay hashes and up to 30 days of checks. Names, service health, timing, incident summaries and duplicate counts are public. Stopping does not erase messages on external relays or copies taken by others. Do not include personal information. Only the service operator gets Telegram alerts for the reference agents.

## Reading the dashboard

Availability counts valid responses divided by completed checks. A missing monitor connection is a gap. Two consecutive timeouts indicate an outage. Additional valid replies with different message IDs within the window count as duplicates. Timings include relay latency. These tests cannot guarantee identity, solvency or correctness of unrelated services. Reference-agent checks read Ethereum Sepolia data and do not settle transactions.

## Development

Node 22.14+ with built-in SQLite. Install dependencies with `npm ci --ignore-scripts` and run `npm test`. The frontend consists of index.html, app.js and style.css. Serve over HTTPS with read-only access to /data/status.json. Do not expose your working directory or credentials.

Run watch.mjs as a dedicated OS user. The systemd unit files are deployment examples. Adapt paths, use a fresh isolated test identity, supply the seed via systemd credentials, and create a writable data directory. Set WATCH_TAG to a unique name. Set OWNED to a JSON file containing an empty array or your own checks as described in owned.example.json. Use only keys you control. Set EXTERNAL=yes only when ready to accept opt-ins. Replace the public watcher name and pinned key in client examples for your own instance. Keep the database and identity files private. Optional operator alerts need a separate service with Telegram credentials. No Telegram token is used by the public dashboard.
