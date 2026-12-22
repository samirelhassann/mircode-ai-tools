import { execFileSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'
import { applyDefaults } from './config-defaults.js'
import {
  buildCommand,
  buildDesignInlineCommand,
  buildNamedAgentInlineCommand,
  fillShellPrompt,
  injectEffort,
  parseModelsOutput,
  stripAgentFlag,
  supportsContext,
  withEffortParam,
} from './run-agent.js'
import type { SpecsConfig } from './types.js'

const identity = (s: string) => s

const config = {
  agent: {
    cli: 'claude',
    commands: {
      claude: 'claude {model} --agent feature-runner "{prompt}"',
      cursor: 'cursor-agent {model} "Use the feature-runner subagent. {prompt}"',
    },
    command: 'claude {model} --agent feature-runner "{prompt}"',
  },
} as unknown as SpecsConfig

describe('injectEffort', () => {
  it('substitui o placeholder {effort} quando existe', () => {
    expect(injectEffort('claude {effort} --agent x', 'high', identity)).toBe(
      'claude --effort high --agent x',
    )
  })

  it('limpa o placeholder e o espaço sobrando quando não há esforço', () => {
    expect(injectEffort('claude {effort} --agent x', undefined, identity)).toBe('claude --agent x')
  })

  it('insere a flag após o binário em templates antigos, sem placeholder', () => {
    expect(injectEffort('claude --agent x', 'max', identity)).toBe('claude --effort max --agent x')
  })

  it('não mexe no template quando não há esforço nem placeholder', () => {
    expect(injectEffort('claude --agent x', undefined, identity)).toBe('claude --agent x')
  })
})

describe('withEffortParam', () => {
  it('acrescenta o parâmetro ao modelo simples', () => {
    expect(withEffortParam('claude-opus-4-8', 'high')).toBe('claude-opus-4-8[effort=high]')
  })

  it('preserva parâmetros já existentes', () => {
    expect(withEffortParam('claude-opus-4-8[context=1m]', 'low')).toBe(
      'claude-opus-4-8[context=1m,effort=low]',
    )
  })

  it('não duplica quando o esforço já está no modelo', () => {
    expect(withEffortParam('claude-opus-4-8[effort=max]', 'low')).toBe(
      'claude-opus-4-8[effort=max]',
    )
  })
})

describe('buildCommand', () => {
  it('Claude Code recebe --model e --effort como flags', () => {
    expect(buildCommand(config, 'claude', 'opus', 'xhigh', identity)).toBe(
      'claude --effort xhigh --model opus --agent feature-runner "{prompt}"',
    )
  })

  it('sem esforço escolhido, só o modelo entra', () => {
    expect(buildCommand(config, 'claude', 'opus', undefined, identity)).toBe(
      'claude --model opus --agent feature-runner "{prompt}"',
    )
  })

  // O espaço duplo vem do `injectModel` (comportamento preexistente): sem modelo,
  // o `{model}` some e deixa o espaço. Inofensivo para o shell e para o parser inline.
  it('sem modelo, o esforço ainda é aplicado no Claude Code', () => {
    expect(buildCommand(config, 'claude', undefined, 'max', identity)).toBe(
      'claude --effort max  --agent feature-runner "{prompt}"',
    )
  })

  it('cursor-agent recebe o esforço como parâmetro do modelo', () => {
    expect(buildCommand(config, 'cursor', 'claude-opus-4-8', 'high', identity)).toBe(
      'cursor-agent --model claude-opus-4-8[effort=high] "Use the feature-runner subagent. {prompt}"',
    )
  })

  it('cursor-agent sem modelo ignora o esforço (não existe flag equivalente)', () => {
    expect(buildCommand(config, 'cursor', undefined, 'high', identity)).toBe(
      'cursor-agent  "Use the feature-runner subagent. {prompt}"',
    )
  })
})

describe('stripAgentFlag', () => {
  it('remove a flag --agent do template do Claude Code', () => {
    expect(stripAgentFlag('claude --agent feature-runner "{prompt}"')).toBe('claude "{prompt}"')
    expect(stripAgentFlag('claude --agent=feature-runner "{prompt}"')).toBe('claude "{prompt}"')
  })

  it('remove a menção ao subagent no template do cursor-agent', () => {
    expect(stripAgentFlag('cursor-agent "Use the feature-runner subagent. {prompt}"')).toBe(
      'cursor-agent "{prompt}"',
    )
  })

  it('colapsa os espaços deixados por {model}/{effort} vazios', () => {
    expect(stripAgentFlag('claude   --agent feature-runner  "{prompt}"')).toBe('claude "{prompt}"')
  })
})

describe('buildDesignInlineCommand', () => {
  it('dispara a CLI sem subagent, com o prompt de design como último argumento', () => {
    const inline = buildDesignInlineCommand(
      '/design trocar os KPIs',
      config,
      '/tmp/proj',
      'Design: trocar os KPIs',
      'claude',
      'opus',
    )
    expect(inline?.file).toBe('claude')
    expect(inline?.args).toEqual(['--model', 'opus', '/design trocar os KPIs'])
  })
})

describe('Codex', () => {
  const defaults = applyDefaults({})

  it('entra nos defaults mesmo em configs antigas, só com claude/cursor', () => {
    const old = applyDefaults({
      agent: { commands: { claude: 'claude "{prompt}"', cursor: 'cursor-agent "{prompt}"' } },
    } as unknown as Partial<SpecsConfig>)
    expect(old.agent.commands.codex).toContain('$feature-runner {prompt}')
    expect(old.agent.modelsCommand.codex).toBe('codex debug models')
  })

  it('monta argv com modelo, esforço via config e a skill do agent pedido', () => {
    const inline = buildNamedAgentInlineCommand(
      'refinement',
      'detalhar o login',
      defaults,
      '/tmp/proj',
      'x',
      'codex',
      'gpt-6.2-sol',
      'high',
    )
    expect(inline?.file).toBe('codex')
    expect(inline?.args).toEqual([
      '--no-alt-screen',
      '--model',
      'gpt-6.2-sol',
      '-c',
      'model_reasoning_effort=high',
      '$refinement detalhar o login',
    ])
  })

  it('usa a sintaxe do Codex quando ele é a CLI padrão e o job não informa outra', () => {
    const codexDefault = applyDefaults({ agent: { cli: 'codex' } } as Partial<SpecsConfig>)
    const command = buildCommand(codexDefault, undefined, undefined, 'low', identity)
    expect(command).toContain('-c model_reasoning_effort=low')
    expect(command).not.toContain('--effort')
  })

  it('jobs de design rodam sem citar a skill do feature-runner', () => {
    const inline = buildDesignInlineCommand('Altere o .pen', defaults, '/tmp', 'x', 'codex')
    expect(inline?.args).toEqual(['--no-alt-screen', 'Altere o .pen'])
  })

  it('lê o catálogo JSON e esconde o que o Codex não lista', () => {
    const output = JSON.stringify({
      models: [
        {
          slug: 'gpt-6.2-sol',
          display_name: 'GPT-6.2-Sol',
          visibility: 'list',
          context_window: 500000,
          max_context_window: 872000,
        },
        { slug: 'codex-auto-review', display_name: 'Auto Review', visibility: 'hide' },
      ],
    })
    expect(parseModelsOutput(output)).toEqual([
      {
        id: 'gpt-6.2-sol',
        label: 'GPT-6.2-Sol',
        context: '500K',
        contextTokens: 500_000,
        maxContextTokens: 872_000,
      },
    ])
  })
})

describe('prompt com caracteres especiais', () => {
  const prompt = `R$ 10, $(echo invadido) \`id\` "aspas" 'simples' $& $HOME`

  it.each(['claude', 'cursor', 'codex'])('chega intacto pelo shell no %s', (cli) => {
    const template = applyDefaults({}).agent.commands[cli] ?? ''
    const command = fillShellPrompt(
      buildCommand(applyDefaults({}), cli, undefined, undefined, identity),
      prompt,
    )
    const args = execFileSync('sh', ['-c', `printf '%s\\n' ${command}`], { encoding: 'utf8' })
    const prefix = template.match(/"([^"]*)\{prompt\}"/)?.[1] ?? ''
    expect(args.trimEnd().split('\n').at(-1)).toBe(`${prefix}${prompt}`)
  })

  it('chega intacto no modo inline', () => {
    const inline = buildNamedAgentInlineCommand(
      'refinement',
      prompt,
      applyDefaults({}),
      '/tmp',
      'x',
      'codex',
    )
    expect(inline?.args.at(-1)).toBe(`$refinement ${prompt}`)
  })
})

