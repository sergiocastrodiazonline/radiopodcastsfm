import TemplateRegion from './TemplateRegion.jsx';
import template from './templates/workspace.html?raw';

export default function Workspace() {
  return <TemplateRegion name="workspace" template={template} />;
}
