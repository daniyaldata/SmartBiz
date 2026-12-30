import React from 'react';
import { Row, Section, formatExact } from './ScreenParts';
import { PricingSummary, getLineNote } from './PricingFields';

// The items and total of an invoice, bill or quote
export default function DocumentItems({ biz, doc }) {
  return (
    <Section title="Items">
      {(doc.lines || []).map((line, i) => {
        const qty  = parseFloat(line.qty) || 0;
        const rate = parseFloat(line.rate) || 0;
        const note = getLineNote(biz, line);
        return (
          <Row
            key={i}
            label={line.description}
            sub={`${qty} × ${formatExact(rate)}${note ? ` · ${note}` : ''}`}
            value={formatExact(qty * rate)}
          />
        );
      })}
      <PricingSummary biz={biz} doc={doc} />
    </Section>
  );
}
