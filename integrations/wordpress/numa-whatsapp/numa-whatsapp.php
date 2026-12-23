<?php
/**
 * Plugin Name: Numa WhatsApp Gateway
 * Plugin URI:  https://numa.app/docs#wordpress
 * Description: Send and receive WhatsApp messages from WordPress & WooCommerce using your Numa WhatsApp Gateway.
 * Version:     1.0.0
 * Author:      Numa
 * License:     MIT
 * Text Domain: numa-whatsapp
 */

if (!defined('ABSPATH')) {
    exit;
}

define('NUMA_WP_OPTION_KEY', 'numa_whatsapp_settings');

/**
 * Retrieve plugin settings with defaults.
 */
function numa_wp_get_settings(): array {
    $defaults = [
        'gateway_url'     => '',
        'api_key'         => '',
        'sender_id'       => '',
        'webhook_secret'  => '',
        'woo_on_complete' => '0',
    ];
    $saved = get_option(NUMA_WP_OPTION_KEY, []);
    return wp_parse_args(is_array($saved) ? $saved : [], $defaults);
}

/**
 * Public helper function: Send a WhatsApp text message via Numa.
 *
 * @param string      $to              Recipient phone number in E.164 format (e.g. +2348012345678).
 * @param string      $text            Message body.
 * @param string|null $sender_id       Optional override sender_id UUID.
 * @param string|null $idempotency_key Optional idempotency key.
 * @return array|WP_Error
 */
function numa_send_whatsapp(string $to, string $text, ?string $sender_id = null, ?string $idempotency_key = null) {
    $settings = numa_wp_get_settings();
    $gateway  = rtrim((string) $settings['gateway_url'], '/');
    $api_key  = (string) $settings['api_key'];
    $sid      = $sender_id ?: (string) $settings['sender_id'];

    if (!$gateway || !$api_key || !$sid) {
        return new WP_Error('numa_not_configured', 'Numa Gateway URL, API Key, and Sender ID are required.');
    }

    $payload = [
        'sender_id' => $sid,
        'to'        => $to,
        'type'      => 'text',
        'text'      => $text,
    ];
    if ($idempotency_key) {
        $payload['idempotency_key'] = $idempotency_key;
    }

    $response = wp_remote_post($gateway . '/api/v1/messages', [
        'timeout' => 15,
        'headers' => [
            'Authorization' => 'Bearer ' . $api_key,
            'Content-Type'  => 'application/json',
        ],
        'body' => wp_json_encode($payload),
    ]);

    if (is_wp_error($response)) {
        return $response;
    }

    $code = wp_remote_retrieve_response_code($response);
    $body = json_decode(wp_remote_retrieve_body($response), true);

    if ($code < 200 || $code >= 300) {
        $msg = is_array($body) && isset($body['message']) ? $body['message'] : 'Numa API error';
        return new WP_Error('numa_api_error', $msg, ['status' => $code, 'body' => $body]);
    }

    return is_array($body) ? $body : ['success' => true];
}

/**
 * Register Settings -> Numa WhatsApp admin page.
 */
add_action('admin_menu', function () {
    add_options_page(
        'Numa WhatsApp',
        'Numa WhatsApp',
        'manage_options',
        'numa-whatsapp',
        'numa_wp_render_settings_page'
    );
});

add_action('admin_init', function () {
    register_setting('numa_whatsapp_group', NUMA_WP_OPTION_KEY, [
        'sanitize_callback' => function ($input) {
            return [
                'gateway_url'     => esc_url_raw(trim($input['gateway_url'] ?? '')),
                'api_key'         => sanitize_text_field(trim($input['api_key'] ?? '')),
                'sender_id'       => sanitize_text_field(trim($input['sender_id'] ?? '')),
                'webhook_secret'  => sanitize_text_field(trim($input['webhook_secret'] ?? '')),
                'woo_on_complete' => !empty($input['woo_on_complete']) ? '1' : '0',
            ];
        },
    ]);
});

/**
 * Render the WordPress Admin Settings & Test Message UI.
 */
