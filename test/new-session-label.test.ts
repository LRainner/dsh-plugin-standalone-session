import { createElement, type ReactElement } from 'react'
import { describe, expect, it } from 'vitest'
import { replaceLabels } from '../src/client/new-session-label.js'

describe('official New Session label replacement', () => {
  it('replaces visible text and label props without changing other props', () => {
    const tree = createElement(
      'button',
      { 'aria-label': '新建会话', type: 'button' },
      createElement('span', { className: 'label' }, '新会话'),
      createElement('kbd', null, '⌘N'),
    )
    const replaced = replaceLabels(
      tree,
      new Map([
        ['新会话', '新独立会话'],
        ['新建会话', '新独立会话'],
      ]),
    ) as ReactElement<{
      'aria-label'?: string
      type?: string
      children?: ReactElement[]
    }>

    expect(replaced.props['aria-label']).toBe('新独立会话')
    expect(replaced.props.type).toBe('button')
    const [label, shortcut] = replaced.props.children ?? []
    expect(label?.props).toBeDefined()
    expect(label.props.children).toBe('新独立会话')
    expect(label.props.className).toBe('label')
    expect(shortcut.props.children).toBe('⌘N')
  })

  it('keeps the original tree when nothing matches', () => {
    const tree = createElement('span', null, '其他文字')
    expect(replaceLabels(tree, new Map([['新会话', '新独立会话']]))).toBe(tree)
  })
})
