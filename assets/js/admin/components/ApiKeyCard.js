/**
 * The saved key (masked), when it was verified, replace and disconnect.
 */
import { __, sprintf } from '@wordpress/i18n';
import { useState } from '@wordpress/element';
import { Button, Modal } from '@wordpress/components';
import { useDispatch } from '@wordpress/data';
import { store as noticesStore } from '@wordpress/notices';
import { humanTimeDiff } from '@wordpress/date';

import { Check } from './Icons';
import { disconnect, errorMessage } from '../api';

export default function ApiKeyCard( {
	keyInfo,
	account,
	onReplace,
	onChange,
} ) {
	const [ confirming, setConfirming ] = useState( false );
	const [ disconnecting, setDisconnecting ] = useState( false );
	const { createSuccessNotice, createErrorNotice } =
		useDispatch( noticesStore );

	const masked = `••••••••••••••••${ keyInfo?.last4 || '' }`;

	const onDisconnect = async () => {
		setDisconnecting( true );
		try {
			const state = await disconnect();
			createSuccessNotice(
				__(
					'Account disconnected. The API key was removed from this site.',
					'rateexchanger'
				),
				{ type: 'snackbar' }
			);
			onChange( state );
		} catch ( e ) {
			setDisconnecting( false );
			setConfirming( false );
			createErrorNotice(
				errorMessage(
					e,
					__(
						'The account is still connected. Try again.',
						'rateexchanger'
					)
				),
				{ type: 'snackbar' }
			);
		}
	};

	return (
		<section className="rx-panel rx-card" aria-labelledby="rx-key-title">
			<div className="rx-card__header">
				<h2 id="rx-key-title" className="rx-card__title">
					{ __( 'API key', 'rateexchanger' ) }
				</h2>
				<span className="rx-pill rx-pill--sm">
					<Check size={ 12 } strokeWidth={ 2.4 } />
					{ __( 'Verified', 'rateexchanger' ) }
				</span>
			</div>
			<div className="rx-card__body rx-key">
				<code className="rx-key__value">
					<span className="screen-reader-text">
						{ keyInfo?.last4
							? sprintf(
									/* translators: %s: last four characters of the API key. */
									__( 'Key ending in %s', 'rateexchanger' ),
									keyInfo.last4
							  )
							: __( 'Saved key, hidden', 'rateexchanger' ) }
					</span>
					<span aria-hidden="true">{ masked }</span>
				</code>
				<dl className="rx-key__meta">
					{ account.checked_at > 0 && (
						<>
							<dt>{ __( 'Verified', 'rateexchanger' ) }</dt>
							<dd>
								{ humanTimeDiff( account.checked_at * 1000 ) }
							</dd>
						</>
					) }
				</dl>
				<div className="rx-key__actions">
					<button
						type="button"
						className="rx-button rx-button--outline rx-button--sm"
						onClick={ onReplace }
					>
						{ __( 'Replace key', 'rateexchanger' ) }
					</button>
					<button
						type="button"
						className="rx-button rx-button--danger rx-button--sm"
						onClick={ () => setConfirming( true ) }
					>
						{ __( 'Disconnect', 'rateexchanger' ) }
					</button>
				</div>
				<p className="rx-help">
					{ __(
						'Disconnecting removes the key from this site. You can connect again at any time.',
						'rateexchanger'
					) }
				</p>
			</div>

			{ confirming && (
				<Modal
					title={ __(
						'Disconnect RateExchanger.io?',
						'rateexchanger'
					) }
					onRequestClose={ () =>
						! disconnecting && setConfirming( false )
					}
					size="small"
				>
					<p>
						{ sprintf(
							/* translators: %s: account email address. */
							__(
								'The API key for %s will be removed from this site and exchange rates will stop updating until you connect again.',
								'rateexchanger'
							),
							account.email
						) }
					</p>
					<div className="rx-modal-actions">
						<Button
							__next40pxDefaultSize
							variant="tertiary"
							onClick={ () => setConfirming( false ) }
							disabled={ disconnecting }
						>
							{ __( 'Keep connected', 'rateexchanger' ) }
						</Button>
						<Button
							__next40pxDefaultSize
							variant="primary"
							isDestructive
							isBusy={ disconnecting }
							disabled={ disconnecting }
							onClick={ onDisconnect }
						>
							{ disconnecting
								? __( 'Disconnecting…', 'rateexchanger' )
								: __( 'Disconnect account', 'rateexchanger' ) }
						</Button>
					</div>
				</Modal>
			) }
		</section>
	);
}
