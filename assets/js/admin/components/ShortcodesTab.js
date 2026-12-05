/**
 * Screen 4: a builder and live preview for each shortcode.
 *
 * Previews use the same cached rates as the shortcodes on the site.
 */
import { __, _n, sprintf } from '@wordpress/i18n';
import {
	createInterpolateElement,
	useEffect,
	useMemo,
	useState,
} from '@wordpress/element';

import { Copy } from './Icons';
import { tabUrl } from './Tabs';
import { getRates, errorMessage } from '../api';
import useCopy from '../useCopy';
import { currencyName, formatNumber, formatRate } from '../utils';

// Offered in the converter while the full list is loading or unavailable.
const FALLBACK_CODES = [
	'USD',
	'EUR',
	'GBP',
	'JPY',
	'CAD',
	'AUD',
	'CHF',
	'CNY',
	'MXN',
	'BRL',
	'INR',
];

const normalizeAmount = ( value ) => value.trim().replace( /[,\s]/g, '' );
const isValidAmount = ( value ) =>
	/^\d+(\.\d+)?$/.test( value ) && Number( value ) > 0;

/**
 * Quotes and brackets would end the attribute or the shortcode. The plugin
 * decodes these entities when it renders the title and description.
 *
 * @param {string} value Attribute value.
 * @return {string} Safe value.
 */
