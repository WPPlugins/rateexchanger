<?php
/**
 * Plugin Name:       RateExchanger
 * Plugin URI:        https://rateexchanger.io/wordpress-plugin
 * Description:       Show live exchange rates, currency collections and conversions from RateExchanger.io with shortcodes or the Exchange Rates block.
 * Version:           0.1.0
 * Requires at least: 6.6
 * Requires PHP:      7.4
 * Author:            RateExchanger.io
 * Author URI:        https://rateexchanger.io
 * License:           GPL-2.0-or-later
 * License URI:       https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain:       rateexchanger
 *
 * @package RateExchanger
 */

namespace RateExchanger;

defined( 'ABSPATH' ) || exit;

define( 'RATEEXCHANGER_VERSION', '0.1.0' );
define( 'RATEEXCHANGER_FILE', __FILE__ );
define( 'RATEEXCHANGER_PATH', plugin_dir_path( __FILE__ ) );
define( 'RATEEXCHANGER_URL', plugin_dir_url( __FILE__ ) );

/*
 * PSR-4 style autoloader: RateExchanger\Admin\Settings => src/Admin/Settings.php
 */
spl_autoload_register(
	static function ( $class ) {
		$prefix = __NAMESPACE__ . '\\';
		if ( 0 !== strpos( $class, $prefix ) ) {
			return;
		}
		$relative = substr( $class, strlen( $prefix ) );
		$file     = RATEEXCHANGER_PATH . 'src/' . str_replace( '\\', '/', $relative ) . '.php';
		if ( is_readable( $file ) ) {
			require_once $file;
		}
	}
);

// Lifecycle hooks must be registered at file scope, not inside other hooks.
register_activation_hook( __FILE__, array( Activator::class, 'activate' ) );
register_deactivation_hook( __FILE__, array( Deactivator::class, 'deactivate' ) );

add_action( 'plugins_loaded', array( Plugin::class, 'instance' ) );
