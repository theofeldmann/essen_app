import Svg, { Circle, Path, Rect } from 'react-native-svg';

/**
 * Einheitliche Linien-Icons (24er Raster, 2 pt Strich, runde Enden) als Ersatz für SF Symbols
 * im Web. Namen folgen den SF-Symbol-Namen aus DESIGN.md.
 */
export type IconName =
  | 'xmark'
  | 'chevron.left'
  | 'chevron.right'
  | 'chevron.up'
  | 'chevron.down'
  | 'checkmark'
  | 'mic'
  | 'mic.fill'
  | 'timer'
  | 'plus'
  | 'minus'
  | 'play.fill'
  | 'clock'
  | 'magnifyingglass'
  | 'book'
  | 'book.fill'
  | 'bookmark'
  | 'bookmark.fill'
  | 'pencil'
  | 'trash'
  | 'speaker'
  | 'camera'
  | 'list';

type Props = { name: IconName; size?: number; color: string };

export function Icon({ name, size = 24, color }: Props) {
  const stroke = { stroke: color, strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  const filled = { fill: color, stroke: color, strokeWidth: 2, strokeLinejoin: 'round' as const };
  let body: React.ReactNode;
  switch (name) {
    case 'xmark':
      body = <Path d="M6 6l12 12M18 6L6 18" {...stroke} />;
      break;
    case 'chevron.left':
      body = <Path d="M15 5l-7 7 7 7" {...stroke} />;
      break;
    case 'chevron.right':
      body = <Path d="M9 5l7 7-7 7" {...stroke} />;
      break;
    case 'chevron.up':
      body = <Path d="M5 15l7-7 7 7" {...stroke} />;
      break;
    case 'chevron.down':
      body = <Path d="M5 9l7 7 7-7" {...stroke} />;
      break;
    case 'checkmark':
      body = <Path d="M5 12.5l4.5 4.5L19 7.5" {...stroke} strokeWidth={2.5} />;
      break;
    case 'mic':
    case 'mic.fill':
      body = (
        <>
          <Rect x={9} y={3} width={6} height={11} rx={3} {...(name === 'mic.fill' ? filled : stroke)} />
          <Path d="M5.5 11a6.5 6.5 0 0013 0M12 17.5V21M9 21h6" {...stroke} />
        </>
      );
      break;
    case 'timer':
      body = (
        <>
          <Circle cx={12} cy={13} r={8} {...stroke} />
          <Path d="M12 9v4l2.5 2.5M10 2.5h4" {...stroke} />
        </>
      );
      break;
    case 'plus':
      body = <Path d="M12 5v14M5 12h14" {...stroke} />;
      break;
    case 'minus':
      body = <Path d="M5 12h14" {...stroke} />;
      break;
    case 'play.fill':
      body = <Path d="M8 5.5v13l10.5-6.5L8 5.5z" {...filled} />;
      break;
    case 'clock':
      body = (
        <>
          <Circle cx={12} cy={12} r={9} {...stroke} />
          <Path d="M12 7v5l3 2" {...stroke} />
        </>
      );
      break;
    case 'magnifyingglass':
      body = (
        <>
          <Circle cx={10.5} cy={10.5} r={6.5} {...stroke} />
          <Path d="M15.5 15.5L20 20" {...stroke} />
        </>
      );
      break;
    case 'book':
    case 'book.fill':
      body =
        name === 'book.fill' ? (
          <Path d="M12 6.5C10 5 7 4.5 4 5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V5c-3-.5-6 0-8 1.5z" {...filled} />
        ) : (
          <Path d="M12 6.5C10 5 7 4.5 4 5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V5c-3-.5-6 0-8 1.5zM12 6.5v13" {...stroke} />
        );
      break;
    case 'bookmark':
      body = <Path d="M6.5 4h11v16.5L12 16.5l-5.5 4V4z" {...stroke} />;
      break;
    case 'bookmark.fill':
      body = <Path d="M6.5 4h11v16.5L12 16.5l-5.5 4V4z" {...filled} />;
      break;
    case 'pencil':
      body = <Path d="M4 20l1-4.5L15.5 5a2.1 2.1 0 013 3L8 18.5 4 20zM13.5 7l3 3" {...stroke} />;
      break;
    case 'trash':
      body = <Path d="M4.5 6.5h15M9.5 6.5V4h5v2.5M6.5 6.5l1 13.5h9l1-13.5M10 10.5v6M14 10.5v6" {...stroke} />;
      break;
    case 'camera':
      body = (
        <>
          <Path d="M4 8.5A1.5 1.5 0 015.5 7H8l1.5-2.5h5L16 7h2.5A1.5 1.5 0 0120 8.5v9a1.5 1.5 0 01-1.5 1.5h-13A1.5 1.5 0 014 17.5v-9z" {...stroke} />
          <Circle cx={12} cy={12.8} r={3.4} {...stroke} />
        </>
      );
      break;
    case 'speaker':
      body = <Path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4v-5zM15.5 9a4 4 0 010 6M18 6.5a7.5 7.5 0 010 11" {...stroke} />;
      break;
    case 'list':
      body = <Path d="M9 6.5h11M9 12h11M9 17.5h11M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01" {...stroke} strokeWidth={2.2} />;
      break;
  }
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {body}
    </Svg>
  );
}
