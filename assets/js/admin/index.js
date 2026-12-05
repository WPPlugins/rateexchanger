/**
 * Entry point for the RateExchanger admin page.
 */
import { createRoot } from '@wordpress/element';
import domReady from '@wordpress/dom-ready';

import App from './App';
import './style.scss';

domReady( () => {
	const root = document.getElementById( 'rateexchanger-admin' );
	if ( ! root ) {
		return;
	}
	const { initialState, links } = window.rateExchangerAdmin || {};
	createRoot( root ).render(
		<App initialState={ initialState } links={ links } />
	);
} );
