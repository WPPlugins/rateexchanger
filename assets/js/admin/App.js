/**
 * Root component: the connect screen until an account is connected, then the
 * overview. Replacing the key reuses the connect screen.
 */
import { useEffect, useRef, useState } from '@wordpress/element';
import { SnackbarList } from '@wordpress/components';
import { useDispatch, useSelect } from '@wordpress/data';
import { store as noticesStore } from '@wordpress/notices';

import ConnectPage from './components/ConnectPage';
import Overview from './components/Overview';

const EMPTY_STATE = {
	connected: false,
	account: null,
	key: null,
	usage: null,
	collections: null,
	settings: {
		decimals: 4,
		number_format: 'site',
		show_updated: true,
		show_credit: false,
	},
};

const DEFAULT_LINKS = {
	keys: 'https://rateexchanger.io/dashboard#keys',
	profile: 'https://rateexchanger.io/dashboard#profile',
	docs: 'https://rateexchanger.io/docs',
	signup: 'https://rateexchanger.io/signup',
	collections: 'https://rateexchanger.io/dashboard/collection',
	plans: 'https://rateexchanger.io/plans',
};

export default function App( { initialState, links: linksProp } ) {
	const [ state, setState ] = useState( initialState || EMPTY_STATE );
	// null: default screen for the state. 'replace': swapping the key.
	// 'verified': just connected, showing who the key belongs to.
	const [ step, setStep ] = useState( null );
	const links = { ...DEFAULT_LINKS, ...linksProp };

	// Focus the new screen's heading on screen changes, not on page load.
	const mounted = useRef( false );
	useEffect( () => {
		mounted.current = true;
	}, [] );

	const notices = useSelect(
		( select ) =>
			select( noticesStore )
				.getNotices()
				.filter( ( notice ) => notice.type === 'snackbar' ),
		[]
	);
	const { removeNotice } = useDispatch( noticesStore );

	const onChange = ( next ) => {
		setState( next );
		if ( ! next.connected ) {
			setStep( null );
		}
	};

	const showConnect = ! state.connected || step !== null;
	const screenKey = showConnect ? `connect-${ step }` : 'overview';

	return (
		<div className="rx-app">
			{ showConnect ? (
				<ConnectPage
					key={ screenKey }
					account={ state.account }
					keyInfo={ state.key }
					links={ links }
					verified={ step === 'verified' }
					replacing={ step === 'replace' }
					focusHeading={ mounted.current }
					onConnected={ ( next ) => {
						setState( next );
						// A replaced key goes straight back; a first connection
						// shows the verified account before the overview.
						setStep( step === 'replace' ? null : 'verified' );
					} }
					onContinue={ () => setStep( null ) }
					onCancel={ () => setStep( null ) }
				/>
			) : (
				<Overview
					key={ screenKey }
					state={ state }
					links={ links }
					focusHeading={ mounted.current }
					onChange={ onChange }
					onReplace={ () => setStep( 'replace' ) }
				/>
			) }

			<SnackbarList
				className="rx-snackbars"
				notices={ notices }
				onRemove={ removeNotice }
			/>
		</div>
	);
}
