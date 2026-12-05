<?php
/**
 * Minimal HTTP client for the RateExchanger.io API.
 *
 * @package RateExchanger
 */

namespace RateExchanger\Api;

use WP_Error;

defined( 'ABSPATH' ) || exit;

/**
 * Talks to https://rateexchanger.io/api.
 */
final class Client {

	const BASE_URL = 'https://rateexchanger.io/api';

	/**
	 * Currency codes the rates endpoints use: ISO 4217, plus crypto tickers.
	 */
	const CODE_PATTERN = '/^[A-Z0-9]{3,5}$/';

	/**
	 * API token sent as a bearer token.
	 *
	 * @var string
	 */
	private $api_key;

	/**
	 * Usage for the current period from the last response. A limit of 0 means
	 * the plan has none; start and end are Unix timestamps.
	 *
	 * @var array{used: int, limit: int, start: int, end: int}|null
	 */
	private $usage = null;

	/**
	 * Constructor.
	 *
	 * @param string $api_key API token.
	 */
	public function __construct( $api_key ) {
		$this->api_key = (string) $api_key;
	}

	/**
	 * Usage from the most recent response, or null if it sent none.
	 *
	 * @return array{used: int, limit: int, start: int, end: int}|null
	 */
	public function last_usage() {
		return $this->usage;
	}

	/**
	 * Fetch the account that owns the API key.
	 *
	 * @return array{first_name: string, last_name: string, email: string, plan: string, base_currency: string}|WP_Error
	 */
	public function get_current_user() {
		$body = $this->get( '/user/current' );
		if ( is_wp_error( $body ) ) {
			return $body;
		}

		// Accept the user either at the top level or wrapped in "data" / "user".
		$user = $body;
		foreach ( array( 'data', 'user' ) as $wrapper ) {
			if ( isset( $user[ $wrapper ] ) && is_array( $user[ $wrapper ] ) ) {
				$user = $user[ $wrapper ];
			}
		}

		$first = self::string_at( $user, array( 'first_name' ), array( 'firstName' ) );
		$last  = self::string_at( $user, array( 'last_name' ), array( 'lastName' ) );
		if ( '' === $first && '' === $last ) {
			$parts = explode( ' ', self::string_at( $user, array( 'name' ) ), 2 );
			$first = $parts[0];
			$last  = isset( $parts[1] ) ? $parts[1] : '';
		}

		$email = sanitize_email( self::string_at( $user, array( 'email' ) ) );

		$plan = self::string_at(
			$user,
			array( 'plan', 'name' ),
			array( 'plan' ),
			array( 'current_plan', 'name' ),
			array( 'current_plan' ),
			array( 'subscription', 'plan', 'name' ),
			array( 'subscription', 'plan' ),
			array( 'subscription', 'name' )
		);

		// Prefer the usage block in the body; keep the headers as a fallback.
		$usage = self::usage_from_body( $user );
		if ( null !== $usage ) {
			$this->usage = $usage;
		}

		$base = strtoupper(
			self::string_at(
				$user,
				array( 'base_currency' ),
				array( 'baseCurrency' ),
				array( 'settings', 'base_currency' ),
				array( 'base' )
			)
		);
		if ( 1 !== preg_match( '/^[A-Z]{3}$/', $base ) ) {
			$base = '';
		}

		if ( '' === $email ) {
			return new WP_Error(
				'rateexchanger_unexpected_response',
				__( 'RateExchanger.io accepted the API key but sent back account details this plugin could not read.', 'rateexchanger' )
			);
		}

		return array(
			'first_name'    => sanitize_text_field( $first ),
			'last_name'     => sanitize_text_field( $last ),
			'email'         => $email,
			'plan'          => sanitize_text_field( $plan ),
			'base_currency' => $base,
		);
	}

