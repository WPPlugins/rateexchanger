/**
 * Thin wrappers around the plugin's REST routes.
 */
import apiFetch from '@wordpress/api-fetch';

const BASE = '/rateexchanger/v1';

const post = ( path, data = {} ) =>
	apiFetch( { path: `${ BASE }${ path }`, method: 'POST', data } );

export const connect = ( apiKey ) => post( '/connect', { api_key: apiKey } );
export const refresh = () => post( '/refresh' );
export const disconnect = () => post( '/disconnect' );
export const saveSettings = ( settings ) => post( '/settings', settings );
export const syncCollections = () => post( '/collections/sync' );
export const setDefaultCollection = ( id ) =>
	post( '/collections/default', { id } );
export const getRates = () => apiFetch( { path: `${ BASE }/rates` } );

/**
 * Pull a readable message out of an apiFetch rejection.
 *
 * @param {unknown} error   Rejection value.
 * @param {string}  fallback Message when none is available.
 * @return {string} Message.
 */
export const errorMessage = ( error, fallback ) =>
	( error &&
		typeof error === 'object' &&
		'message' in error &&
		error.message ) ||
	fallback;
