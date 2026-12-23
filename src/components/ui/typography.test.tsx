import { render } from '@testing-library/react-native';

import { Body, Caption } from './typography';

it('gives way to the weight and the colour the caller names', async () => {
  const screen = await render(
    <>
      <Body>regular</Body>
      <Body className="font-medium">medium</Body>
      <Caption className="shrink font-bold text-text">bold</Caption>
    </>,
  );

  expect(screen.getByText('regular').props.className.trim()).toBe('font-sans text-text');
  expect(screen.getByText('medium').props.className).toBe('text-text font-medium');
  expect(screen.getByText('bold').props.className).toBe('shrink font-bold text-text');
});
