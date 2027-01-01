import type { ReactNode } from 'react';
import { useShowcase, type GroupId } from '../store.ts';

interface GroupProps {
  id: GroupId;
  title: string;
  /** The group's state in a few words, read while it is closed. */
  summary: string;
  /** This group holds the next step, so its header leads while it is closed. */
  isNext?: boolean;
  /** Shown whether the group is open or not, for what must not go unseen. */
  status?: ReactNode;
  children: ReactNode;
}

export function Group({ id, title, summary, isNext = false, status, children }: GroupProps) {
  const isOpen = useShowcase((state) => state.openGroup === id);
  const { toggleGroup } = useShowcase.getState();
  const classes = ['group', isOpen && 'is-open', isNext && !isOpen && 'is-next'];

  return (
    <section className={classes.filter(Boolean).join(' ')}>
      <h2>
        <button
          type="button"
          id={`group-${id}-button`}
          className="group-header"
          aria-expanded={isOpen}
          aria-controls={`group-${id}`}
          onClick={() => toggleGroup(id)}
        >
          <span className="group-title">{title}</span>{' '}
          <span className="group-summary">{summary}</span>
        </button>
      </h2>
      {/* Hidden rather than removed, so that what was typed in it stays. */}
      <div
        id={`group-${id}`}
        className="group-body"
        role="region"
        aria-labelledby={`group-${id}-button`}
        hidden={!isOpen}
      >
        {children}
      </div>
      {status}
    </section>
  );
}

export function focusGroup(id: GroupId): void {
  document.getElementById(`group-${id}-button`)?.focus();
}
