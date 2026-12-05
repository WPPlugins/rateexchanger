/**
 * Connected account strip: avatar, name, email, plan, manage link.
 */
import { __ } from '@wordpress/i18n';

import { ArrowUpRight } from './Icons';
import { initials } from '../utils';

const Item = ( { label, children } ) => (
	<div className="rx-summary__item">
		<dt>{ label }</dt>
		<dd>{ children }</dd>
	</div>
);

export default function AccountSummary( { account, profileUrl } ) {
	return (
		<section
			className="rx-panel rx-summary"
			aria-label={ __( 'Connected account', 'rateexchanger' ) }
		>
			<span className="rx-avatar rx-avatar--lg" aria-hidden="true">
				{ initials( account ) }
			</span>
			<dl className="rx-summary__list">
				<Item label={ __( 'First name', 'rateexchanger' ) }>
					{ account.first_name || '—' }
				</Item>
				<Item label={ __( 'Last name', 'rateexchanger' ) }>
					{ account.last_name || '—' }
				</Item>
				<Item label={ __( 'Email', 'rateexchanger' ) }>
					<span className="rx-summary__email">{ account.email }</span>
				</Item>
				<Item label={ __( 'Plan', 'rateexchanger' ) }>
					{ account.plan ? (
						<span className="rx-pill">{ account.plan }</span>
					) : (
						'—'
					) }
				</Item>
			</dl>
			<a
				className="rx-button rx-button--outline rx-button--sm"
				href={ profileUrl }
				target="_blank"
				rel="noreferrer noopener"
			>
				{ __( 'Manage account', 'rateexchanger' ) }
				<ArrowUpRight />
				<span className="screen-reader-text">
					{ __( '(opens in a new tab)', 'rateexchanger' ) }
				</span>
			</a>
		</section>
	);
}
