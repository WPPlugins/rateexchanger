/**
 * Copy text to the clipboard and remember what was copied for a moment, so
 * the button can say "Copied".
 */
import { __ } from '@wordpress/i18n';
import { useEffect, useRef, useState } from '@wordpress/element';
import { useDispatch } from '@wordpress/data';
import { store as noticesStore } from '@wordpress/notices';

/**
 * @return {[string|null, Function]} The key of the last copy (null after a
 * moment) and copy( text, key ).
 */
export default function useCopy() {
	const [ copied, setCopied ] = useState( null );
	const timer = useRef();
	const { createErrorNotice } = useDispatch( noticesStore );

	useEffect( () => () => clearTimeout( timer.current ), [] );

	const copy = async ( text, key = 'default' ) => {
		try {
			await window.navigator.clipboard.writeText( text );
			setCopied( key );
			clearTimeout( timer.current );
			timer.current = setTimeout( () => setCopied( null ), 1500 );
		} catch ( e ) {
			createErrorNotice(
				__(
					'Your browser blocked copying. Select the shortcode and copy it yourself.',
					'rateexchanger'
				),
				{ type: 'snackbar' }
			);
		}
	};

	return [ copied, copy ];
}
