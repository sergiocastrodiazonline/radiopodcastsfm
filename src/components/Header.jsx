import TemplateRegion from './TemplateRegion.jsx';
import template from './templates/header.html?raw';

export default function Header() {
  return <TemplateRegion name="header" template={template} />;
}
