const dayjs = require('dayjs');
const fs = require('fs-extra');
const readline = require('readline');

class OverviewReportGenerator {
  constructor(data, options, failuresDataFile = null, specsDataFile = null) {
    this.data = data;
    this.options = options;
    this.failuresDataFile = failuresDataFile;
    this.specsDataFile = specsDataFile;
  }

  // Backward compatible synchronous method
  generate() {
    return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Overview Cypress Test Report</title>
  <style>
    ${this.getStyles()}
  </style>
</head>
<body>
  <div class="container">
    ${this.generateHeader()}
    ${this.generateMainSummary()}
    ${this.generateSpecsSummary()}
    ${this.generateFailuresSummary()}
  </div>
</body>
</html>
    `.trim();
  }

  // Streaming method for large test suites
  async generateStreaming() {
    const specsSummaryHtml = await this.generateSpecsSummaryStreaming();
    const failuresSectionHtml = await this.generateFailuresSummaryStreaming();

    return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Overview Cypress Test Report</title>
  <style>
    ${this.getStyles()}
  </style>
</head>
<body>
  <div class="container">
    ${this.generateHeader()}
    ${this.generateMainSummary()}
    ${specsSummaryHtml}
    ${failuresSectionHtml}
  </div>
</body>
</html>
    `.trim();
  }

  async generateFailuresSummaryStreaming() {
    if (!this.failuresDataFile || !(await fs.pathExists(this.failuresDataFile))) {
      // Fallback to in-memory if no file
      return this.generateFailuresSummary();
    }

    const fileStream = fs.createReadStream(this.failuresDataFile);
    const rl = readline.createInterface({
      input: fileStream,
      crlfDelay: Infinity
    });

    let failuresHtml = '';
    let failureCount = 0;

    for await (const line of rl) {
      if (!line.trim()) continue;

      try {
        const test = JSON.parse(line);
        failureCount++;

        failuresHtml += `
          <div class="failure-item">
            <div class="failure-title">❌ ${this.escapeHtml(test.fullTitle)}</div>
            <div class="failure-spec">📄 ${test.spec}</div>
            ${test.error ? `<div class="failure-error">${this.escapeHtml(test.error)}</div>` : ''}
          </div>
        `;
      } catch (error) {
        console.warn('⚠️  Failed to parse failure line:', error.message);
      }
    }

    if (failureCount === 0) {
      return `
        <div class="section">
          <h2>Failures</h2>
          <div class="no-failures">
            <div class="icon">🎉</div>
            <div>No failures detected! All tests passed successfully.</div>
          </div>
        </div>
      `;
    }

    return `
      <div class="section">
        <h2>Failures (${failureCount})</h2>
        ${failuresHtml}
      </div>
    `;
  }

