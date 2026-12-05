/**
 * Screen 2: connected overview.
 */
import { __ } from '@wordpress/i18n';
import { useEffect, useState } from '@wordpress/element';
import { useDispatch } from '@wordpress/data';
import { store as noticesStore } from '@wordpress/notices';

import BrandMark from './BrandMark';
import AccountSummary from './AccountSummary';
import UsageCard from './UsageCard';
import SettingsCard from './SettingsCard';
import ApiKeyCard from './ApiKeyCard';
import Tabs, { currentTab, rememberTab } from './Tabs';
import CollectionsTab from './CollectionsTab';
import ShortcodesTab from './ShortcodesTab';
import { refresh, errorMessage } from '../api';
import useFocusOnMount from '../useFocusOnMount';

// Re-check the account in the background when the stored copy is this old.
const STALE_AFTER = 60 * 60;

export default function Overview( {
	state,
	links,
	focusHeading,
	onChange,
	onReplace,
} ) {
	const { account, key: keyInfo, usage, settings } = state;
	const [ refreshing, setRefreshing ] = useState( false );
	const [ tab, setTab ] = useState( currentTab );
	const selectTab = ( next ) => {
		setTab( next );
		rememberTab( next );
	};
	const headingRef = useFocusOnMount( focusHeading );
	const { createSuccessNotice, createErrorNotice } =
		useDispatch( noticesStore );

	const runRefresh = async ( quiet ) => {
		setRefreshing( true );
		try {
			onChange( await refresh() );
			if ( ! quiet ) {
				createSuccessNotice(
					__( 'Account and usage are up to date.', 'rateexchanger' ),
					{ type: 'snackbar' }
				);
			}
		} catch ( e ) {
			if ( ! quiet ) {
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
			}
		} finally {
			setRefreshing( false );
		}
	};

	useEffect( () => {
		const age = Date.now() / 1000 - ( account.checked_at || 0 );
		if ( age > STALE_AFTER ) {
			runRefresh( true );
		}
		// Only on first load.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [] );

	return (
		<div className="rx-overview">
			<header className="rx-page-header">
				<BrandMark size={ 44 } />
				<div className="rx-page-header__text">
					<h1
						className="rx-page-header__title"
						ref={ headingRef }
						tabIndex={ -1 }
					>
						RateExchanger.io
					</h1>
					<p className="rx-page-header__subtitle">
						{ __(
							'Live exchange rates and collections for this site.',
							'rateexchanger'
						) }
					</p>
				</div>
				<div className="rx-page-header__aside">
					<span className="rx-pill rx-pill--status">
						<span className="rx-pill__dot" aria-hidden="true" />
						{ __( 'Connected', 'rateexchanger' ) }
					</span>
					<a
						className="rx-link-strong"
						href={ links.docs }
						target="_blank"
						rel="noreferrer noopener"
					>
						{ __( 'Documentation', 'rateexchanger' ) }
						<span className="screen-reader-text">
							{ __( '(opens in a new tab)', 'rateexchanger' ) }
						</span>
					</a>
				</div>
			</header>

			<AccountSummary account={ account } profileUrl={ links.profile } />

			<Tabs
				current={ tab }
				collectionCount={ state.collections?.items.length }
				onSelect={ selectTab }
			/>

			{ tab === 'collections' && (
				<CollectionsTab
					collections={ state.collections }
					settings={ settings }
					links={ links }
					onChange={ onChange }
					onShowShortcodes={ () => selectTab( 'shortcodes' ) }
				/>
			) }
			{ tab === 'shortcodes' && (
				<ShortcodesTab
					account={ account }
					collections={ state.collections }
					settings={ settings }
					onShowCollections={ () => selectTab( 'collections' ) }
				/>
			) }
			{ tab === 'overview' && (
				<div className="rx-columns">
					<div className="rx-columns__main">
						<UsageCard
							usage={ usage }
							refreshing={ refreshing }
							onRefresh={ () => runRefresh( false ) }
						/>
						<SettingsCard
							settings={ settings }
							account={ account }
							profileUrl={ links.profile }
							onChange={ onChange }
						/>
					</div>
					<div className="rx-columns__side">
						<ApiKeyCard
							keyInfo={ keyInfo }
							account={ account }
							onReplace={ onReplace }
							onChange={ onChange }
						/>
					</div>
				</div>
			) }
		</div>
	);
}
