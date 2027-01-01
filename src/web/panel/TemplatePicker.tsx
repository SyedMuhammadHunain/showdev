import { useState } from 'react';
import { pageNames } from '../../shared/pages.ts';
import { cameraTemplates } from '../../shared/templates/index.ts';
import { useShowcase } from '../store.ts';
import { TemplateIcon } from './TemplateIcon.tsx';

export function TemplatePicker() {
  const isLocked = useShowcase((state) => state.exportState.status === 'running');
  const pages = useShowcase((state) => state.pages);
  const shotPageId = useShowcase((state) => state.shotPageId);
  const { addShot, chooseShotPage } = useShowcase.getState();
  const names = pageNames(pages);
  /** The template last pointed at or focused, whose description is shown. */
  const [described, setDescribed] = useState<string | null>(null);
  const description = cameraTemplates.find(({ id }) => id === described)?.description;

  return (
    <section className="template-picker" aria-labelledby="templates-heading">
      <h3 id="templates-heading">Camera templates</h3>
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
      {/* A copy of what screen readers get from each button, so hidden from them. */}
      <p className="muted template-hint" aria-hidden={description ? true : undefined}>
        {description ?? 'Click one to add a shot.'}
      </p>
      <ul className="templates">
        {cameraTemplates.map((template) => (
          <li key={template.id}>
            <button
              type="button"
              className="template"
              onClick={() => addShot(template.id)}
              onFocus={() => setDescribed(template.id)}
              onPointerEnter={() => setDescribed(template.id)}
              disabled={isLocked}
              aria-describedby={`template-${template.id}`}
            >
              <TemplateIcon templateId={template.id} />
              <span>{template.name}</span>
            </button>
            <span id={`template-${template.id}`} hidden>
              {template.description}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
