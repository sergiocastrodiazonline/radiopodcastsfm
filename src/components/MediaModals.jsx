import TemplateRegion from './TemplateRegion.jsx';
import template from './templates/media-modals.html?raw';

export default function MediaModals() {
  return <TemplateRegion name="media-modals" template={template} />;
}
