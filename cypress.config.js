const { defineConfig } = require('cypress');

module.exports = defineConfig({
  e2e: {
    setupNodeEvents(on, config) {
      const { registerReporter } = require('./index');
      registerReporter(on);

      return config;
    },
    specPattern: 'cypress/e2e/**/*.cy.js',
    screenshotOnRunFailure: true,
    defaultCommandTimeout: 50,
    video: false,
    experimentalInteractiveRunEvents: true,
  },
  reporter: 'spec',
});
