import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { isTextEditableElement } from '../src/utils/clipboard.ts';

function mockElement({ tagName = 'DIV', type, isContentEditable = false, ancestor = null } = {}) {
  const el = {
    tagName,
    type,
    isContentEditable,
    getAttribute(name) {
      return name === 'type' ? (type ?? null) : null;
    },
    closest(selector) {
      const tags = selector.split(',').map((s) => s.trim().toUpperCase());
      if (tags.includes(tagName.toUpperCase())) return el;
      return ancestor;
    },
  };
  return el;
}

describe('isTextEditableElement', () => {
  it('allows pasting when focus is on range or file inputs', () => {
    assert.equal(isTextEditableElement(mockElement({ tagName: 'INPUT', type: 'range' })), false);
    assert.equal(isTextEditableElement(mockElement({ tagName: 'INPUT', type: 'file' })), false);
    assert.equal(isTextEditableElement(mockElement({ tagName: 'INPUT', type: 'checkbox' })), false);
    assert.equal(isTextEditableElement(mockElement({ tagName: 'INPUT', type: 'button' })), false);
  });

  it('ignores pasting inside text inputs, textareas, selects, and contentEditable elements', () => {
    assert.equal(isTextEditableElement(mockElement({ tagName: 'INPUT', type: 'text' })), true);
    assert.equal(isTextEditableElement(mockElement({ tagName: 'INPUT' })), true);
    assert.equal(isTextEditableElement(mockElement({ tagName: 'INPUT', type: 'search' })), true);
    assert.equal(isTextEditableElement(mockElement({ tagName: 'INPUT', type: 'number' })), true);
    assert.equal(isTextEditableElement(mockElement({ tagName: 'TEXTAREA' })), true);
    assert.equal(isTextEditableElement(mockElement({ tagName: 'SELECT' })), true);
    assert.equal(isTextEditableElement(mockElement({ tagName: 'DIV', isContentEditable: true })), true);
  });

  it('handles nested elements, text-like nodes, and non-editable targets', () => {
    const textarea = mockElement({ tagName: 'TEXTAREA' });
    assert.equal(isTextEditableElement(mockElement({ tagName: 'SPAN', ancestor: textarea })), true);
    assert.equal(isTextEditableElement({ parentElement: mockElement({ tagName: 'DIV', isContentEditable: true }) }), true);
    assert.equal(isTextEditableElement(mockElement({ tagName: 'BUTTON' })), false);
    assert.equal(isTextEditableElement(null), false);
  });
});