	/**
	 * Fetch the account's collections with their latest rates.
	 *
	 * @return array<int, array{id: string, name: string, base: array{code: string, name: string}, markup: float, next_update: int, items: array<int, array{code: string, name: string, rate: float, updated_at: int}>}>|WP_Error
	 */
	public function get_collections() {
		$body = $this->get( '/collection' );
		if ( is_wp_error( $body ) ) {
			$data     = $body->get_error_data();
			$upstream = is_array( $data ) && isset( $data['body']['error'] ) && is_string( $data['body']['error'] ) ? $data['body']['error'] : '';
			if ( 'rateexchanger_http_403' === $body->get_error_code() && false !== stripos( $upstream, 'collections' ) ) {
				return new WP_Error(
					'rateexchanger_no_collections',
					__( 'Your RateExchanger.io plan doesn’t include collections. Upgrade your plan to show collections on this site.', 'rateexchanger' ),
					array( 'status' => 403 )
				);
			}
			return $body;
		}

		if ( ! isset( $body['data'] ) || ! is_array( $body['data'] ) ) {
			return new WP_Error(
				'rateexchanger_unexpected_response',
				__( 'RateExchanger.io sent back collections this plugin could not read. Try again in a few minutes.', 'rateexchanger' )
			);
		}

		$collections = array();
		foreach ( $body['data'] as $collection ) {
			if ( ! is_array( $collection ) || '' === self::string_at( $collection, array( 'id' ) ) ) {
				continue;
			}

			$items = array();
			foreach ( isset( $collection['items'] ) && is_array( $collection['items'] ) ? $collection['items'] : array() as $item ) {
				if ( ! is_array( $item ) ) {
					continue;
				}
				$code = strtoupper( self::string_at( $item, array( 'currency', 'code' ) ) );
				if ( 1 !== preg_match( '/^[A-Z]{3}$/', $code ) ) {
					continue;
				}
				$items[] = array(
					'code'       => $code,
					'name'       => sanitize_text_field( self::string_at( $item, array( 'currency', 'name' ) ) ),
					'rate'       => isset( $item['rate'] ) && is_numeric( $item['rate'] ) ? (float) $item['rate'] : 0.0,
					'updated_at' => self::timestamp_at( $item, 'updated_at' ),
				);
			}

			$base_code = strtoupper( self::string_at( $collection, array( 'base', 'code' ) ) );

			$collections[] = array(
				'id'          => sanitize_text_field( self::string_at( $collection, array( 'id' ) ) ),
				'name'        => sanitize_text_field( self::string_at( $collection, array( 'name' ) ) ),
				'base'        => array(
					'code' => 1 === preg_match( '/^[A-Z]{3}$/', $base_code ) ? $base_code : '',
					'name' => sanitize_text_field( self::string_at( $collection, array( 'base', 'name' ) ) ),
				),
				'markup'      => isset( $collection['markup'] ) && is_numeric( $collection['markup'] ) ? (float) $collection['markup'] : 0.0,
				'next_update' => self::timestamp_at( $collection, 'next_update' ),
				'items'       => $items,
			);
		}

		return $collections;
	}

	/**
	 * Fetch the latest rate of every currency from /exchange.
	 *
	 * The response is {"base": "USD", "next_update": "<ISO 8601>", "data":
	 * [{"currency": {"code", "name"}, "rate", "updated_at"}]}, where each rate
	 * is how much of that currency one unit of the base buys.
	 *
	 * @param string $base Currency to price everything against, or empty for the
	 *                     account's default. Only plans with a custom base
	 *                     currency may send one; others get a 403.
	 * @return array{base: string, timestamp: int, next_update: int, rates: array<string, float>, names: array<string, string>}|WP_Error
	 */
	public function get_latest( $base = '' ) {
		$body = $this->get( '' === $base ? '/exchange' : '/exchange?base=' . rawurlencode( $base ) );
		if ( is_wp_error( $body ) ) {
			return $body;
		}

		$rates     = array();
		$names     = array();
		$timestamp = 0;
		foreach ( isset( $body['data'] ) && is_array( $body['data'] ) ? $body['data'] : array() as $item ) {
			if ( ! is_array( $item ) ) {
				continue;
			}
			$code = strtoupper( self::string_at( $item, array( 'currency', 'code' ) ) );
			$rate = $item['rate'] ?? null;
			if ( 1 !== preg_match( self::CODE_PATTERN, $code ) || ! is_numeric( $rate ) || (float) $rate <= 0 ) {
				continue;
			}
			$rates[ $code ] = (float) $rate;
			$names[ $code ] = sanitize_text_field( self::string_at( $item, array( 'currency', 'name' ) ) );
			$timestamp      = max( $timestamp, self::timestamp_at( $item, 'updated_at' ) );
		}

		$base_code = strtoupper( self::string_at( $body, array( 'base' ) ) );
		if ( ! $rates || 1 !== preg_match( self::CODE_PATTERN, $base_code ) ) {
			return new WP_Error(
				'rateexchanger_unexpected_response',
				__( 'RateExchanger.io sent back exchange rates this plugin could not read. Try again in a few minutes.', 'rateexchanger' )
			);
		}

		ksort( $rates );

		return array(
			'base'        => $base_code,
			'timestamp'   => $timestamp,
			'next_update' => self::timestamp_at( $body, 'next_update' ),
			'rates'       => $rates,
			'names'       => array_filter( $names, 'strlen' ),
		);
	}

