/**
 * Screen 1: connect (or replace) the RateExchanger.io API key.
 *
 * After a successful check it shows the verified account and waits for the
 * user to open the overview, so they can confirm it is the right account.
 */
import { __, sprintf } from '@wordpress/i18n';
import { createInterpolateElement, useState } from '@wordpress/element';
import { useDispatch } from '@wordpress/data';
import { store as noticesStore } from '@wordpress/notices';

import BrandMark from './BrandMark';
import {
	AlertCircle,
	ArrowRight,
	Check,
	Eye,
	EyeOff,
	Layers,
	Spinner,
	TrendUp,
} from './Icons';
import { connect, errorMessage } from '../api';
import { fullName, initials, planLabel } from '../utils';
import useFocusOnMount from '../useFocusOnMount';

export default function ConnectPage( {
	account,
	keyInfo,
	links,
	verified,
	replacing,
	focusHeading,
	onConnected,
	onContinue,
	onCancel,
} ) {
	const [ apiKey, setApiKey ] = useState( '' );
	const [ reveal, setReveal ] = useState( false );
	const [ busy, setBusy ] = useState( false );
	const [ error, setError ] = useState( '' );
	const headingRef = useFocusOnMount( focusHeading );
	const { createSuccessNotice } = useDispatch( noticesStore );

	const onSubmit = async ( event ) => {
		event.preventDefault();
		const key = apiKey.trim();
		if ( ! key ) {
			setError(
				__( 'Paste your API key to continue.', 'rateexchanger' )
			);
			return;
		}

		setBusy( true );
		setError( '' );
		try {
			const state = await connect( key );
			if ( replacing ) {
				createSuccessNotice(
					__( 'API key replaced.', 'rateexchanger' ),
					{ type: 'snackbar' }
				);
			}
			onConnected( state );
		} catch ( e ) {
			setError(
				errorMessage(
					e,
					__(
						'We couldn’t check the key just now. Try again in a moment.',
						'rateexchanger'
					)
				)
			);
		} finally {
			setBusy( false );
		}
	};

	const title = replacing
		? __( 'Replace your API key', 'rateexchanger' )
		: __( 'Connect your RateExchanger.io account', 'rateexchanger' );

	const lede =
		replacing && keyInfo?.last4
			? sprintf(
					/* translators: %s: last four characters of the current API key. */
					__(
						'Paste the new key. The key ending in %s stays connected until the new one is verified.',
						'rateexchanger'
					),
					keyInfo.last4
			  )
			: __(
					'Paste your API key to bring live exchange rates and your collections into WordPress.',
					'rateexchanger'
			  );

	const name = fullName( account );

	return (
		<div className="rx-connect">
			<div className="rx-panel rx-connect__card">
				<div className="rx-connect__intro">
					<BrandMark size={ 48 } />
					<div>
						<h1
							className="rx-connect__title"
							ref={ headingRef }
							tabIndex={ -1 }
						>
							{ title }
						</h1>
						<p className="rx-connect__lede">{ lede }</p>
					</div>
				</div>

				<form
					className="rx-connect__form"
					onSubmit={ onSubmit }
					noValidate
				>
					<div className="rx-field">
						<label className="rx-label" htmlFor="rx-api-key">
							{ __( 'API key', 'rateexchanger' ) }
						</label>
						<div className="rx-key-input">
							<input
								id="rx-api-key"
								className={ `rx-input rx-input--mono${
									error ? ' has-error' : ''
								}` }
								type={ reveal ? 'text' : 'password' }
								value={ apiKey }
								onChange={ ( event ) => {
									setApiKey( event.target.value );
									if ( error ) {
										setError( '' );
									}
								} }
								readOnly={ verified }
								autoComplete="off"
								spellCheck={ false }
								aria-invalid={ !! error }
								aria-describedby="rx-api-key-hint"
							/>
							<button
								type="button"
								className="rx-key-input__toggle"
								onClick={ () => setReveal( ! reveal ) }
								aria-label={
									reveal
										? __( 'Hide API key', 'rateexchanger' )
										: __( 'Show API key', 'rateexchanger' )
								}
								title={
									reveal
										? __( 'Hide API key', 'rateexchanger' )
										: __( 'Show API key', 'rateexchanger' )
								}
							>
								{ reveal ? <EyeOff /> : <Eye /> }
							</button>
						</div>
						<span id="rx-api-key-hint" className="rx-help">
							{ createInterpolateElement(
								__(
									'Find it in your RateExchanger.io dashboard under <a>API keys</a>.',
									'rateexchanger'
								),
								{
									a: (
										<a
											href={ links.keys }
											target="_blank"
											rel="noreferrer noopener"
										/>
									),
								}
							) }
						</span>
					</div>

					{ error && (
						<div className="rx-alert" role="alert">
							<AlertCircle />
							<span>{ error }</span>
						</div>
					) }

					{ verified && account ? (
						<div className="rx-verified" role="status">
							<div className="rx-verified__title">
								<Check />
								{ __( 'Key verified', 'rateexchanger' ) }
							</div>
							<div className="rx-verified__account">
								<span
									className="rx-avatar rx-avatar--md"
									aria-hidden="true"
								>
									{ initials( account ) }
								</span>
								<div className="rx-verified__who">
									<div className="rx-verified__name">
										{ name || account.email }
									</div>
									{ name && (
										<div className="rx-verified__email">
											{ account.email }
										</div>
									) }
								</div>
								{ account.plan && (
									<span className="rx-pill rx-pill--white">
										{ planLabel( account.plan ) }
									</span>
								) }
							</div>
							<button
								type="button"
								className="rx-button rx-button--primary rx-verified__continue"
								onClick={ onContinue }
							>
								{ __(
									'Open plugin settings',
									'rateexchanger'
								) }
								<ArrowRight />
							</button>
						</div>
					) : (
						<div className="rx-connect__actions">
							<button
								type="submit"
								className="rx-button rx-button--primary"
								disabled={ busy }
							>
								{ busy && <Spinner /> }
								{ busy
									? __( 'Verifying key…', 'rateexchanger' )
									: __(
											'Verify and connect',
											'rateexchanger'
									  ) }
							</button>
							{ replacing ? (
								<button
									type="button"
									className="rx-button rx-button--quiet"
									onClick={ onCancel }
									disabled={ busy }
								>
									{ __(
										'Keep current key',
										'rateexchanger'
									) }
								</button>
							) : (
								<span className="rx-help">
									{ __(
										'We check the key with RateExchanger.io before saving it.',
										'rateexchanger'
									) }
								</span>
							) }
						</div>
					) }
				</form>

				{ ! replacing && (
					<>
						<div className="rx-divider" />
						<ul className="rx-features">
							<li>
								<span className="rx-features__icon">
									<TrendUp />
								</span>
								<b>{ __( 'Live rates', 'rateexchanger' ) }</b>
								<span>
									{ __(
										'Up to 170 currencies, cached on your site.',
										'rateexchanger'
									) }
								</span>
							</li>
							<li>
								<span className="rx-features__icon">
									<Layers />
								</span>
								<b>
									{ __(
										'Your collections',
										'rateexchanger'
									) }
								</b>
								<span>
									{ __(
										'Use them in blocks and shortcodes.',
										'rateexchanger'
									) }
								</span>
							</li>
						</ul>
					</>
				) }
			</div>

			{ ! replacing && ! verified && (
				<p className="rx-connect__signup">
					{ createInterpolateElement(
						__(
							'Don’t have an account? <a>Create a free account</a> — 1,000 requests a month, no card needed.',
							'rateexchanger'
						),
						{
							a: (
								<a
									href={ links.signup }
									target="_blank"
									rel="noreferrer noopener"
								/>
							),
						}
					) }
				</p>
			) }
		</div>
	);
}