describe('janela de contexto', () => {
  const defaults = applyDefaults({})
  const args = (cli: string, model: string, context?: number) =>
    buildNamedAgentInlineCommand(
      'refinement',
      'oi',
      defaults,
      '/tmp',
      'x',
      cli,
      model,
      'low',
      context,
    )

  it('Codex recebe model_context_window', () => {
    expect(args('codex', 'gpt-6.3-astra', 872_000)?.args.slice(0, 2)).toEqual([
      '-c',
      'model_context_window=872000',
    ])
  })

  it('Claude Code reduz para 200K por variável de ambiente', () => {
    const inline = args('claude', 'opus', 200_000)
    expect(inline?.file).toBe('env')
    expect(inline?.args.slice(0, 2)).toEqual(['CLAUDE_CODE_DISABLE_1M_CONTEXT=1', 'claude'])
  })

  it('sem escolha, o comando não muda', () => {
    expect(args('claude', 'opus')?.file).toBe('claude')
    expect(args('codex', 'gpt-6.3-astra')?.args.join(' ')).not.toContain('context')
  })

  it('só aceita o que cada CLI consegue aplicar', () => {
    expect(supportsContext(defaults, 'codex', 872_000)).toBe(true)
    expect(supportsContext(defaults, 'claude', 200_000)).toBe(true)
    expect(supportsContext(defaults, 'claude', 500_000)).toBe(false)
    expect(supportsContext(defaults, 'cursor', 200_000)).toBe(false)
  })

  it('não corta a lista de modelos do Cursor em 200', () => {
    const output = Array.from({ length: 402 }, (_, i) => `modelo-${i} - Modelo ${i}`).join('\n')
    expect(parseModelsOutput(output)).toHaveLength(402)
  })
})
