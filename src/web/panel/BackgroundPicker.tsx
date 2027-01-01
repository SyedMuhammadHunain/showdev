import { useMemo } from 'react';
import { standsOut, type Colour } from '../scene/background.ts';
import { useShowcase } from '../store.ts';
import { CustomColour } from './CustomColour.tsx';

export function BackgroundPicker() {
  const background = useShowcase((state) => state.background);
  const isCustom = useShowcase((state) => state.isCustom);
  const customColour = useShowcase((state) => state.customColour);
  const edge = useShowcase((state) => state.edge);
  const suggestions = useShowcase((state) => state.suggestions);
  // Until the page is shown, its background has not been picked yet.
  const isLocked = useShowcase(
    (state) => state.exportState.status === 'running' || state.handle === null,
  );
  const { setBackground, setCustomColour } = useShowcase.getState();
  const isHard = useMemo(
    () => isCustom && !standsOut(edge, background as Colour),
    [isCustom, edge, background],
  );

  const swatch = (name: string, colour: string, isChecked: boolean, choose: () => void) => (
    <label key={name} className="swatch">
      <input type="radio" name="background" checked={isChecked} onChange={choose} />
      <span className="swatch-colour" style={{ background: colour }} />
      {name}
    </label>
  );

  return (
    <fieldset className="background-picker" disabled={isLocked}>
      <legend>Background</legend>
      <div className="swatches">
        {suggestions.map(({ name, colour }) =>
          swatch(name, colour, !isCustom && background === colour, () => setBackground(colour)),
        )}
        {swatch('White', '#f6f7f8', !isCustom && background === 'white', () =>
          setBackground('white'),
        )}
        {swatch('Dark', '#1c2a33', !isCustom && background === 'dark', () => setBackground('dark'))}
        {swatch('Custom', customColour, isCustom, () => setCustomColour(customColour))}
      </div>
      {isCustom && <CustomColour colour={customColour} onChange={setCustomColour} />}
      {isHard && (
        <p className="warning" role="status">
          The page does not stand out from this colour. It is used anyway.
        </p>
      )}
    </fieldset>
  );
}
