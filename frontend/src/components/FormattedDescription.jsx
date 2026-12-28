import { Fragment } from 'react';
import { parseProductDescription } from '../utils/descriptionParser';

function renderSegments(segments = [], keyPrefix = 'seg') {
  return segments.map((segment, index) => {
    if (segment.type === 'bold') {
      return (
        <strong key={`${keyPrefix}-${index}`} className="font-semibold text-charcoal">
          {segment.value}
        </strong>
      );
    }
    return <Fragment key={`${keyPrefix}-${index}`}>{segment.value}</Fragment>;
  });
}

export function FormattedDescription({ text = '' }) {
  const blocks = parseProductDescription(text);
  if (blocks.length === 0) return null;

  return (
    <div className="space-y-3 min-w-0 break-words">
      {blocks.map((block, blockIndex) => {
        if (block.type === 'heading') {
          if (block.level === 2) {
            return (
              <h2
                key={`block-${blockIndex}`}
                className="font-serif text-xl sm:text-2xl font-medium text-charcoal pt-2 leading-snug"
              >
                {renderSegments(block.segments, `h2-${blockIndex}`)}
              </h2>
            );
          }
          return (
            <h3
              key={`block-${blockIndex}`}
              className="font-serif text-lg sm:text-xl font-medium text-charcoal pt-1.5 leading-snug"
            >
              {renderSegments(block.segments, `h3-${blockIndex}`)}
            </h3>
          );
        }

        if (block.type === 'list') {
          return (
            <ul
              key={`block-${blockIndex}`}
              className="list-disc pl-5 space-y-1.5 text-sm text-muted leading-relaxed marker:text-gold-dark"
            >
              {block.items.map((itemSegments, itemIndex) => (
                <li key={`li-${blockIndex}-${itemIndex}`}>
                  {renderSegments(itemSegments, `li-${blockIndex}-${itemIndex}`)}
                </li>
              ))}
            </ul>
          );
        }

        return (
          <p key={`block-${blockIndex}`} className="text-sm text-muted leading-relaxed">
            {block.lines.map((lineSegments, lineIndex) => (
              <Fragment key={`line-${blockIndex}-${lineIndex}`}>
                {lineIndex > 0 && <br />}
                {renderSegments(lineSegments, `p-${blockIndex}-${lineIndex}`)}
              </Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}
