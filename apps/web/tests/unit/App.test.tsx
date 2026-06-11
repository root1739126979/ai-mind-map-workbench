import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { App } from '../../src/App';

describe('App shell smoke', () => {
  it('renders the Phase 0 product name without needing a browser DOM', () => {
    const html = renderToStaticMarkup(<App />);

    expect(html).toContain('AI Mind Map Workbench');
    expect(html).toContain('Phase 0 skeleton');
  });
});
