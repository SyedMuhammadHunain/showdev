import bottomLeft from '../icons/bottom-left.svg';
import bottomRight from '../icons/bottom-right.svg';
import orbit from '../icons/orbit.svg';
import straightOn from '../icons/straight-on.svg';
import topLeft from '../icons/top-left.svg';
import topRight from '../icons/top-right.svg';

/** By template id. From Tabler Icons, see the licence beside them. */
const icons: Record<string, string> = {
  'top-left': topLeft,
  'top-right': topRight,
  'bottom-left': bottomLeft,
  'bottom-right': bottomRight,
  orbit,
  'straight-on': straightOn,
};

export function TemplateIcon({ templateId }: { templateId: string }) {
  const icon = icons[templateId] ?? straightOn;
  return <span className="template-icon" style={{ maskImage: `url("${icon}")` }} />;
}
