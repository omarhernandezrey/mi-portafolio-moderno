import { defineConfig } from 'cypress';

export default defineConfig({
  e2e: {
    baseUrl: 'http://localhost:3000',
    viewportWidth: 1280,
    viewportHeight: 720,
    defaultCommandTimeout: 10000,
    requestTimeout: 15000,
    video: false,
    screenshotOnRunFailure: true,
    specPattern: 'cypress/e2e/**/*.cy.ts',
    supportFile: 'cypress/support/e2e.ts',
    setupNodeEvents(on) {
      // Sin ventana visible el navegador abre a 1280×720 y una captura del teléfono en vertical (375×812)
      // salía recortada por abajo. Con una ventana más alta que cualquier viewport de las pruebas sale entera.
      on('before:browser:launch', (browser, launchOptions) => {
        if (!browser.isHeadless) return launchOptions;
        if (browser.family === 'chromium' && browser.name !== 'electron') {
          launchOptions.args.push('--window-size=1400,1200', '--force-device-scale-factor=1');
        }
        if (browser.name === 'electron') {
          launchOptions.preferences.width = 1400;
          launchOptions.preferences.height = 1200;
        }
        return launchOptions;
      });
    },
    env: {
      // Variables no-secretas para tests E2E
      SITE_URL: 'http://localhost:3000',
    },
  },
});