function numa_wp_render_settings_page(): void {
    if (!current_user_can('manage_options')) {
        return;
    }

    $settings    = numa_wp_get_settings();
    $test_notice = '';

    if (isset($_POST['numa_send_test']) && check_admin_referer('numa_test_message_nonce')) {
        $to   = sanitize_text_field($_POST['numa_test_to'] ?? '');
        $text = sanitize_textarea_field($_POST['numa_test_text'] ?? '');
        $res  = numa_send_whatsapp($to, $text);
        if (is_wp_error($res)) {
            $test_notice = '<div class="notice notice-error"><p>Error: ' . esc_html($res->get_error_message()) . '</p></div>';
        } else {
            $msg_id = esc_html((string) ($res['message_id'] ?? 'queued'));
            $test_notice = '<div class="notice notice-success"><p>Message queued! ID: <code>' . $msg_id . '</code></p></div>';
        }
    }

    $webhook_url = rest_url('numa/v1/webhook');
    ?>
    <div class="wrap">
        <h1>Numa WhatsApp Gateway</h1>
        <p>Connect your WordPress site to Numa to send WhatsApp notifications and receive signed webhooks.</p>
        <?php echo $test_notice; ?>

        <form method="post" action="options.php">
            <?php settings_fields('numa_whatsapp_group'); ?>
            <table class="form-table" role="presentation">
                <tr>
                    <th scope="row"><label for="numa_gateway_url">Numa Gateway URL</label></th>
                    <td>
                        <input id="numa_gateway_url" type="url" class="regular-text"
                               name="<?php echo esc_attr(NUMA_WP_OPTION_KEY); ?>[gateway_url]"
                               value="<?php echo esc_attr($settings['gateway_url']); ?>"
                               placeholder="https://your-numa.vercel.app" />
                    </td>
                </tr>
                <tr>
                    <th scope="row"><label for="numa_api_key">API Key</label></th>
                    <td>
                        <input id="numa_api_key" type="password" class="regular-text"
                               name="<?php echo esc_attr(NUMA_WP_OPTION_KEY); ?>[api_key]"
                               value="<?php echo esc_attr($settings['api_key']); ?>"
                               placeholder="numa_live_..." />
                    </td>
                </tr>
                <tr>
                    <th scope="row"><label for="numa_sender_id">Default Sender ID (UUID)</label></th>
                    <td>
                        <input id="numa_sender_id" type="text" class="regular-text"
                               name="<?php echo esc_attr(NUMA_WP_OPTION_KEY); ?>[sender_id]"
                               value="<?php echo esc_attr($settings['sender_id']); ?>"
                               placeholder="9f8c2a10-4b3e-4e1a-9a11-112233445566" />
                    </td>
                </tr>
                <tr>
                    <th scope="row"><label for="numa_webhook_secret">Webhook Signing Secret</label></th>
                    <td>
                        <input id="numa_webhook_secret" type="password" class="regular-text"
                               name="<?php echo esc_attr(NUMA_WP_OPTION_KEY); ?>[webhook_secret]"
                               value="<?php echo esc_attr($settings['webhook_secret']); ?>"
                               placeholder="whsec_..." />
                        <p class="description">Your WordPress Webhook URL: <code><?php echo esc_html($webhook_url); ?></code></p>
                    </td>
                </tr>
                <tr>
                    <th scope="row">WooCommerce Integration</th>
                    <td>
                        <label>
                            <input type="checkbox"
                                   name="<?php echo esc_attr(NUMA_WP_OPTION_KEY); ?>[woo_on_complete]"
                                   value="1" <?php checked($settings['woo_on_complete'], '1'); ?> />
                            Automatically send WhatsApp confirmation when a WooCommerce order is marked Completed
                        </label>
                    </td>
                </tr>
            </table>
            <?php submit_button('Save Numa Settings'); ?>
        </form>

        <hr />
        <h2>Send a Test WhatsApp Message</h2>
        <form method="post">
            <?php wp_nonce_field('numa_test_message_nonce'); ?>
            <table class="form-table" role="presentation">
                <tr>
                    <th scope="row"><label for="numa_test_to">Recipient Phone</label></th>
                    <td><input id="numa_test_to" name="numa_test_to" type="text" class="regular-text" placeholder="+2348012345678" required /></td>
                </tr>
                <tr>
                    <th scope="row"><label for="numa_test_text">Message</label></th>
                    <td><textarea id="numa_test_text" name="numa_test_text" rows="3" class="large-text" required>Hello from WordPress via Numa!</textarea></td>
                </tr>
            </table>
            <p class="submit">
                <button type="submit" name="numa_send_test" value="1" class="button button-secondary">Send Test Message</button>
            </p>
        </form>
    </div>
    <?php
}

/**
 * Optional WooCommerce Order Completed notification.
 */
add_action('woocommerce_order_status_completed', function ($order_id) {
    $settings = numa_wp_get_settings();
    if ($settings['woo_on_complete'] !== '1' || !function_exists('wc_get_order')) {
        return;
    }
    $order = wc_get_order($order_id);
    if (!$order) {
        return;
    }
    $phone = $order->get_billing_phone();
    if (!$phone) {
        return;
    }
    $name = $order->get_billing_first_name() ?: 'Customer';
    $text = sprintf('Hi %s, your order #%s is now completed. Thank you!', $name, $order->get_order_number());
    numa_send_whatsapp($phone, $text, null, 'wc-order-' . $order_id);
});

/**
 * Signed Webhook Receiver: POST /wp-json/numa/v1/webhook
 */
add_action('rest_api_init', function () {
    register_rest_route('numa/v1', '/webhook', [
        'methods'             => 'POST',
        'permission_callback' => '__return_true',
        'callback'            => function (WP_REST_Request $request) {
            $settings  = numa_wp_get_settings();
            $secret    = (string) $settings['webhook_secret'];
            $raw_body  = $request->get_body();
            $timestamp = (string) $request->get_header('x-numa-timestamp');
            $signature = (string) $request->get_header('x-numa-signature');

            if ($secret) {
                $expected = 'sha256=' . hash_hmac('sha256', $timestamp . '.' . $raw_body, $secret);
                if (!hash_equals($expected, $signature)) {
                    return new WP_REST_Response(['error' => 'Invalid signature'], 401);
                }
            }

            $payload = json_decode($raw_body, true);
            do_action('numa_whatsapp_webhook_received', $payload);

            return new WP_REST_Response(['received' => true], 200);
        },
    ]);
});
