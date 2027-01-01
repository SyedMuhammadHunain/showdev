import { cardText, LINE_MAX_LENGTH, TITLE_MAX_LENGTH } from '../../shared/cards.ts';
import type { CardKind } from '../../shared/timeline/cards.ts';
import { useShowcase } from '../store.ts';

const cards: { kind: CardKind; name: string; lineLabel: string }[] = [
  { kind: 'opening', name: 'Opening card', lineLabel: 'Second line (optional)' },
  { kind: 'closing', name: 'Closing card', lineLabel: 'Link (optional)' },
];

export function CardEditor() {
  const drafts = useShowcase((state) => state.cards);
  const page = useShowcase((state) => state.pages[0]);
  const isLocked = useShowcase((state) => state.exportState.status === 'running');
  const { setCard } = useShowcase.getState();

  return (
    <fieldset className="cards" disabled={isLocked}>
      <legend>Cards</legend>
      {cards.map(({ kind, name, lineLabel }) => {
        const draft = drafts[kind];
        const { title, line } = cardText(kind, draft, page);
        return (
          <div key={kind} className="card-fields" role="group" aria-label={name}>
            <label className="card-switch">
              <input
                type="checkbox"
                checked={draft.isOn}
                onChange={(event) => setCard(kind, { isOn: event.target.checked })}
              />
              {name}
            </label>
            {draft.isOn && (
              <>
                <label className="card-field">
                  Title
                  <input
                    type="text"
                    dir="auto"
                    maxLength={TITLE_MAX_LENGTH}
                    value={title}
                    onChange={(event) => setCard(kind, { title: event.target.value })}
                  />
                </label>
                <label className="card-field">
                  {lineLabel}
                  <input
                    type="text"
                    dir="auto"
                    maxLength={LINE_MAX_LENGTH}
                    value={line}
                    onChange={(event) => setCard(kind, { line: event.target.value })}
                  />
                </label>
                {title.trim() === '' && (
                  <p className="muted">Without a title this card is left out of the video.</p>
                )}
              </>
            )}
          </div>
        );
      })}
    </fieldset>
  );
}
