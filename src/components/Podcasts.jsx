import TemplateRegion from './TemplateRegion.jsx';
import template from './templates/podcasts.html?raw';

export default function Podcasts() {
  return <TemplateRegion name="podcasts" template={template} />;
}
