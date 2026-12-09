const NON_TEXT_INPUT_TYPES = new Set([
  'button',
  'checkbox',
  'color',
  'file',
  'hidden',
  'image',
  'radio',
  'range',
  'reset',
  'submit',
]);

export interface EditableTargetLike {
  isContentEditable?: boolean;
  tagName?: string;
  type?: string;
  getAttribute?: (name: string) => string | null;
  closest?: (selector: string) => EditableTargetLike | null;
  parentElement?: EditableTargetLike | null;
}

export function isTextEditableElement(target: EventTarget | EditableTargetLike | null): boolean {
  if (!target || typeof target !== 'object') return false;
  const candidate = target as EditableTargetLike;
  const element =
    'isContentEditable' in candidate || 'closest' in candidate || 'tagName' in candidate
      ? candidate
      : candidate.parentElement;
  if (!element) return false;
  if (element.isContentEditable) return true;

  const field = typeof element.closest === 'function'
    ? element.closest('input, textarea, select')
    : element;
  if (!field) return false;

  const tag = field.tagName?.toUpperCase();
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag === 'INPUT') {
    const inputType = (field.type || field.getAttribute?.('type') || 'text').toLowerCase();
    return !NON_TEXT_INPUT_TYPES.has(inputType);
  }
  return false;
}
