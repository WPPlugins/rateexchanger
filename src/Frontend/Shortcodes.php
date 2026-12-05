<?php
/**
 * The [rateexchanger_rates], [rateexchanger_collection] and
 * [rateexchanger_convert] shortcodes.
 *
 * @package RateExchanger
 */

namespace RateExchanger\Frontend;

use RateExchanger\Admin\Settings;
use RateExchanger\Api\Client;
use RateExchanger\Data\Rates;

defined( 'ABSPATH' ) || exit;

/**
 * Renders exchange rates in posts, pages and widgets.
 *
 * When a shortcode can't render, visitors see nothing and administrators see
 * a short note saying why.
 */
final class Shortcodes {

	const STYLE_HANDLE = 'rateexchanger-shortcodes';
	const CREDIT_URL   = 'https://rateexchanger.io';

	/**
	 * Hook into WordPress.
	 *
	 * @return void
	 */
	public function register_hooks() {
		add_action( 'init', array( $this, 'register' ) );
	}

	/**
	 * Register the shortcodes and their stylesheet.
	 *
	 * @return void
	 */
	public function register() {
		wp_register_style( self::STYLE_HANDLE, RATEEXCHANGER_URL . 'assets/css/shortcodes.css', array(), RATEEXCHANGER_VERSION );

		add_shortcode( 'rateexchanger_rates', array( $this, 'rates' ) );
		add_shortcode( 'rateexchanger_collection', array( $this, 'collection' ) );
		add_shortcode( 'rateexchanger_convert', array( $this, 'convert' ) );
	}

	/**
	 * [rateexchanger_rates title="…" description="…"]: every currency against
	 * the base currency. All plans.
	 *
	 * @param array<string, string>|string $atts Shortcode attributes.
	 * @return string
	 */
	public function rates( $atts ) {
		$atts = shortcode_atts(
			array(
				'title'       => '',
				'description' => null,
			),
			$atts,
			'rateexchanger_rates'
		);

		if ( null === Settings::account() ) {
			return self::not_connected();
		}

		$latest = Rates::latest();
		if ( null === $latest ) {
			return self::no_rates();
		}

		$names = $latest['names'];
		$base  = $latest['base'];
		$rows  = array();
		foreach ( $latest['rates'] as $code => $rate ) {
			if ( $code !== $base ) {
				$rows[] = array(
					'code' => $code,
					'name' => $names[ $code ] ?? '',
					'rate' => $rate,
				);
			}
		}

		$base_name = $names[ $base ] ?? '';
		$subtitle  = '' !== $base_name
			/* translators: 1: currency name, such as "US Dollar". 2: currency code, such as "USD". */
			? sprintf( __( 'For 1 %1$s (%2$s)', 'rateexchanger' ), $base_name, $base )
			/* translators: %s: currency code, such as "USD". */
			: sprintf( __( 'For 1 %s', 'rateexchanger' ), $base );

		return self::table(
			self::text( $atts['title'], __( 'Exchange rates', 'rateexchanger' ) ),
			self::description( $atts['description'], $subtitle ),
			$base,
			$rows,
			$latest['timestamp']
		);
	}

	/**
	 * [rateexchanger_collection collection="…" title="…" description="…"]: one
	 * collection. RateExchanger.io decides whether the account's plan includes collections.
	 *
	 * @param array<string, string>|string $atts Shortcode attributes.
	 * @return string
	 */
	public function collection( $atts ) {
		$atts = shortcode_atts(
			array(
				'collection'  => '',
				'title'       => '',
				'description' => null,
			),
			$atts,
			'rateexchanger_collection'
		);

		if ( null === Settings::account() ) {
			return self::not_connected();
		}
		$id         = sanitize_text_field( (string) $atts['collection'] );
		$collection = Rates::collection( $id );
		if ( null === $collection ) {
			// Nothing stored to show. Only explain why: when RateExchanger.io's
			// API refused collections for this account, say so.
			if ( ! Settings::collections()['available'] ) {
				return self::notice( __( 'RateExchanger.io didn’t return any collections for this account, so this shows nothing to visitors.', 'rateexchanger' ) );
			}
			return self::notice(
				'' === $id
					? __( 'There’s no collection to show yet. Create one on RateExchanger.io, then sync it on the Collections tab.', 'rateexchanger' )
					/* translators: %s: collection ID from the shortcode. */
					: sprintf( __( 'There’s no collection with the ID “%s”. Copy the shortcode again from the Collections tab.', 'rateexchanger' ), $id )
			);
		}

		$base      = (string) ( $collection['base']['code'] ?? '' );
		$base_name = (string) ( $collection['base']['name'] ?? '' );
		if ( '' !== $base && '' !== $base_name ) {
			/* translators: 1: currency name, such as "US Dollar". 2: currency code, such as "USD". */
			$subtitle = sprintf( __( 'Exchange rates for 1 %1$s (%2$s)', 'rateexchanger' ), $base_name, $base );
		} elseif ( '' !== $base ) {
			/* translators: %s: currency code, such as "USD". */
			$subtitle = sprintf( __( 'Exchange rates for 1 %s', 'rateexchanger' ), $base );
		} else {
			$subtitle = '';
		}

		$rows    = array();
		$updated = 0;
		foreach ( (array) $collection['items'] as $item ) {
			$rows[]  = array(
				'code' => (string) $item['code'],
				'name' => (string) $item['name'],
				'rate' => (float) $item['rate'],
			);
			$updated = max( $updated, (int) $item['updated_at'] );
		}

		return self::table(
			self::text( $atts['title'], (string) $collection['name'] ),
			self::description( $atts['description'], $subtitle ),
			$base,
			$rows,
			$updated
		);
	}

