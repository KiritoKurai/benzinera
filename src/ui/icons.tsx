import React from 'react';
import Svg, { Path, Circle, Rect } from 'react-native-svg';

/**
 * Joc d'icones propi (traç arrodonit de 2 px, graella 24×24), coherent a tota l'app.
 * Substitueix els glifs de text (◎ ↻ ✕ ★ ▲) que es veien diferents a cada mòbil.
 */
export type IconName =
  | 'map'
  | 'list'
  | 'route'
  | 'sliders'
  | 'search'
  | 'locate'
  | 'refresh'
  | 'close'
  | 'star'
  | 'starFill'
  | 'nav'
  | 'chevronDown'
  | 'chevronUp'
  | 'back'
  | 'pump'
  | 'clock'
  | 'trend';

export function Icon({ name, size = 22, color, accent, strokeWidth = 2 }: { name: IconName; size?: number; color: string; accent?: string; strokeWidth?: number }) {
  const p = { stroke: color, strokeWidth, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  const a = accent ?? color;
  let body: React.ReactNode = null;
  switch (name) {
    case 'map':
      body = (
        <>
          <Path d="M9 4.5 3.8 6.3a1.2 1.2 0 0 0-.8 1.1v11.4a.8.8 0 0 0 1.1.8L9 18l6 2 5.2-1.8a1.2 1.2 0 0 0 .8-1.1V5.7a.8.8 0 0 0-1.1-.8L15 6.5l-6-2Z" {...p} />
          <Path d="M9 4.5V18M15 6.5V20" {...p} stroke={a} opacity={accent ? 1 : 0.55} />
        </>
      );
      break;
    case 'list':
      body = (
        <>
          <Path d="M9 6h11M9 12h11M9 18h11" {...p} />
          <Circle cx={4.5} cy={6} r={1.4} fill={a} />
          <Circle cx={4.5} cy={12} r={1.4} fill={a} />
          <Circle cx={4.5} cy={18} r={1.4} fill={a} />
        </>
      );
      break;
    case 'route':
      body = (
        <>
          <Circle cx={6} cy={18.5} r={2.5} {...p} stroke={a} />
          <Path d="M8.5 18.5h8a3.5 3.5 0 0 0 0-7h-9a3.5 3.5 0 0 1 0-7H15" {...p} />
          <Circle cx={18} cy={4.5} r={2.5} {...p} stroke={a} />
        </>
      );
      break;
    case 'sliders':
      body = (
        <>
          <Path d="M4 7h9M17 7h3M4 17h3M11 17h9" {...p} />
          <Circle cx={15} cy={7} r={2.3} {...p} stroke={a} />
          <Circle cx={9} cy={17} r={2.3} {...p} stroke={a} />
        </>
      );
      break;
    case 'search':
      body = (
        <>
          <Circle cx={10.8} cy={10.8} r={6.3} {...p} />
          <Path d="m20 20-4.6-4.6" {...p} />
        </>
      );
      break;
    case 'locate':
      body = (
        <>
          <Circle cx={12} cy={12} r={6.5} {...p} />
          <Circle cx={12} cy={12} r={2.4} fill={a} />
          <Path d="M12 2.5v2.8M12 18.7v2.8M2.5 12h2.8M18.7 12h2.8" {...p} />
        </>
      );
      break;
    case 'refresh':
      body = (
        <>
          <Path d="M20 12a8 8 0 1 1-2.4-5.7L20 8.6" {...p} />
          <Path d="M20 3.8v4.8h-4.8" {...p} />
        </>
      );
      break;
    case 'close':
      body = <Path d="M6.5 6.5l11 11M17.5 6.5l-11 11" {...p} />;
      break;
    case 'star':
    case 'starFill':
      body = (
        <Path
          d="M12 3.6l2.5 5.2 5.7.8-4.1 4 1 5.6L12 16.5l-5.1 2.7 1-5.6-4.1-4 5.7-.8L12 3.6Z"
          {...p}
          fill={name === 'starFill' ? color : 'none'}
        />
      );
      break;
    case 'nav':
      body = <Path d="M4 11.2 19.5 4.5 12.8 20l-1.9-7-6.9-1.8Z" {...p} fill={accent ? a : 'none'} />;
      break;
    case 'chevronDown':
      body = <Path d="m6 9 6 6 6-6" {...p} />;
      break;
    case 'chevronUp':
      body = <Path d="m6 15 6-6 6 6" {...p} />;
      break;
    case 'back':
      body = <Path d="M19 12H5.5M11.5 18l-6-6 6-6" {...p} />;
      break;
    case 'pump':
      body = (
        <>
          <Rect x={4} y={3.5} width={10} height={17} rx={2.4} {...p} />
          <Path d="M6.8 7.5h4.4M3 20.5h12M14 9.5h1.6a1.9 1.9 0 0 1 1.9 1.9v4.4a1.5 1.5 0 0 0 3 0V8.2L18 5.5" {...p} />
        </>
      );
      break;
    case 'clock':
      body = (
        <>
          <Circle cx={12} cy={12} r={8.5} {...p} />
          <Path d="M12 7.5V12l3 2" {...p} />
        </>
      );
      break;
    case 'trend':
      body = (
        <>
          <Path d="M3.5 7.5 9 13l3.5-3.5 8 8" {...p} />
          <Path d="M20.5 12.5v5h-5" {...p} />
        </>
      );
      break;
  }
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {body}
    </Svg>
  );
}
