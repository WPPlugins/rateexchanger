<?php
/**
 * REST endpoints backing the React admin page.
 *
 * @package RateExchanger
 */

namespace RateExchanger\Rest;

use RateExchanger\Admin\Settings;
use RateExchanger\Api\Client;
use RateExchanger\Data\Rates;
use WP_Error;
use WP_REST_Request;
use WP_REST_Response;
use WP_REST_Server;

defined( 'ABSPATH' ) || exit;

/**
 * Routes under /wp-json/rateexchanger/v1.
 *
 * GET  /state       Connection state, account and settings.
 * POST /connect     Validate an API key and save it with the account details.
 * POST /refresh     Re-fetch account details for the saved key.
 * POST /disconnect  Remove the key and account details.
 * POST /settings    Save plugin settings.
 * POST /collections/sync     Fetch the account's collections and store them.
 * POST /collections/default  Choose the collection shown when none is named.
 * GET  /rates       Latest rates with currency names, for the shortcode previews.
 * GET  /editor      What the Exchange Rates block settings need; for anyone who can edit posts.
 */
final class SettingsController {

	const NAMESPACE = 'rateexchanger/v1';

	/**
	 * Hook into the REST API.
	 *
	 * @return void
	 */
	public function register_hooks() {
		add_action( 'rest_api_init', array( $this, 'register_routes' ) );
	}

	/**
	 * Register routes.
	 *
	 * @return void
	 */
	public function register_routes() {
		$permission = array( $this, 'can_manage' );

		register_rest_route(
			self::NAMESPACE,
			'/state',
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => array( $this, 'get_state' ),
				'permission_callback' => $permission,
			)
		);