	/**
	 * [rateexchanger_convert from="USD" to="EUR" amount="100"]: one conversion. RateExchanger.io decides whether the account's plan includes conversions.
	 *
	 * Gets the rate from RateExchanger.io's /convert, cached per currency pair.
	 *
	 * @param array<string, string>|string $atts Shortcode attributes.
	 * @return string
	 */
	public function convert( $atts ) {
		$atts = shortcode_atts(
			array(
				'from'   => '',
				'to'     => '',
				'amount' => '',
			),
			$atts,
			'rateexchanger_convert'
		);

		if ( null === Settings::account() ) {
			return self::not_connected();
		}
		$from   = strtoupper( trim( (string) $atts['from'] ) );
		$to     = strtoupper( trim( (string) $atts['to'] ) );
		$amount = str_replace( array( ',', ' ' ), '', trim( (string) $atts['amount'] ) );

		if ( '' === $from || '' === $to ) {
			return self::notice( __( 'Add the currencies to convert between, like from="USD" to="EUR".', 'rateexchanger' ) );
		}
		if ( 1 !== preg_match( '/^\d+(\.\d+)?$/', $amount ) || (float) $amount <= 0 ) {
			return self::notice( __( 'Add an amount greater than 0, like amount="100".', 'rateexchanger' ) );
		}

		foreach ( array( $from, $to ) as $code ) {
			if ( 1 !== preg_match( Client::CODE_PATTERN, $code ) ) {
				return self::notice(
					/* translators: %s: currency code from the shortcode. */
					sprintf( __( '“%s” isn’t a currency code. Use a code such as USD or EUR.', 'rateexchanger' ), $code )
				);
			}
		}

		// RateExchanger.io decides whether the plan includes conversions.
		$conversion = Rates::conversion( $from, $to );
		if ( is_wp_error( $conversion ) ) {
			switch ( $conversion->get_error_code() ) {
				case 'rateexchanger_no_convert':
				case 'rateexchanger_unknown_currency':
					return self::notice( $conversion->get_error_message() );
				default:
					return self::no_rates();
			}
		}

		$amount   = (float) $amount;
		$rate     = $conversion['rate'];
		$decimals = Settings::settings()['decimals'];

		self::enqueue();

		return '<span class="rx-convert">'
			. '<span class="rx-convert__from">' . esc_html( self::number( $amount, 2 ) . ' ' . $from . ' =' ) . '</span>'
			. '<span class="rx-convert__to">' . esc_html( self::number( $amount * $rate, 2 ) . ' ' . $to ) . '</span>'
			. '<span class="rx-convert__rate">' . esc_html( '1 ' . $from . ' = ' . self::number( $rate, $decimals ) . ' ' . $to ) . '</span>'
			. self::footer( $conversion['timestamp'], 'span', 'rx-convert__footer' )
			. '</span>';
	}

	/**
	 * A table of rates against one currency.
	 *
	 * @param string                                                  $title    Caption heading.
	 * @param string                                                  $subtitle Line under the heading.
	 * @param string                                                  $base     Base currency code.
	 * @param array<int, array{code: string, name: string, rate: float}> $rows  Rates.
	 * @param int                                                     $updated  When the rates were captured, Unix seconds.
	 * @return string
	 */
	private static function table( $title, $subtitle, $base, array $rows, $updated ) {
		self::enqueue();

		$decimals = Settings::settings()['decimals'];

		$body = '';
		foreach ( $rows as $row ) {
			$body .= '<tr>'
				. '<th scope="row"><span class="rx-rates__currency">'
				. '<span class="rx-rates__code">' . esc_html( $row['code'] ) . '</span>'
				. ( '' !== $row['name'] ? '<span class="rx-rates__name">' . esc_html( $row['name'] ) . '</span>' : '' )
				. '</span></th>'
				. '<td class="rx-rates__value">' . esc_html( self::number( $row['rate'], $decimals ) ) . '</td>'
				. '</tr>';
		}
		if ( '' === $body ) {
			$body = '<tr><td class="rx-rates__empty" colspan="2">' . esc_html__( 'No currencies to show yet.', 'rateexchanger' ) . '</td></tr>';
		}

		return '<figure class="rx-rates">'
			. '<div class="rx-rates__frame">'
			. '<table class="rx-rates__table">'
			. '<caption class="rx-rates__caption">'
			. '<span class="rx-rates__title">' . esc_html( $title ) . '</span>'
			. ( '' !== $subtitle ? '<span class="rx-rates__subtitle">' . esc_html( $subtitle ) . '</span>' : '' )
			. '</caption>'
			. '<thead><tr>'
			. '<th scope="col">' . esc_html__( 'Currency', 'rateexchanger' ) . '</th>'
			/* translators: %s: base currency code, such as "USD". Column heading over rates. */
			. '<th scope="col" class="rx-rates__value">' . esc_html( '' !== $base ? sprintf( __( '1 %s =', 'rateexchanger' ), $base ) : __( 'Rate', 'rateexchanger' ) ) . '</th>'
			. '</tr></thead>'
			. '<tbody>' . $body . '</tbody>'
			. '</table>'
			. '</div>'
			. self::footer( $updated, 'figcaption', 'rx-rates__footer' )
			. '</figure>';
	}

