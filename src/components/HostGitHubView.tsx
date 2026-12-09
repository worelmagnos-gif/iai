import {
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileCode,
  Folder,
  GitBranch,
  RefreshCw,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ContactHubEntry, PersonaConfig } from '../types';
import {
  generateGitHubWorkflowYaml,
  generateStandaloneHtmlHost,
} from '../utils/hostTemplateGenerator';
import { parseApiJsonResponse } from '../utils/apiResponse';
import { generatePythonSnippet, generateTypeScriptSnippet } from '../utils/promptBuilder';

interface HostGitHubViewProps {
  persona: PersonaConfig;
  contacts: ContactHubEntry[];
}

type ExportSection = 'github' | 'html-ide' | 'python' | 'typescript';

interface GitStatusState {
  initialized: boolean;
  branch: string;
  remoteUrl: string;
  files: Array<{ status: string; path: string }>;
}

interface GitHubRepoInfo {
  fullName: string;
  description: string | null;
  htmlUrl: string;
  defaultBranch: string;
  private: boolean;
  stars: number;
  forks: number;
  updatedAt: string;
  rootFiles: Array<{ name: string; type: string; html_url: string }>;
}

const STORAGE_GITHUB_URL_KEY = 'iai_magnos_github_repo_url';

export function HostGitHubView({ persona, contacts }: HostGitHubViewProps) {
  const [section, setSection] = useState<ExportSection>('github');
  const [htmlMode, setHtmlMode] = useState<'code' | 'preview'>('code');
  const [apiHostUrl, setApiHostUrl] = useState(() =>
    typeof window !== 'undefined' ? window.location.origin : 'https://SEU-SERVIDOR.com'
  );
  const [copied, setCopied] = useState(false);

  const [repoInput, setRepoInput] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_GITHUB_URL_KEY) || '';
    } catch {
      return '';
    }
  });
  const [gitStatus, setGitStatus] = useState<GitStatusState | null>(null);
  const [gitLoading, setGitLoading] = useState(false);
  const [gitError, setGitError] = useState<string | null>(null);
  const [gitSavedMessage, setGitSavedMessage] = useState<string | null>(null);

  const [repoInfo, setRepoInfo] = useState<GitHubRepoInfo | null>(null);
  const [repoLoading, setRepoLoading] = useState(false);
  const [repoError, setRepoError] = useState<string | null>(null);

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

  const fetchGitStatus = useCallback(async () => {
    setGitLoading(true);
    setGitError(null);
    try {
      const res = await fetch('/api/git/status');
      const data = (await res.json()) as GitStatusState & { error?: string };
      if (!res.ok) throw new Error(data.error || 'Erro ao ler status Git');
      setGitStatus(data);
      if (data.remoteUrl && !repoInput) {
        setRepoInput(data.remoteUrl);
      }
    } catch (err: unknown) {
      setGitError(err instanceof Error ? err.message : 'Erro ao consultar Git.');
    } finally {
      setGitLoading(false);
    }
  }, [repoInput]);

  useEffect(() => {
    void fetchGitStatus();
  }, [fetchGitStatus]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_GITHUB_URL_KEY, repoInput);
    } catch {
      // Ignore storage error
    }
  }, [repoInput]);

  const handleSetRemote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!repoInput.trim()) return;
    setGitLoading(true);
    setGitError(null);
    setGitSavedMessage(null);
    try {
      const res = await fetch('/api/git/remote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: repoInput.trim() }),
      });
      const data = (await res.json()) as GitStatusState & { error?: string };
      if (!res.ok) throw new Error(data.error || 'Falha ao configurar remote');
      setGitStatus(data);
      setGitSavedMessage('Repositório remoto configurado e arquivos adicionados (git add .).');
    } catch (err: unknown) {
      setGitError(err instanceof Error ? err.message : 'Erro ao configurar repositório.');
    } finally {
      setGitLoading(false);
    }
  };

  const handleVerifyGitHub = async () => {
    const target = repoInput.trim() || gitStatus?.remoteUrl || '';
    if (!target) {
      setRepoError('Informe a URL ou usuario/repositorio do GitHub.');
      return;
    }
    setRepoLoading(true);
    setRepoError(null);
    try {
      const res = await fetch(`/api/github/repo?repo=${encodeURIComponent(target)}`);
      const data = await parseApiJsonResponse<GitHubRepoInfo>(res, 'Erro ao consultar GitHub');
      setRepoInfo(data);
    } catch (err: unknown) {
      setRepoInfo(null);
      setRepoError(err instanceof Error ? err.message : 'Erro ao consultar GitHub.');
    } finally {
      setRepoLoading(false);
    }
  };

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

  const effectiveRemoteUrl =
    gitStatus?.remoteUrl ||
    repoInput.trim() ||
    'https://github.com/SEU-USUARIO/iai-magnos-host.git';

  return (
    <div className="h-full overflow-y-auto bg-slate-50 px-4 py-6 sm:px-8 sm:py-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900">
              Host HTML, Servidor IDE e Repositório GitHub
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Gerencie o repositório Git local, vincule ao GitHub, visualize a IDE HTML e exporte o código SDK.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1">
            {(
              [
                { id: 'github', label: 'Repositório GitHub' },
                { id: 'html-ide', label: 'IDE HTML Host' },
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

        {section === 'github' && (
          <div className="space-y-5">
            <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <GitBranch className="h-4 w-4 text-blue-700" aria-hidden="true" />
                  <h2 className="text-sm font-semibold text-slate-900">
                    Vincular Repositório GitHub e Preparar Arquivos
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => void fetchGitStatus()}
                  disabled={gitLoading}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${gitLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
                  <span>Atualizar Status</span>
                </button>
              </div>

              <form onSubmit={handleSetRemote} className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  value={repoInput}
                  onChange={(e) => setRepoInput(e.target.value)}
                  placeholder="https://github.com/usuario/iai-magnos"
                  aria-label="URL do repositório GitHub"
                  className="flex-1 min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3.5 text-xs sm:text-sm font-mono text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={gitLoading || !repoInput.trim()}
                  className="min-h-[40px] rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:bg-slate-300 whitespace-nowrap shrink-0"
                >
                  Adicionar Remote e git add .
                </button>
                <button
                  type="button"
                  onClick={() => void handleVerifyGitHub()}
                  disabled={repoLoading}
                  className="min-h-[40px] rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  {repoLoading ? 'Consultando...' : 'Verificar no GitHub'}
                </button>
              </form>

              {gitError && <p className="text-xs text-red-600">{gitError}</p>}
              {gitSavedMessage && <p className="text-xs text-emerald-700">{gitSavedMessage}</p>}

              {gitStatus && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-700 tabular-nums">
                    <span className="font-semibold text-slate-900">
                      {gitStatus.initialized ? 'Repositório Git inicializado' : 'Git não inicializado'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Branch: {gitStatus.branch}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      Remote origin: {gitStatus.remoteUrl || 'Ainda não definido'}
                    </span>
                  </div>

                  {gitStatus.files.length > 0 && (
                    <div className="pt-2 border-t border-slate-200">
                      <div className="mb-1.5 text-xs font-medium text-slate-700 tabular-nums">
                        Arquivos monitorados / pendentes ({gitStatus.files.length}):
                      </div>
                      <ul className="max-h-36 overflow-y-auto space-y-1 font-mono text-[11px] text-slate-600">
                        {gitStatus.files.slice(0, 30).map((f, idx) => (
                          <li key={idx} className="flex items-center gap-2">
                            <span className="w-6 font-semibold text-slate-800">{f.status}</span>
                            <span className="truncate">{f.path}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {repoError && <p className="text-xs text-red-600">{repoError}</p>}

              {repoInfo && (
                <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <a
                        href={repoInfo.htmlUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700 hover:underline"
                      >
                        <span>{repoInfo.fullName}</span>
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                      {repoInfo.description && (
                        <p className="mt-0.5 text-xs text-slate-600">{repoInfo.description}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-xs text-slate-500 tabular-nums">
                      <span>Branch: {repoInfo.defaultBranch}</span>
                      <span aria-hidden="true">·</span>
                      <span>{repoInfo.stars} estrelas</span>
                      <span aria-hidden="true">·</span>
                      <span>{repoInfo.forks} forks</span>
                    </div>
                  </div>

                  {repoInfo.rootFiles.length > 0 && (
                    <div className="border-t border-slate-100 pt-2.5">
                      <div className="mb-1.5 text-xs font-medium text-slate-700">
                        Arquivos na raiz do repositório GitHub:
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-1.5">
                        {repoInfo.rootFiles.map((item) => (
                          <a
                            key={item.name}
                            href={item.html_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-1.5 rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 hover:border-blue-300 hover:text-blue-700 truncate"
                          >
                            {item.type === 'dir' ? (
                              <Folder className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                            ) : (
                              <FileCode className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                            )}
                            <span className="truncate">{item.name}</span>
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-sm font-semibold text-slate-900">
                  Comandos para Enviar ao GitHub
                </h2>
                <button
                  type="button"
                  onClick={() =>
                    handleCopy(
                      `git init\ngit add .\ngit commit -m "IAI Magnos: servidor chatbot, hub de contatos e busca empresarial"\ngit branch -M main\ngit remote add origin ${effectiveRemoteUrl}\ngit push -u origin main`
                    )
                  }
                  className="inline-flex min-h-[32px] items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copied ? 'Copiado' : 'Copiar comandos'}</span>
                </button>
              </div>
              <pre className="overflow-x-auto rounded-lg border border-slate-200 bg-slate-900 p-4 font-mono text-xs text-slate-100 leading-relaxed">
                <code>{`git init
git add .
git commit -m "IAI Magnos: servidor chatbot, hub de contatos e busca empresarial"
git branch -M main
git remote add origin ${effectiveRemoteUrl}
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
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Copiar</span>
                  </button>
                </div>
              </div>
              <pre className="overflow-x-auto p-5 font-mono text-xs leading-relaxed">
                <code>{workflowYaml}</code>
              </pre>
            </section>
          </div>
        )}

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
