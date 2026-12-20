import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';

import RegisterClientModal from './RegisterClientModal.jsx';

it('pide el CI al registrar un cliente y omite el lote', () => {
  const html = renderToStaticMarkup(createElement(RegisterClientModal, { open: true }));

  expect(html).toContain('CI (Carnet de identidad)');
  expect(html).toMatch(/<input\b[^>]*\bid="ci"[^>]*\brequired=""/);
  expect(html).not.toContain('name="lote"');
});
