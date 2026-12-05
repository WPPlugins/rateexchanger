<?php
/**
 * Cached rates and collections for the shortcodes.
 *
 * @package RateExchanger
 */

namespace RateExchanger\Data;

use RateExchanger\Admin\Settings;
use RateExchanger\Api\Client;
use WP_Error;

defined( 'ABSPATH' ) || exit;

/**
 * Serves stored data and refreshes it from the API when it goes stale.
 *
 * Refreshes happen during the request that finds the data stale. A
 * `retry_after` time keeps concurrent requests from all calling the API at
 * once, and backs off after a failure; until then the last good copy is used.
 */
final class Rates {

	const LATEST_OPTION            = 'rateexchanger_latest';
	const COLLECTIONS_RETRY_OPTION = 'rateexchanger_collections_retry';
	const CONVERSIONS_OPTION       = 'rateexchanger_conversions';

	/**
	 * Most currency pairs kept in the conversion cache.
	 */
	const MAX_CONVERSIONS = 50;

	/**
	 * Seconds other requests wait while one is fetching.
	 */
	const IN_FLIGHT = 30;

	/**
	 * Seconds to wait before trying again after a failed request.
	 */
	const RETRY_AFTER_FAILURE = 300;

	/**
	 * Seconds between collection syncs, even when the API says rates changed.
	 */
	const MIN_COLLECTIONS_INTERVAL = 300;

	/**
	 * Latest rates, or null when none can be had.
	 *
	 * `rates` includes the base currency itself at 1. `base` is normally the
	 * account's base currency; it is the API's default when the plan can't
	 * choose one.
	 *
	 * @return array{base: string, timestamp: int, rates: array<string, float>, names: array<string, string>}|null
	 */
	public static function latest() {
		$account = Settings::account();
		if ( null === $account ) {
			return null;
		}

		$base   = $account['base_currency'];
		$stored = get_option( self::LATEST_OPTION );
		$stored = is_array( $stored ) ? $stored : array();
		$usable = ! empty( $stored['rates'] ) && is_array( $stored['rates'] ) && ! empty( $stored['base'] );
		$fresh  = $usable
			&& ( $stored['account_base'] ?? null ) === $base
			&& time() < self::expires_at( $stored );

		if ( ! $fresh && self::may_try( $stored ) ) {
			$stored['retry_after'] = time() + self::IN_FLIGHT;
			update_option( self::LATEST_OPTION, $stored, false );

			$client = new Client( Settings::api_key() );
			// What worked last time, unless the account's base has changed since.
			$base_mode = ( $stored['account_base'] ?? null ) === $base ? ( $stored['base_mode'] ?? '' ) : '';
			$latest    = self::fetch_latest( $client, $base, $base_mode );
			if ( is_wp_error( $latest ) ) {
				$stored['retry_after'] = time() + self::RETRY_AFTER_FAILURE;
			} else {
				$stored = $latest + array(
					'account_base' => $base,
					'base_mode'    => $base_mode,
					'fetched_at'   => time(),
					'retry_after'  => 0,
				);
				$usable = true;
				Settings::save_usage( $client->last_usage() );
			}
			update_option( self::LATEST_OPTION, $stored, false );
		}

		if ( ! $usable ) {
			return null;
		}

		$rates                    = $stored['rates'];
		$rates[ $stored['base'] ] = 1.0;

		return array(
			'base'      => (string) $stored['base'],
			'timestamp' => (int) ( $stored['timestamp'] ?? 0 ),
			'rates'     => $rates,
			'names'     => isset( $stored['names'] ) && is_array( $stored['names'] ) ? $stored['names'] : array(),
		);
	}

	/**
	 * One collection by id, or the default collection for an empty id.
	 * Re-syncs the collections first when their rates have been updated.
	 *
	 * @param string $id Collection id.
	 * @return array<string, mixed>|null
	 */
	public static function collection( $id ) {
		$collections = Settings::collections();

		if ( self::collections_stale( $collections ) && time() >= (int) get_option( self::COLLECTIONS_RETRY_OPTION, 0 ) ) {
			update_option( self::COLLECTIONS_RETRY_OPTION, time() + self::IN_FLIGHT, false );
			$synced = self::sync_collections();
			update_option( self::COLLECTIONS_RETRY_OPTION, is_wp_error( $synced ) ? time() + self::RETRY_AFTER_FAILURE : 0, false );
			$collections = Settings::collections();
		}

		$id = '' === $id ? $collections['default'] : $id;
		foreach ( $collections['items'] as $collection ) {
			if ( isset( $collection['id'] ) && (string) $collection['id'] === $id ) {
				return $collection;
			}
		}
		return null;
	}

