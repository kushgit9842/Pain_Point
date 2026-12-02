// Make text safe to put inside an HTML string (map pop-ups are built from HTML text).
// Place names and addresses come from Google and business owners can edit them,
// so they must never be inserted as raw HTML.
const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' };

export default function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"'`]/g, (ch) => ENTITIES[ch]);
}
