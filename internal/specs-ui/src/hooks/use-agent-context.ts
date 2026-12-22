import { useCallback, useEffect, useState } from 'react'
import { useAgentModels } from '@/hooks/use-agent-model'
import { contextChoices } from '@/lib/agent-context'

const STORAGE_PREFIX = 'specs-last-agent-context:'

/** Por modelo, não só por CLI: o tamanho válido em um pode não existir no outro. */
function storageKey(cli: string, model: string): string {
  return `${STORAGE_PREFIX}${cli}:${model}`
}

/** `undefined` = usar a janela padrão do modelo. */
export function readStoredContext(cli: string, model: string | undefined): number | undefined {
  if (typeof window === 'undefined' || !model) return undefined
  const stored = Number(window.localStorage.getItem(storageKey(cli, model)))
  return Number.isInteger(stored) && stored > 0 ? stored : undefined
}

function writeStoredContext(cli: string, model: string, context: number | undefined) {
  if (typeof window === 'undefined') return
  const key = storageKey(cli, model)
  if (context) window.localStorage.setItem(key, String(context))
  else window.localStorage.removeItem(key)
}

/**
 * Janela de contexto escolhida para o modelo atual. Um valor guardado que o
 * modelo não oferece mais é ignorado, para o que vai no job ser o que está na tela.
 */
export function useAgentContext(cli: string, model: string | undefined) {
  const { data } = useAgentModels(cli)
  const choices = contextChoices(
    cli,
    data?.models.find((m) => m.id === model),
  )
  const [stored, setStored] = useState<number | undefined>(() => readStoredContext(cli, model))

  useEffect(() => {
    setStored(readStoredContext(cli, model))
  }, [cli, model])

  const setContext = useCallback(
    (value: number | undefined) => {
      if (!model) return
      setStored(value)
      writeStoredContext(cli, model, value)
    },
    [cli, model],
  )

  const context = stored && choices?.options.includes(stored) ? stored : undefined
  return { context, setContext, choices }
}