	/**
	 * The latest rate from one currency to another, from /convert.
	 *
	 * Each pair is cached for the same time as the latest rates, so a page view
	 * rarely costs an API request. A refusal (such as a plan without
	 * conversions) is cached too, so a Free site doesn't ask on every view.
	 *
	 * @param string $from Currency code to convert from.
	 * @param string $to   Currency code to convert to.
	 * @return array{rate: float, timestamp: int}|WP_Error
	 */
	public static function conversion( $from, $to ) {
		if ( null === Settings::account() ) {
			return new WP_Error( 'rateexchanger_not_connected', __( 'Connect a RateExchanger.io account first.', 'rateexchanger' ) );
		}

		$key   = $from . ':' . $to;
		$cache = get_option( self::CONVERSIONS_OPTION );
		$cache = is_array( $cache ) ? $cache : array();
		$entry = isset( $cache[ $key ] ) && is_array( $cache[ $key ] ) ? $cache[ $key ] : array();
		$fresh = time() < (int) ( $entry['expires_at'] ?? 0 );

		if ( ! $fresh && self::may_try( $entry ) ) {
			$entry['retry_after'] = time() + self::IN_FLIGHT;
			$cache[ $key ]        = $entry;
			update_option( self::CONVERSIONS_OPTION, $cache, false );

			$client = new Client( Settings::api_key() );
			$result = $client->convert( $from, $to );

			if ( ! is_wp_error( $result ) ) {
				$entry = array(
					'rate'        => $result['rate'],
					'timestamp'   => $result['timestamp'],
					'expires_at'  => time() + self::ttl(),
					'retry_after' => 0,
				);
				Settings::save_usage( $client->last_usage() );
			} elseif ( in_array( $result->get_error_code(), array( 'rateexchanger_no_convert', 'rateexchanger_unknown_currency' ), true ) ) {
				// A firm answer: keep it as long as a rate would be kept.
				$entry = array(
					'error'       => $result->get_error_code(),
					'message'     => $result->get_error_message(),
					'expires_at'  => time() + self::ttl(),
					'retry_after' => 0,
				);
			} else {
				// Temporary failure: keep the last good rate and wait before retrying.
				$entry['retry_after'] = time() + self::RETRY_AFTER_FAILURE;
				if ( ! isset( $entry['rate'] ) ) {
					$entry['error']   = $result->get_error_code();
					$entry['message'] = $result->get_error_message();
				}
			}

			unset( $cache[ $key ] );
			$cache[ $key ] = $entry;
			if ( count( $cache ) > self::MAX_CONVERSIONS ) {
				$cache = array_slice( $cache, -self::MAX_CONVERSIONS, null, true );
			}
			update_option( self::CONVERSIONS_OPTION, $cache, false );
		}

		if ( isset( $entry['rate'] ) && empty( $entry['error'] ) ) {
			return array(
				'rate'      => (float) $entry['rate'],
				'timestamp' => (int) ( $entry['timestamp'] ?? 0 ),
			);
		}
		if ( ! empty( $entry['error'] ) ) {
			return new WP_Error( (string) $entry['error'], (string) ( $entry['message'] ?? '' ) );
		}
		// Another request is fetching this pair right now.
		return new WP_Error( 'rateexchanger_pending', '' );
	}

	/**
	 * Fetch the account's collections and store them. A plan without
	 * collections is stored as such.
	 *
	 * @return true|WP_Error
	 */
	public static function sync_collections() {
		$collections = ( new Client( Settings::api_key() ) )->get_collections();
		if ( is_wp_error( $collections ) ) {
			if ( 'rateexchanger_no_collections' !== $collections->get_error_code() ) {
				return $collections;
			}
			Settings::save_collections( array(), false );
			return true;
		}

		Settings::save_collections( $collections );
		return true;
	}

