const DualReporter = require('./src/reporter');

/**
 * Register the Cypress Dual Reporter plugin
 * @param {Object} on - Cypress event object from setupNodeEvents
 * @param {Object} options - Reporter configuration options
 * @param {string} options.outputDir - Output directory for reports (default: 'reports')
 * @param {string} options.detailedFileName - Detailed report filename (default: 'detailed-report.html')
 * @param {string} options.overviewFileName - Overview report filename (default: 'overview-report.html')
 */
function registerReporter(on, options = {}) {
  // Initialize command storage
  if (!global.cypressTestCommands) {
    global.cypressTestCommands = new Map();
  }

  // Register task for command capture
  on('task', {
    storeTestCommands({ testTitle, commands, state }) {
      global.cypressTestCommands.set(testTitle, {
        commands: commands.slice(-100),
        state: state
      });
      return null;
    }
  });

  // Register the dual reporter
  on('after:run', async (results) => {
    const reporter = new DualReporter(options);
    await reporter.generateReports(results);
    global.cypressTestCommands.clear();
  });
}

module.exports = { registerReporter };
