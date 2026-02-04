const fs = require('fs-extra');
const path = require('path');
const DetailedReportGenerator = require('./generators/detailedReportGenerator');
const OverviewReportGenerator = require('./generators/overviewReportGenerator');

class DualReporter {
  constructor(options = {}) {
    this.options = {
      outputDir: options.outputDir || 'reports',
      detailedFileName: options.detailedFileName || 'detailed-report.html',
      overviewFileName: options.overviewFileName || 'overview-report.html',
      maxTestsInMemory: options.maxTestsInMemory || 5000, // Memory threshold
      ...options
    };

    this.summaryData = {
      startTime: null,
      endTime: null,
      totalDuration: 0,
      totalTests: 0,
      totalPassed: 0,
      totalFailed: 0,
      totalSkipped: 0,
      specsCount: 0
    };

    // Intermediate data files for large test suites
    this.tempDir = path.join(this.options.outputDir, '.temp');
    this.testsDataFile = path.join(this.tempDir, 'tests-data.jsonl');
    this.failuresDataFile = path.join(this.tempDir, 'failures-data.jsonl');
    this.specsDataFile = path.join(this.tempDir, 'specs-data.jsonl');
  }

  async generateReports(cypressResults) {
    console.log('\n🔄 Generating dual reports...\n');

    try {
      // Ensure directories exist
      await fs.ensureDir(this.options.outputDir);
      await fs.ensureDir(this.tempDir);

      // Initialize temp files
      await fs.writeFile(this.testsDataFile, '');
      await fs.writeFile(this.failuresDataFile, '');
      await fs.writeFile(this.specsDataFile, '');

      // Stream process results to avoid memory issues
      await this.processResultsStreaming(cypressResults);

      // Generate both reports using streaming approach
      await this.generateDetailedReport();
      await this.generateOverviewReport();

      // Cleanup temp files
      await fs.remove(this.tempDir);

      console.log('✅ Reports generated successfully!');
      console.log(`📄 Detailed report: ${path.join(this.options.outputDir, this.options.detailedFileName)}`);
      console.log(`📊 Overview report: ${path.join(this.options.outputDir, this.options.overviewFileName)}\n`);
    } catch (error) {
      console.error('❌ Error generating reports:', error.message);
      // Attempt cleanup even on error
      try {
        await fs.remove(this.tempDir);
      } catch (cleanupError) {
        // Ignore cleanup errors
      }
      throw error;
    }
  }

  async processResultsStreaming(results) {
    if (!results || !results.runs) {
      console.error('⚠️  No test results found');
      return;
    }

    this.summaryData.startTime = results.startedTestsAt;
    this.summaryData.endTime = results.endedTestsAt;
    this.summaryData.totalDuration = results.totalDuration || 0;

    // Process each spec file and write tests to disk incrementally
    for (const run of results.runs) {
      const specData = {
        spec: run.spec.relative,
        duration: run.stats.duration,
        tests: run.stats.tests,
        passed: run.stats.passes,
        failed: run.stats.failures,
        skipped: (run.stats.pending || 0) + (run.stats.skipped || 0)
      };

      // Write spec data to file instead of keeping in memory
      await fs.appendFile(this.specsDataFile, JSON.stringify(specData) + '\n');

      this.summaryData.specsCount++;
      this.summaryData.totalTests += run.stats.tests;
      this.summaryData.totalPassed += run.stats.passes;
      this.summaryData.totalFailed += run.stats.failures;
      this.summaryData.totalSkipped += (run.stats.pending || 0) + (run.stats.skipped || 0);

      // Stream tests to file instead of keeping in memory
      if (run.tests && run.tests.length > 0) {
        await this.writeTestsToFile(run.tests, run.spec.relative, run.screenshots || []);
      }

      // Clear global command storage after each spec to free memory
      if (global.cypressTestCommands) {
        global.cypressTestCommands.clear();
      }
    }
  }

