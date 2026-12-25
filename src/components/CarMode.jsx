import TemplateRegion from './TemplateRegion.jsx';
import template from './templates/car-mode.html?raw';

export default function CarMode() {
  return <TemplateRegion name="car-mode" template={template} />;
}
