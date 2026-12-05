/**
 * One collection: its rates, its shortcode and whether it's the default.
 */
import { __, _n, sprintf } from '@wordpress/i18n';
import { useState } from '@wordpress/element';
import { useDispatch } from '@wordpress/data';
import { store as noticesStore } from '@wordpress/notices';
import { dateI18n } from '@wordpress/date';

import { Copy } from './Icons';
import { setDefaultCollection, errorMessage } from '../api';
import useCopy from '../useCopy';
import { currencyName, formatNumber, formatRate } from '../utils';

/**
 * "5:43 PM" for today, "Nov 12, 5:43 PM" for an earlier day.
 *
 * @param {number} timestamp Unix seconds.
 * @return {string} Time.
 */
const ratesTime = ( timestamp ) => {
	const date = new Date( timestamp * 1000 );
	const today = new Date().toDateString() === date.toDateString();
	return dateI18n( today ? 'g:i A' : 'M j, g:i A', date );
};

export default function CollectionCard( {
	collection,
	isDefault,
	settings,
	editUrl,
	onChange,
} ) {
	const [ copied, copy ] = useCopy();
	const [ saving, setSaving ] = useState( false );
	const { createErrorNotice } = useDispatch( noticesStore );

	const shortcode = `[rateexchanger_collection collection="${ collection.id }"]`;
	const updatedAt = Math.max(
		0,
		...collection.items.map( ( item ) => item.updated_at || 0 )
	);
	const markup =
		collection.markup > 0
			? `+${ formatNumber( collection.markup ) }%`
			: `${ formatNumber( collection.markup ) }%`;

	const makeDefault = async () => {
		setSaving( true );
		try {
			onChange( await setDefaultCollection( collection.id ) );
		} catch ( e ) {
			createErrorNotice(
				errorMessage(
					e,
					__(
						'The default collection wasn’t changed. Try again.',
						'rateexchanger'
					)
				),
				{ type: 'snackbar' }
			);
		} finally {
			setSaving( false );
		}
	};

	const titleId = `rx-collection-${ collection.id }`;

	return (
		<article
			className={ `rx-panel rx-collection${
				isDefault ? ' is-default' : ''
			}` }
			aria-labelledby={ titleId }
		>
			<div className="rx-collection__header">
				<div className="rx-collection__heading">
					<div className="rx-collection__name">
						<h3 id={ titleId } className="rx-collection__title">
							{ collection.name }
						</h3>
						{ isDefault && (
							<span className="rx-pill rx-pill--sm">
								{ __( 'Default', 'rateexchanger' ) }
							</span>
						) }
					</div>
					<div className="rx-collection__meta">
						<code className="rx-collection__id">
							{ collection.id }
						</code>
						<span>
							{ __( 'Base', 'rateexchanger' ) }{ ' ' }
							<b>{ collection.base.code }</b>
						</span>
						<span>
							{ __( 'Markup', 'rateexchanger' ) }{ ' ' }
							<b>{ markup }</b>
						</span>
					</div>
				</div>
				{ ! isDefault && (
					<button
						type="button"
						className="rx-button rx-button--quiet rx-button--sm rx-collection__action"
						onClick={ makeDefault }
						disabled={ saving }
					>
						{ saving
							? __( 'Saving…', 'rateexchanger' )
							: __( 'Make default', 'rateexchanger' ) }
					</button>
				) }
			</div>

			{ collection.items.length > 0 ? (
				<ul className="rx-collection__rates">
					{ collection.items.map( ( item ) => (
						<li key={ item.code } className="rx-collection__rate">
							<b className="rx-collection__code">{ item.code }</b>
							<span className="rx-collection__currency">
								{ item.name || currencyName( item.code ) }
							</span>
							<span className="rx-collection__value">
								{ formatRate( item.rate, settings ) }
							</span>
						</li>
					) ) }
				</ul>
			) : (
				<p className="rx-empty rx-collection__none">
					{ __(
						'This collection has no currencies yet.',
						'rateexchanger'
					) }
				</p>
			) }

			<div className="rx-collection__shortcode">
				<code>{ shortcode }</code>
				<button
					type="button"
					className="rx-button rx-button--quiet rx-button--sm rx-collection__copy"
					onClick={ () => copy( shortcode ) }
				>
					<Copy />
					{ copied
						? __( 'Copied', 'rateexchanger' )
						: __( 'Copy', 'rateexchanger' ) }
					<span className="screen-reader-text">
						{ sprintf(
							/* translators: %s: collection name. */
							__( 'shortcode for %s', 'rateexchanger' ),
							collection.name
						) }
					</span>
				</button>
			</div>

			<div className="rx-collection__footer">
				<span className="rx-help">
					{ sprintf(
						/* translators: %s: number of currencies. */
						_n(
							'%s currency',
							'%s currencies',
							collection.items.length,
							'rateexchanger'
						),
						formatNumber( collection.items.length )
					) }
					{ updatedAt > 0 &&
						` · ${ sprintf(
							/* translators: %s: time, such as "5:43 PM". */
							__( 'rates as of %s', 'rateexchanger' ),
							ratesTime( updatedAt )
						) }` }
				</span>
				<a
					className="rx-link-strong"
					href={ editUrl }
					target="_blank"
					rel="noreferrer noopener"
				>
					{ __( 'Edit on RateExchanger.io', 'rateexchanger' ) }
					<span className="screen-reader-text">
						{ __( '(opens in a new tab)', 'rateexchanger' ) }
					</span>
				</a>
			</div>
		</article>
	);
}
