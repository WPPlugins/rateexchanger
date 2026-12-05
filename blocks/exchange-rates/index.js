/**
 * Exchange Rates block: rates, a collection or a conversion. Rendered on the
 * server by the same code as the shortcodes, so the editor shows exactly
 * what visitors will see.
 */
import { registerBlockType } from '@wordpress/blocks';
import { __, sprintf } from '@wordpress/i18n';
import { useEffect, useState } from '@wordpress/element';
import apiFetch from '@wordpress/api-fetch';
import { InspectorControls, useBlockProps } from '@wordpress/block-editor';
import {
	Disabled,
	Notice,
	PanelBody,
	Placeholder,
	SelectControl,
	TextControl,
	ToggleControl,
} from '@wordpress/components';
import ServerSideRender from '@wordpress/server-side-render';

import metadata from './block.json';

const icon = (
	<svg
		xmlns="http://www.w3.org/2000/svg"
		viewBox="0 0 20 20"
		aria-hidden="true"
	>
		<path d="M2 5.5h12v2H2zM13 2l5 4.5-5 4.5zM6 12.5h12v2H6zM7 9l-5 4.5 5 4.5z" />
	</svg>
);

const isValidAmount = ( value ) => {
	const amount = value.trim().replace( /[,\s]/g, '' );
	return /^\d+(\.\d+)?$/.test( amount ) && Number( amount ) > 0;
};

/**
 * Account details the block settings need: plan, base currency, collections
 * and currencies. Loaded once per editor session.
 */
let editorDataRequest;
const useEditorData = () => {
	const [ data, setData ] = useState( null );
	useEffect( () => {
		let live = true;
		editorDataRequest =
			editorDataRequest ||
			apiFetch( { path: '/rateexchanger/v1/editor' } ).catch( () => {
				editorDataRequest = null;
				return { error: true };
			} );
		editorDataRequest.then( ( result ) => live && setData( result ) );
		return () => {
			live = false;
		};
	}, [] );
	return data;
};

function HeadingControls( { attributes, setAttributes, titleHelp } ) {
	return (
		<>
			<TextControl
				__next40pxDefaultSize
				__nextHasNoMarginBottom
				label={ __( 'Title', 'rateexchanger' ) }
				value={ attributes.title }
				onChange={ ( title ) => setAttributes( { title } ) }
				help={ titleHelp }
			/>
			<TextControl
				__next40pxDefaultSize
				__nextHasNoMarginBottom
				label={ __( 'Description', 'rateexchanger' ) }
				value={ attributes.description }
				onChange={ ( description ) => setAttributes( { description } ) }
				disabled={ attributes.hideDescription }
				help={ __(
					'Line under the title. Leave it empty to show the base currency.',
					'rateexchanger'
				) }
			/>
			<ToggleControl
				__nextHasNoMarginBottom
				label={ __( 'Hide the description', 'rateexchanger' ) }
				checked={ attributes.hideDescription }
				onChange={ ( hideDescription ) =>
					setAttributes( { hideDescription } )
				}
			/>
		</>
	);
}

