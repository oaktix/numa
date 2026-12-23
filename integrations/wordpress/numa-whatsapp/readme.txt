=== Numa WhatsApp Gateway ===
Contributors: numa
Tags: whatsapp, messaging, notifications, woocommerce, webhooks
Requires at least: 6.0
Tested up to: 6.7
Requires PHP: 7.4
Stable tag: 1.0.0
License: MIT

Send and receive WhatsApp messages from WordPress and WooCommerce using your Numa WhatsApp Gateway.

== Installation ==
1. Download `numa-whatsapp.zip` from your Numa dashboard (`/docs#wordpress`).
2. In WordPress Admin, go to **Plugins -> Add New -> Upload Plugin** and upload `numa-whatsapp.zip`.
3. Activate the plugin and go to **Settings -> Numa WhatsApp**.
4. Enter your Numa Gateway URL, API Key (`numa_live_...`), and Sender ID (UUID).

== Developer Usage ==
Call `numa_send_whatsapp('+2348012345678', 'Hello from WordPress!')` anywhere in your theme or custom plugin.
Listen for incoming WhatsApp messages via the `numa_whatsapp_webhook_received` WordPress action hook.
