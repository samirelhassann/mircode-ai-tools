import { Select, type SelectOption } from '@/components/ui/select'
import { useAgentModels } from '@/hooks/use-agent-model'
import { type ContextChoices, formatTokens, modelContext } from '@/lib/agent-context'

type Props = {
  cli: string
  model: string | undefined
  value: number | undefined
  onChange: (context: number | undefined) => void
  /** `null` quando a ferramenta ou o modelo não deixa mudar a janela. */
  choices: ContextChoices | null
  className?: string
}

const DEFAULT_VALUE = '__default__'

function hintFor(cli: string, model: string | undefined, choices: ContextChoices | null): string {
  if (!model) return 'Escolha um modelo para ver e ajustar o contexto.'
  if (cli === 'cursor') return 'No Cursor o contexto é fixo em cada modelo.'
  if (!choices) return 'Este modelo não permite mudar o contexto.'
  if (cli === 'codex') return 'O Codex reserva cerca de 5% da janela; o terminal mostra o restante.'
  return 'O Claude Code só alterna entre 1M e 200K.'
}

/** Seletor da janela de contexto, com o padrão do modelo e os tamanhos aceitos. */
export function AgentContextSelect({ cli, model, value, onChange, choices, className }: Props) {
  const { data } = useAgentModels(cli)
  const current = data?.models.find((m) => m.id === model)
  const fixed = current ? modelContext(cli, current) : null
  const defaultLabel = choices ? formatTokens(choices.defaultTokens) : fixed

  const options: SelectOption[] = [
    {
      value: DEFAULT_VALUE,
      label: defaultLabel ? `Padrão do modelo (${defaultLabel})` : 'Padrão do modelo',
    },
    ...(choices?.options ?? []).map((tokens) => ({
      value: String(tokens),
      label: formatTokens(tokens),
      description:
        tokens > (choices?.defaultTokens ?? 0)
          ? 'Aumenta: cabe mais conversa, com maior consumo.'
          : 'Diminui: compacta a conversa mais cedo e consome menos.',
    })),
  ]

  return (
    <Select
      className={className}
      label="Contexto"
      aria-label="Janela de contexto"
      value={value ? String(value) : DEFAULT_VALUE}
      onChange={(next) => onChange(next === DEFAULT_VALUE ? undefined : Number(next))}
      options={options}
      disabled={!choices}
      hint={hintFor(cli, model, choices)}
    />
  )
}
