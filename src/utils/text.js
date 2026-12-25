export const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[char]));

export const norm = (value) => String(value ?? '')
  .normalize('NFD')
  .replace(/[̀-ͯ]/g, '')
  .toLowerCase()
  .replace(/\s+/g, ' ')
  .trim();

export const hash = (value) => {
  let result = 5381;
  const text = String(value);
  for (let index = 0; index < text.length; index += 1) {
    result = ((result << 5) + result + text.charCodeAt(index)) | 0;
  }
  return Math.abs(result);
};

export const cleanUrl = (value) => {
  let url = String(value ?? '').trim();
  if (url.startsWith('//')) url = `https:${url}`;
  return /^https?:\/\/\S+$/i.test(url) ? url : '';
};

export const host = (value) => {
  try {
    return new URL(value).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
};
