/**
 * Stroke icons from the settings design. Decorative: the text next to each
 * icon carries the meaning.
 */
const Svg = ( { size = 18, strokeWidth = 1.8, className, children } ) => (
	<svg
		className={ className }
		width={ size }
		height={ size }
		viewBox="0 0 24 24"
		fill="none"
		stroke="currentColor"
		strokeWidth={ strokeWidth }
		strokeLinecap="round"
		strokeLinejoin="round"
		aria-hidden="true"
		focusable="false"
	>
		{ children }
	</svg>
);

export const Eye = () => (
	<Svg>
		<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
		<circle cx="12" cy="12" r="3" />
	</Svg>
);

export const EyeOff = () => (
	<Svg>
		<path d="M3 3l18 18" />
		<path d="M10.6 5.1A10.7 10.7 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3 3.9M6.6 6.6C3.6 8.4 2 12 2 12s3.5 7 10 7c1.7 0 3.2-.5 4.5-1.2" />
		<path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
	</Svg>
);

export const AlertCircle = () => (
	<Svg>
		<circle cx="12" cy="12" r="9" />
		<path d="M12 7v6M12 16.5h.01" />
	</Svg>
);

export const Check = ( { size = 18, strokeWidth = 2 } ) => (
	<Svg size={ size } strokeWidth={ strokeWidth }>
		<path d="M5 12.5l4.5 4.5L19 7.5" />
	</Svg>
);

export const ArrowRight = () => (
	<Svg size={ 16 } strokeWidth={ 2 }>
		<path d="M5 12h14M13 6l6 6-6 6" />
	</Svg>
);

export const ArrowUpRight = () => (
	<Svg size={ 14 } strokeWidth={ 2 }>
		<path d="M7 17L17 7M9 7h8v8" />
	</Svg>
);

export const Lock = () => (
	<Svg size={ 16 }>
		<rect x="5" y="11" width="14" height="10" rx="2" />
		<path d="M8 11V7a4 4 0 0 1 8 0v4" />
	</Svg>
);

export const TrendUp = () => (
	<Svg>
		<path d="M3 17l6-6 4 4 8-8" />
		<path d="M15 7h6v6" />
	</Svg>
);

export const Layers = () => (
	<Svg>
		<path d="M12 3l9 5-9 5-9-5 9-5z" />
		<path d="M3 12.5l9 5 9-5" />
		<path d="M3 17l9 5 9-5" />
	</Svg>
);

export const Refresh = () => (
	<Svg size={ 16 }>
		<path d="M20 11a8 8 0 0 0-14.3-4.9L4 8" />
		<path d="M4 4v4h4" />
		<path d="M4 13a8 8 0 0 0 14.3 4.9L20 16" />
		<path d="M20 20v-4h-4" />
	</Svg>
);

export const Copy = () => (
	<Svg size={ 14 }>
		<rect x="9" y="9" width="12" height="12" rx="2" />
		<path d="M5 15V5a2 2 0 0 1 2-2h10" />
	</Svg>
);

export const Spinner = () => (
	<Svg size={ 16 } strokeWidth={ 2.4 } className="rx-spin">
		<path d="M21 12a9 9 0 1 1-9-9" />
	</Svg>
);
