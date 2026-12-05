/**
 * Full-color RateExchanger.io mark (green tile with exchange arrows).
 */
export default function BrandMark( { size = 32 } ) {
	return (
		<svg
			className="rx-brand-mark"
			width={ size }
			height={ size }
			viewBox="0 0 64 64"
			aria-hidden="true"
			focusable="false"
		>
			<rect width="64" height="64" rx="16" fill="#0F9D76" />
			<g
				fill="none"
				stroke="#FFFFFF"
				strokeWidth="4.5"
				strokeLinecap="round"
				strokeLinejoin="round"
			>
				<path d="M16 24H47M40 17L47 24L40 31" />
				<path d="M48 42H17M24 35L17 42L24 49" />
			</g>
		</svg>
	);
}