	/**
	 * Drop data that belongs to the connected account.
	 *
	 * @return void
	 */
	public static function forget() {
		delete_option( self::LATEST_OPTION );
		delete_option( self::COLLECTIONS_RETRY_OPTION );
		delete_option( self::CONVERSIONS_OPTION );
	}

	/**
	 * Fetch rates against the account's base currency.
	 *
	 * Only plans with a custom base currency may send `base`; the rest get a
	 * 403 even when it matches their default. So ask without it, and send it
	 * only when the default comes back different. `$mode` remembers what
	 * worked so later refreshes take one request: "send" sends `base`,
	 * "default" uses the default even though it differs, "" means unknown.
	 *
	 * @param Client $client API client.
	 * @param string $base   Account's base currency.
	 * @param string $mode   What worked last time; updated with what worked now.
	 * @return array<string, mixed>|WP_Error
	 */
	private static function fetch_latest( Client $client, $base, &$mode ) {
		if ( 'send' === $mode && '' !== $base ) {
			$latest = $client->get_latest( $base );
			if ( ! is_wp_error( $latest ) || 'rateexchanger_http_403' !== $latest->get_error_code() ) {
				return $latest;
			}
			// The plan no longer includes a custom base currency.
			$mode = '';
		}

		$latest = $client->get_latest();
		if ( ! is_wp_error( $latest ) && '' !== $base && $latest['base'] !== $base && 'default' !== $mode ) {
			$custom = $client->get_latest( $base );
			if ( ! is_wp_error( $custom ) ) {
				$mode = 'send';
				return $custom;
			}
			$mode = 'default';
		}
		return $latest;
	}

	/**
	 * When stored rates go stale: the API's next update, or a fallback TTL when
	 * it sent none. Never sooner than a minute after fetching.
	 *
	 * @param array<string, mixed> $stored Stored rates.
	 * @return int Unix seconds.
	 */
	private static function expires_at( array $stored ) {
		$fetched = (int) ( $stored['fetched_at'] ?? 0 );
		$next    = (int) ( $stored['next_update'] ?? 0 );
		return max( $fetched + MINUTE_IN_SECONDS, $next > 0 ? $next : $fetched + self::ttl() );
	}

	/**
	 * Seconds to keep the latest rates when the API doesn't say when they next change.
	 *
	 * 15 minutes, made longer (up to an hour) when the monthly request
	 * allowance RateExchanger.io reports couldn't cover refreshing that often:
	 * a refresh may use at most a quarter of the allowance over the period.
	 *
	 * @return int
	 */
	private static function ttl() {
		$ttl   = 15 * MINUTE_IN_SECONDS;
		$usage = Settings::usage();
		if ( null !== $usage && $usage['limit'] > 0 ) {
			$period = $usage['end'] > $usage['start'] ? $usage['end'] - $usage['start'] : MONTH_IN_SECONDS;
			$needed = (int) ceil( $period / ( $usage['limit'] / 4 ) );
			$ttl    = min( HOUR_IN_SECONDS, max( $ttl, $needed ) );
		}

		/**
		 * Filters how long the latest rates are kept when the API sends no next update time.
		 *
		 * @param int $ttl Seconds.
		 */
		return max( MINUTE_IN_SECONDS, (int) apply_filters( 'rateexchanger_rates_ttl', $ttl ) );
	}

	/**
	 * Whether no other request is fetching and no recent failure asks to wait.
	 *
	 * @param array<string, mixed> $stored Stored data with an optional `retry_after`.
	 * @return bool
	 */
	private static function may_try( array $stored ) {
		return time() >= (int) ( $stored['retry_after'] ?? 0 );
	}

	/**
	 * Whether stored collections should be synced again.
	 *
	 * @param array<string, mixed> $collections From Settings::collections().
	 * @return bool
	 */
	private static function collections_stale( array $collections ) {
		if ( '' === Settings::api_key() ) {
			return false;
		}
		if ( 0 === $collections['synced_at'] ) {
			return true;
		}
		return $collections['available']
			&& $collections['next_update'] > 0
			&& time() >= $collections['next_update']
			&& time() >= $collections['synced_at'] + self::MIN_COLLECTIONS_INTERVAL;
	}
}
