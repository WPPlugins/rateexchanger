/**
 * Move focus to a heading when a screen replaces another one, so keyboard
 * and screen reader users land at the top of the new screen.
 */
import { useEffect, useRef } from '@wordpress/element';

export default function useFocusOnMount( enabled ) {
	const ref = useRef();
	useEffect( () => {
		if ( enabled && ref.current ) {
			ref.current.focus();
		}
		// Only on mount.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [] );
	return ref;
}
