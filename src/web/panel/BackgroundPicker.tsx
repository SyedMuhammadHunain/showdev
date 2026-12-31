import type { Background } from '../scene/background.ts';
import { useShowcase } from '../store.ts';

const options: { value: Background; label: string }[] = [
  { value: 'white', label: 'White' },
  { value: 'dark', label: 'Dark' },
];

export function BackgroundPicker() {
  const background = useShowcase((state) => state.background);
  // Until the page is shown, its background has not been picked yet.
  const isLocked = useShowcase(
    (state) => state.exportState.status === 'running' || state.handle === null,
  );
  const { setBackground } = useShowcase.getState();

  return (
    <fieldset className="background-picker" disabled={isLocked}>
      <legend>Background</legend>
      {options.map(({ value, label }) => (
        <label key={value}>
          <input
            type="radio"
            name="background"
            checked={background === value}
            onChange={() => setBackground(value)}
          />
          {label}
        </label>
      ))}
    </fieldset>
  );
}