	/**
	 * Text from an attribute, or the fallback when it's empty. The admin's
	 * shortcode builder encodes quotes and brackets as entities.
	 *
	 * @param string|null $value    Attribute value.
	 * @param string      $fallback Default text.
	 * @return string
	 */
	private static function text( $value, $fallback ) {
		$value = trim( html_entity_decode( (string) $value, ENT_QUOTES, 'UTF-8' ) );
		return '' !== $value ? $value : $fallback;
	}

	/**
	 * The line under the title: the default when the attribute is left out,
	 * hidden when it's set to "".
	 *
	 * @param string|null $value    Attribute value; null when left out.
	 * @param string      $fallback Default text.
	 * @return string
	 */
	private static function description( $value, $fallback ) {
		return null === $value ? $fallback : self::text( $value, '' );
	}

	/**
	 * "Last updated …" and the credit link, as each setting asks.
	 *
	 * @param int    $updated Unix seconds; 0 hides the time.
	 * @param string $tag     Wrapping element.
	 * @param string $class   Wrapper class.
	 * @return string
	 */
	private static function footer( $updated, $tag, $class ) {
		$settings = Settings::settings();
		$parts    = array();

		if ( $settings['show_updated'] && $updated > 0 ) {
			$parts[] = esc_html(
				sprintf(
					/* translators: %s: date and time. */
					__( 'Last updated %s', 'rateexchanger' ),
					wp_date( get_option( 'date_format' ) . ' ' . get_option( 'time_format' ), $updated )
				)
			);
		}

		if ( $settings['show_credit'] ) {
			$parts[] = sprintf(
				/* translators: %s: link to RateExchanger.io. */
				esc_html__( 'Rates by %s', 'rateexchanger' ),
				'<a href="' . esc_url( self::CREDIT_URL ) . '">RateExchanger.io</a>'
			);
		}

		if ( ! $parts ) {
			return '';
		}

		return '<' . $tag . ' class="' . esc_attr( $class ) . '"><span>' . implode( '</span><span>', $parts ) . '</span></' . $tag . '>';
	}

	/**
	 * A number with the decimal places and number format from the settings.
	 *
	 * @param float $value    Number.
	 * @param int   $decimals Decimal places.
	 * @return string
	 */
	private static function number( $value, $decimals ) {
		switch ( Settings::settings()['number_format'] ) {
			case 'en':
				return number_format( $value, $decimals, '.', ',' );
			case 'eu':
				return number_format( $value, $decimals, ',', '.' );
			default:
				return number_format_i18n( $value, $decimals );
		}
	}

	/**
	 * Load the front-end styles. Safe to call more than once.
	 *
	 * @return void
	 */
	private static function enqueue() {
		wp_enqueue_style( self::STYLE_HANDLE );
	}

	/**
	 * Note for an unconnected site.
	 *
	 * @return string
	 */
	private static function not_connected() {
		return self::notice( __( 'Connect your RateExchanger.io account under RateExchanger in the admin menu to show exchange rates here.', 'rateexchanger' ) );
	}

	/**
	 * Note for rates that couldn't be loaded.
	 *
	 * @return string
	 */
	private static function no_rates() {
		return self::notice( __( 'Exchange rates couldn’t be loaded from RateExchanger.io. They’ll show here once RateExchanger.io responds.', 'rateexchanger' ) );
	}

	/**
	 * A note only administrators see; visitors get nothing.
	 *
	 * @param string $message Plain-text message.
	 * @return string
	 */
	private static function notice( $message ) {
		if ( ! current_user_can( Settings::CAPABILITY ) ) {
			return '';
		}

		self::enqueue();

		return '<span class="rx-shortcode-notice" role="note">'
			. '<strong>RateExchanger.io:</strong> ' . esc_html( $message )
			. ' <em>' . esc_html__( 'Only administrators see this note.', 'rateexchanger' ) . '</em>'
			. '</span>';
	}
}
