/**
 * Screen 3: the account's collections, synced from RateExchanger.io, with
 * a shortcode for each. The shortcode's options live on the Shortcodes tab.
 */
import { __, sprintf } from '@wordpress/i18n';
import {
	createInterpolateElement,
	useEffect,
	useState,
} from '@wordpress/element';
import { useDispatch } from '@wordpress/data';
import { store as noticesStore } from '@wordpress/notices';
import { humanTimeDiff } from '@wordpress/date';

import CollectionCard from './CollectionCard';
import { ArrowUpRight, Refresh, Spinner } from './Icons';
import { tabUrl } from './Tabs';
import { syncCollections, errorMessage } from '../api';

/**
 * Whether the stored collections should be fetched again: never synced, or
 * the rates they hold have since been refreshed.
 *
 * @param {Object|null} collections Stored collections.
 * @return {boolean} Whether to sync.
 */
const isStale = ( collections ) =>
	! collections?.synced_at ||
	( collections.available &&
		collections.next_update > 0 &&
		Date.now() / 1000 >= collections.next_update );

const ExternalLink = ( { href, children, className } ) => (
	<a
		className={ className }
		href={ href }
		target="_blank"
		rel="noreferrer noopener"
	>
		{ children }
		<span className="screen-reader-text">
			{ __( '(opens in a new tab)', 'rateexchanger' ) }
		</span>
	</a>
);

export default function CollectionsTab( {
	collections,
	settings,
	links,
	onChange,
	onShowShortcodes,
} ) {
	const [ syncing, setSyncing ] = useState( false );
	const { createSuccessNotice, createErrorNotice } =
		useDispatch( noticesStore );

	const runSync = async ( quiet ) => {
		setSyncing( true );
		try {
			onChange( await syncCollections() );
			if ( ! quiet ) {
				createSuccessNotice(
					__( 'Collections are up to date.', 'rateexchanger' ),
					{ type: 'snackbar' }
				);
			}
		} catch ( e ) {
			createErrorNotice(
				errorMessage(
					e,
					__(
						'We couldn’t reach RateExchanger.io. Try again.',
						'rateexchanger'
					)
				),
				{ type: 'snackbar' }
			);
		} finally {
			setSyncing( false );
		}
	};

	useEffect( () => {
		if ( isStale( collections ) ) {
			runSync( true );
		}
		// Only when the tab opens.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [] );

	const items = collections?.items || [];
	const synced = collections?.synced_at > 0;

	let syncStatus = __( 'not synced yet', 'rateexchanger' );
	if ( syncing ) {
		syncStatus = __( 'syncing…', 'rateexchanger' );
	} else if ( synced ) {
		syncStatus = sprintf(
			/* translators: %s: how long ago, such as "2 minutes ago". */
			__( 'last synced %s', 'rateexchanger' ),
			humanTimeDiff( collections.synced_at * 1000 )
		);
	}

	let content;
	if ( ! synced ) {
		content = (
			<p className="rx-panel rx-collections__empty">
				{ syncing
					? __( 'Loading your collections…', 'rateexchanger' )
					: __(
							'Your collections haven’t been loaded yet. Select Sync now to load them.',
							'rateexchanger'
					  ) }
			</p>
		);
	} else if ( ! collections.available ) {
		content = (
			<div className="rx-panel rx-collections__empty">
				<p>
					{ __(
						'Your RateExchanger.io plan doesn’t include collections. Upgrade to group the currencies you need and show them anywhere on this site.',
						'rateexchanger'
					) }
				</p>
				<ExternalLink
					className="rx-button rx-button--primary rx-button--sm"
					href={ links.plans }
				>
					{ __( 'Compare plans', 'rateexchanger' ) }
					<ArrowUpRight />
				</ExternalLink>
			</div>
		);
	} else if ( items.length === 0 ) {
		content = (
			<div className="rx-panel rx-collections__empty">
				<p>
					{ __(
						'You don’t have any collections yet. Create one on RateExchanger.io, then sync to show it here.',
						'rateexchanger'
					) }
				</p>
				<ExternalLink
					className="rx-button rx-button--primary rx-button--sm"
					href={ links.collections }
				>
					{ __( 'Create a collection', 'rateexchanger' ) }
					<ArrowUpRight />
				</ExternalLink>
			</div>
		);
	} else {
		content = (
			<div className="rx-collections__grid">
				{ items.map( ( collection ) => (
					<CollectionCard
						key={ collection.id }
						collection={ collection }
						isDefault={ collection.id === collections.default }
						settings={ settings }
						editUrl={ links.collections }
						onChange={ onChange }
					/>
				) ) }
			</div>
		);
	}

	return (
		<div className="rx-collections">
			<div className="rx-collections__header">
				<div className="rx-collections__intro">
					<h2 className="rx-collections__title">
						{ __( 'Your collections', 'rateexchanger' ) }
					</h2>
					<p className="rx-card__subtitle">
						{ __(
							'Synced from your RateExchanger.io account',
							'rateexchanger'
						) }
						{ ' · ' }
						<span role="status">{ syncStatus }</span>
					</p>
				</div>
				<button
					type="button"
					className="rx-button rx-button--outline rx-button--sm"
					onClick={ () => runSync( false ) }
					disabled={ syncing }
				>
					{ syncing ? <Spinner /> : <Refresh /> }
					{ syncing
						? __( 'Syncing…', 'rateexchanger' )
						: __( 'Sync now', 'rateexchanger' ) }
				</button>
			</div>

			{ content }

			<p className="rx-collections__more">
				{ createInterpolateElement(
					__(
						'Want a different heading or a converter? See every option on the <a>Shortcodes</a> tab.',
						'rateexchanger'
					),
					{
						a: (
							<a
								className="rx-link-strong"
								href={ tabUrl( 'shortcodes' ) }
								onClick={ ( event ) => {
									event.preventDefault();
									onShowShortcodes();
								} }
							/>
						),
					}
				) }
			</p>
		</div>
	);
}
