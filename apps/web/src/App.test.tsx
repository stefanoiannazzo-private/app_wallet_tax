import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from './App';

describe('App', () => {
  it('mostra il disclaimer sulle stime', () => {
    render(<App />);
    expect(screen.getByText(/non sostituiscono il commercialista/)).toBeTruthy();
  });
});