  getStyles() {
    return `
      * {
        margin: 0;
        padding: 0;
        box-sizing: border-box;
      }
      
      body {
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
        background: #f5f5f5;
        color: #333;
        line-height: 1.6;
      }
      
      .container {
        max-width: 1400px;
        margin: 0 auto;
        padding: 20px;
      }
      
      .header {
        background: linear-gradient(135deg, #17202C 0%, #1B2A41 100%);
        color: white;
        padding: 30px;
        border-radius: 10px;
        margin-bottom: 30px;
        box-shadow: 0 4px 6px rgba(0,0,0,0.1);
        position: relative;
        overflow: hidden;
      }
      
      .header::before {
        content: '';
        position: absolute;
        top: 0;
        right: 0;
        width: 200px;
        height: 200px;
        background: #00BF88;
        opacity: 0.1;
        border-radius: 50%;
        transform: translate(50%, -50%);
      }
      
      .header h1 {
        font-size: 2.5em;
        margin-bottom: 10px;
        position: relative;
        z-index: 1;
      }
      
      .header .subtitle {
        opacity: 0.9;
        font-size: 0.95em;
        position: relative;
        z-index: 1;
      }
      
      .main-summary {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
        gap: 20px;
        margin-bottom: 30px;
      }
      
      .summary-card {
        background: white;
        padding: 20px;
        border-radius: 8px;
        box-shadow: 0 2px 4px rgba(0,0,0,0.1);
        border-left: 4px solid #00BF88;
        transition: transform 0.2s, box-shadow 0.2s;
      }
      
      .summary-card:hover {
        transform: translateY(-2px);
        box-shadow: 0 4px 8px rgba(0,0,0,0.15);
      }
      
      .summary-card.success { border-left-color: #00BF88; }
      .summary-card.danger { border-left-color: #EF4444; }
      
      .summary-card .icon {
        font-size: 2em;
        margin-bottom: 5px;
      }
      
      .summary-card .value {
        font-size: 2.5em;
        font-weight: bold;
        margin-top: 5px;
      }
      
      .summary-card .label {
        font-size: 0.85em;
        color: #666;
        text-transform: uppercase;
        letter-spacing: 0.5px;
      }
      
      .summary-card .sublabel {
        font-size: 0.9em;
        color: #999;
        margin-top: 5px;
      }
      
      .section {
        background: white;
        padding: 25px;
        border-radius: 8px;
        box-shadow: 0 2px 4px rgba(0,0,0,0.1);
        margin-bottom: 25px;
      }
      
      .section h2 {
        font-size: 1.5em;
        margin-bottom: 20px;
        color: #17202C;
        border-bottom: 3px solid #00BF88;
        padding-bottom: 10px;
      }
      
      .specs-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
        gap: 15px;
      }
      
      .spec-card {
        padding: 20px;
        border: 2px solid #e5e7eb;
        border-radius: 8px;
        background: #f9fafb;
        transition: all 0.2s;
      }
      
      .spec-card:hover {
        border-color: #00BF88;
        box-shadow: 0 2px 8px rgba(0, 191, 136, 0.15);
        transform: translateY(-2px);
      }
      
      .spec-card.has-failures {
        border-color: #fecaca;
        background: #fef2f2;
      }
      
      .spec-name {
        font-weight: 600;
        font-size: 1em;
        margin-bottom: 12px;
        color: #1f2937;
        word-break: break-word;
      }
      
      .spec-stats {
        display: flex;
        justify-content: space-between;
        font-size: 0.9em;
        color: #666;
      }
      
      .spec-stats .stat {
        display: flex;
        flex-direction: column;
        align-items: center;
      }
      
      .spec-stats .stat-value {
        font-size: 1.5em;
        font-weight: 700;
      }
      
      .spec-stats .stat-label {
        font-size: 0.85em;
        text-transform: uppercase;
        letter-spacing: 0.5px;
      }
      
      .pass { color: #00BF88; }
      .fail { color: #DC2626; }
      
      .failure-item {
        padding: 20px;
        background: #FEE2E2;
        border-left: 4px solid #DC2626;
        border-radius: 6px;
        margin-bottom: 15px;
      }
      
      .failure-title {
        font-weight: 600;
        font-size: 1.1em;
        color: #7F1D1D;
        margin-bottom: 8px;
      }
      
      .failure-spec {
        font-size: 0.9em;
        color: #991B1B;
        margin-bottom: 10px;
      }
      
      .failure-error {
        padding: 12px;
        background: white;
        border: 1px solid #fecaca;
        border-radius: 4px;
        font-family: 'Courier New', monospace;
        font-size: 0.85em;
        color: #DC2626;
        white-space: pre-wrap;
        overflow-x: auto;
      }
      
      .no-failures {
        text-align: center;
        padding: 40px;
        color: #00BF88;
        font-size: 1.2em;
      }
      
      .no-failures .icon {
        font-size: 4em;
        margin-bottom: 10px;
      }
      
      .progress-bar {
        height: 30px;
        background: #e5e7eb;
        border-radius: 15px;
        overflow: hidden;
        margin: 20px 0;
        position: relative;
      }
      
      .progress-fill {
        height: 100%;
        background: linear-gradient(90deg, #00BF88 0%, #00A577 100%);
        transition: width 0.3s;
        display: flex;
        align-items: center;
        justify-content: center;
        color: white;
        font-weight: 600;
      }
    `;
  }

  generateHeader() {
    const startTime = this.data.startTime ? dayjs(this.data.startTime).format('MMMM D, YYYY HH:mm:ss') : 'N/A';

    return `
      <div class="header">
        <h1>📊 Test Run Overview</h1>
        <div class="subtitle">${startTime}</div>
      </div>
    `;
  }

  generateMainSummary() {
    const passRate = this.data.totalTests > 0
      ? ((this.data.totalPassed / this.data.totalTests) * 100).toFixed(1)
      : 0;

    const duration = this.formatDuration(this.data.totalDuration);
    const status = this.data.totalFailed === 0 ? 'success' : 'danger';
    const statusIcon = this.data.totalFailed === 0 ? '✅' : '❌';
    const statusText = this.data.totalFailed === 0 ? 'All Tests Passed' : 'Some Tests Failed';

    return `
      <div class="main-summary">
        <div class="summary-card ${status}">
          <div class="icon">${statusIcon}</div>
          <div class="value">${statusText}</div>
          <div class="label">Status</div>
        </div>
        <div class="summary-card">
          <div class="icon">📝</div>
          <div class="value">${this.data.totalTests}</div>
          <div class="label">Total Tests</div>
          <div class="sublabel">${this.data.specsCount || 0} test files</div>
        </div>
        <div class="summary-card success">
          <div class="icon">✔️</div>
          <div class="value">${passRate}%</div>
          <div class="label">Pass Rate</div>
          <div class="sublabel">${this.data.totalPassed} passed</div>
        </div>
        <div class="summary-card ${this.data.totalFailed > 0 ? 'danger' : ''}">
          <div class="icon">⏱</div>
          <div class="value">${duration}</div>
          <div class="label">Duration</div>
          <div class="sublabel">${this.data.totalFailed} failed</div>
        </div>
      </div>
      ${this.generateProgressBar(passRate)}
    `;
  }