		register_rest_route(
			self::NAMESPACE,
			'/connect',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => array( $this, 'connect' ),
				'permission_callback' => $permission,
				'args'                => array(
					'api_key' => array(
						'type'              => 'string',
						'required'          => true,
						'sanitize_callback' => static function ( $value ) {
							return trim( sanitize_text_field( $value ) );
						},
					),
				),
			)
		);

		register_rest_route(
			self::NAMESPACE,
			'/refresh',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => array( $this, 'refresh' ),
				'permission_callback' => $permission,
			)
		);

		register_rest_route(
			self::NAMESPACE,
			'/disconnect',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => array( $this, 'disconnect' ),
				'permission_callback' => $permission,
			)
		);

		register_rest_route(
			self::NAMESPACE,
			'/collections/sync',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => array( $this, 'sync_collections' ),
				'permission_callback' => $permission,
			)
		);

		register_rest_route(
			self::NAMESPACE,
			'/collections/default',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => array( $this, 'set_default_collection' ),
				'permission_callback' => $permission,
				'args'                => array(
					'id' => array(
						'type'              => 'string',
						'required'          => true,
						'sanitize_callback' => 'sanitize_text_field',
					),
				),
			)
		);

		register_rest_route(
			self::NAMESPACE,
			'/rates',
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => array( $this, 'get_rates' ),
				'permission_callback' => $permission,
			)
		);

		register_rest_route(
			self::NAMESPACE,
			'/editor',
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => array( $this, 'get_editor_data' ),
				'permission_callback' => static function () {
					return current_user_can( 'edit_posts' );
				},
			)
		);

		register_rest_route(
			self::NAMESPACE,
			'/settings',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => array( $this, 'save_settings' ),
				'permission_callback' => $permission,
				'args'                => array(
					'decimals'      => array(
						'type'     => 'integer',
						'required' => true,
						'enum'     => Settings::DECIMALS,
					),
					'number_format' => array(
						'type'     => 'string',
						'required' => true,
						'enum'     => Settings::NUMBER_FORMATS,
					),
					'show_updated'  => array(
						'type'     => 'boolean',
						'required' => true,
					),
					'show_credit'   => array(
						'type'     => 'boolean',
						'required' => true,
					),
				),
			)
		);
	}

	/**
	 * Only administrators can manage the connection.
	 *
	 * @return bool
	 */
	public function can_manage() {
		return current_user_can( Settings::CAPABILITY );
	}

	/**
	 * Current state.
	 *
	 * @return WP_REST_Response
	 */
	public function get_state() {
		return rest_ensure_response( self::state() );
	}

	/**
	 * Validate and save an API key.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function connect( WP_REST_Request $request ) {
		$api_key = (string) $request->get_param( 'api_key' );
		if ( '' === $api_key ) {
			return new WP_Error( 'rateexchanger_missing_key', __( 'Paste your API key to connect your RateExchanger.io account.', 'rateexchanger' ), array( 'status' => 400 ) );
		}

		$client  = new Client( $api_key );
		$account = $client->get_current_user();
		if ( is_wp_error( $account ) ) {
			return self::with_status( $account );
		}

		// A different key may belong to a different account; drop the old quota and collections.
		if ( Settings::api_key() !== $api_key ) {
			delete_option( Settings::USAGE_OPTION );
			Settings::forget_collections();
			Rates::forget();
		}
		update_option( Settings::API_KEY_OPTION, $api_key, false );
		Settings::save_account( $account );
		Settings::save_usage( $client->last_usage() );

		return rest_ensure_response( self::state() );
	}

	/**
	 * Re-fetch account details.
	 *
	 * @return WP_REST_Response|WP_Error
	 */
	public function refresh() {
		if ( '' === Settings::api_key() ) {
			return new WP_Error( 'rateexchanger_not_connected', __( 'Connect an API key first.', 'rateexchanger' ), array( 'status' => 400 ) );
		}

		$client  = new Client( Settings::api_key() );
		$account = $client->get_current_user();
		if ( is_wp_error( $account ) ) {
			return self::with_status( $account );
		}

		Settings::save_account( $account );
		Settings::save_usage( $client->last_usage() );
		return rest_ensure_response( self::state() );
	}

	/**
	 * Forget the key.
	 *
	 * @return WP_REST_Response
	 */
	public function disconnect() {
		delete_option( Settings::API_KEY_OPTION );
		delete_option( Settings::ACCOUNT_OPTION );
		delete_option( Settings::USAGE_OPTION );
		Settings::forget_collections();
		Rates::forget();
		return rest_ensure_response( self::state() );
	}

	/**
	 * Fetch the account's collections and store them.
	 *
	 * A plan without collections is stored as such, so the page can say so
	 * without asking the API again.
	 *
	 * @return WP_REST_Response|WP_Error
	 */
	public function sync_collections() {
		if ( '' === Settings::api_key() ) {
			return new WP_Error( 'rateexchanger_not_connected', __( 'Connect an API key first.', 'rateexchanger' ), array( 'status' => 400 ) );
		}

		$synced = Rates::sync_collections();
		if ( is_wp_error( $synced ) ) {
			return self::with_status( $synced );
		}
		return rest_ensure_response( self::state() );
	}

	/**
	 * Latest rates against the base currency, with names, sorted by code.
	 * Served from the same cache as the shortcodes.
	 *
	 * @return WP_REST_Response|WP_Error
	 */
	public function get_rates() {
		if ( '' === Settings::api_key() ) {
			return new WP_Error( 'rateexchanger_not_connected', __( 'Connect an API key first.', 'rateexchanger' ), array( 'status' => 400 ) );
		}

		$latest = Rates::latest();
		if ( null === $latest ) {
			return new WP_Error( 'rateexchanger_no_rates', __( 'Exchange rates couldn’t be loaded from RateExchanger.io. Try again in a few minutes.', 'rateexchanger' ), array( 'status' => 502 ) );
		}

		$names = $latest['names'];
		$rates = array();
		foreach ( $latest['rates'] as $code => $rate ) {
			$rates[] = array(
				'code' => $code,
				'name' => $names[ $code ] ?? '',
				'rate' => $rate,
			);
		}

		return rest_ensure_response(
			array(
				'base'      => $latest['base'],
				'timestamp' => $latest['timestamp'],
				'rates'     => $rates,
			)
		);
	}

	/**
	 * Choose the collection shown when a shortcode names none.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function set_default_collection( WP_REST_Request $request ) {
		$id = (string) $request->get_param( 'id' );
		if ( ! in_array( $id, wp_list_pluck( Settings::collections()['items'], 'id' ), true ) ) {
			return new WP_Error( 'rateexchanger_unknown_collection', __( 'That collection is no longer on your account. Sync your collections and try again.', 'rateexchanger' ), array( 'status' => 400 ) );
		}

		update_option( Settings::DEFAULT_COLLECTION_OPTION, $id, false );
		return rest_ensure_response( self::state() );
	}

	/**
	 * What the block settings need. Nothing secret: no key, no account details.
	 *
	 * @return WP_REST_Response
	 */
	public function get_editor_data() {
		if ( null === Settings::account() ) {
			return rest_ensure_response( array( 'connected' => false ) );
		}

		$latest      = Rates::latest();
		$collections = Settings::collections();
		$currencies  = array();
		foreach ( null !== $latest ? $latest['rates'] : array() as $code => $rate ) {
			$currencies[] = array(
				'code' => $code,
				'name' => $latest['names'][ $code ] ?? '',
			);
		}

		return rest_ensure_response(
			array(
				'connected'          => true,
				'base'               => null !== $latest ? $latest['base'] : '',
				'currencies'         => $currencies,
				'collections'        => array_map(
					static function ( $item ) {
						return array(
							'id'   => (string) $item['id'],
							'name' => (string) $item['name'],
						);
					},
					$collections['items']
				),
				'default_collection' => $collections['default'],
			)
		);
	}

	/**
	 * Save settings.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response
	 */
	public function save_settings( WP_REST_Request $request ) {
		$settings = array();
		foreach ( array_keys( Settings::defaults() ) as $key ) {
			$settings[ $key ] = $request->get_param( $key );
		}
		update_option( Settings::OPTION, $settings );

		return rest_ensure_response( self::state() );
	}

	/**
	 * Everything the admin app needs to render. Never includes the full key.
	 *
	 * @return array<string, mixed>
	 */
	public static function state() {
		$account   = Settings::account();
		$connected = null !== $account;

		return array(
			'connected'   => $connected,
			'account'     => $account,
			'key'         => $connected ? Settings::key_info() : null,
			'usage'       => $connected ? Settings::usage() : null,
			'collections' => $connected ? Settings::collections() : null,
			'settings'    => Settings::settings(),
		);
	}

	/**
	 * Make sure an upstream error carries an HTTP status the client can show.
	 *
	 * Upstream 401/403/429 become 400-level here; the admin user is
	 * authenticated with WordPress, so passing 401 through would be misleading.
	 *
	 * @param WP_Error $error Error from the API client.
	 * @return WP_Error
	 */
	private static function with_status( WP_Error $error ) {
		$data     = $error->get_error_data();
		$upstream = is_array( $data ) && isset( $data['status'] ) ? (int) $data['status'] : 0;
		$status   = in_array( $upstream, array( 401, 403 ), true ) ? 400 : ( 429 === $upstream ? 429 : 502 );

		return new WP_Error( $error->get_error_code(), $error->get_error_message(), array( 'status' => $status ) );
	}
}
