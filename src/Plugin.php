<?php
/**
 * Main plugin class: wires up hooks.
 *
 * @package RateExchanger
 */

namespace RateExchanger;

use RateExchanger\Admin\Settings;

defined( 'ABSPATH' ) || exit;

/**
 * Plugin bootstrap.
 */
final class Plugin {

	/**
	 * Single instance.
	 *
	 * @var Plugin|null
	 */
	private static $instance = null;

	/**
	 * Get (and boot on first call) the plugin instance.
	 *
	 * @return Plugin
	 */
	public static function instance() {
		if ( null === self::$instance ) {
			self::$instance = new self();
			self::$instance->register_hooks();
		}
		return self::$instance;
	}

	/**
	 * Use instance().
	 */
	private function __construct() {}

	/**
	 * Register all actions and filters.
	 *
	 * @return void
	 */
	private function register_hooks() {
		// REST routes must register on every request type, not just wp-admin.
		( new Rest\SettingsController() )->register_hooks();

		$shortcodes = new Frontend\Shortcodes();
		$shortcodes->register_hooks();
		( new Frontend\Block( $shortcodes ) )->register_hooks();

		// Admin-only code stays out of front-end requests.
		if ( is_admin() ) {
			( new Settings() )->register_hooks();
		}
	}
}
