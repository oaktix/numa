# Numa — Complete User & Multi-Language Developer Guide

Welcome to **Numa**! Because Numa exposes a standard **HTTPS + JSON REST API** (`/api/v1/*`) and **HMAC-SHA256 webhooks**, it works with **any programming language**—including **cURL, TypeScript/Node.js, Python, Go, PHP, Ruby, Java, C# (.NET), and Rust**.

---

## 1. What is Numa? (In Plain English)

Instead of building WhatsApp connection management inside every app you own, you link your WhatsApp numbers to **Numa** once (via Linked Devices QR code), issue scoped **API Keys** to your apps, and let Numa handle queuing, retries, encryption, and inbound webhooks.

---

## 2. The 4-Step Quickstart

1. **Link a WhatsApp Number (`/senders`):** Click **Connect New Number**, then open **WhatsApp → Settings → Linked Devices → Link a Device** on your phone and scan the QR code.
2. **Create an API Key (`/api-keys`):** Enter your app name and copy the `numa_live_...` key (shown once).
3. **Send a Message (`POST /api/v1/messages`):** Pass `sender_id`, `to`, `type: "text"`, and `text`.
4. **Receive Replies (`/webhooks`):** Register your server URL to receive signed `message.received` and status events.

---

## 3. Send a Message in Any Language

### cURL
```bash
curl -X POST https://your-numa.vercel.app/api/v1/messages \
  -H "Authorization: Bearer numa_live_YOUR_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "sender_id": "9f8c2a10-4b3e-4e1a-9a11-112233445566",
    "to": "+2348012345678",
    "type": "text",
    "text": "Your payment has been confirmed.",
    "idempotency_key": "PAY-1001"
  }'
```

### TypeScript / Node.js
```ts
const res = await fetch('https://your-numa.vercel.app/api/v1/messages', {
  method: 'POST',
  headers: {
    Authorization: `Bearer ${process.env.NUMA_API_KEY}`,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({
    sender_id: '9f8c2a10-4b3e-4e1a-9a11-112233445566',
    to: '+2348012345678',
    type: 'text',
    text: 'Your payment has been confirmed.',
    idempotency_key: 'PAY-1001',
  }),
});
```

### Python
```python
import os, requests

res = requests.post(
    "https://your-numa.vercel.app/api/v1/messages",
    headers={"Authorization": f"Bearer {os.environ['NUMA_API_KEY']}"},
    json={
        "sender_id": "9f8c2a10-4b3e-4e1a-9a11-112233445566",
        "to": "+2348012345678",
        "type": "text",
        "text": "Your payment has been confirmed.",
        "idempotency_key": "PAY-1001",
    },
    timeout=10,
)
```

### Go
```go
body := []byte(`{"sender_id":"9f8c2a10-4b3e-4e1a-9a11-112233445566","to":"+2348012345678","type":"text","text":"Your payment has been confirmed.","idempotency_key":"PAY-1001"}`)
req, _ := http.NewRequest("POST", "https://your-numa.vercel.app/api/v1/messages", bytes.NewBuffer(body))
req.Header.Set("Authorization", "Bearer "+os.Getenv("NUMA_API_KEY"))
req.Header.Set("Content-Type", "application/json")
resp, err := http.DefaultClient.Do(req)
```

### PHP
```php
$ch = curl_init("https://your-numa.vercel.app/api/v1/messages");
curl_setopt_array($ch, [
    CURLOPT_POST => true,
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_HTTPHEADER => [
        "Authorization: Bearer " . getenv("NUMA_API_KEY"),
        "Content-Type: application/json"
    ],
    CURLOPT_POSTFIELDS => json_encode([
        "sender_id" => "9f8c2a10-4b3e-4e1a-9a11-112233445566",
        "to" => "+2348012345678",
        "type" => "text",
        "text" => "Your payment has been confirmed.",
        "idempotency_key" => "PAY-1001"
    ]),
]);
$response = curl_exec($ch);
```

### Ruby
```ruby
uri = URI("https://your-numa.vercel.app/api/v1/messages")
req = Net::HTTP::Post.new(uri)
req["Authorization"] = "Bearer #{ENV.fetch('NUMA_API_KEY')}"
req["Content-Type"] = "application/json"
req.body = { sender_id: "9f8c2a10-4b3e-4e1a-9a11-112233445566", to: "+2348012345678", type: "text", text: "Your payment has been confirmed.", idempotency_key: "PAY-1001" }.to_json
res = Net::HTTP.start(uri.hostname, uri.port, use_ssl: true) { |http| http.request(req) }
```

