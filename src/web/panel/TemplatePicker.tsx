import { cameraTemplates } from '../../shared/templates/index.ts';
import { useShowcase } from '../store.ts';
import { PoseHint } from './PoseHint.tsx';

export function TemplatePicker() {
  const isLocked = useShowcase((state) => state.exportState.status === 'running');
  const { addShot } = useShowcase.getState();

  return (
    <section aria-labelledby="templates-heading">
      <h2 id="templates-heading">Camera templates</h2>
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
