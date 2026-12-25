(() => {
  try {
    const saved = JSON.parse(localStorage.getItem('fontSize') || '"medium"');
    const scale = ['small', 'medium', 'large', 'xlarge'].includes(saved) ? saved : 'medium';
    document.documentElement.dataset.fontScale = scale;
    const savedTheme = JSON.parse(localStorage.getItem('theme') || '"dark"');
    const theme = ['dark', 'light'].includes(savedTheme) ? savedTheme : 'dark';
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = theme === 'light' ? '#F4F5F7' : '#070b14';
  } catch {
    document.documentElement.dataset.fontScale = 'medium';
    document.documentElement.dataset.theme = 'dark';
  }
})();