	/**
	 * Fetch the latest rate from one currency to another from /convert.
	 *
	 * The plan check happens on RateExchanger.io: plans without conversions
	 * get a 403, returned here as `rateexchanger_no_convert`.
	 *
	 * The response is {"data": {"from": {"code", "name"}, "to": {"code", "name"},
	 * "amount", "rate", "markup", "collection", "result", "updated_at"}}.
	 * Reads `rate`, falling back to `result` divided by the amount sent.
	 *
	 * @param string $from Currency code to convert from.
	 * @param string $to   Currency code to convert to.
	 * @return array{rate: float, timestamp: int}|WP_Error
	 */
	public function convert( $from, $to ) {
		$amount = 1;
		$body   = $this->get(
			'/convert?' . http_build_query(
				array(
					'from'   => $from,
					'to'     => $to,
					'amount' => $amount,
				)
			)
		);

		if ( is_wp_error( $body ) ) {
			// The key already works for rates by the time a conversion is shown,
			// so a 403 here means the plan doesn't include /convert.
			if ( 'rateexchanger_http_403' === $body->get_error_code() ) {
				return new WP_Error(
					'rateexchanger_no_convert',
					__( 'Your RateExchanger.io plan doesn’t include conversions. Upgrade your plan to show conversions on this site.', 'rateexchanger' ),
					array( 'status' => 403 )
				);
			}
			if ( in_array( $body->get_error_code(), array( 'rateexchanger_http_400', 'rateexchanger_http_404', 'rateexchanger_http_422' ), true ) ) {
				return new WP_Error(
					'rateexchanger_unknown_currency',
					/* translators: 1: currency code, such as "USD". 2: currency code, such as "EUR". */
					sprintf( __( 'RateExchanger.io couldn’t convert %1$s to %2$s. Use currency codes such as USD or EUR.', 'rateexchanger' ), $from, $to ),
					array( 'status' => 400 )
				);
			}
			return $body;
		}

		$data = isset( $body['data'] ) && is_array( $body['data'] ) ? $body['data'] : array();
		$rate = null;
		if ( isset( $data['rate'] ) && is_numeric( $data['rate'] ) ) {
			$rate = (float) $data['rate'];
		} elseif ( isset( $data['result'] ) && is_numeric( $data['result'] ) ) {
			$rate = (float) $data['result'] / $amount;
		}

		if ( null === $rate || $rate <= 0 ) {
			return new WP_Error(
				'rateexchanger_unexpected_response',
				__( 'RateExchanger.io sent back a conversion this plugin could not read. Try again in a few minutes.', 'rateexchanger' )
			);
		}

		return array(
			'rate'      => $rate,
			'timestamp' => self::timestamp_at( $data, 'updated_at' ),
		);
	}

	/**
	 * Perform an authenticated GET request and decode the JSON body.
	 *
	 * @param string $path Path relative to the API base, starting with "/".
	 * @return array<string, mixed>|WP_Error
	 */
	private function get( $path ) {
		$response = wp_remote_get(
			self::BASE_URL . $path,
			array(
				'timeout' => 10,
				'headers' => array(
					'Authorization' => 'Bearer ' . $this->api_key,
					'Accept'        => 'application/json',
				),
			)
		);

		if ( is_wp_error( $response ) ) {
			return new WP_Error(
				'rateexchanger_unreachable',
				/* translators: %s: underlying HTTP error message. */
				sprintf( __( 'Could not reach RateExchanger.io (%s). Check your connection and try again.', 'rateexchanger' ), $response->get_error_message() )
			);
		}

		$this->usage = self::usage_from_headers( $response );

		$status = (int) wp_remote_retrieve_response_code( $response );
		$body   = json_decode( wp_remote_retrieve_body( $response ), true );

		if ( 200 === $status && is_array( $body ) ) {
			return $body;
		}

		switch ( $status ) {
			case 401:
				$message = __( 'RateExchanger.io did not recognize that API key. Copy it again from your RateExchanger.io dashboard and paste it here.', 'rateexchanger' );
				break;
			case 403:
				$message = __( 'The API key is valid, but the account can’t use the API right now. Verify your email address or renew your subscription on RateExchanger.io, then try again.', 'rateexchanger' );
				break;
			case 429:
				$message = __( 'RateExchanger.io is limiting requests for this account. Wait a moment and try again, or check your plan’s monthly allowance.', 'rateexchanger' );
				break;
			default:
				/* translators: %d: HTTP status code. */
				$message = sprintf( __( 'RateExchanger.io returned an unexpected response (HTTP %d). Try again in a few minutes.', 'rateexchanger' ), $status );
		}

		return new WP_Error(
			'rateexchanger_http_' . $status,
			$message,
			array(
				'status' => $status,
				'body'   => is_array( $body ) ? $body : array(),
			)
		);
	}

