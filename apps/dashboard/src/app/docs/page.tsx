'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Check, Copy, Download, FileText, KeyRound, Send, Smartphone, Webhook } from 'lucide-react';
import { PublicNav } from '@/components/PublicNav';
import { PublicFooter } from '@/components/PublicFooter';
import { ClayIcon } from '@/components/ClayIcon';
import { useSmoothScroll } from '@/components/SmoothScrollProvider';

type SendLang = 'curl' | 'typescript' | 'python' | 'go' | 'php' | 'ruby' | 'java' | 'csharp';
type WebhookLang = 'node' | 'python' | 'go' | 'php' | 'ruby' | 'csharp';

const SEND_LANGS: Array<{ id: SendLang; label: string }> = [
  { id: 'curl', label: 'cURL' },
  { id: 'typescript', label: 'TypeScript' },
  { id: 'python', label: 'Python' },
  { id: 'go', label: 'Go' },
  { id: 'php', label: 'PHP' },
  { id: 'ruby', label: 'Ruby' },
  { id: 'java', label: 'Java' },
  { id: 'csharp', label: 'C#' },
];

const WEBHOOK_LANGS: Array<{ id: WebhookLang; label: string }> = [
  { id: 'node', label: 'Node.js / TS' },
  { id: 'python', label: 'Python' },
  { id: 'go', label: 'Go' },
  { id: 'php', label: 'PHP' },
  { id: 'ruby', label: 'Ruby' },
  { id: 'csharp', label: 'C#' },
];

const SEND_SNIPPETS: Record<SendLang, string> = {
  curl: `curl -X POST https://your-numa.vercel.app/api/v1/messages \\
  -H "Authorization: Bearer numa_live_YOUR_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "sender_id": "9f8c2a10-4b3e-4e1a-9a11-112233445566",
    "to": "+2348012345678",
    "type": "text",
    "text": "Your payment has been confirmed.",
    "idempotency_key": "PAY-1001"
  }'`,
  typescript: `const res = await fetch('https://your-numa.vercel.app/api/v1/messages', {
  method: 'POST',
  headers: {
    Authorization: \`Bearer \${process.env.NUMA_API_KEY}\`,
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
const data = await res.json();
console.log(data); // { success: true, message_id: "...", status: "queued" }`,
  python: `import os, requests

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
print(res.json())`,
  go: `package main

import (
	"bytes"
	"fmt"
	"net/http"
	"os"
)

func main() {
	body := []byte(\`{
		"sender_id": "9f8c2a10-4b3e-4e1a-9a11-112233445566",
		"to": "+2348012345678",
		"type": "text",
		"text": "Your payment has been confirmed.",
		"idempotency_key": "PAY-1001"
	}\`)
	req, _ := http.NewRequest("POST", "https://your-numa.vercel.app/api/v1/messages", bytes.NewBuffer(body))
	req.Header.Set("Authorization", "Bearer "+os.Getenv("NUMA_API_KEY"))
	req.Header.Set("Content-Type", "application/json")

	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		panic(err)
	}
	defer resp.Body.Close()
	fmt.Println("Status:", resp.Status)
}`,
  php: `<?php
$ch = curl_init("https://your-numa.vercel.app/api/v1/messages");
$payload = json_encode([
    "sender_id" => "9f8c2a10-4b3e-4e1a-9a11-112233445566",
    "to" => "+2348012345678",
    "type" => "text",
    "text" => "Your payment has been confirmed.",
    "idempotency_key" => "PAY-1001"
]);
curl_setopt_array($ch, [
    CURLOPT_POST => true,
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_HTTPHEADER => [
        "Authorization: Bearer " . getenv("NUMA_API_KEY"),
        "Content-Type: application/json"
    ],
    CURLOPT_POSTFIELDS => $payload,
]);
$response = curl_exec($ch);
echo $response;`,
  ruby: `require "net/http"
require "json"

uri = URI("https://your-numa.vercel.app/api/v1/messages")
req = Net::HTTP::Post.new(uri)
req["Authorization"] = "Bearer #{ENV.fetch('NUMA_API_KEY')}"
req["Content-Type"] = "application/json"
req.body = {
  sender_id: "9f8c2a10-4b3e-4e1a-9a11-112233445566",
  to: "+2348012345678",
  type: "text",
  text: "Your payment has been confirmed.",
  idempotency_key: "PAY-1001"
}.to_json

res = Net::HTTP.start(uri.hostname, uri.port, use_ssl: true) { |http| http.request(req) }
puts res.body`,
  java: `import java.net.URI;
import java.net.http.*;

public class NumaSend {
  public static void main(String[] args) throws Exception {
    String json = """
      {
        "sender_id": "9f8c2a10-4b3e-4e1a-9a11-112233445566",
        "to": "+2348012345678",
        "type": "text",
        "text": "Your payment has been confirmed.",
        "idempotency_key": "PAY-1001"
      }
      """;
    HttpRequest req = HttpRequest.newBuilder()
      .uri(URI.create("https://your-numa.vercel.app/api/v1/messages"))
      .header("Authorization", "Bearer " + System.getenv("NUMA_API_KEY"))
      .header("Content-Type", "application/json")
      .POST(HttpRequest.BodyPublishers.ofString(json))
      .build();
    HttpResponse<String> res = HttpClient.newHttpClient().send(req, HttpResponse.BodyHandlers.ofString());
    System.out.println(res.body());
  }
}`,
  csharp: `using System.Net.Http.Headers;
using System.Text;

var client = new HttpClient();
client.DefaultRequestHeaders.Authorization =
    new AuthenticationHeaderValue("Bearer", Environment.GetEnvironmentVariable("NUMA_API_KEY"));

var json = """
{
  "sender_id": "9f8c2a10-4b3e-4e1a-9a11-112233445566",
  "to": "+2348012345678",
  "type": "text",
  "text": "Your payment has been confirmed.",
  "idempotency_key": "PAY-1001"
}
""";

var res = await client.PostAsync(
    "https://your-numa.vercel.app/api/v1/messages",
    new StringContent(json, Encoding.UTF8, "application/json"));
Console.WriteLine(await res.Content.ReadAsStringAsync());`,
};