  async writeTestsToFile(tests, specName, screenshots) {
    // Single pass: detect hook failures while processing
    let hookFailureDetected = false;
    let hookFailureIndex = -1;

    // Build screenshot lookup map for O(1) access instead of repeated array searches
    const screenshotMap = new Map();
    screenshots.forEach(s => {
      if (s.path) {
        // Extract test title from path for faster lookup
        const parts = s.path.split('/');
        const filename = parts[parts.length - 1];
        screenshotMap.set(filename, s.path);
      }
    });

    const testLines = tests.map((test, index) => {
      const testDisplayError = test.displayError || '';

      // Check for hook failure
      const isHookFailure = testDisplayError.includes('before each') ||
        testDisplayError.includes('after each') ||
        testDisplayError.includes('before all') ||
        testDisplayError.includes('after all');

      if (isHookFailure && !hookFailureDetected) {
        hookFailureDetected = true;
        hookFailureIndex = index;
      }
      // Extract test attempts which contain the commands/steps
      const attempts = test.attempts || [];
      const lastAttempt = attempts[attempts.length - 1] || {};

      // Get screenshot paths if test failed using map lookup
      let screenshotPath = null;
      if (test.state === 'failed' && screenshotMap.size > 0) {
        const fullTitle = Array.isArray(test.title) ? test.title.join(' -- ') : test.title;
        // Check map for matching screenshot
        for (const [filename, path] of screenshotMap) {
          if (filename.includes(fullTitle) || path.includes(fullTitle)) {
            screenshotPath = path;
            break;
          }
        }
      }

      // Extract command steps - check global storage from support file
      const steps = [];
      const testFullTitle = Array.isArray(test.title) ? test.title.join(' ') : test.title;

      // Check if we have steps captured from the browser via cy.task
      if (global.cypressTestCommands && global.cypressTestCommands.has(testFullTitle)) {
        const capturedData = global.cypressTestCommands.get(testFullTitle);
        const capturedSteps = capturedData.commands || [];
        steps.push(...capturedSteps);
      } else if (lastAttempt.commands && Array.isArray(lastAttempt.commands)) {
        // Fallback to attempt commands if available
        lastAttempt.commands.forEach(cmd => {
          if (cmd.name && cmd.name !== 'task') {
            steps.push({
              name: cmd.name,
              message: cmd.message || '',
              state: cmd.state || 'passed',
              duration: cmd.wallClockDuration || 0
            });
          }
        });
      }

      // Check if this is a skipped test after a hook failure
      const isSkippedDueToHook = hookFailureDetected &&
        index > hookFailureIndex &&
        (test.state === 'skipped' || test.state === 'pending');

      // Determine final state: if skipped due to hook failure, treat as failed
      let finalState = test.state === 'pending' ? 'skipped' : test.state;
      if ((finalState === 'skipped' && isHookFailure) || isSkippedDueToHook) {
        finalState = 'failed';
      }

      const testData = {
        title: test.title,
        fullTitle: test.title.join ? test.title.join(' > ') : test.title,
        state: finalState,
        duration: test.duration,
        spec: specName,
        error: test.displayError || (isSkippedDueToHook ? 'Test skipped due to hook failure in suite' : null),
        screenshotPath: screenshotPath,
        steps: steps,
        attemptCount: attempts.length,
        isHookFailure: isHookFailure || isSkippedDueToHook
      };

      // Write to failures file if test failed (including hook failures)
      if (finalState === 'failed') {
        fs.appendFileSync(this.failuresDataFile, JSON.stringify(testData) + '\n');
      }

      return JSON.stringify(testData);
    }).join('\n') + '\n';

    await fs.appendFile(this.testsDataFile, testLines);
  }

  async generateDetailedReport() {
    const generator = new DetailedReportGenerator(
      this.summaryData,
      this.options,
      this.testsDataFile,
      this.specsDataFile
    );
    const html = await generator.generateStreaming();
    const filePath = path.join(this.options.outputDir, this.options.detailedFileName);
    await fs.writeFile(filePath, html, 'utf8');
  }

  async generateOverviewReport() {
    const generator = new OverviewReportGenerator(
      this.summaryData,
      this.options,
      this.failuresDataFile,
      this.specsDataFile
    );
    const html = await generator.generateStreaming();
    const filePath = path.join(this.options.outputDir, this.options.overviewFileName);
    await fs.writeFile(filePath, html, 'utf8');
  }
}

module.exports = DualReporter;
