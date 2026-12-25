import TemplateRegion from './TemplateRegion.jsx';
import template from './templates/navigation.html?raw';

export default function Navigation() {
  return <TemplateRegion name="navigation" template={template} />;
}