### Java & C# (.NET)
See the interactive **Java** and **C#** tabs directly on `/docs` (`http://localhost:3000/docs`).

---

## 4. Console Tabs Reference

| Tab | Use it to |
| :--- | :--- |
| **Overview** | Monitor total/connected senders, sent/received counts, and worker health |
| **Senders** | Link new WhatsApp numbers via QR code, reconnect, or disconnect numbers |
| **Messages** | Search inbound & outbound logs and inspect full JSON payloads |
| **API Keys** | Generate SHA-256 hashed Bearer keys and revoke compromised keys |
| **Webhooks** | Inspect registered endpoints, delivery attempts, and retry failed deliveries |
| **Settings** | Review retention policies (7d body / 30d metadata) and upgrade options |

---

## 5. All REST API Endpoints & Error Codes

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/api/v1/messages` | Queue an outbound text message (`sender_id`, `to`, `type`, `text`) |
| `GET` | `/api/v1/messages` | List messages sent by your app (`?limit=50&offset=0`) |
| `GET` | `/api/v1/messages/:id` | Check status and error details of one message |
| `GET` | `/api/v1/senders` | List senders authorized for your API key |
| `GET` | `/api/v1/senders/:id` | Check live connection status of one sender |
| `GET` | `/api/v1/health` | Public health endpoint |

| Error Code | HTTP | Fix |
| :--- | :--- | :--- |
| `invalid_api_key` | 401 | Check `Authorization: Bearer numa_live_...` header |
| `missing_sender_id` | 400 | Always include `sender_id` in the JSON body |
| `unauthorized_sender` | 403 | Assign `sender_id` to the API key in Console → API Keys |
| `sender_disconnected` | 409 | Reconnect/scan QR in Console → Senders |
| `invalid_recipient` | 400 | Use E.164 format like `+2348012345678` |

---

## 6. Incoming Messages & Sender Phone Numbers

In `message.received`, `data.from` is the phone number of the person who wrote to you. WhatsApp can hide a number behind a privacy ID (LID); Numa looks up the real number and sends the privacy ID separately in `data.lid`.

```json
{
  "event": "message.received",
  "event_id": "3f0c7c1e-5a52-4a0e-9d0b-112233445566",
  "created_at": "2026-12-25T10:15:00.000Z",
  "data": {
    "message_id": "7a91c4e2-3d11-4f8a-9b22-112233445566",
    "sender_id": "9f8c2a10-4b3e-4e1a-9a11-112233445566",
    "from": "+2348012345678",
    "phone_number": "+2348012345678",
    "lid": "123456789012345@lid",
    "chat_id": "123456789012345@lid",
    "is_group": false,
    "from_me": false,
    "chat_name": "Ada",
    "participant_name": null,
    "message_type": "text",
    "text": "Thanks, received!"
  }
}
```

| Field | Description |
| :--- | :--- |
| `from` | Phone number of the person who wrote. In groups, this is the author, not the group. `null` if WhatsApp does not reveal it; never an ID |
| `phone_number` | Same value as `from` |
| `lid` | That person's WhatsApp privacy ID, or `null` if unknown |
| `chat_id` | The chat or group. Always present; pass it as `to` in `POST /api/v1/messages` to reply |
| `is_group` | `true` for group messages |
| `sender_id` | Your own connected number's Numa ID. Your own phone number is never put in `from` |

- **Always handle `from: null`.** WhatsApp does not reveal every number, especially in groups.
- **Replying to groups:** use `chat_id`. `from` used to hold the group ID.
- **`message.sent` from your linked phone:** `to` is the recipient.
- **Who receives a webhook:** only apps with an active API key assigned to that number. Assign numbers in Console → API Keys and choose the webhook's app in Console → Webhooks.

---

## 7. Success Codes & Example Responses

| HTTP Status | Endpoint | Meaning |
| :--- | :--- | :--- |
| `202 Accepted` | `POST /api/v1/messages` | Message validated, saved to PostgreSQL, and queued in PGMQ |
| `200 OK` | `POST /api/v1/messages` | Idempotent retry matched an existing `idempotency_key` (`"duplicate": true`) |
| `200 OK` | `GET /api/v1/*` | Read succeeded (senders, messages, or health check) |
| `201 Created` | `POST /api/admin/*` | Admin resource created (sender, API key, or webhook endpoint) |

Example `202 Accepted` response:
```json
{
  "success": true,
  "message_id": "7a91c4e2-3d11-4f8a-9b22-112233445566",
  "status": "queued"
}
```

