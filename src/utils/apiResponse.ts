export class ApiHttpError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly retryAfterSeconds?: number;
  readonly isRateLimit: boolean;

  constructor(
    message: string,
    options: {
      status: number;
      code?: string;
      retryAfterSeconds?: number;
    }
  ) {
    super(message);
    this.name = 'ApiHttpError';
    this.status = options.status;
    this.code = options.code;
    this.retryAfterSeconds = options.retryAfterSeconds;
    this.isRateLimit = options.status === 429 || options.code === 'RATE_LIMIT_429';
  }
}

export async function parseApiJsonResponse<T>(
  response: Response,
  fallbackErrorMessage: string
): Promise<T> {
  const rawText = await response.text();
  let parsed: (T & { error?: string; code?: string; retryAfterSeconds?: number }) | null = null;

  if (rawText.trim()) {
    try {
      parsed = JSON.parse(rawText) as T & {
        error?: string;
        code?: string;
        retryAfterSeconds?: number;
      };
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    const headerRetryAfter = response.headers.get('retry-after');
    const parsedHeaderSeconds = headerRetryAfter ? Number(headerRetryAfter) : NaN;
    const retryAfterSeconds =
      typeof parsed?.retryAfterSeconds === 'number' && Number.isFinite(parsed.retryAfterSeconds)
        ? parsed.retryAfterSeconds
        : Number.isFinite(parsedHeaderSeconds) && parsedHeaderSeconds > 0
          ? Math.ceil(parsedHeaderSeconds)
          : undefined;

    const is429 =
      response.status === 429 ||
      parsed?.code === 'RATE_LIMIT_429' ||
      rawText.toUpperCase().includes('RESOURCE_EXHAUSTED') ||
      rawText.toUpperCase().includes('TOO MANY REQUESTS');

    let message = parsed?.error?.trim();
    if (!message) {
      if (is429) {
        const waitHint = retryAfterSeconds
          ? `Aguarde cerca de ${retryAfterSeconds}s antes de tentar novamente.`
          : 'Aguarde alguns instantes antes de tentar novamente.';
        message = `Limite de requisições da API atingido (429). ${waitHint}`;
      } else {
        message = `${fallbackErrorMessage} (HTTP ${response.status})`;
      }
    }

    throw new ApiHttpError(message, {
      status: is429 ? 429 : response.status,
      code: is429 ? 'RATE_LIMIT_429' : parsed?.code,
      retryAfterSeconds,
    });
  }

  if (!parsed) {
    throw new ApiHttpError(fallbackErrorMessage, { status: response.status || 500 });
  }

  return parsed;
}
