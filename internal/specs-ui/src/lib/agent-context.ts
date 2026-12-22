import { contextFromLabel, resolveModelInfo } from './model-catalog'
import type { AgentModel } from './types'

/** O Claude Code só sabe desligar o 1M: não existe tamanho intermediário. */
const CLAUDE_FULL = 1_000_000
const CLAUDE_REDUCED = 200_000

const CODEX_PRESETS = [128_000, 200_000, 272_000, 400_000, 500_000]

export type ContextChoices = {
  /** Janela usada quando nada é escolhido, em tokens. */
  defaultTokens: number
  /** Alternativas ao padrão, da menor para a maior. */
  options: number[]
}

/** `272000` → `272K`, `1000000` → `1M`. */
export function formatTokens(tokens: number): string {
  return tokens >= 1_000_000
    ? `${Number((tokens / 1_000_000).toFixed(1))}M`
    : `${Math.round(tokens / 1000)}K`
}

/**
 * Janela padrão exibida para o modelo. O catálogo local só vale para o Claude
 * Code: no Cursor o mesmo modelo pode rodar com outra janela, então ali só conta
 * o que a própria CLI declara no nome.
 */
export function modelContext(cli: string, model: AgentModel): string | null {
  return (
    model.context ??
    contextFromLabel(model.label) ??
    (cli === 'claude' ? resolveModelInfo(model.id)?.context : null) ??
    null
  )
}

/** Tamanhos que dá para escolher, ou `null` quando a janela é fixa. */
export function contextChoices(cli: string, model: AgentModel | undefined): ContextChoices | null {
  if (!model) return null
  if (cli === 'claude') {
    return modelContext(cli, model) === '1M'
      ? { defaultTokens: CLAUDE_FULL, options: [CLAUDE_REDUCED] }
      : null
  }
  const { contextTokens, maxContextTokens } = model
  if (cli !== 'codex' || !contextTokens) return null
  const max = Math.max(maxContextTokens ?? contextTokens, contextTokens)
  const options = [...new Set([...CODEX_PRESETS, max])]
    .filter((tokens) => tokens <= max && tokens !== contextTokens)
    .sort((a, b) => a - b)
  return options.length ? { defaultTokens: contextTokens, options } : null
}
