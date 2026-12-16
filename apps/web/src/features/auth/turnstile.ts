const scriptUrl =
  'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
const testSiteKey = '1x00000000000000000000AA';

export interface TurnstileRenderOptions {
  sitekey: string;
  language: string;
  callback: (token: string) => void;
  'expired-callback': () => void;
  'error-callback': () => void;
}

export interface TurnstileApi {
  render: (container: HTMLElement, options: TurnstileRenderOptions) => string;
  remove: (widgetId: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let loading: Promise<TurnstileApi> | undefined;

export function turnstileSiteKey(): string | undefined {
  const configured = import.meta.env.VITE_TURNSTILE_SITE_KEY as
    string | undefined;
  if (configured) return configured;
  return import.meta.env.PROD ? undefined : testSiteKey;
}

export function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (loading) return loading;

  loading = new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = scriptUrl;
    script.async = true;
    const fail = (message: string) => {
      loading = undefined;
      script.remove();
      reject(new Error(message));
    };
    script.onload = () => {
      if (window.turnstile) resolve(window.turnstile);
      else fail('Turnstile did not start');
    };
    script.onerror = () => fail('Turnstile script failed to load');
    document.head.append(script);
  });
  return loading;
}
