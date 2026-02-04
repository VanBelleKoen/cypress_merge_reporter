// Command capture for Cypress Dual Reporter
let currentTestTitle = null;

// Initialize command storage
if (!window.testCommands) {
  window.testCommands = new Map();
}

// Register command listener ONCE globally
Cypress.on('command:end', (command) => {
  if (!currentTestTitle) return;

  const commands = window.testCommands.get(currentTestTitle) || [];

  if (commands.length >= 100) {
    commands.shift();
  }

  commands.push({
    name: command.attributes.name,
    message: command.attributes.message || '',
    state: command.state,
    duration: command.attributes.wallClockDuration || 0
  });

  window.testCommands.set(currentTestTitle, commands);
});

Cypress.on('test:before:run', (test) => {
  currentTestTitle = test.title;
  window.testCommands.set(currentTestTitle, []);
});

Cypress.on('test:after:run', (test) => {
  const testTitle = test.title;
  const commands = window.testCommands.get(testTitle) || [];

  cy.task('storeTestCommands', {
    testTitle: testTitle,
    commands: commands,
    state: test.state
  }, { log: false, timeout: 500 }).catch(() => { });

  window.testCommands.delete(testTitle);
  currentTestTitle = null;
});
