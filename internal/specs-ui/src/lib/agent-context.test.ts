import { describe, expect, it } from 'vitest'
import { contextChoices, modelContext } from './agent-context'

const astra = {
  id: 'gpt-6.3-astra',
  label: 'GPT-6.3-Astra',
  context: '272K',
  contextTokens: 272_000,
  maxContextTokens: 872_000,
}

describe('contextChoices', () => {
  it('Codex oferece tamanhos menores e maiores que o padrão, até o máximo', () => {
    expect(contextChoices('codex', astra)).toEqual({
      defaultTokens: 272_000,
      options: [128_000, 200_000, 400_000, 500_000, 872_000],
    })
  })

  it('Claude Code alterna 1M e 200K, inclusive no Haiku atual', () => {
    for (const id of ['opus', 'sonnet', 'haiku', 'fable']) {
      expect(contextChoices('claude', { id, label: id })).toEqual({
        defaultTokens: 1_000_000,
        options: [200_000],
      })
    }
    expect(contextChoices('claude', { id: 'claude-haiku-4-5', label: 'x' })).toBeNull()
  })

  it('Cursor e modelo não escolhido não têm opção', () => {
    expect(contextChoices('cursor', { id: 'claude-opus-5-high', label: 'Opus 5 1M' })).toBeNull()
    expect(contextChoices('codex', undefined)).toBeNull()
  })
})

describe('modelContext', () => {
  it('no Cursor só mostra o que o nome declara', () => {
    expect(modelContext('cursor', { id: 'claude-opus-5-high', label: 'Opus 5 1M' })).toBe('1M')
    expect(
      modelContext('cursor', { id: 'claude-opus-5-6-high', label: 'Opus 5.6 High' }),
    ).toBeNull()
  })
})