	/**
	 * Read usage from the user's "usage" block:
	 * {"used": 7, "limit": 500, "period_start": "<ISO 8601>", "period_end": "<ISO 8601>"}.
	 *
	 * @param array<string, mixed> $user User object from /user/current.
	 * @return array{used: int, limit: int, start: int, end: int}|null
	 */
	private static function usage_from_body( array $user ) {
		$usage = isset( $user['usage'] ) && is_array( $user['usage'] ) ? $user['usage'] : null;
		if ( null === $usage || ! isset( $usage['used'] ) || ! is_numeric( $usage['used'] ) ) {
			return null;
		}

		$limit = isset( $usage['limit'] ) && is_numeric( $usage['limit'] ) ? (int) $usage['limit'] : 0;
		if ( 0 === $limit && isset( $user['plan']['limit'] ) && is_numeric( $user['plan']['limit'] ) ) {
			$limit = (int) $user['plan']['limit'];
		}

		$start = isset( $usage['period_start'] ) && is_string( $usage['period_start'] ) ? strtotime( $usage['period_start'] ) : false;
		$end   = isset( $usage['period_end'] ) && is_string( $usage['period_end'] ) ? strtotime( $usage['period_end'] ) : false;

		return array(
			'used'  => max( 0, (int) $usage['used'] ),
			'limit' => max( 0, $limit ),
			'start' => false === $start ? 0 : $start,
			'end'   => false === $end ? 0 : $end,
		);
	}

	/**
	 * Read usage from the X-RateLimit-* response headers. The period is taken
	 * to be the calendar month that ends at the reset time.
	 *
	 * @param array<string, mixed> $response Response from wp_remote_get().
	 * @return array{used: int, limit: int, start: int, end: int}|null
	 */
	private static function usage_from_headers( $response ) {
		$values = array();
		foreach ( array( 'limit', 'remaining', 'reset' ) as $name ) {
			$value = wp_remote_retrieve_header( $response, 'x-ratelimit-' . $name );
			if ( is_array( $value ) ) {
				$value = reset( $value );
			}
			if ( ! is_numeric( $value ) ) {
				return null;
			}
			$values[ $name ] = max( 0, (int) $value );
		}
		$end = $values['reset'];
		return array(
			'used'  => max( 0, $values['limit'] - $values['remaining'] ),
			'limit' => $values['limit'],
			'start' => $end ? (int) gmmktime( 0, 0, 0, (int) gmdate( 'n', $end ) - 1, 1, (int) gmdate( 'Y', $end ) ) : 0,
			'end'   => $end,
		);
	}

	/**
	 * Unix timestamp of an ISO 8601 date at the given key, or 0 when missing or unreadable.
	 *
	 * @param array<string, mixed> $data Source array.
	 * @param string               $key  Key holding the date.
	 * @return int
	 */
	private static function timestamp_at( array $data, $key ) {
		$time = isset( $data[ $key ] ) && is_string( $data[ $key ] ) ? strtotime( $data[ $key ] ) : false;
		return false === $time ? 0 : $time;
	}

	/**
	 * Return the first non-empty scalar found at any of the given key paths.
	 *
	 * @param array<string, mixed> $data     Source array.
	 * @param array<int, string>   ...$paths Key paths to try in order.
	 * @return string
	 */
	private static function string_at( array $data, array ...$paths ) {
		foreach ( $paths as $path ) {
			$value = $data;
			foreach ( $path as $key ) {
				if ( ! is_array( $value ) || ! array_key_exists( $key, $value ) ) {
					continue 2;
				}
				$value = $value[ $key ];
			}
			if ( is_scalar( $value ) && '' !== trim( (string) $value ) ) {
				return trim( (string) $value );
			}
		}
		return '';
	}
}
