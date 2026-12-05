<?php
/**
 * Admin page shell, option storage, and React app bootstrapping.
 *
 * @package RateExchanger
 */

namespace RateExchanger\Admin;

use RateExchanger\Rest\SettingsController;

defined( 'ABSPATH' ) || exit;

/**
 * Registers the top-level RateExchanger admin page and mounts the React app.
 */
final class Settings {

	const OPTION                    = 'rateexchanger_settings';
	const API_KEY_OPTION            = 'rateexchanger_api_key';
	const ACCOUNT_OPTION            = 'rateexchanger_account';
	const USAGE_OPTION              = 'rateexchanger_usage';
	const COLLECTIONS_OPTION        = 'rateexchanger_collections';
	const DEFAULT_COLLECTION_OPTION = 'rateexchanger_default_collection';
	const PAGE                      = 'rateexchanger';
	const CAPABILITY                = 'manage_options';
	const SCRIPT_HANDLE             = 'rateexchanger-admin';

	/**
	 * Monochrome 20x20 version of the RateExchanger.io exchange-arrows mark.
	 *
	 * Fill-only shapes, because WordPress's svg-painter recolors `fill` to the
	 * admin color scheme (default, hover and current states) but not `stroke`.
	 */
	const MENU_ICON_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><path fill="black" d="M2 5.5h12v2H2zM13 2l5 4.5-5 4.5zM6 12.5h12v2H6zM7 9l-5 4.5 5 4.5z"/></svg>';

	/**
	 * Hook suffix returned by add_menu_page().
	 *
	 * @var string
	 */
	private $hook_suffix = '';

	/**
	 * Allowed values for the choice settings.
	 */
	const DECIMALS       = array( 2, 4 );
	const NUMBER_FORMATS = array( 'site', 'en', 'eu' );

	/**
	 * Default option values.
	 *
	 * @return array{decimals: int, number_format: string, show_updated: bool, show_credit: bool}
	 */
	public static function defaults() {
		return array(
			'decimals'      => 4,
			'number_format' => 'site',
			'show_updated'  => true,
			'show_credit'   => false,
		);
	}

	/**
	 * Hook into admin.
	 *
	 * @return void
	 */
	public function register_hooks() {
		add_action( 'admin_menu', array( $this, 'add_page' ) );
		add_action( 'admin_enqueue_scripts', array( $this, 'enqueue_assets' ) );
	}

	/**
	 * Add the top-level admin menu page.
	 *
	 * @return void
	 */
	public function add_page() {
		$this->hook_suffix = (string) add_menu_page(
			__( 'RateExchanger', 'rateexchanger' ),
			__( 'RateExchanger', 'rateexchanger' ),
			self::CAPABILITY,
			self::PAGE,
			array( $this, 'render_page' ),
			// A base64 data URI is what makes WP size it like a dashicon and repaint it.
			'data:image/svg+xml;base64,' . base64_encode( self::MENU_ICON_SVG ), // phpcs:ignore WordPress.PHP.DiscouragedPHPFunctions.obfuscation_base64_encode
			81 // Just below Settings.
		);
	}

	/**
	 * Enqueue the React app on our page only.
	 *
	 * @param string $hook_suffix Current admin page.
	 * @return void
	 */
	public function enqueue_assets( $hook_suffix ) {
		if ( $hook_suffix !== $this->hook_suffix ) {
			return;
		}

		$asset_file = RATEEXCHANGER_PATH . 'build/admin.asset.php';
		if ( ! is_readable( $asset_file ) ) {
			return;
		}
		$asset = require $asset_file;

		wp_enqueue_script(
			self::SCRIPT_HANDLE,
			RATEEXCHANGER_URL . 'build/admin.js',
			$asset['dependencies'],
			$asset['version'],
			true
		);
		wp_set_script_translations( self::SCRIPT_HANDLE, 'rateexchanger', RATEEXCHANGER_PATH . 'languages' );

		// Boot with the current state so the first paint needs no request.
		wp_add_inline_script(
			self::SCRIPT_HANDLE,
			'window.rateExchangerAdmin = ' . wp_json_encode(
				array(
					'initialState' => SettingsController::state(),
					'links'        => array(
						'keys'        => 'https://rateexchanger.io/dashboard#keys',
						'profile'     => 'https://rateexchanger.io/dashboard#profile',
						'docs'        => 'https://rateexchanger.io/docs',
						'signup'      => 'https://rateexchanger.io/signup',
						'collections' => 'https://rateexchanger.io/dashboard/collection',
						'plans'       => 'https://rateexchanger.io/plans',
					),
				)
			) . ';',
			'before'
		);

		wp_enqueue_style( 'wp-components' );
		wp_enqueue_style(
			self::SCRIPT_HANDLE,
			RATEEXCHANGER_URL . 'build/style-admin.css',
			array( 'wp-components' ),
			$asset['version']
		);
	}

	/**
	 * All settings, validated, with defaults filled in.
	 *
	 * @return array{decimals: int, number_format: string, show_updated: bool, show_credit: bool}
	 */
	public static function settings() {
		$saved    = get_option( self::OPTION, array() );
		$settings = wp_parse_args( is_array( $saved ) ? $saved : array(), self::defaults() );

		$decimals = (int) $settings['decimals'];
		$format   = (string) $settings['number_format'];

		return array(
			'decimals'      => in_array( $decimals, self::DECIMALS, true ) ? $decimals : 4,
			'number_format' => in_array( $format, self::NUMBER_FORMATS, true ) ? $format : 'site',
			'show_updated'  => (bool) $settings['show_updated'],
			// Off unless the site owner turns it on (Guideline 10).
			'show_credit'   => (bool) $settings['show_credit'],
		);
	}