function Edit( { attributes, setAttributes } ) {
	const blockProps = useBlockProps();
	const data = useEditorData();
	const { type, collection, from, to, amount } = attributes;
	const paidType = type === 'collection' || type === 'convert';

	// Start a new conversion from the base currency.
	useEffect( () => {
		if ( type === 'convert' && data?.base && ! from ) {
			setAttributes( {
				from: data.base,
				to: to || ( data.base === 'EUR' ? 'USD' : 'EUR' ),
			} );
		}
	}, [ type, data, from, to, setAttributes ] );

	const currencyOptions = ( data?.currencies || [] ).map( ( currency ) => ( {
		value: currency.code,
		label: currency.name
			? `${ currency.code } · ${ currency.name }`
			: currency.code,
	} ) );
	// Keep the saved choice listed even before the list loads.
	[ from, to ].forEach( ( code ) => {
		if ( code && ! currencyOptions.some( ( o ) => o.value === code ) ) {
			currencyOptions.unshift( { value: code, label: code } );
		}
	} );

	const defaultCollection = ( data?.collections || [] ).find(
		( item ) => item.id === data.default_collection
	);
	const amountOk = isValidAmount( amount );

	return (
		<>
			<InspectorControls>
				<PanelBody title={ __( 'Display', 'rateexchanger' ) }>
					<SelectControl
						__next40pxDefaultSize
						__nextHasNoMarginBottom
						label={ __( 'Show', 'rateexchanger' ) }
						value={ type }
						options={ [
							{
								value: 'rates',
								label: __( 'All rates', 'rateexchanger' ),
							},
							{
								value: 'collection',
								label: __( 'A collection', 'rateexchanger' ),
							},
							{
								value: 'convert',
								label: __( 'A conversion', 'rateexchanger' ),
							},
						] }
						onChange={ ( next ) => setAttributes( { type: next } ) }
					/>
					{ data?.connected === false && (
						<Notice status="warning" isDismissible={ false }>
							{ __(
								'Connect your RateExchanger.io account under RateExchanger in the admin menu.',
								'rateexchanger'
							) }
						</Notice>
					) }
					{ paidType && (
						<p className="components-base-control__help">
							{ __(
								'RateExchanger.io decides which plans include collections and conversions. If yours doesn’t, visitors see nothing here.',
								'rateexchanger'
							) }
						</p>
					) }
				</PanelBody>

				{ type === 'rates' && (
					<PanelBody title={ __( 'Heading', 'rateexchanger' ) }>
						<HeadingControls
							attributes={ attributes }
							setAttributes={ setAttributes }
							titleHelp={ __(
								'Leave it empty to show “Exchange rates”.',
								'rateexchanger'
							) }
						/>
					</PanelBody>
				) }

				{ type === 'collection' && (
					<PanelBody title={ __( 'Collection', 'rateexchanger' ) }>
						<SelectControl
							__next40pxDefaultSize
							__nextHasNoMarginBottom
							label={ __( 'Collection', 'rateexchanger' ) }
							value={ collection }
							options={ [
								{
									value: '',
									label: defaultCollection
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
										  ),
								},
								...( data?.collections || [] ).map(
									( item ) => ( {
										value: item.id,
										label: item.name,
									} )
								),
							] }
							onChange={ ( next ) =>
								setAttributes( { collection: next } )
							}
						/>
						<HeadingControls
							attributes={ attributes }
							setAttributes={ setAttributes }
							titleHelp={ __(
								'Leave it empty to show the collection’s name.',
								'rateexchanger'
							) }
						/>
					</PanelBody>
				) }

				{ type === 'convert' && (
					<PanelBody title={ __( 'Conversion', 'rateexchanger' ) }>
						<SelectControl
							__next40pxDefaultSize
							__nextHasNoMarginBottom
							label={ __( 'From', 'rateexchanger' ) }
							value={ from }
							options={ currencyOptions }
							onChange={ ( next ) =>
								setAttributes( { from: next } )
							}
						/>
						<SelectControl
							__next40pxDefaultSize
							__nextHasNoMarginBottom
							label={ __( 'To', 'rateexchanger' ) }
							value={ to }
							options={ currencyOptions }
							onChange={ ( next ) =>
								setAttributes( { to: next } )
							}
						/>
						<TextControl
							__next40pxDefaultSize
							__nextHasNoMarginBottom
							label={ __( 'Amount', 'rateexchanger' ) }
							inputMode="decimal"
							value={ amount }
							onChange={ ( next ) =>
								setAttributes( { amount: next } )
							}
							help={
								amountOk
									? __(
											'A number, like 100 or 49.99.',
											'rateexchanger'
									  )
									: __(
											'Enter an amount greater than 0, like 100 or 49.99.',
											'rateexchanger'
									  )
							}
						/>
					</PanelBody>
				) }
			</InspectorControls>

			<div { ...blockProps }>
				<Disabled>
					<ServerSideRender
						block={ metadata.name }
						attributes={ attributes }
						skipBlockSupportAttributes
						EmptyResponsePlaceholder={ () => (
							<Placeholder
								icon={ icon }
								label={ __(
									'Exchange Rates',
									'rateexchanger'
								) }
								instructions={ __(
									'Nothing to show yet. Check the block settings, or ask an administrator to check the RateExchanger settings.',
									'rateexchanger'
								) }
							/>
						) }
					/>
				</Disabled>
			</div>
		</>
	);
}

// Pass the whole metadata: the editor needs the title, category and
// attributes client-side, not just the name.
registerBlockType( metadata, {
	icon,
	edit: Edit,
	save: () => null,
} );
