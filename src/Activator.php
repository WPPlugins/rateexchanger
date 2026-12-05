<?php
/**
 * Activation routine.
 *
 * @package RateExchanger
 */

namespace RateExchanger;

defined( 'ABSPATH' ) || exit;

/**
 * Runs on plugin activation.
 */
final class Activator {

	/**
	 * Seed default options without overwriting existing ones.
	 *
	 * @return void
	 */
	public static function activate() {
		add_option( Admin\Settings::OPTION, Admin\Settings::defaults() );
		update_option( 'rateexchanger_version', RATEEXCHANGER_VERSION, false );
	}
}
