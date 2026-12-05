<?php
/**
 * The Exchange Rates block.
 *
 * @package RateExchanger
 */

namespace RateExchanger\Frontend;

use RateExchanger\Data\Rates;

defined( 'ABSPATH' ) || exit;

/**
 * A dynamic block that shows rates, a collection or a conversion. Rendering
 * goes through the shortcodes, so both always look and behave the same.
 */
final class Block {

	const EDITOR_HANDLE = 'rateexchanger-block-editor';

	/**
	 * Shortcode renderer.
	 *
	 * @var Shortcodes
	 */
	private $shortcodes;

	/**
	 * Constructor.
	 *
	 * @param Shortcodes $shortcodes Shortcode renderer.
	 */
	public function __construct( Shortcodes $shortcodes ) {
		$this->shortcodes = $shortcodes;
	}

	/**
	 * Hook into WordPress. Runs after the shortcodes register the stylesheet
	 * the block's metadata names.
	 *
	 * @return void
	 */
	public function register_hooks() {
		add_action( 'init', array( $this, 'register' ), 20 );
	}

	/**
	 * Register the editor script and the block.
	 *
	 * @return void
	 */
	public function register() {
		$asset_file = RATEEXCHANGER_PATH . 'build/block.asset.php';
		if ( ! is_readable( $asset_file ) ) {
			return;
		}
		$asset = require $asset_file;

		wp_register_script(
			self::EDITOR_HANDLE,
			RATEEXCHANGER_URL . 'build/block.js',
			$asset['dependencies'],
			$asset['version'],
			true
		);
		wp_set_script_translations( self::EDITOR_HANDLE, 'rateexchanger', RATEEXCHANGER_PATH . 'languages' );

		register_block_type(
			RATEEXCHANGER_PATH . 'blocks/exchange-rates',
			array( 'render_callback' => array( $this, 'render' ) )
		);
	}

	/**
	 * Render the block.
	 *
	 * @param array<string, mixed> $attributes Block attributes.
	 * @return string
	 */
	public function render( $attributes ) {
		$a = wp_parse_args(
			is_array( $attributes ) ? $attributes : array(),
			array(
				'type'            => 'rates',
				'title'           => '',
				'description'     => '',
				'hideDescription' => false,
				'collection'      => '',
				'from'            => '',
				'to'              => '',
				'amount'          => '100',
			)
		);

		// Empty means "default"; hidden is description="" in shortcode terms.
		$heading = array( 'title' => (string) $a['title'] );
		if ( $a['hideDescription'] ) {
			$heading['description'] = '';
		} elseif ( '' !== trim( (string) $a['description'] ) ) {
			$heading['description'] = (string) $a['description'];
		}

		switch ( $a['type'] ) {
			case 'collection':
				$html = $this->shortcodes->collection( $heading + array( 'collection' => (string) $a['collection'] ) );
				break;

			case 'convert':
				$from = (string) $a['from'];
				$to   = (string) $a['to'];
				if ( '' === $from || '' === $to ) {
					// A block inserted before its settings were filled in.
					$latest = Rates::latest();
					$base   = null !== $latest ? $latest['base'] : 'USD';
					$from   = '' !== $from ? $from : $base;
					$to     = '' !== $to ? $to : ( 'EUR' === $from ? 'USD' : 'EUR' );
				}
				$html = $this->shortcodes->convert(
					array(
						'from'   => $from,
						'to'     => $to,
						'amount' => (string) $a['amount'],
					)
				);
				break;

			default:
				$html = $this->shortcodes->rates( $heading );
		}

		if ( '' === $html ) {
			return '';
		}

		return sprintf( '<div %1$s>%2$s</div>', get_block_wrapper_attributes(), $html );
	}
}
