import TemplateRegion from './TemplateRegion.jsx';
import template from './templates/dataset-menu.html?raw';

export default function DatasetMenu() {
  return <TemplateRegion name="dataset-menu" template={template} />;
}
