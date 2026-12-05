<?php
/**
 * Deactivation routine.
 *
 * @package RateExchanger
 */

namespace RateExchanger;

defined( 'ABSPATH' ) || exit;

/**
 * Runs on plugin deactivation. Keep data; cleanup belongs in uninstall.php.
 */
final class Deactivator {

	/**
	 * Clear scheduled events and other transient runtime state.
	 *
	 * @return void
	 */
	public static function deactivate() {
		wp_clear_scheduled_hook( 'rateexchanger_refresh_rates' );
	}
}
