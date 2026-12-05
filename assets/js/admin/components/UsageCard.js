/**
 * Requests used in the current billing period, as last reported by the API.
 */
import { __, sprintf } from '@wordpress/i18n';
import { dateI18n } from '@wordpress/date';

import { Refresh, Spinner } from './Icons';
import { formatNumber } from '../utils';

/**
 * Derive the display figures from stored usage.
 *
 * @param {Object} usage Stored usage: used, limit (0 = none), start and end (unix seconds, 0 = unknown).
 * @return {Object|null} Derived figures, or null when there's no usage.
 */
const summarize = ( usage ) => {
	if ( ! usage ) {
		return null;
	}
	const start = usage.start ? new Date( usage.start * 1000 ) : null;
	const end = usage.end > usage.start ? new Date( usage.end * 1000 ) : null;
	const share =
		usage.limit > 0 ? Math.min( 1, usage.used / usage.limit ) : null;

	return { start, end, share };
};

export default function UsageCard( { usage, refreshing, onRefresh } ) {
	const data = summarize( usage );
	const percent =
		data?.share !== null ? Math.round( ( data?.share || 0 ) * 100 ) : null;

	return (
		<section className="rx-panel rx-card" aria-labelledby="rx-usage-title">
			<div className="rx-card__header">
				<div>
					<h2 id="rx-usage-title" className="rx-card__title">
						{ __( 'Usage this month', 'rateexchanger' ) }
					</h2>
					<p className="rx-card__subtitle">
						{ data?.start && data?.end
							? sprintf(
									/* translators: 1: period start, such as "Nov 8". 2: period end, such as "Dec 8, 2026". */
									__(
										'%1$s – %2$s · all requests on your account',
										'rateexchanger'
									),
									dateI18n( 'M j', data.start ),
									dateI18n( 'M j, Y', data.end )
							  )
							: __(
									'Requests on your RateExchanger.io account',
									'rateexchanger'
							  ) }
					</p>
				</div>
				<button
					type="button"
					className="rx-button rx-button--quiet rx-button--sm"
					onClick={ onRefresh }
					disabled={ refreshing }
				>
					{ refreshing ? <Spinner /> : <Refresh /> }
					{ refreshing
						? __( 'Checking…', 'rateexchanger' )
						: __( 'Refresh', 'rateexchanger' ) }
				</button>
			</div>

			<div className="rx-card__body rx-usage">
				{ data ? (
					<>
						<div className="rx-usage__total">
							<span className="rx-usage__used">
								{ formatNumber( usage.used ) }
							</span>
							<span className="rx-usage__of">
								{ usage.limit > 0
									? sprintf(
											/* translators: %s: request limit for the period, such as "500". */
											__(
												'of %s requests',
												'rateexchanger'
											),
											formatNumber( usage.limit )
									  )
									: __( 'requests', 'rateexchanger' ) }
							</span>
						</div>
						{ percent !== null && (
							<div
								className={ `rx-meter${
									data.share >= 0.9 ? ' is-high' : ''
								}` }
								role="img"
								aria-label={ sprintf(
									/* translators: %d: percentage of the period's request limit used. */
									__(
										'%d%% of requests used this period',
										'rateexchanger'
									),
									percent
								) }
							>
								<div
									className="rx-meter__fill"
									style={ { width: `${ percent }%` } }
								/>
							</div>
						) }
						<dl className="rx-usage__stats">
							<div>
								<dt>{ __( 'Used', 'rateexchanger' ) }</dt>
								<dd>
									{ percent === null
										? __( 'No limit', 'rateexchanger' )
										: `${ percent }%` }
								</dd>
							</div>
							<div>
								<dt>{ __( 'Resets', 'rateexchanger' ) }</dt>
								<dd>
									{ data.end
										? dateI18n( 'M j, Y', data.end )
										: '—' }
								</dd>
							</div>
						</dl>
					</>
				) : (
					<p className="rx-empty">
						{ __(
							'RateExchanger.io hasn’t reported usage for this account yet. Select Refresh to check now.',
							'rateexchanger'
						) }
					</p>
				) }
			</div>
		</section>
	);
}
