/**
 * How the site requests and shows rates.
 */
import { __ } from '@wordpress/i18n';
import {
	createInterpolateElement,
	useEffect,
	useRef,
	useState,
} from '@wordpress/element';

import { AlertCircle, Check, Lock } from './Icons';
import { saveSettings, errorMessage } from '../api';
import { currencyName } from '../utils';

const KEYS = [ 'decimals', 'number_format', 'show_updated', 'show_credit' ];

const Switch = ( { id, label, help, checked, disabled, onChange } ) => (
	<label
		className={ `rx-switch${ disabled ? ' is-disabled' : '' }` }
		htmlFor={ id }
	>
		<span className="rx-switch__text">
			<b>{ label }</b>
			<span id={ `${ id }-help` }>{ help }</span>
		</span>
		<span className="rx-switch__control">
			<input
				id={ id }
				type="checkbox"
				role="switch"
				checked={ checked }
				disabled={ disabled }
				aria-describedby={ `${ id }-help` }
				onChange={ ( event ) => onChange( event.target.checked ) }
			/>
			<span className="rx-switch__track" aria-hidden="true" />
			<span className="rx-switch__knob" aria-hidden="true" />
		</span>
	</label>
);

export default function SettingsCard( {
	settings,
	account,
	profileUrl,
	onChange,
} ) {
	const [ values, setValues ] = useState( settings );
	const [ saving, setSaving ] = useState( false );
	const [ saved, setSaved ] = useState( false );
	const [ error, setError ] = useState( '' );
	const timer = useRef();

	useEffect( () => () => clearTimeout( timer.current ), [] );

	const dirty = KEYS.some( ( key ) => values[ key ] !== settings[ key ] );

	const set = ( key ) => ( value ) => {
		setValues( { ...values, [ key ]: value } );
		setSaved( false );
		setError( '' );
	};

	const onSubmit = async ( event ) => {
		event.preventDefault();
		if ( ! dirty || saving ) {
			return;
		}
		setSaving( true );
		setError( '' );
		try {
			const state = await saveSettings( values );
			setValues( state.settings );
			onChange( state );
			setSaved( true );
			clearTimeout( timer.current );
			timer.current = setTimeout( () => setSaved( false ), 3000 );
		} catch ( e ) {
			setError(
				errorMessage(
					e,
					__(
						'Your changes weren’t saved. Try again.',
						'rateexchanger'
					)
				)
			);
		} finally {
			setSaving( false );
		}
	};

	const base = account.base_currency || 'USD';
	const baseName = currencyName( base );

	return (
		<form
			className="rx-panel rx-card"
			onSubmit={ onSubmit }
			aria-labelledby="rx-settings-title"
			noValidate
		>
			<div className="rx-card__header">
				<div>
					<h2 id="rx-settings-title" className="rx-card__title">
						{ __( 'Plugin settings', 'rateexchanger' ) }
					</h2>
					<p className="rx-card__subtitle">
						{ __(
							'How this site requests and shows rates.',
							'rateexchanger'
						) }
					</p>
				</div>
			</div>

			<div className="rx-card__body rx-settings">
				<div className="rx-settings__grid">
					<div className="rx-field rx-settings__wide">
						<label className="rx-label" htmlFor="rx-base">
							{ __( 'Base currency', 'rateexchanger' ) }
						</label>
						<div className="rx-locked">
							<input
								id="rx-base"
								className="rx-input"
								type="text"
								value={
									baseName
										? `${ base } · ${ baseName }`
										: base
								}
								readOnly
								aria-describedby="rx-base-help"
							/>
							<Lock />
						</div>
						<span id="rx-base-help" className="rx-help">
							{ createInterpolateElement(
								__(
									'Comes from your RateExchanger.io account. To change it, update your <a>profile</a>.',
									'rateexchanger'
								),
								{
									a: (
										<a
											href={ profileUrl }
											target="_blank"
											rel="noreferrer noopener"
										/>
									),
								}
							) }
						</span>
					</div>

					<div className="rx-field">
						<label className="rx-label" htmlFor="rx-decimals">
							{ __( 'Decimal places', 'rateexchanger' ) }
						</label>
						<select
							id="rx-decimals"
							className="rx-select"
							value={ values.decimals }
							onChange={ ( event ) =>
								set( 'decimals' )(
									Number( event.target.value )
								)
							}
						>
							<option value={ 2 }>2 · 18.21</option>
							<option value={ 4 }>4 · 18.2140</option>
						</select>
					</div>

					<div className="rx-field">
						<label className="rx-label" htmlFor="rx-format">
							{ __( 'Number format', 'rateexchanger' ) }
						</label>
						<select
							id="rx-format"
							className="rx-select"
							value={ values.number_format }
							onChange={ ( event ) =>
								set( 'number_format' )( event.target.value )
							}
						>
							<option value="site">
								{ __( 'Match site language', 'rateexchanger' ) }
							</option>
							<option value="en">1,234.56</option>
							<option value="eu">1.234,56</option>
						</select>
					</div>
				</div>

				<div className="rx-divider" />

				<Switch
					id="rx-show-updated"
					label={ __(
						'Show “Last updated” time under rates',
						'rateexchanger'
					) }
					help={ __(
						'Visitors see when the rates were fetched.',
						'rateexchanger'
					) }
					checked={ values.show_updated }
					onChange={ set( 'show_updated' ) }
				/>
				<Switch
					id="rx-show-credit"
					label={ __(
						'Show “Rates by RateExchanger.io” credit',
						'rateexchanger'
					) }
					help={ __(
						'A small link under rate tables. Off unless you turn it on. Check RateExchanger.io’s terms for whether your plan asks for attribution.',
						'rateexchanger'
					) }
					checked={ values.show_credit }
					onChange={ set( 'show_credit' ) }
				/>
			</div>

			<div className="rx-card__footer">
				{ saved && (
					<span className="rx-saved" role="status">
						<Check size={ 16 } />
						{ __( 'Settings saved', 'rateexchanger' ) }
					</span>
				) }
				{ error && (
					<span className="rx-inline-error" role="alert">
						<AlertCircle />
						{ error }
					</span>
				) }
				<button
					type="submit"
					className="rx-button rx-button--primary"
					disabled={ ! dirty || saving }
				>
					{ saving
						? __( 'Saving…', 'rateexchanger' )
						: __( 'Save changes', 'rateexchanger' ) }
				</button>
			</div>
		</form>
	);
}
