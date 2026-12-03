import { Check, Code2, Copy, Download, Eye, GitBranch } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ContactHubEntry, PersonaConfig } from '../types';
import {
  generateGitHubWorkflowYaml,
  generateStandaloneHtmlHost,
} from '../utils/hostTemplateGenerator';
import { generatePythonSnippet, generateTypeScriptSnippet } from '../utils/promptBuilder';

interface HostGitHubViewProps {
  persona: PersonaConfig;
  contacts: ContactHubEntry[];
}

type ExportSection = 'html-ide' | 'github' | 'python' | 'typescript';

export function HostGitHubView({ persona, contacts }: HostGitHubViewProps) {
  const [section, setSection] = useState<ExportSection>('html-ide');
  const [htmlMode, setHtmlMode] = useState<'code' | 'preview'>('code');
  const [apiHostUrl, setApiHostUrl] = useState(() =>
    typeof window !== 'undefined' ? window.location.origin : 'https://SEU-SERVIDOR.com'
  );
  const [copied, setCopied] = useState(false);

  const htmlCode = useMemo(
    () => generateStandaloneHtmlHost(persona, contacts, apiHostUrl),
    [persona, contacts, apiHostUrl]
  );

  const workflowYaml = useMemo(() => generateGitHubWorkflowYaml(), []);
  const pythonCode = useMemo(
    () => generatePythonSnippet(persona, contacts),
    [persona, contacts]
  );
  const tsCode = useMemo(
    () => generateTypeScriptSnippet(persona, contacts),
    [persona, contacts]
  );

  const activeText = useMemo(() => {
    switch (section) {
      case 'html-ide':
        return htmlCode;
      case 'github':
        return workflowYaml;
      case 'python':
        return pythonCode;
      case 'typescript':
        return tsCode;
    }
  }, [section, htmlCode, workflowYaml, pythonCode, tsCode]);

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleDownloadFile = (filename: string, content: string, mime = 'text/plain') => {
    const blob = new Blob([content], { type: `${mime};charset=utf-8` });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="h-full overflow-y-auto bg-slate-50 px-4 py-6 sm:px-8 sm:py-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900">
              Host HTML, Servidor IDE e GitHub
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Exporte a página HTML completa do chatbot, visualize ao vivo na IDE e publique no seu repositório GitHub.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1">
            {(
              [
                { id: 'html-ide', label: 'IDE HTML Host' },
                { id: 'github', label: 'GitHub e CI' },
                { id: 'python', label: 'Python SDK' },
                { id: 'typescript', label: 'TypeScript SDK' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSection(tab.id)}
                className={`min-h-[36px] rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  section === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {section === 'html-ide' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex-1 min-w-[240px]">
                <label
                  htmlFor="api-host-url"
                  className="block text-xs font-semibold text-slate-800 mb-1"
                >
                  URL do Servidor Host (endpoint conectado ao chatbot)
                </label>
                <input
                  id="api-host-url"
                  type="url"
                  value={apiHostUrl}
                  onChange={(e) => setApiHostUrl(e.target.value)}
                  className="w-full min-h-[38px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-mono text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-4 sm:pt-0">
                <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => setHtmlMode('code')}
                    className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium ${
                      htmlMode === 'code'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Código HTML</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setHtmlMode('preview')}
                    className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium ${
                      htmlMode === 'preview'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Pré-visualização</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => handleDownloadFile('iai-magnos-chatbot.html', htmlCode, 'text/html')}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Baixar HTML</span>
                </button>
              </div>
            </div>

            {htmlMode === 'preview' ? (
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                <div className="border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs text-slate-500">
                  Pré-visualização ao vivo do arquivo HTML exportável (conectado a {apiHostUrl})
                </div>
                <iframe
                  title="Pré-visualização IAI Magnos HTML"
                  srcDoc={htmlCode}
                  className="h-[560px] w-full border-0"
                  sandbox="allow-scripts allow-forms"
                />
              </div>
            ) : (
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-900 text-slate-100">
                <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
                  <span className="text-xs text-slate-400">iai-magnos-chatbot.html</span>
                  <button
                    type="button"
                    onClick={() => handleCopy(htmlCode)}
                    className="inline-flex min-h-[32px] items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800 px-3 py-1 text-xs font-medium text-slate-200 hover:bg-slate-700"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                        <span>Copiado</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Copiar HTML</span>
                      </>
                    )}
                  </button>
                </div>
                <pre className="max-h-[520px] overflow-auto p-5 font-mono text-xs leading-relaxed">
                  <code>{htmlCode}</code>
                </pre>
              </div>
            )}
          </div>
        )}

        {section === 'github' && (
          <div className="space-y-5">
            <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
              <div className="flex items-center gap-2">
                <GitBranch className="h-4 w-4 text-blue-700" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-slate-900">
                  Publicação do Servidor Host no GitHub
                </h2>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                O servidor Express + Vite já está estruturado para rodar na porta 3000 e responder em <code className="font-mono">/api/interaction</code>. Envie para seu repositório GitHub usando os comandos abaixo:
              </p>
              <pre className="overflow-x-auto rounded-lg border border-slate-200 bg-slate-900 p-4 font-mono text-xs text-slate-100 leading-relaxed">
                <code>{`git init
git add .
git commit -m "IAI Magnos: servidor chatbot, hub de contatos e busca empresarial"
git branch -M main
git remote add origin https://github.com/SEU-USUARIO/iai-magnos-host.git
git push -u origin main`}</code>
              </pre>
            </section>

            <section className="overflow-hidden rounded-xl border border-slate-200 bg-slate-900 text-slate-100">
              <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
                <span className="text-xs text-slate-400">.github/workflows/build.yml</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleDownloadFile('build.yml', workflowYaml, 'text/yaml')}
                    className="inline-flex min-h-[32px] items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800 px-3 py-1 text-xs font-medium text-slate-200 hover:bg-slate-700"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Baixar YAML</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopy(workflowYaml)}
                    className="inline-flex min-h-[32px] items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800 px-3 py-1 text-xs font-medium text-slate-200 hover:bg-slate-700"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                        <span>Copiado</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Copiar</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
              <pre className="overflow-x-auto p-5 font-mono text-xs leading-relaxed">
                <code>{workflowYaml}</code>
              </pre>
            </section>
          </div>
        )}

        {(section === 'python' || section === 'typescript') && (
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-900 text-slate-100">
            <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span>{section === 'python' ? 'iai_magnos.py' : 'iai_magnos.ts'}</span>
                <span aria-hidden="true">·</span>
                <span>gemini-4-hydrogen</span>
                <span aria-hidden="true">·</span>
                <span>thinking_level: {persona.thinkingLevel}</span>
              </div>
              <button
                type="button"
                onClick={() => handleCopy(activeText)}
                className="inline-flex min-h-[32px] items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800 px-3 py-1 text-xs font-medium text-slate-200 hover:bg-slate-700"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                    <span>Copiado</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Copiar Código</span>
                  </>
                )}
              </button>
            </div>
            <pre className="overflow-x-auto p-5 font-mono text-xs sm:text-sm leading-relaxed">
              <code>{activeText}</code>
            </pre>
          </div>
        )}
      </div>
    </div>
  );
}
