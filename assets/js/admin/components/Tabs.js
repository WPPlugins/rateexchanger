/**
 * Overview / Collections / Shortcodes tabs. The current tab lives in the "tab" query
 * argument so a reload stays on it.
 */
import { __ } from '@wordpress/i18n';

const TABS = [ 'overview', 'collections', 'shortcodes' ];

/**
 * The tab named in the page URL, or the overview.
 *
 * @return {string} Tab id.
 */
export const currentTab = () => {
	const tab = new URLSearchParams( window.location.search ).get( 'tab' );
	return TABS.includes( tab ) ? tab : 'overview';
};

/**
 * URL of the admin page with the given tab selected.
 *
 * @param {string} tab Tab id.
 * @return {string} URL.
 */
export const tabUrl = ( tab ) => {
	const url = new URL( window.location.href );
	if ( tab === 'overview' ) {
		url.searchParams.delete( 'tab' );
	} else {
		url.searchParams.set( 'tab', tab );
	}
	return url.toString();
};

export const rememberTab = ( tab ) =>
	window.history.replaceState( null, '', tabUrl( tab ) );

export default function Tabs( { current, collectionCount, onSelect } ) {
	const labels = {
		overview: __( 'Overview', 'rateexchanger' ),
		collections: __( 'Collections', 'rateexchanger' ),
		shortcodes: __( 'Shortcodes', 'rateexchanger' ),
	};

	return (
		<nav
			className="rx-tabs"
			aria-label={ __( 'Plugin sections', 'rateexchanger' ) }
		>
			{ TABS.map( ( tab ) => (
				<a
					key={ tab }
					className="rx-tabs__tab"
					href={ tabUrl( tab ) }
					aria-current={ tab === current ? 'page' : undefined }
					onClick={ ( event ) => {
						event.preventDefault();
						onSelect( tab );
					} }
				>
					{ labels[ tab ] }
					{ tab === 'collections' && collectionCount > 0 && (
						<span className="rx-tabs__count">
							{ collectionCount }
						</span>
					) }
				</a>
			) ) }
		</nav>
	);
}
