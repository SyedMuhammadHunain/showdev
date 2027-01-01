import { useShowcase } from '../store.ts';
import { captureText } from './capture-text.ts';
import { Progress } from './Progress.tsx';

/** What the Pages group would say if it were open: progress and failures. */
export function PagesStatus() {
  const isOpen = useShowcase((state) => state.openGroup === 'pages');
  const isCapturing = useShowcase((state) => state.isCapturing);
  const isAdding = useShowcase((state) => state.isAddingPage);
  const position = useShowcase((state) => state.capturePosition);
  const step = useShowcase((state) => state.captureStep);
  const error = useShowcase((state) => state.captureError ?? state.addError);
  const text = isCapturing ? captureText(isAdding, position) : error;

  return (
    <div className="group-status">
      <p className={error && !isCapturing ? 'error' : 'muted'} role="status">
        {!isOpen && text}
      </p>
      {!isOpen && isCapturing && (
        <>
          {step && <p className="muted">{step}</p>}
          <Progress />
        </>
      )}
    </div>
  );
}
