import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import './styles.css';
import { App } from './App';
import { StateMessage } from './react/components/StateMessage';
import { getInitialLanguage, i18n, i18nReady } from './react/i18n';
import { applyTheme, getInitialTheme } from './react/theme';
import { I18nextProvider } from 'react-i18next';

async function prepareDevelopmentFixture() {
  if (import.meta.env.DEV && (new URLSearchParams(window.location.search).has('fixture')
    || window.location.pathname.startsWith('/__verify/'))) {
    const { installReaderFixture } = await import('./dev/readerFixture');
    return { basename: await installReaderFixture() };
  }
  return {};
}

applyTheme(getInitialTheme());

void prepareDevelopmentFixture().then(async (options) => {
  await i18nReady;
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <I18nextProvider i18n={i18n}>
        <App {...options} />
      </I18nextProvider>
    </StrictMode>,
  );
}).catch((error: unknown) => {
  // Startup can fail before the translation bundle is available.
  const isRussian = getInitialLanguage() === 'ru';
  createRoot(document.getElementById('root')!).render(
    <main lang={isRussian ? 'ru' : 'en'}>
      <StateMessage
        kind="error"
        title={isRussian ? 'Не удалось запустить приложение' : 'Could not start the app'}
        message={import.meta.env.DEV && error instanceof Error
          ? error.message
          : isRussian ? 'Проверьте соединение и повторите попытку.' : 'Check your connection and try again.'}
      >
        <button type="button" className="ui-button--secondary" onClick={() => window.location.reload()}>
          {isRussian ? 'Повторить попытку' : 'Try again'}
        </button>
      </StateMessage>
    </main>,
  );
  console.error(error);
});
