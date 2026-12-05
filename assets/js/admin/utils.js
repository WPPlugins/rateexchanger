/**
 * Small display helpers shared by the admin screens.
 */
import { __, sprintf } from '@wordpress/i18n';

const locale = () => document.documentElement.lang || undefined;

export const fullName = ( account ) =>
	[ account?.first_name, account?.last_name ].filter( Boolean ).join( ' ' );

export const initials = ( account ) =>
	(
		( account?.first_name?.[ 0 ] || '' ) +
			( account?.last_name?.[ 0 ] || '' ) ||
		account?.email?.[ 0 ] ||
		'?'
	).toUpperCase();

/**
 * "Pro" → "Pro plan", but leave "Pro plan" alone.
 *
 * @param {string} plan Plan name from the API.
 * @return {string} Label.
 */
export const planLabel = ( plan ) =>
	/\bplan$/i.test( plan )
		? plan
		: /* translators: %s: plan name, such as "Pro". */
		  sprintf( __( '%s plan', 'rateexchanger' ), plan );


export const formatNumber = ( value ) => {
	try {
		return new Intl.NumberFormat( locale() ).format( value );
	} catch ( e ) {
		return String( value );
	}
};

/**
 * A rate with the decimal places and number format chosen in the settings.
 *
 * @param {number} value    Rate.
 * @param {Object} settings Plugin settings: decimals and number_format ("site", "en" or "eu").
 * @return {string} Formatted rate.
 */
export const formatRate = ( value, settings ) => {
	const formatLocale = { en: 'en-US', eu: 'de-DE' }[
		settings?.number_format
	];
	const decimals = settings?.decimals ?? 4;
	try {
		return new Intl.NumberFormat( formatLocale || locale(), {
			minimumFractionDigits: decimals,
			maximumFractionDigits: decimals,
		} ).format( value );
	} catch ( e ) {
		return Number( value ).toFixed( decimals );
	}
};

/**
 * "USD" → "US Dollar" in the admin language, or "" when the browser can't say.
 *
 * @param {string} code ISO 4217 code.
 * @return {string} Currency name.
 */
export const currencyName = ( code ) => {
	try {
		const name = new Intl.DisplayNames( [ locale() || 'en' ], {
			type: 'currency',
		} ).of( code );
		return name && name !== code ? name : '';
	} catch ( e ) {
		return '';
	}
};