	/**
	 * The saved API key, or an empty string.
	 *
	 * @return string
	 */
	public static function api_key() {
		return (string) get_option( self::API_KEY_OPTION, '' );
	}

	/**
	 * The connected account details, or null when not connected.
	 *
	 * @return array{first_name: string, last_name: string, email: string, plan: string, base_currency: string, checked_at: int}|null
	 */
	public static function account() {
		$account = get_option( self::ACCOUNT_OPTION );
		if ( '' === self::api_key() || ! is_array( $account ) || empty( $account['email'] ) ) {
			return null;
		}
		$account = wp_parse_args(
			$account,
			array(
				'first_name'    => '',
				'last_name'     => '',
				'email'         => '',
				'plan'          => '',
				'base_currency' => '',
				'checked_at'    => 0,
			)
		);
		$account['checked_at'] = (int) $account['checked_at'];
		return $account;
	}

	/**
	 * Store account details returned by the API.
	 *
	 * @param array<string, string> $account Account details.
	 * @return void
	 */
	public static function save_account( array $account ) {
		$previous = self::account();
		if ( null !== $previous && $previous['plan'] !== ( $account['plan'] ?? '' ) ) {
			// Cached conversions, and refusals, depend on the plan.
			delete_option( \RateExchanger\Data\Rates::CONVERSIONS_OPTION );
		}
		$account['checked_at'] = time();
		update_option( self::ACCOUNT_OPTION, $account, false );
	}

	/**
	 * Safe-to-show facts about the saved key: its last four characters.
	 *
	 * @return array{last4: string}|null
	 */
	public static function key_info() {
		$key = self::api_key();
		if ( '' === $key ) {
			return null;
		}
		return array(
			// Short keys would give too much away.
			'last4' => strlen( $key ) >= 12 ? substr( $key, -4 ) : '',
		);
	}

	/**
	 * Usage for the current period as last reported by the API, or null.
	 *
	 * @return array{used: int, limit: int, start: int, end: int, checked_at: int}|null
	 */
	public static function usage() {
		$usage = get_option( self::USAGE_OPTION );
		if ( ! is_array( $usage ) || ! isset( $usage['used'] ) ) {
			return null;
		}
		$int = static function ( $key ) use ( $usage ) {
			return isset( $usage[ $key ] ) ? (int) $usage[ $key ] : 0;
		};
		return array(
			'used'       => $int( 'used' ),
			'limit'      => $int( 'limit' ),
			'start'      => $int( 'start' ),
			'end'        => $int( 'end' ),
			'checked_at' => $int( 'checked_at' ),
		);
	}

	/**
	 * Store the usage reported by the API. A null value keeps what was stored.
	 *
	 * @param array{used: int, limit: int, start: int, end: int}|null $usage Usage.
	 * @return void
	 */
	public static function save_usage( $usage ) {
		if ( null === $usage ) {
			return;
		}
		$usage['checked_at'] = time();
		update_option( self::USAGE_OPTION, $usage, false );
	}

	/**
	 * Collections as last synced from the API, with the default collection's id.
	 *
	 * `available` is false when the plan doesn't include collections. `default`
	 * falls back to the first collection when the saved one is gone.
	 *
	 * @return array{items: array<int, array<string, mixed>>, synced_at: int, next_update: int, available: bool, default: string}
	 */
	public static function collections() {
		$stored = get_option( self::COLLECTIONS_OPTION );
		$stored = is_array( $stored ) ? $stored : array();
		$items  = isset( $stored['items'] ) && is_array( $stored['items'] ) ? array_values( $stored['items'] ) : array();
		$ids    = wp_list_pluck( $items, 'id' );

		$default = (string) get_option( self::DEFAULT_COLLECTION_OPTION, '' );
		if ( ! in_array( $default, $ids, true ) ) {
			$default = isset( $ids[0] ) ? (string) $ids[0] : '';
		}

		$next_updates = array_filter( array_map( 'intval', wp_list_pluck( $items, 'next_update' ) ) );

		return array(
			'items'       => $items,
			'synced_at'   => isset( $stored['synced_at'] ) ? (int) $stored['synced_at'] : 0,
			'next_update' => $next_updates ? min( $next_updates ) : 0,
			'available'   => ! isset( $stored['available'] ) || (bool) $stored['available'],
			'default'     => $default,
		);
	}

	/**
	 * Store collections fetched from the API.
	 *
	 * @param array<int, array<string, mixed>> $items     Collections.
	 * @param bool                             $available Whether the plan includes collections.
	 * @return void
	 */
	public static function save_collections( array $items, $available = true ) {
		update_option(
			self::COLLECTIONS_OPTION,
			array(
				'items'     => $items,
				'synced_at' => time(),
				'available' => (bool) $available,
			),
			false
		);
	}

	/**
	 * Forget the synced collections and the default choice.
	 *
	 * @return void
	 */
	public static function forget_collections() {
		delete_option( self::COLLECTIONS_OPTION );
		delete_option( self::DEFAULT_COLLECTION_OPTION );
	}

	/**
	 * Page shell; React mounts into the root element.
	 *
	 * @return void
	 */
	public function render_page() {
		if ( ! current_user_can( self::CAPABILITY ) ) {
			return;
		}

		if ( ! is_readable( RATEEXCHANGER_PATH . 'build/admin.asset.php' ) ) {
			printf(
				'<div class="wrap"><h1>%1$s</h1><div class="notice notice-error"><p>%2$s</p></div></div>',
				esc_html( get_admin_page_title() ),
				esc_html__( 'The admin app has not been built. Run "npm install && npm run build" in the plugin folder.', 'rateexchanger' )
			);
			return;
		}

		echo '<div id="rateexchanger-admin" class="rateexchanger-admin"></div>';
	}
}
