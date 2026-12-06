import { memo } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { parse, SvgAst, type JsxAST } from 'react-native-svg';

interface SvgIconProps {
  /** One entry of a module's generated svgAssets (scripts/gen-svg-assets.mjs). */
  xml: string;
  width: number | string;
  height: number;
  /** Recolors every stroke — for icons that change color per state (tab bar, etc). */
  stroke?: string;
  style?: StyleProp<ViewStyle>;
}

// SvgXml parses its XML in every icon instance; the same few icons repeat across list cards,
// so parse each distinct source once and share the result.
const parsed = new Map<string, JsxAST | null>();

function astFor(source: string) {
  let ast = parsed.get(source);
  if (ast === undefined) {
    ast = parse(source);
    parsed.set(source, ast);
  }
  return ast;
}

export const SvgIcon = memo(function SvgIconView({ xml, width, height, stroke, style }: SvgIconProps) {
  const source = stroke ? xml.replace(/stroke="#[0-9A-Fa-f]{6}"/g, `stroke="${stroke}"`) : xml;
  return <SvgAst ast={astFor(source)} override={{ width, height, style }} />;
});
