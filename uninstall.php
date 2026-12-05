<?php
/**
 * Uninstall: remove all plugin data.
 *
 * @package RateExchanger
 */

defined( 'WP_UNINSTALL_PLUGIN' ) || exit;

delete_option( 'rateexchanger_settings' );
delete_option( 'rateexchanger_version' );
delete_option( 'rateexchanger_api_key' );
delete_option( 'rateexchanger_account' );
delete_option( 'rateexchanger_usage' );
delete_option( 'rateexchanger_collections' );
delete_option( 'rateexchanger_default_collection' );
delete_option( 'rateexchanger_collections_retry' );
delete_option( 'rateexchanger_latest' );
delete_option( 'rateexchanger_conversions' );
wp_clear_scheduled_hook( 'rateexchanger_refresh_rates' );
