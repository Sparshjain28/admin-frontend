// @vitest-environment jsdom
import { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { MultiSelect, Select } from './ui';

afterEach(cleanup);

function Sizes() {
  const [value, setValue] = useState<string[]>([]);
  const toggle = (v: string) => setValue(list => (list.includes(v) ? list.filter(x => x !== v) : [...list, v]));
  return <MultiSelect label="Which sizes?" value={value} onToggle={toggle} options={[{ value: 'SCV', label: 'SCV', hint: 'Smallest' }, { value: 'HCV', label: 'HCV', hint: 'Heavy' }]} />;
}

describe('CV form dropdowns', () => {
  it('a dropdown with ticks takes more than one answer and closes with Done', () => {
    render(<Sizes />);
    const box = screen.getByRole('button', { name: 'Which sizes?' });
    expect(box.textContent).toBe('Select');
    fireEvent.click(box);
    expect(screen.getByText('Heavy')).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox', { name: /SCV/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: /HCV/ }));
    expect(box.textContent).toBe('SCV, HCV');
    fireEvent.click(screen.getByRole('checkbox', { name: /SCV/ }));
    expect(box.textContent).toBe('HCV');
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('a dropdown shows the line for the chosen answer under it', () => {
    render(<Select label="Main work" value="DRIVER" onChange={() => {}} options={[{ value: 'DRIVER', label: 'Driver' }]} hint="Drives trucks for others" />);
    expect(screen.getByText('Drives trucks for others')).toBeTruthy();
  });
});
