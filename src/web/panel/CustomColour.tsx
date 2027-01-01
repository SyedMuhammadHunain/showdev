import { useState } from 'react';
import { parseColour, type Colour } from '../scene/background.ts';

interface CustomColourProps {
  colour: Colour;
  onChange: (colour: Colour) => void;
}

/** The browser's own picker, and a field for a code. */
export function CustomColour({ colour, onChange }: CustomColourProps) {
  /** What is being typed; null shows the colour in use. */
  const [draft, setDraft] = useState<string | null>(null);

  function type(text: string): void {
    setDraft(text);
    // A short code is only taken once typing ends, as it is also the start of a long one.
    const typed = text.trim().replace('#', '').length === 6 ? parseColour(text) : null;
    if (typed) onChange(typed);
  }

  function finish(): void {
    const typed = draft === null ? null : parseColour(draft);
    if (typed) onChange(typed);
    setDraft(null);
  }

  return (
    <div className="custom-colour">
      <input
        type="color"
        aria-label="Pick a colour"
        value={colour}
        onChange={(event) => {
          setDraft(null);
          onChange(event.target.value as Colour);
        }}
      />
      <label>
        Colour code
        <input
          type="text"
          spellCheck={false}
          maxLength={9}
          value={draft ?? colour}
          onChange={(event) => type(event.target.value)}
          onBlur={finish}
          onKeyDown={(event) => event.key === 'Enter' && finish()}
        />
      </label>
    </div>
  );
}
