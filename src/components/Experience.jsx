import TemplateRegion from './TemplateRegion.jsx';
import template from './templates/experience.html?raw';

export default function Experience() {
  return <TemplateRegion name="experience" template={template} />;
}