const WEBHOOK_SNIPPETS: Record<WebhookLang, string> = {
  node: `import crypto from 'node:crypto';

export function verifyNumaWebhook(rawBody: string, timestamp: string, signature: string, secret: string) {
  const expected = 'sha256=' + crypto
    .createHmac('sha256', secret)
    .update(\`\${timestamp}.\${rawBody}\`)
    .digest('hex');
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
}`,
  python: `import hmac, hashlib

def verify_numa_webhook(raw_body: str, timestamp: str, signature: str, secret: str) -> bool:
    expected = "sha256=" + hmac.new(
        secret.encode(), f"{timestamp}.{raw_body}".encode(), hashlib.sha256
    ).hexdigest()
    return hmac.compare_digest(expected, signature)`,
  go: `package main

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
)

func VerifyNumaWebhook(rawBody, timestamp, signature, secret string) bool {
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(timestamp + "." + rawBody))
	expected := "sha256=" + hex.EncodeToString(mac.Sum(nil))
	return hmac.Equal([]byte(expected), []byte(signature))
}`,
  php: `<?php
function verify_numa_webhook(string $rawBody, string $timestamp, string $signature, string $secret): bool {
    $expected = 'sha256=' . hash_hmac('sha256', $timestamp . '.' . $rawBody, $secret);
    return hash_equals($expected, $signature);
}`,
  ruby: `require "openssl"

def verify_numa_webhook(raw_body, timestamp, signature, secret)
  expected = "sha256=" + OpenSSL::HMAC.hexdigest("SHA256", secret, "#{timestamp}.#{raw_body}")
  ActiveSupport::SecurityUtils.secure_compare(expected, signature)
end`,
  csharp: `using System.Security.Cryptography;
using System.Text;

bool VerifyNumaWebhook(string rawBody, string timestamp, string signature, string secret) {
    using var hmac = new HMACSHA256(Encoding.UTF8.GetBytes(secret));
    var hash = hmac.ComputeHash(Encoding.UTF8.GetBytes($"{timestamp}.{rawBody}"));
    var expected = "sha256=" + Convert.ToHexString(hash).ToLowerInvariant();
    return CryptographicOperations.FixedTimeEquals(
        Encoding.UTF8.GetBytes(expected), Encoding.UTF8.GetBytes(signature));
}`,
};

const INBOUND_PAYLOAD = `{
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
}`;

const REPLY_SNIPPET = `// Inside your webhook handler, after verifying the signature:
const { data } = JSON.parse(rawBody);

if (data.from) {
  await saveCustomer({ phone: data.from }); // "+2348012345678"
} else {
  await saveCustomer({ whatsappId: data.lid }); // number not revealed by WhatsApp
}

// chat_id works for replies even when the number is unknown, and in groups.
await fetch('https://your-numa.vercel.app/api/v1/messages', {
  method: 'POST',
  headers: {
    Authorization: \`Bearer \${process.env.NUMA_API_KEY}\`,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({
    sender_id: data.sender_id,
    to: data.chat_id,
    type: 'text',
    text: 'Got it!',
  }),
});`;

const TOC = [
  { id: 'overview', label: 'Overview' },
  { id: 'quickstart', label: '4-Step Quickstart' },
  { id: 'console-tabs', label: 'Console Tabs' },
  { id: 'send-message', label: 'Send a Message' },
  { id: 'parameters', label: 'Request Parameters' },
  { id: 'endpoints', label: 'All API Endpoints' },
  { id: 'statuses', label: 'Message Statuses' },
  { id: 'webhooks', label: 'Webhooks & Verification' },
  { id: 'inbound-payload', label: 'Sender Phone Numbers' },
  { id: 'wordpress', label: 'WordPress Plugin' },
  { id: 'mcp', label: 'MCP Server (AI Agents)' },
  { id: 'success-codes', label: 'Success Codes' },
  { id: 'errors', label: 'Errors & Troubleshooting' },
];