  generateProgressBar(passRate) {
    return `
      <div class="progress-bar">
        <div class="progress-fill" style="width: ${passRate}%">
          ${passRate}% Tests Passed
        </div>
      </div>
    `;
  }

  generateSpecsSummary() {
    const specsHtml = this.data.specs.map(spec => {
      const hasFailures = spec.failed > 0;
      const passRate = spec.tests > 0 ? ((spec.passed / spec.tests) * 100).toFixed(0) : 0;

      return `
        <div class="spec-card ${hasFailures ? 'has-failures' : ''}">
          <div class="spec-name">📄 ${spec.spec}</div>
          <div class="spec-stats">
            <div class="stat">
              <div class="stat-value pass">${spec.passed}</div>
              <div class="stat-label">Passed</div>
            </div>
            <div class="stat">
              <div class="stat-value fail">${spec.failed}</div>
              <div class="stat-label">Failed</div>
            </div>
            <div class="stat">
              <div class="stat-value">${passRate}%</div>
              <div class="stat-label">Rate</div>
            </div>
          </div>
        </div>
      `;
    }).join('');

    return `
      <div class="section">
        <h2>Test Files Summary</h2>
        <div class="specs-grid">
          ${specsHtml}
        </div>
      </div>
    `;
  }

  async generateSpecsSummaryStreaming() {
    if (!this.specsDataFile || !(await fs.pathExists(this.specsDataFile))) {
      return this.generateSpecsSummary();
    }

    const fileStream = fs.createReadStream(this.specsDataFile);
    const rl = readline.createInterface({
      input: fileStream,
      crlfDelay: Infinity
    });

    let specsHtml = '';
    for await (const line of rl) {
      if (!line.trim()) continue;

      try {
        const spec = JSON.parse(line);
        const hasFailures = spec.failed > 0;
        const passRate = spec.tests > 0 ? ((spec.passed / spec.tests) * 100).toFixed(0) : 0;

        specsHtml += `
        <div class="spec-card ${hasFailures ? 'has-failures' : ''}">
          <div class="spec-name">📄 ${spec.spec}</div>
          <div class="spec-stats">
            <div class="stat">
              <div class="stat-value pass">${spec.passed}</div>
              <div class="stat-label">Passed</div>
            </div>
            <div class="stat">
              <div class="stat-value fail">${spec.failed}</div>
              <div class="stat-label">Failed</div>
            </div>
            <div class="stat">
              <div class="stat-value">${passRate}%</div>
              <div class="stat-label">Rate</div>
            </div>
          </div>
        </div>
      `;
      } catch (error) {
        console.warn('⚠️  Failed to parse spec line:', error.message);
      }
    }

    return `
      <div class="section">
        <h2>Test Files Summary</h2>
        <div class="specs-grid">
          ${specsHtml}
        </div>
      </div>
    `;
  }

  generateFailuresSummary() {
    const failures = this.data.tests.filter(test => test.state === 'failed');

    if (failures.length === 0) {
      return `
        <div class="section">
          <h2>Failures</h2>
          <div class="no-failures">
            <div class="icon">🎉</div>
            <div>No failures detected! All tests passed successfully.</div>
          </div>
        </div>
      `;
    }

    const failuresHtml = failures.map(test => `
      <div class="failure-item">
        <div class="failure-title">❌ ${this.escapeHtml(test.fullTitle)}</div>
        <div class="failure-spec">📄 ${test.spec}</div>
        ${test.error ? `<div class="failure-error">${this.escapeHtml(test.error)}</div>` : ''}
      </div>
    `).join('');

    return `
      <div class="section">
        <h2>Failures (${failures.length})</h2>
        ${failuresHtml}
      </div>
    `;
  }

  formatDuration(ms) {
    if (ms < 1000) return `${ms}ms`;
    if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
    const minutes = Math.floor(ms / 60000);
    const seconds = ((ms % 60000) / 1000).toFixed(0);
    return `${minutes}m ${seconds}s`;
  }

  escapeHtml(text) {
    if (!text) return '';
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }
}

module.exports = OverviewReportGenerator;