const encodeAttr = ( value ) =>
	value
		.replace( /&/g, '&amp;' )
		.replace( /"/g, '&quot;' )
		.replace( /\[/g, '&#91;' )
		.replace( /\]/g, '&#93;' );

const forOne = ( code, name ) =>
	name
		? /* translators: 1: currency name, such as "US Dollar". 2: currency code, such as "USD". */
		  sprintf( __( 'For 1 %1$s (%2$s)', 'rateexchanger' ), name, code )
		: /* translators: %s: currency code, such as "USD". */
		  sprintf( __( 'For 1 %s', 'rateexchanger' ), code );

const ratesFor = ( code, name ) =>
	name
		? sprintf(
				/* translators: 1: currency name, such as "US Dollar". 2: currency code, such as "USD". */
				__( 'Exchange rates for 1 %1$s (%2$s)', 'rateexchanger' ),
				name,
				code
		  )
		: /* translators: %s: currency code, such as "USD". */
		  sprintf( __( 'Exchange rates for 1 %s', 'rateexchanger' ), code );

const PlanBadge = ( { paid } ) => (
	<span className={ `rx-pill rx-pill--sm${ paid ? ' rx-pill--paid' : '' }` }>
		{ paid
			? __( 'Depends on your plan', 'rateexchanger' )
			: __( 'All plans', 'rateexchanger' ) }
	</span>
);

const CodeBar = ( { shortcode, label, copied, disabled, onCopy } ) => (
	<div className="rx-codebar">
		<code>{ shortcode }</code>
		<button
			type="button"
			className="rx-codebar__copy"
			onClick={ onCopy }
			disabled={ disabled }
		>
			<Copy />
			{ copied
				? __( 'Copied', 'rateexchanger' )
				: __( 'Copy', 'rateexchanger' ) }
			<span className="screen-reader-text">{ label }</span>
		</button>
	</div>
);

function Section( {
	id,
	title,
	paid,
	description,
	preview,
	children,
} ) {
	return (
		<section
			className="rx-panel rx-shortcode"
			aria-labelledby={ id }
		>
			<div className="rx-shortcode__main">
				<div className="rx-shortcode__heading">
					<h3 id={ id } className="rx-shortcode__title">
						{ title }
					</h3>
					<PlanBadge paid={ paid } />
				</div>
				<p className="rx-shortcode__desc">{ description }</p>
				{ paid && (
					<p className="rx-shortcode__desc">
						{ __(
							'RateExchanger.io decides which plans include this. If your plan doesn’t, the shortcode shows nothing to visitors and administrators see a note.',
							'rateexchanger'
						) }
					</p>
				) }
				{ children }
			</div>
			<div className="rx-shortcode__preview">
				<h4 className="rx-shortcode__preview-label">
					{ __( 'Preview', 'rateexchanger' ) }
				</h4>
				{ preview }
			</div>
		</section>
	);
}

function MiniTable( { heading, subheading, rows, total, settings } ) {
	const more = total - rows.length;
	return (
		<div className="rx-mini-table">
			<div className="rx-mini-table__head">
				<b className="rx-mini-table__title">{ heading }</b>
				{ subheading && (
					<span className="rx-mini-table__subtitle">
						{ subheading }
					</span>
				) }
			</div>
			<ul className="rx-mini-table__rows">
				{ rows.map( ( row ) => (
					<li key={ row.code } className="rx-mini-table__row">
						<b className="rx-mini-table__code">{ row.code }</b>
						<span className="rx-mini-table__name">
							{ row.name || currencyName( row.code ) }
						</span>
						<span className="rx-mini-table__rate">
							{ formatRate( row.rate, settings ) }
						</span>
					</li>
				) ) }
			</ul>
			{ more > 0 && (
				<p className="rx-mini-table__more">
					{ sprintf(
						/* translators: %s: number of currencies not shown. */
						_n(
							'…and %s more currency',
							'…and %s more currencies',
							more,
							'rateexchanger'
						),
						formatNumber( more )
					) }
				</p>
			) }
		</div>
	);
}

const EMPTY_HEADING = { title: '', description: '', hideDescription: false };

/**
 * The title and description attributes for a heading built in the form.
 *
 * @param {Object} heading Form values: title, description, hideDescription.
 * @return {string} Attributes with a leading space, or "".
 */
const headingAttrs = ( { title, description, hideDescription } ) => {
	let attrs = title.trim() ? ` title="${ encodeAttr( title.trim() ) }"` : '';
	if ( hideDescription ) {
		attrs += ' description=""';
	} else if ( description.trim() ) {
		attrs += ` description="${ encodeAttr( description.trim() ) }"`;
	}
	return attrs;
};

/**
 * What the table shows for a heading built in the form.
 *
 * @param {Object} heading            Form values.
 * @param {string} defaultTitle       Title when none is given.
 * @param {string} defaultDescription Description when none is given.
 * @return {{title: string, description: string}} Displayed text.
 */
const headingText = ( heading, defaultTitle, defaultDescription ) => ( {
	title: heading.title.trim() || defaultTitle,
	description: heading.hideDescription
		? ''
		: heading.description.trim() || defaultDescription,
} );

function HeadingFields( {
	id,
	heading,
	onChange,
	disabled,
	titleHint,
	titlePlaceholder,
	descriptionHint,
} ) {
	const set = ( key ) => ( event ) =>
		onChange( {
			...heading,
			[ key ]:
				event.target.type === 'checkbox'
					? event.target.checked
					: event.target.value,
		} );

	return (
		<>
			<div className="rx-field">
				<label className="rx-label" htmlFor={ `${ id }-title` }>
					<code className="rx-inline-code">title</code>{ ' ' }
					<span className="rx-label__optional">
						{ __( '· optional', 'rateexchanger' ) }
					</span>
				</label>
				<input
					id={ `${ id }-title` }
					type="text"
					className="rx-input"
					value={ heading.title }
					onChange={ set( 'title' ) }
					disabled={ disabled }
					maxLength={ 80 }
					placeholder={ titlePlaceholder }
					aria-describedby={ `${ id }-title-help` }
				/>
				<span id={ `${ id }-title-help` } className="rx-field__hint">
					{ titleHint }
				</span>
			</div>
			<div className="rx-field">
				<label className="rx-label" htmlFor={ `${ id }-description` }>
					<code className="rx-inline-code">description</code>{ ' ' }
					<span className="rx-label__optional">
						{ __( '· optional', 'rateexchanger' ) }
					</span>
				</label>
				<input
					id={ `${ id }-description` }
					type="text"
					className="rx-input"
					value={ heading.description }
					onChange={ set( 'description' ) }
					disabled={ disabled || heading.hideDescription }
					maxLength={ 160 }
					placeholder={ __(
						'e.g. Updated every hour',
						'rateexchanger'
					) }
					aria-describedby={ `${ id }-description-help` }
				/>
				<span
					id={ `${ id }-description-help` }
					className="rx-field__hint"
				>
					{ descriptionHint }
				</span>
				<label className="rx-checkbox">
					<input
						type="checkbox"
						checked={ heading.hideDescription }
						onChange={ set( 'hideDescription' ) }
						disabled={ disabled }
					/>
					{ __( 'Hide the description', 'rateexchanger' ) }
				</label>
			</div>
		</>
	);
}

const PreviewMessage = ( { children } ) => (
	<p className="rx-preview-message">{ children }</p>
);

export default function ShortcodesTab( {
	account,
	collections,
	settings,
	onShowCollections,
} ) {
	const accountBase = account.base_currency || 'USD';
	const [ copied, copy ] = useCopy();

	// Latest rates: { status: 'loading' | 'ready' | 'error', … }.
	const [ rates, setRates ] = useState( { status: 'loading' } );
	useEffect( () => {
		let live = true;
		getRates()
			.then(
				( data ) => live && setRates( { status: 'ready', ...data } )
			)
			.catch(
				( e ) =>
					live &&
					setRates( {
						status: 'error',
						message: errorMessage(
							e,
							__(
								'Exchange rates couldn’t be loaded. Try again in a few minutes.',
								'rateexchanger'
							)
						),
					} )
			);
		return () => {
			live = false;
		};
	}, [] );

	const ready = rates.status === 'ready';
	const base = ready ? rates.base : accountBase;
	const { rateOf, nameOf } = useMemo( () => {
		const rateMap = {};
		const nameMap = {};
		( rates.rates || [] ).forEach( ( row ) => {
			rateMap[ row.code ] = row.rate;
			nameMap[ row.code ] = row.name;
		} );
		return {
			rateOf: ( code ) => rateMap[ code ],
			nameOf: ( code ) => nameMap[ code ] || currencyName( code ),
		};
	}, [ rates ] );

	const ratesPreview = ( render ) => {
		if ( rates.status === 'loading' ) {
			return (
				<PreviewMessage>
					{ __( 'Loading rates…', 'rateexchanger' ) }
				</PreviewMessage>
			);
		}
		if ( rates.status === 'error' ) {
			return <PreviewMessage>{ rates.message }</PreviewMessage>;
		}
		return render();
	};

	// Rates
	const tableRows = ( rates.rates || [] ).filter(
		( row ) => row.code !== base
	);
	const [ ratesHeading, setRatesHeading ] = useState( EMPTY_HEADING );
	const ratesShortcode = `[rateexchanger_rates${ headingAttrs(
		ratesHeading
	) }]`;
	const ratesText = headingText(
		ratesHeading,
		__( 'Exchange rates', 'rateexchanger' ),
		forOne( base, nameOf( base ) )
	);

	// Collection
	const [ collectionId, setCollectionId ] = useState( '' );
	const [ collectionHeading, setCollectionHeading ] =
		useState( EMPTY_HEADING );
	const items = collections?.items || [];
	const defaultCollection =
		items.find( ( item ) => item.id === collections?.default ) ||
		items[ 0 ];
	const previewCollection =
		items.find( ( item ) => item.id === collectionId ) || defaultCollection;
	const collectionShortcode =
		'[rateexchanger_collection' +
		( collectionId ? ` collection="${ collectionId }"` : '' ) +
		headingAttrs( collectionHeading ) +
		']';
	const collectionText =
		previewCollection &&
		headingText(
			collectionHeading,
			previewCollection.name,
			previewCollection.base.code
				? ratesFor(
						previewCollection.base.code,
						previewCollection.base.name ||
							currencyName( previewCollection.base.code )
				  )
				: ''
		);

	// Convert
	const [ from, setFrom ] = useState( accountBase );
	const [ to, setTo ] = useState( accountBase === 'EUR' ? 'USD' : 'EUR' );
	const [ amount, setAmount ] = useState( '100' );
	const [ amountBlurred, setAmountBlurred ] = useState( false );
	const amountValue = normalizeAmount( amount );
	const amountOk = isValidAmount( amountValue );
	const amountError = ! amountOk && amountBlurred;
	const convertShortcode = `[rateexchanger_convert from="${ from }" to="${ to }" amount="${ amountValue }"]`;

	let codes = ready ? rates.rates.map( ( row ) => row.code ) : FALLBACK_CODES;
	// Keep the current choices listed even if the API no longer has them.
	codes = [ ...new Set( [ ...codes, from, to ] ) ].sort();

	const collectionsLink = (
		<a
			href={ tabUrl( 'collections' ) }
			onClick={ ( event ) => {
				event.preventDefault();
				onShowCollections();
			} }
		/>
	);

	return (
		<div className="rx-shortcodes">
			<div className="rx-shortcodes__intro">
				<h2 className="rx-collections__title">
					{ __( 'Shortcodes', 'rateexchanger' ) }
				</h2>
				<p>
					{ createInterpolateElement(
						sprintf(
							/* translators: %s: base currency code, such as "USD". */
							__(
								'Paste a shortcode into any post, page or widget. Fill in the fields to build one, then copy it. Rates are shown against your base currency, <b>%s</b>.',
								'rateexchanger'
							),
							base
						),
						{ b: <b /> }
					) }
				</p>
			</div>

			<Section
				id="rx-sc-rates"
				title={ __( 'Rates', 'rateexchanger' ) }
				description={ createInterpolateElement(
					__(
						'A table of every currency the API returns, against your base currency. Change the heading with <code>title</code> and the line under it with <code>description</code>.',
						'rateexchanger'
					),
					{ code: <code className="rx-inline-code" /> }
				) }
				preview={ ratesPreview( () => (
					<MiniTable
						heading={ ratesText.title }
						subheading={ ratesText.description }
						rows={ tableRows.slice( 0, 5 ) }
						total={ tableRows.length }
						settings={ settings }
					/>
				) ) }
			>
				<div className="rx-shortcode__fields">
					<HeadingFields
						id="rx-sc-rates"
						heading={ ratesHeading }
						onChange={ setRatesHeading }
						titlePlaceholder={ __(
							'e.g. Today’s exchange rates',
							'rateexchanger'
						) }
						titleHint={ __(
							'Heading above the table. Leave it out to show “Exchange rates”.',
							'rateexchanger'
						) }
						descriptionHint={ __(
							'Line under the heading. Leave it out to show the base currency.',
							'rateexchanger'
						) }
					/>
				</div>
				<CodeBar
					shortcode={ ratesShortcode }
					label={ __( 'rates shortcode', 'rateexchanger' ) }
					copied={ copied === 'rates' }
					onCopy={ () => copy( ratesShortcode, 'rates' ) }
				/>
			</Section>

			<Section
				id="rx-sc-collection"
				title={ __( 'Collection', 'rateexchanger' ) }
				paid
				description={ createInterpolateElement(
					__(
						'One shortcode for all your collections. Choose which one with <code>collection</code>, change the heading with <code>title</code> and the line under it with <code>description</code>.',
						'rateexchanger'
					),
					{ code: <code className="rx-inline-code" /> }
				) }
				preview={
					previewCollection ? (
						<MiniTable
							heading={ collectionText.title }
							subheading={ collectionText.description }
							rows={ previewCollection.items.slice( 0, 4 ) }
							total={ previewCollection.items.length }
							settings={ settings }
						/>
					) : (
						<PreviewMessage>
							{ createInterpolateElement(
								__(
									'No collections yet. Create one on RateExchanger.io, then sync it on the <a>Collections</a> tab to preview it here.',
									'rateexchanger'
								),
								{ a: collectionsLink }
							) }
						</PreviewMessage>
					)
				}
			>
				<div className="rx-shortcode__fields">
					<div className="rx-field">
						<label
							className="rx-label"
							htmlFor="rx-sc-collection-id"
						>
							<code className="rx-inline-code">collection</code>{ ' ' }
							<span className="rx-label__optional">
								{ __( '· optional', 'rateexchanger' ) }
							</span>
						</label>
						<select
							id="rx-sc-collection-id"
							className="rx-select"
							value={ collectionId }
							onChange={ ( event ) =>
								setCollectionId( event.target.value )
							}
							aria-describedby="rx-sc-collection-id-help"
						>
							<option value="">
								{ defaultCollection
									? sprintf(
											/* translators: %s: name of the default collection. */
											__(
												'Default collection (%s)',
												'rateexchanger'
											),
											defaultCollection.name
									  )
									: __(
											'Default collection',
											'rateexchanger'
									  ) }
							</option>
							{ items.map( ( item ) => (
								<option key={ item.id } value={ item.id }>
									{ item.name }
								</option>
							) ) }
						</select>
						<span
							id="rx-sc-collection-id-help"
							className="rx-field__hint"
						>
							{ __(
								'The collection ID from the Collections tab. Leave it out to use your default.',
								'rateexchanger'
							) }
						</span>
					</div>
					<HeadingFields
						id="rx-sc-collection"
						heading={ collectionHeading }
						onChange={ setCollectionHeading }
						titlePlaceholder={ __(
							'e.g. Prices in your currency',
							'rateexchanger'
						) }
						titleHint={ __(
							'Heading above the table. Leave it out to show the collection’s name.',
							'rateexchanger'
						) }
						descriptionHint={ __(
							'Line under the heading. Leave it out to show the collection’s base currency.',
							'rateexchanger'
						) }
					/>
				</div>
				<CodeBar
					shortcode={ collectionShortcode }
					label={ __( 'collection shortcode', 'rateexchanger' ) }
					copied={ copied === 'collection' }
					onCopy={ () => copy( collectionShortcode, 'collection' ) }
				/>
			</Section>

			<Section
				id="rx-sc-convert"
				title={ __( 'Convert', 'rateexchanger' ) }
				paid
				description={ __(
					'Shows an amount converted from one currency to another. All three options are required.',
					'rateexchanger'
				) }
				preview={ ratesPreview( () => {
					const rate =
						rateOf( from ) && rateOf( to )
							? rateOf( to ) / rateOf( from )
							: null;
					if ( rate === null ) {
						return (
							<PreviewMessage>
								{ __(
									'RateExchanger.io doesn’t have a rate for one of these currencies. Choose another.',
									'rateexchanger'
								) }
							</PreviewMessage>
						);
					}
					const amountSettings = { ...settings, decimals: 2 };
					return (
						<div className="rx-convert-preview">
							<span className="rx-convert-preview__from">
								{ amountOk
									? `${ formatRate(
											Number( amountValue ),
											amountSettings
									  ) } ${ from } =`
									: __(
											'Enter an amount to see the result',
											'rateexchanger'
									  ) }
							</span>
							<span className="rx-convert-preview__to">
								{ amountOk
									? `${ formatRate(
											Number( amountValue ) * rate,
											amountSettings
									  ) } ${ to }`
									: '—' }
							</span>
							<span className="rx-convert-preview__rate">
								{ `1 ${ from } = ${ formatRate(
									rate,
									settings
								) } ${ to }` }
							</span>
						</div>
					);
				} ) }
			>
				<div className="rx-shortcode__fields rx-shortcode__fields--three">
					<div className="rx-field">
						<label className="rx-label" htmlFor="rx-sc-from">
							<code className="rx-inline-code">from</code>
						</label>
						<select
							id="rx-sc-from"
							className="rx-select"
							value={ from }
							onChange={ ( event ) =>
								setFrom( event.target.value )
							}
							aria-describedby="rx-sc-from-help"
						>
							{ codes.map( ( code ) => (
								<option key={ code } value={ code }>
									{ nameOf( code )
										? `${ code } · ${ nameOf( code ) }`
										: code }
								</option>
							) ) }
						</select>
						<span id="rx-sc-from-help" className="rx-field__hint">
							{ __(
								'Currency code to convert from.',
								'rateexchanger'
							) }
						</span>
					</div>
					<div className="rx-field">
						<label className="rx-label" htmlFor="rx-sc-to">
							<code className="rx-inline-code">to</code>
						</label>
						<select
							id="rx-sc-to"
							className="rx-select"
							value={ to }
							onChange={ ( event ) =>
								setTo( event.target.value )
							}
							aria-describedby="rx-sc-to-help"
						>
							{ codes.map( ( code ) => (
								<option key={ code } value={ code }>
									{ nameOf( code )
										? `${ code } · ${ nameOf( code ) }`
										: code }
								</option>
							) ) }
						</select>
						<span id="rx-sc-to-help" className="rx-field__hint">
							{ __(
								'Currency code to convert to.',
								'rateexchanger'
							) }
						</span>
					</div>
					<div className="rx-field">
						<label className="rx-label" htmlFor="rx-sc-amount">
							<code className="rx-inline-code">amount</code>
						</label>
						<input
							id="rx-sc-amount"
							type="text"
							inputMode="decimal"
							className={ `rx-input rx-input--number${
								amountError ? ' has-error' : ''
							}` }
							value={ amount }
							onChange={ ( event ) =>
								setAmount( event.target.value )
							}
							onBlur={ () => setAmountBlurred( true ) }
							aria-invalid={ amountError }
							aria-describedby="rx-sc-amount-help"
						/>
						<span
							id="rx-sc-amount-help"
							className={ `rx-field__hint${
								amountError ? ' is-error' : ''
							}` }
						>
							{ amountError
								? __(
										'Enter an amount greater than 0, like 100 or 49.99.',
										'rateexchanger'
								  )
								: __(
										'A number, like 100 or 49.99.',
										'rateexchanger'
								  ) }
						</span>
					</div>
				</div>
				<CodeBar
					shortcode={ convertShortcode }
					label={ __( 'convert shortcode', 'rateexchanger' ) }
					copied={ copied === 'convert' }
					disabled={ ! amountOk }
					onCopy={ () => copy( convertShortcode, 'convert' ) }
				/>
			</Section>
		</div>
	);
}