export default function DocsPage() {
  const [sendTab, setSendTab] = useState<SendLang>('curl');
  const [whTab, setWhTab] = useState<WebhookLang>('node');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const { scrollTo } = useSmoothScroll();

  async function copyText(key: string, text: string) {
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  }

  return (
    <div style={{ minHeight: '100vh', background: 'var(--canvas)' }}>
      <PublicNav />

      <div className="rc-container" style={{ paddingTop: 48, paddingBottom: 96 }}>
        <div className="docs-grid">
          {/* Left Navigation */}
          <aside className="docs-sidebar">
            <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--mute)', textTransform: 'uppercase', marginBottom: 10 }}>
              Documentation
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {TOC.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => scrollTo(`#${item.id}`)}
                  style={{
                    textAlign: 'left',
                    padding: '6px 10px',
                    borderRadius: 6,
                    border: 'none',
                    background: 'transparent',
                    color: 'var(--body)',
                    fontSize: 13.5,
                    cursor: 'pointer',
                  }}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </aside>

          {/* Main Content */}
          <main style={{ minWidth: 0 }}>
            <div id="overview" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, marginBottom: 24 }}>
              <div>
                <span className="rc-badge rc-badge-green" style={{ marginBottom: 10 }}>
                  REST API v1 • Language Agnostic
                </span>
                <h1 style={{ margin: '0 0 10px', fontSize: 'clamp(28px, 4.5vw, 44px)', fontWeight: 600, color: 'var(--ink)' }}>
                  WhatsApp Messaging Docs
                </h1>
                <p style={{ margin: 0, color: 'var(--mute)', fontSize: 16, maxWidth: 640 }}>
                  Link WhatsApp numbers once in Numa, then send and receive messages from{' '}
                  <strong style={{ color: 'var(--ink)' }}>any language</strong> (cURL, TypeScript,
                  Python, Go, PHP, Ruby, Java, C#) over standard HTTPS + JSON.
                </p>
              </div>
              <button
                type="button"
                className="rc-btn-secondary"
                onClick={() => void copyText('page', SEND_SNIPPETS[sendTab])}
              >
                {copiedKey === 'page' ? <Check size={14} /> : <FileText size={14} />}
                {copiedKey === 'page' ? 'Copied Snippet' : 'Copy Example'}
              </button>
            </div>

            {/* 4-Step Quickstart */}
            <section id="quickstart" style={{ marginBottom: 48 }}>
              <h2 style={{ fontSize: 22, fontWeight: 500, color: 'var(--ink)', marginBottom: 14 }}>
                4-Step Quickstart
              </h2>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12 }}>
                {[
                  {
                    step: 'Step 1',
                    title: 'Link a Number',
                    desc: 'Go to Senders → Connect New Number. Scan the QR code with WhatsApp → Linked Devices.',
                    icon: Smartphone,
                    tone: 'green' as const,
                  },
                  {
                    step: 'Step 2',
                    title: 'Create an API Key',
                    desc: 'Go to API Keys, enter your app name, and copy the numa_live_... secret shown once.',
                    icon: KeyRound,
                    tone: 'blue' as const,
                  },
                  {
                    step: 'Step 3',
                    title: 'Send a Message',
                    desc: 'POST to /api/v1/messages with your sender_id, recipient phone, and text.',
                    icon: Send,
                    tone: 'yellow' as const,
                  },
                  {
                    step: 'Step 4',
                    title: 'Receive Webhooks',
                    desc: 'Register your webhook URL to receive instant inbound replies & delivery receipts.',
                    icon: Webhook,
                    tone: 'red' as const,
                  },
                ].map((item) => (
                  <div key={item.step} className="rc-card" style={{ padding: 18 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                      <span className="rc-badge">{item.step}</span>
                      <ClayIcon icon={item.icon} tone={item.tone} size="sm" />
                    </div>
                    <div style={{ fontWeight: 500, color: 'var(--ink)', marginBottom: 4 }}>{item.title}</div>
                    <div style={{ fontSize: 13.5, color: 'var(--mute)' }}>{item.desc}</div>
                  </div>
                ))}
              </div>
            </section>

            {/* Console Tabs Guide (Rimbra-style) */}
            <section id="console-tabs" style={{ marginBottom: 48 }}>
              <h2 style={{ fontSize: 22, fontWeight: 500, color: 'var(--ink)', marginBottom: 12 }}>
                The Console Tabs
              </h2>
              <div className="rc-card" style={{ padding: 0, overflow: 'hidden' }}>
                <div className="rc-table-wrap">
                  <table className="rc-table">
                    <thead>
                      <tr>
                        <th>Tab</th>
                        <th>Use it to</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr><td style={{ color: 'var(--ink)' }}>Overview</td><td style={{ color: 'var(--mute)' }}>Monitor total/connected senders, sent/received counts, and worker health.</td></tr>
                      <tr><td style={{ color: 'var(--ink)' }}>Senders</td><td style={{ color: 'var(--mute)' }}>Link new WhatsApp numbers via QR code, reconnect, or disconnect numbers.</td></tr>
                      <tr><td style={{ color: 'var(--ink)' }}>Messages</td><td style={{ color: 'var(--mute)' }}>Search inbound &amp; outbound logs and click any row to inspect the full JSON payload.</td></tr>
                      <tr><td style={{ color: 'var(--ink)' }}>API Keys</td><td style={{ color: 'var(--mute)' }}>Generate SHA-256 hashed Bearer keys and revoke compromised keys.</td></tr>
                      <tr><td style={{ color: 'var(--ink)' }}>Webhooks</td><td style={{ color: 'var(--mute)' }}>Inspect registered endpoints, delivery attempts, and retry failed deliveries.</td></tr>
                      <tr><td style={{ color: 'var(--ink)' }}>Settings</td><td style={{ color: 'var(--mute)' }}>Review retention policies (7d body / 30d metadata) and hosting upgrade options.</td></tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </section>

            {/* Send a Message (8 Languages) */}
            <section id="send-message" style={{ marginBottom: 48 }}>
              <h2 style={{ fontSize: 22, fontWeight: 500, color: 'var(--ink)', marginBottom: 8 }}>
                Send a Message (8 Languages)
              </h2>
              <p style={{ margin: '0 0 14px', fontSize: 14, color: 'var(--mute)' }}>
                Because Numa is standard HTTP + JSON, any language works out of the box. Every
                outbound request must specify <code>sender_id</code>.
              </p>

              <div className="rc-card" style={{ padding: 0, overflow: 'hidden' }}>
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    padding: '10px 14px',
                    borderBottom: '1px solid var(--hairline)',
                    background: 'var(--surface-elevated)',
                  }}
                >
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {SEND_LANGS.map((l) => (
                      <button
                        key={l.id}
                        type="button"
                        onClick={() => setSendTab(l.id)}
                        style={{
                          padding: '4px 10px',
                          borderRadius: 9999,
                          border: 'none',
                          background: sendTab === l.id ? 'var(--surface-card)' : 'transparent',
                          color: sendTab === l.id ? 'var(--on-dark)' : 'var(--mute)',
                          fontSize: 12.5,
                          cursor: 'pointer',
                        }}
                      >
                        {l.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    className="rc-btn-tertiary"
                    onClick={() => void copyText('send', SEND_SNIPPETS[sendTab])}
                    style={{ height: 30, fontSize: 12 }}
                  >
                    {copiedKey === 'send' ? <Check size={13} /> : <Copy size={13} />}
                    {copiedKey === 'send' ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <pre style={{ margin: 0, padding: 20, overflowX: 'auto', fontSize: 13, color: 'var(--charcoal)' }}>
                  <code>{SEND_SNIPPETS[sendTab]}</code>
                </pre>
              </div>
            </section>

            {/* Request Parameters */}
            <section id="parameters" style={{ marginBottom: 48 }}>
              <h2 style={{ fontSize: 22, fontWeight: 500, color: 'var(--ink)', marginBottom: 12 }}>
                POST /api/v1/messages Parameters
              </h2>
              <div className="rc-card" style={{ padding: 0, overflow: 'hidden' }}>
                <div className="rc-table-wrap">
                  <table className="rc-table">
                    <thead>
                      <tr>
                        <th>Field</th>
                        <th>Type</th>
                        <th>Required</th>
                        <th>Description</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr><td><code>sender_id</code></td><td>UUID</td><td><span className="rc-badge rc-badge-red">Required</span></td><td style={{ color: 'var(--mute)' }}>The connected WhatsApp sender UUID to send from. No default fallback.</td></tr>
                      <tr><td><code>to</code></td><td>String</td><td><span className="rc-badge rc-badge-red">Required</span></td><td style={{ color: 'var(--mute)' }}>Recipient phone number in E.164 format (e.g. <code>+2348012345678</code>).</td></tr>
                      <tr><td><code>type</code></td><td>String</td><td><span className="rc-badge rc-badge-red">Required</span></td><td style={{ color: 'var(--mute)' }}><code>&quot;text&quot;</code>, <code>&quot;image&quot;</code>, <code>&quot;video&quot;</code>, <code>&quot;audio&quot;</code>, or <code>&quot;document&quot;</code>.</td></tr>
                      <tr><td><code>text</code></td><td>String</td><td><span className="rc-badge">Conditional</span></td><td style={{ color: 'var(--mute)' }}>Message body (1 to 4,096 chars). Required when <code>type=&quot;text&quot;</code>.</td></tr>
                      <tr><td><code>media_url</code></td><td>URL</td><td><span className="rc-badge">Conditional</span></td><td style={{ color: 'var(--mute)' }}>Public or signed URL (e.g. from <code>POST /api/v1/media</code>). Required for media types.</td></tr>
                      <tr><td><code>caption</code></td><td>String</td><td><span className="rc-badge">Optional</span></td><td style={{ color: 'var(--mute)' }}>Optional caption for image, video, or document messages.</td></tr>
                      <tr><td><code>idempotency_key</code></td><td>String</td><td><span className="rc-badge">Optional</span></td><td style={{ color: 'var(--mute)' }}>Unique key (e.g. invoice ID) preventing duplicate sends on network retries.</td></tr>
                      <tr><td><code>metadata</code></td><td>Object</td><td><span className="rc-badge">Optional</span></td><td style={{ color: 'var(--mute)' }}>Arbitrary JSON metadata stored alongside the message.</td></tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </section>

            {/* All API Endpoints */}
            <section id="endpoints" style={{ marginBottom: 48 }}>
              <h2 style={{ fontSize: 22, fontWeight: 500, color: 'var(--ink)', marginBottom: 12 }}>
                All REST API Endpoints
              </h2>
              <div className="rc-card" style={{ padding: 0, overflow: 'hidden' }}>
                <div className="rc-table-wrap">
                  <table className="rc-table">
                    <thead>
                      <tr>
                        <th>Method</th>
                        <th>Endpoint</th>
                        <th>Description</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr><td><span className="rc-badge rc-badge-blue">POST</span></td><td><code>/api/v1/messages</code></td><td style={{ color: 'var(--mute)' }}>Queue an outbound WhatsApp text or media message.</td></tr>
                      <tr><td><span className="rc-badge rc-badge-blue">POST</span></td><td><code>/api/v1/media</code></td><td style={{ color: 'var(--mute)' }}>Upload a file (<code>multipart/form-data</code>) and get a signed <code>media_url</code>.</td></tr>
                      <tr><td><span className="rc-badge rc-badge-green">GET</span></td><td><code>/api/v1/media?path=...</code></td><td style={{ color: 'var(--mute)' }}>Get a fresh signed download URL for an inbound or outbound media path.</td></tr>
                      <tr><td><span className="rc-badge rc-badge-green">GET</span></td><td><code>/api/v1/messages</code></td><td style={{ color: 'var(--mute)' }}>List messages for your app (supports <code>?limit=50&amp;offset=0</code>).</td></tr>
                      <tr><td><span className="rc-badge rc-badge-green">GET</span></td><td><code>/api/v1/messages/:id</code></td><td style={{ color: 'var(--mute)' }}>Retrieve status and error details for a specific message.</td></tr>
                      <tr><td><span className="rc-badge rc-badge-green">GET</span></td><td><code>/api/v1/senders</code></td><td style={{ color: 'var(--mute)' }}>List WhatsApp numbers your API key is permitted to use.</td></tr>
                      <tr><td><span className="rc-badge rc-badge-green">GET</span></td><td><code>/api/v1/senders/:id</code></td><td style={{ color: 'var(--mute)' }}>Retrieve live connection status for a specific sender.</td></tr>
                      <tr><td><span className="rc-badge rc-badge-green">GET</span></td><td><code>/api/v1/health</code></td><td style={{ color: 'var(--mute)' }}>Public API health check (no auth required).</td></tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </section>

            {/* Message Status Lifecycle */}
            <section id="statuses" style={{ marginBottom: 48 }}>
              <h2 style={{ fontSize: 22, fontWeight: 500, color: 'var(--ink)', marginBottom: 12 }}>
                Message Status Lifecycle
              </h2>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
                {['queued', 'processing', 'accepted', 'sent', 'delivered', 'read', 'failed', 'unknown'].map((st) => (
                  <span key={st} className="rc-badge">{st}</span>
                ))}
              </div>
              <p style={{ margin: 0, fontSize: 14, color: 'var(--mute)' }}>
                API acceptance (<code>queued</code>) means the job is safely saved in PostgreSQL.{' '}
                <code>delivered</code> and <code>read</code> are only recorded when WhatsApp confirms
                receipt.
              </p>
            </section>

            {/* Webhooks */}
            <section id="webhooks" style={{ marginBottom: 48 }}>
              <h2 style={{ fontSize: 22, fontWeight: 500, color: 'var(--ink)', marginBottom: 8 }}>
                Webhooks &amp; HMAC-SHA256 Verification
              </h2>
              <p style={{ margin: '0 0 14px', fontSize: 14, color: 'var(--mute)' }}>
                Subscribed events: <code>message.queued</code>, <code>message.sent</code>,{' '}
                <code>message.delivered</code>, <code>message.read</code>, <code>message.failed</code>,{' '}
                <code>message.received</code>, <code>sender.connected</code>,{' '}
                <code>sender.disconnected</code>.
              </p>
              <div className="rc-card" style={{ padding: 0, overflow: 'hidden' }}>
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    padding: '10px 14px',
                    borderBottom: '1px solid var(--hairline)',
                    background: 'var(--surface-elevated)',
                  }}
                >
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {WEBHOOK_LANGS.map((l) => (
                      <button
                        key={l.id}
                        type="button"
                        onClick={() => setWhTab(l.id)}
                        style={{
                          padding: '4px 10px',
                          borderRadius: 9999,
                          border: 'none',
                          background: whTab === l.id ? 'var(--surface-card)' : 'transparent',
                          color: whTab === l.id ? 'var(--on-dark)' : 'var(--mute)',
                          fontSize: 12.5,
                          cursor: 'pointer',
                        }}
                      >
                        {l.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    className="rc-btn-tertiary"
                    onClick={() => void copyText('wh', WEBHOOK_SNIPPETS[whTab])}
                    style={{ height: 30, fontSize: 12 }}
                  >
                    {copiedKey === 'wh' ? <Check size={13} /> : <Copy size={13} />}
                    {copiedKey === 'wh' ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <pre style={{ margin: 0, padding: 20, overflowX: 'auto', fontSize: 13, color: 'var(--charcoal)' }}>
                  <code>{WEBHOOK_SNIPPETS[whTab]}</code>
                </pre>
              </div>
            </section>

            {/* Inbound payload */}
            <section id="inbound-payload" style={{ marginBottom: 48 }}>
              <h2 style={{ fontSize: 22, fontWeight: 500, color: 'var(--ink)', marginBottom: 8 }}>
                Incoming Messages &amp; Sender Phone Numbers
              </h2>
              <p style={{ margin: '0 0 14px', fontSize: 14, color: 'var(--mute)' }}>
                In <code>message.received</code>, <code>data.from</code> is the phone number of the
                person who wrote to you. WhatsApp can hide a number behind a privacy ID (LID); Numa
                looks up the real number and sends the privacy ID separately in <code>data.lid</code>.
              </p>
              <div className="rc-card" style={{ padding: 0, overflow: 'hidden', marginBottom: 16 }}>
                <pre style={{ margin: 0, padding: 20, overflowX: 'auto', fontSize: 13, color: 'var(--charcoal)' }}>
                  <code>{INBOUND_PAYLOAD}</code>
                </pre>
              </div>
              <div className="rc-card" style={{ padding: 0, overflow: 'hidden', marginBottom: 16 }}>
                <div className="rc-table-wrap">
                  <table className="rc-table">
                    <thead>
                      <tr>
                        <th>Field</th>
                        <th>Description</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr><td><code>from</code></td><td style={{ color: 'var(--mute)' }}>Phone number of the person who wrote, e.g. <code>+2348012345678</code>. In groups, this is the author, not the group. <code>null</code> if WhatsApp does not reveal it; never an ID.</td></tr>
                      <tr><td><code>phone_number</code></td><td style={{ color: 'var(--mute)' }}>Same value as <code>from</code>.</td></tr>
                      <tr><td><code>lid</code></td><td style={{ color: 'var(--mute)' }}>That person&apos;s WhatsApp privacy ID, or <code>null</code> if unknown.</td></tr>
                      <tr><td><code>chat_id</code></td><td style={{ color: 'var(--mute)' }}>The chat or group. Always present; pass it as <code>to</code> to reply.</td></tr>
                      <tr><td><code>is_group</code></td><td style={{ color: 'var(--mute)' }}><code>true</code> for group messages.</td></tr>
                      <tr><td><code>sender_id</code></td><td style={{ color: 'var(--mute)' }}>Your own connected number&apos;s Numa ID. Your own phone number is never put in <code>from</code>.</td></tr>
                    </tbody>
                  </table>
                </div>
              </div>
              <div className="rc-card" style={{ padding: 0, overflow: 'hidden', marginBottom: 16 }}>
                <pre style={{ margin: 0, padding: 20, overflowX: 'auto', fontSize: 13, color: 'var(--charcoal)' }}>
                  <code>{REPLY_SNIPPET}</code>
                </pre>
              </div>
              <ul style={{ margin: 0, paddingLeft: 20, fontSize: 14, color: 'var(--mute)', display: 'flex', flexDirection: 'column', gap: 6 }}>
                <li>Always handle <code>from: null</code>. WhatsApp does not reveal every number, especially in groups.</li>
                <li>Replying to groups? Use <code>chat_id</code>. <code>from</code> used to hold the group ID.</li>
                <li>For <code>message.sent</code> events from your linked phone, <code>to</code> is the recipient.</li>
                <li>A webhook only receives messages for numbers assigned to its app&apos;s active API key. Set these in Console → API Keys and Webhooks.</li>
              </ul>
            </section>

            {/* WordPress Plugin */}
            <section id="wordpress" style={{ marginBottom: 48 }}>
              <div className="rc-card-elevated" style={{ marginBottom: 16 }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
                  <div>
                    <span className="rc-badge rc-badge-blue" style={{ marginBottom: 8 }}>
                      No-Code &amp; WooCommerce Ready
                    </span>
                    <h2 style={{ margin: '0 0 6px', fontSize: 22, fontWeight: 500, color: 'var(--ink)' }}>
                      WordPress Plugin (<code>numa-whatsapp.zip</code>)
                    </h2>
                    <p style={{ margin: 0, fontSize: 14, color: 'var(--mute)', maxWidth: 560 }}>
                      Install directly in WordPress to send test messages, trigger WooCommerce order
                      confirmations, and receive signed webhooks at <code>/wp-json/numa/v1/webhook</code>.
                    </p>
                  </div>
                  <a
                    href="/downloads/numa-whatsapp.zip"
                    download="numa-whatsapp.zip"
                    className="rc-btn-primary"
                  >
                    <Download size={15} />
                    Download Plugin (.zip)
                  </a>
                </div>
              </div>

              <div className="rc-card" style={{ padding: 0, overflow: 'hidden' }}>
                <div
                  style={{
                    padding: '10px 16px',
                    borderBottom: '1px solid var(--hairline)',
                    background: 'var(--surface-elevated)',
                    fontSize: 13,
                    color: 'var(--mute)',
                  }}
                >
                  3-Step Install &amp; PHP Helper Usage
                </div>
                <div style={{ padding: 20 }}>
                  <ol style={{ margin: '0 0 16px', paddingLeft: 20, fontSize: 14, color: 'var(--body)', display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <li>Download <strong>numa-whatsapp.zip</strong> above.</li>
                    <li>In WordPress Admin, go to <strong>Plugins → Add New → Upload Plugin</strong>, upload the zip, and click <strong>Activate</strong>.</li>
                    <li>Open <strong>Settings → Numa WhatsApp</strong> and paste your Gateway URL, API Key, and Sender ID.</li>
                  </ol>
                  <pre style={{ margin: 0, padding: 14, borderRadius: 8, background: 'var(--canvas)', border: '1px solid var(--hairline)', fontSize: 13, color: 'var(--charcoal)', overflowX: 'auto' }}>
                    <code>{`// Send a WhatsApp message anywhere in your WordPress theme or plugin:
numa_send_whatsapp('+2348012345678', 'Your booking is confirmed!');

// Listen for incoming WhatsApp replies:
add_action('numa_whatsapp_webhook_received', function ($payload) {
    error_log('Incoming WhatsApp: ' . print_r($payload, true));
});`}</code>
                  </pre>
                </div>
              </div>
            </section>

            {/* MCP Server for AI Agents */}
            <section id="mcp" style={{ marginBottom: 48 }}>
              <h2 style={{ fontSize: 22, fontWeight: 500, color: 'var(--ink)', marginBottom: 8 }}>
                MCP Server (For AI Agents)
              </h2>
              <p style={{ margin: '0 0 14px', fontSize: 14, color: 'var(--mute)' }}>
                Let AI agents (Antigravity, Claude Desktop, Cursor) list connected WhatsApp
                senders, send messages, and inspect message history via the Model Context Protocol
                (<code>apps/mcp</code>).
              </p>

              <div className="rc-card" style={{ padding: 0, overflow: 'hidden' }}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '10px 16px',
                    borderBottom: '1px solid var(--hairline)',
                    background: 'var(--surface-elevated)',
                    fontSize: 13,
                    color: 'var(--mute)',
                  }}
                >
                  <span>MCP Client Config (<code>mcpServers</code>)</span>
                  <button
                    type="button"
                    className="rc-btn-tertiary"
                    style={{ height: 28, fontSize: 12 }}
                    onClick={() =>
                      void copyText(
                        'mcp',
                        JSON.stringify(
                          {
                            mcpServers: {
                              'numa-whatsapp': {
                                command: 'node',
                                args: ['apps/mcp/dist/index.js'],
                                env: {
                                  NUMA_BASE_URL: 'http://localhost:3000',
                                  NUMA_API_KEY: 'numa_live_YOUR_KEY',
                                },
                              },
                            },
                          },
                          null,
                          2,
                        ),
                      )
                    }
                  >
                    {copiedKey === 'mcp' ? <Check size={13} /> : <Copy size={13} />}
                    {copiedKey === 'mcp' ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <pre style={{ margin: 0, padding: 18, overflowX: 'auto', fontSize: 13, color: 'var(--charcoal)' }}>
                  <code>{`{
  "mcpServers": {
    "numa-whatsapp": {
      "command": "node",
      "args": ["apps/mcp/dist/index.js"],
      "env": {
        "NUMA_BASE_URL": "http://localhost:3000",
        "NUMA_API_KEY": "numa_live_YOUR_KEY"
      }
    }
  }
}`}</code>
                </pre>
              </div>
            </section>

            {/* Success Responses & HTTP Status Codes */}
            <section id="success-codes" style={{ marginBottom: 48 }}>
              <h2 style={{ fontSize: 22, fontWeight: 500, color: 'var(--ink)', marginBottom: 12 }}>
                Success Codes &amp; Response Shapes
              </h2>
              <div className="rc-card" style={{ padding: 0, overflow: 'hidden', marginBottom: 16 }}>
                <div className="rc-table-wrap">
                  <table className="rc-table">
                    <thead>
                      <tr>
                        <th>HTTP Code</th>
                        <th>Endpoint</th>
                        <th>Meaning</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td><span className="rc-badge rc-badge-green">202 Accepted</span></td>
                        <td><code>POST /api/v1/messages</code></td>
                        <td style={{ color: 'var(--mute)' }}>Message validated, saved to DB, and queued in PGMQ for worker delivery.</td>
                      </tr>
                      <tr>
                        <td><span className="rc-badge rc-badge-green">200 OK</span></td>
                        <td><code>POST /api/v1/messages</code></td>
                        <td style={{ color: 'var(--mute)' }}>Idempotent duplicate hit—returns the original <code>message_id</code> with <code>&quot;duplicate&quot;: true</code>.</td>
                      </tr>
                      <tr>
                        <td><span className="rc-badge rc-badge-green">200 OK</span></td>
                        <td><code>GET /api/v1/*</code></td>
                        <td style={{ color: 'var(--mute)' }}>Read succeeded (senders list, message history, or health check).</td>
                      </tr>
                      <tr>
                        <td><span className="rc-badge rc-badge-green">201 Created</span></td>
                        <td><code>POST /api/admin/*</code></td>
                        <td style={{ color: 'var(--mute)' }}>Admin resource created (new sender, API key, or webhook endpoint).</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="rc-card" style={{ padding: 0, overflow: 'hidden' }}>
                <div
                  style={{
                    padding: '10px 16px',
                    borderBottom: '1px solid var(--hairline)',
                    background: 'var(--surface-elevated)',
                    fontSize: 13,
                    color: 'var(--mute)',
                  }}
                >
                  Example 202 Accepted Response (<code>POST /api/v1/messages</code>)
                </div>
                <pre style={{ margin: 0, padding: 18, overflowX: 'auto', fontSize: 13, color: 'var(--accent-green)' }}>
                  <code>{`{
  "success": true,
  "message_id": "7a91c4e2-3d11-4f8a-9b22-112233445566",
  "status": "queued"
}`}</code>
                </pre>
              </div>
            </section>

            {/* Errors & Troubleshooting */}
            <section id="errors">
              <h2 style={{ fontSize: 22, fontWeight: 500, color: 'var(--ink)', marginBottom: 12 }}>
                Errors &amp; Troubleshooting
              </h2>
              <div className="rc-card" style={{ padding: 0, overflow: 'hidden', marginBottom: 24 }}>
                <div className="rc-table-wrap">
                  <table className="rc-table">
                    <thead>
                      <tr>
                        <th>Code</th>
                        <th>HTTP</th>
                        <th>How to fix it</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr><td><code>invalid_api_key</code></td><td>401</td><td style={{ color: 'var(--mute)' }}>Check <code>Authorization: Bearer numa_live_...</code> and ensure the key is not revoked.</td></tr>
                      <tr><td><code>missing_sender_id</code></td><td>400</td><td style={{ color: 'var(--mute)' }}>Include <code>sender_id</code> in every outbound POST body.</td></tr>
                      <tr><td><code>unauthorized_sender</code></td><td>403</td><td style={{ color: 'var(--mute)' }}>Assign this <code>sender_id</code> to the API key in Console → API Keys.</td></tr>
                      <tr><td><code>sender_disconnected</code></td><td>409</td><td style={{ color: 'var(--mute)' }}>Scan a fresh QR code in Console → Senders.</td></tr>
                      <tr><td><code>invalid_recipient</code></td><td>400</td><td style={{ color: 'var(--mute)' }}>Use international phone format (e.g. <code>+2348012345678</code>).</td></tr>
                      <tr><td><code>duplicate_request</code></td><td>200</td><td style={{ color: 'var(--mute)' }}>Idempotency key matched an existing message; original ID returned safely.</td></tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 10 }}>
                <Link href="/senders" className="rc-btn-secondary">Connect a Sender</Link>
                <Link href="/overview" className="rc-btn-primary">Open Console</Link>
              </div>
            </section>
          </main>
        </div>
      </div>

      <PublicFooter />

      <style jsx>{`
        .docs-grid {
          display: grid;
          grid-template-columns: 220px minmax(0, 1fr);
          gap: 40px;
          align-items: start;
        }
        .docs-sidebar {
          position: sticky;
          top: 80px;
        }
        @media (max-width: 900px) {
          .docs-grid {
            grid-template-columns: 1fr;
            gap: 24px;
          }
          .docs-sidebar {
            position: static;
            border-bottom: 1px solid var(--hairline);
            padding-bottom: 16px;
          }
        }
      `}</style>
    </div>
  );
}
