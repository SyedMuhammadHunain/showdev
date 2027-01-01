import { pageNames } from '../../shared/pages.ts';
import { cameraTemplates } from '../../shared/templates/index.ts';
import { useShowcase } from '../store.ts';
import { PoseHint } from './PoseHint.tsx';

export function TemplatePicker() {
  const isLocked = useShowcase((state) => state.exportState.status === 'running');
  const pages = useShowcase((state) => state.pages);
  const shotPageId = useShowcase((state) => state.shotPageId);
  const { addShot, chooseShotPage } = useShowcase.getState();
  const names = pageNames(pages);

  return (
    <section aria-labelledby="templates-heading">
      <h2 id="templates-heading">Camera templates</h2>
      {pages.length > 1 && (
        <label className="shot-page">
          Page for new shots
          <select
            value={shotPageId ?? ''}
            onChange={(event) => chooseShotPage(event.target.value)}
            disabled={isLocked}
          >
            {pages.map((page, i) => (
              <option key={page.id} value={page.id}>
                {names[i]}
              </option>
            ))}
          </select>
        </label>
      )}
      <p className="muted">Click one to add a shot.</p>
      <ul className="templates">
        {cameraTemplates.map((template) => (
          <li key={template.id}>
            <button
              type="button"
              className="template"
              onClick={() => addShot(template.id)}
              disabled={isLocked}
            >
              <PoseHint pose={template.from} />
              <span className="template-text">
                <span className="template-name">{template.name}</span>
                <span className="muted">{template.description}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
