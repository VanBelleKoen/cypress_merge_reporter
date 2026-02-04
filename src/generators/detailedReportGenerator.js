const dayjs = require('dayjs');
const fs = require('fs-extra');
const readline = require('readline');

class DetailedReportGenerator {
  constructor(data, options, testsDataFile = null, specsDataFile = null) {
    this.data = data;
    this.options = options;
    this.testsDataFile = testsDataFile;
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
  <title>Detailed Cypress Test Report</title>
  <style>
    ${this.getStyles()}
  </style>
</head>
<body>
  <div class="container">
    ${this.generateHeader()}
    ${this.generateSummary()}
    ${this.generateSpecsSection()}
    ${this.generateTestsSection()}
  </div>
  <script>
    ${this.getScripts()}
  </script>
</body>
</html>
    `.trim();
  }

  // Streaming method for large test suites
  async generateStreaming() {
    if (!this.testsDataFile || !(await fs.pathExists(this.testsDataFile))) {
      // Fallback to in-memory generation if no file
      return this.generate();
    }

    const specsSectionHtml = await this.generateSpecsSectionStreaming();
    const testsSectionHtml = await this.generateTestsSectionStreaming();

    return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Detailed Cypress Test Report</title>
  <style>
    ${this.getStyles()}
  </style>
</head>
<body>
  <div class="container">
    ${this.generateHeader()}
    ${this.generateSummary()}
    ${specsSectionHtml}
    ${testsSectionHtml}
  </div>
  <script>
    ${this.getScripts()}
  </script>
</body>
</html>
    `.trim();
  }

  async generateTestsSectionStreaming() {
    const fileStream = fs.createReadStream(this.testsDataFile);
    const rl = readline.createInterface({
      input: fileStream,
      crlfDelay: Infinity
    });

    // Group tests by spec file
    const testsBySpec = new Map();
    let testCount = 0;

    for await (const line of rl) {
      if (!line.trim()) continue;

      try {
        const test = JSON.parse(line);
        testCount++;

        const specFile = test.spec || 'unknown';
        if (!testsBySpec.has(specFile)) {
          testsBySpec.set(specFile, []);
        }
        testsBySpec.get(specFile).push({ ...test, testId: `test-${testCount}` });
      } catch (error) {
        console.warn('⚠️  Failed to parse test line:', error.message);
      }
    }

    // Generate HTML for each spec file group
    let specGroupsHtml = '';
    for (const [specFile, tests] of testsBySpec) {
      const specName = this.getSpecDisplayName(specFile);
      const passed = tests.filter(t => t.state === 'passed').length;
      const failed = tests.filter(t => t.state === 'failed').length;
      const skipped = tests.filter(t => t.state === 'skipped').length;

      let testsHtml = '';
      for (const test of tests) {
        const state = test.state || 'skipped';
        const testId = test.testId;

        // Generate steps HTML
        let stepsHtml = '';
        if (test.steps && test.steps.length > 0) {
          stepsHtml = '<div class="test-steps"><strong>Test Steps:</strong>';
          test.steps.forEach((step, idx) => {
            const stepState = step.state || 'passed';
            const stepIcon = stepState === 'failed' ? '❌' : '✓';
            stepsHtml += `
              <div class="test-step ${stepState}">
                <div>
                  <div class="step-name">${stepIcon} ${idx + 1}. ${this.escapeHtml(step.name)}</div>
                  ${step.message ? `<div class="step-message">${this.escapeHtml(step.message)}</div>` : ''}
                </div>
                <div class="step-duration">${this.formatDuration(step.duration)}</div>
              </div>
            `;
          });
          stepsHtml += '</div>';
        }

        // Screenshot button if available
        let screenshotBtn = '';
        if (test.screenshotPath) {
          const relativePath = '../cypress/' + test.screenshotPath.split('/cypress/')[1];
          screenshotBtn = `<button class="screenshot-btn" onclick="showScreenshot('${relativePath}')">📸 View Screenshot</button>`;
        }

        const errorHtml = test.error ? `<div class="test-error">${this.escapeHtml(test.error)}${screenshotBtn}</div>` : '';

        const hasDetails = (test.steps && test.steps.length > 0) || test.error;
        const expandIcon = hasDetails ? `<span class="expand-icon" id="icon-${testId}">▼</span>` : '';

        // Add hook failure indicator
        const hookBadge = test.isHookFailure ? `<span class="hook-badge">⚠️ Hook Failure</span>` : '';

        testsHtml += `
          <div class="test-item ${state} ${test.isHookFailure ? 'hook-failure' : ''}" ${hasDetails ? `onclick="toggleTestDetails('${testId}')"` : ''}>
            <div class="test-title">
              ${state === 'passed' ? '✅' : state === 'failed' ? '❌' : state === 'skipped' ? '⏸' : '✅'} 
              ${this.escapeHtml(test.fullTitle)}
              ${expandIcon}
            </div>
            <div class="test-meta">
              <span>⏱ ${this.formatDuration(test.duration || 0)}</span>
              <span class="badge ${state}">${state}</span>
              ${hookBadge}
              ${test.attemptCount > 1 ? `<span>🔄 ${test.attemptCount} attempts</span>` : ''}
            </div>
            ${hasDetails ? `
              <div class="test-details" id="details-${testId}" onclick="event.stopPropagation()">
                ${stepsHtml}
                ${errorHtml}
              </div>
            ` : ''}
          </div>
        `;
      }

      specGroupsHtml += `
        <div class="spec-group">
          <div class="spec-header">
            <h3>📄 ${this.escapeHtml(specName)}</h3>
            <div class="spec-stats">
              <span class="stat-badge passed">${passed} passed</span>
              <span class="stat-badge failed">${failed} failed</span>
              ${skipped > 0 ? `<span class="stat-badge skipped">${skipped} skipped</span>` : ''}
            </div>
          </div>
          ${testsHtml}
        </div>
      `;
    }

    return `
      <div class="section">
        <h2>All Tests (${testCount})</h2>
        <div class="filter-bar">
          <button class="filter-btn active" onclick="filterTests('all')">All</button>
          <button class="filter-btn" onclick="filterTests('passed')">Passed</button>
          <button class="filter-btn" onclick="filterTests('failed')">Failed</button>
          <button class="filter-btn" onclick="filterTests('skipped')">Skipped</button>
        </div>
        ${specGroupsHtml}
      </div>
      
      <!-- Screenshot Modal -->
      <div id="screenshotModal" class="modal" onclick="closeModal()">
        <div class="modal-content" onclick="event.stopPropagation()">
          <button class="modal-close" onclick="closeModal()">&times;</button>
          <img id="screenshotImage" class="modal-image" src="" alt="Test Screenshot">
        </div>
      </div>
    `;
  }

  getSpecDisplayName(specPath) {
    // Extract the file name from the full path
    // Handles e2e/auth.cy.js, e2e/nested/folder/test.cy.js, etc.
    const parts = specPath.split('/');
    const fileName = parts[parts.length - 1];

    // Get the relative path from e2e folder
    const e2eIndex = parts.findIndex(p => p === 'e2e');
    if (e2eIndex !== -1 && e2eIndex < parts.length - 1) {
      return parts.slice(e2eIndex + 1).join('/');
    }

    return fileName;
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
      
      .header .timestamp {
        opacity: 0.9;
        font-size: 0.95em;
        position: relative;
        z-index: 1;
      }
      
      .summary {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
        gap: 20px;
        margin-bottom: 30px;
      }
      
      .stat-card {
        background: white;
        padding: 20px;
        border-radius: 8px;
        box-shadow: 0 2px 4px rgba(0,0,0,0.1);
        border-left: 4px solid #00BF88;
        transition: transform 0.2s, box-shadow 0.2s;
      }
      
      .stat-card:hover {
        transform: translateY(-2px);
        box-shadow: 0 4px 8px rgba(0,0,0,0.15);
      }
      
      .stat-card.passed { border-left-color: #00BF88; }
      .stat-card.failed { border-left-color: #EF4444; }
      .stat-card.skipped { border-left-color: #F59E0B; }
      
      .stat-card .label {
        font-size: 0.85em;
        color: #666;
        text-transform: uppercase;
        letter-spacing: 0.5px;
      }
      
      .stat-card .value {
        font-size: 2.5em;
        font-weight: bold;
        margin-top: 5px;
      }
      
      .section {
        background: white;
        padding: 25px;
        border-radius: 8px;
        box-shadow: 0 2px 4px rgba(0,0,0,0.1);
        margin-b17202C;
        border-bottom: 3px solid #00BF88;
        padding-bottom: 10px 20px;
      }
      
      .section h2 {
        font-size: 1.8em;
        margin-bottom: 20px;
        color: #667eea;
      }
      
      .spec-item {
        padding: 15px;
        border: 1px solid #e5e7eb;
        border-radius: 6px;
        margin-bottom: 15px;
        transition: all 0.2s;
      }
      
      .spec-item:hover {
        box-shadow: 0 4px 8px rgba(0,0,0,0.1);
        transform: translateY(-2px);
      }
      
      .spec-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 10px;
      }
      
      .spec-name {
        font-weight: 600;
        font-size: 1.1em;
        color: #1f2937;
      }
      
      .spec-stats {
        display: flex;
        gap: 15px;
        font-size: 0.9em;
      }
      
      .test-item {
        padding: 15px;
        border-left: 4px solid #e5e7eb;
        margin-bottom: 12px;
        background: #f9fafb;
        border-radius: 6px;
        cursor: pointer;
        transition: all 0.2s;
      }
      
      .test-item:hover {
        transform: translateX(3px);
        box-shadow: 0 2px 8px rgba(0,0,0,0.1);
      }
      
      .test-item.passed { 
        border-left-color: #00BF88; 
        background: #E8FFF8;
        color: #065F46;
      }
      
      .test-item.failed { 
        border-left-color: #DC2626; 
        background: #FEE2E2;
        color: #7F1D1D;
      }
      
      .test-item.skipped { 
        border-left-color: #F59E0B; 
        background: #FFF7ED;
        color: #92400E;
      }
      
      .test-title {
        font-weight: 500;
        margin-bottom: 5px;
        font-size: 1.05em;
      }
      
      .test-item.passed .test-title,
      .test-item.failed .test-title {
        color: inherit;
      }
      
      .test-meta {
        font-size: 0.85em;
        color: rgba(0, 0, 0, 0.6);
        display: flex;
        gap: 15px;
      }
      
      .test-item.skipped .test-meta {
        color: rgba(0, 0, 0, 0.6);
      }
      
      .test-error {
        margin-top: 10px;
        padding: 10px;
        background: white;
        border: 1px solid #fecaca;
        border-radius: 4px;
        font-family: monospace;
        font-size: 0.85em;
        color: #dc2626;
        white-space: pre-wrap;
      }
      
      .badge {
        display: inline-block;
        padding: 4px 10px;
        border-radius: 12px;
        font-size: 0.85em;
        font-weight: 600;
      }
      
      .badge.passed { background: #D1FAE5; color: #065F46; }
      .badge.failed { background: #FEE2E2; color: #991B1B; }
      .badge.skipped { background: #FEF3C7; color: #92400E; }
      
      .hook-badge {
        display: inline-block;
        padding: 4px 10px;
        border-radius: 12px;
        font-size: 0.85em;
        font-weight: 600;
        background: #FEF3C7;
        color: #92400E;
        border: 1px solid #F59E0B;
      }
      
      .test-item.hook-failure {
        border-left-width: 4px;
        border-left-style: dashed;
      }
      
      .filter-bar {
        margin-bottom: 20px;
        display: flex;
        gap: 10px;
        flex-wrap: wrap;
      }
      
      .filter-btn {
        padding: 8px 16px;
        border: 2px solid #e5e7eb;
        background: white;
        border-radius: 6px;
        cursor: pointer;
        transition: all 0.2s;
        font-size: 0.9em;
        font-weight: 500;
      }
      
      .filter-btn:hover {
        border-color: #00BF88;
        color: #00BF88;
      }
      
      .filter-btn.active {
        background: #00BF88;
        color: white;
        border-color: #00BF88;
      }
      
      .spec-group {
        margin-bottom: 30px;
        border: 1px solid #e5e7eb;
        border-radius: 8px;
        padding: 20px;
        background: #fafafa;
      }
      
      .spec-group .spec-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 20px;
        padding-bottom: 15px;
        border-bottom: 2px solid #e5e7eb;
      }
      
      .spec-group .spec-header h3 {
        margin: 0;
        color: #17202C;
        font-size: 1.3em;
        font-weight: 600;
      }
      
      .spec-stats {
        display: flex;
        gap: 10px;
        flex-wrap: wrap;
      }
      
      .stat-badge {
        padding: 4px 12px;
        border-radius: 12px;
        font-size: 0.85em;
        font-weight: 600;
        display: inline-block;
      }
      
      .stat-badge.passed {
        background: #D1FAE5;
        color: #065F46;
      }
      
      .stat-badge.failed {
        background: #FEE2E2;
        color: #991B1B;
      }
      
      .stat-badge.skipped {
        background: #FEF3C7;
        color: #92400E;
      }
        border-color: #667eea;
      }
      
      .test-item {
        cursor: pointer;
        transition: all 0.2s;
      }
      
      .test-item:hover {
        transform: translateX(5px);
        box-shadow: 0 2px 8px rgba(0,0,0,0.1);
      }
      
      .test-details {
        display: none;
        margin-top: 15px;
        padding: 15px;
        background: white;
        border-radius: 6px;
        border: 1px solid #e5e7eb;
      }
      
      .test-details.expanded {
        display: block;
        animation: slideDown 0.3s ease-out;
      }
      
      @keyframes slideDown {
        from {
          opacity: 0;
          max-height: 0;
        }
        to {
          opacity: 1;
          max-height: 2000px;
        }
      }
      
      .test-steps {
        margin-top: 10px;
      }
      
      .test-step {
        padding: 8px 12px;
        margin: 5px 0;
        border-left: 3px solid #00BF88;
        background: #E8FFF8;
        border-radius: 4px;
        font-size: 0.9em;
        display: flex;
        justify-content: space-between;
        align-items: center;
      }
      
      .test-step.failed {
        border-left-color: #EF4444;
        background: #FEF2F2;
      }
      
      .step-name {
        font-weight: 600;
        color: #1f2937;
      }
      
      .step-message {
        color: #6b7280;
        font-size: 0.9em;
        margin-top: 2px;
      }
      
      .step-duration {
        color: #9ca3af;
        font-size: 0.85em;
      }
      
      .screenshot-btn {
        padding: 6px 12px;
        background: #00BF88;
        color: white;
        border: none;
        border-radius: 4px;
        cursor: pointer;
        font-size: 0.85em;
        font-weight: 500;
        transition: all 0.2s;
        margin-left: 10px;
      }
      
      .screenshot-btn:hover {
        background: #00A077;
        transform: scale(1.05);
      }
        margin-left: 10px;
        transition: all 0.2s;
      }
      
      .screenshot-btn:hover {
        background: #5568d3;
        transform: scale(1.05);
      }
      
      .modal {
        display: none;
        position: fixed;
        z-index: 1000;
        left: 0;
        top: 0;
        width: 100%;
        height: 100%;
        background: rgba(0, 0, 0, 0.9);
        animation: fadeIn 0.3s;
      }
      
      .modal.show {
        display: flex;
        justify-content: center;
        align-items: center;
      }
      
      @keyframes fadeIn {
        from { opacity: 0; }
        to { opacity: 1; }
      }
      
      .modal-content {
        max-width: 90%;
        max-height: 90%;
        position: relative;
      }
      
      .modal-image {
        max-width: 100%;
        max-height: 90vh;
        border-radius: 8px;
        box-shadow: 0 8px 32px rgba(0,0,0,0.5);
      }
      
      .modal-close {
        position: absolute;
        top: -40px;
        right: 0;
        color: white;
        font-size: 35px;
        font-weight: bold;
        cursor: pointer;
        background: none;
        border: none;
        padding: 0 10px;
      }
      
      .modal-close:hover {
        color: #ef4444;
      }
      
      .expand-icon {
        float: right;
        transition: transform 0.3s;
        font-size: 0.9em;
        color: #6b7280;
      }
      
      .expand-icon.rotated {
        transform: rotate(180deg);
      }
    `;
  }

  getScripts() {
    return `
      function filterTests(state) {
        const tests = document.querySelectorAll('.test-item');
        const buttons = document.querySelectorAll('.filter-btn');
        
        buttons.forEach(btn => btn.classList.remove('active'));
        event.target.classList.add('active');
        
        if (state === 'all') {
          tests.forEach(test => test.style.display = 'block');
        } else {
          tests.forEach(test => {
            test.style.display = test.classList.contains(state) ? 'block' : 'none';
          });
        }
      }
      
      function toggleTestDetails(testId) {
        const details = document.getElementById('details-' + testId);
        const icon = document.getElementById('icon-' + testId);
        
        if (details.classList.contains('expanded')) {
          details.classList.remove('expanded');
          icon.classList.remove('rotated');
        } else {
          details.classList.add('expanded');
          icon.classList.add('rotated');
        }
      }
      
      function showScreenshot(path) {
        const modal = document.getElementById('screenshotModal');
        const img = document.getElementById('screenshotImage');
        img.src = path;
        modal.classList.add('show');
      }
      
      function closeModal() {
        const modal = document.getElementById('screenshotModal');
        modal.classList.remove('show');
      }
      
      // Close modal when clicking outside the image
      window.onclick = function(event) {
        const modal = document.getElementById('screenshotModal');
        if (event.target === modal) {
          closeModal();
        }
      }
      
      // Close modal with Escape key
      document.addEventListener('keydown', function(event) {
        if (event.key === 'Escape') {
          closeModal();
        }
      });
    `;
  }

  generateHeader() {
    const startTime = this.data.startTime ? dayjs(this.data.startTime).format('MMMM D, YYYY HH:mm:ss') : 'N/A';
    const duration = this.formatDuration(this.data.totalDuration);

    return `
      <div class="header">
        <h1>📋 Detailed Cypress Test Report</h1>
        <div class="timestamp">
          <strong>Started:</strong> ${startTime} | 
          <strong>Duration:</strong> ${duration}
        </div>
      </div>
    `;
  }

  generateSummary() {
    const passRate = this.data.totalTests > 0
      ? ((this.data.totalPassed / this.data.totalTests) * 100).toFixed(1)
      : 0;

    return `
      <div class="summary">
        <div class="stat-card">
          <div class="label">Total Tests</div>
          <div class="value">${this.data.totalTests}</div>
        </div>
        <div class="stat-card passed">
          <div class="label">Passed</div>
          <div class="value">${this.data.totalPassed}</div>
        </div>
        <div class="stat-card failed">
          <div class="label">Failed</div>
          <div class="value">${this.data.totalFailed}</div>
        </div>
        <div class="stat-card skipped">
          <div class="label">Skipped</div>
          <div class="value">${this.data.totalSkipped}</div>
        </div>
        <div class="stat-card">
          <div class="label">Pass Rate</div>
          <div class="value">${passRate}%</div>
        </div>
      </div>
    `;
  }

  generateSpecsSection() {
    const specsHtml = this.data.specs.map(spec => `
      <div class="spec-item">
        <div class="spec-header">
          <div class="spec-name">📄 ${spec.spec}</div>
          <div class="spec-stats">
            <span class="badge passed">${spec.passed} passed</span>
            ${spec.failed > 0 ? `<span class="badge failed">${spec.failed} failed</span>` : ''}
            ${spec.skipped > 0 ? `<span class="badge skipped">${spec.skipped} skipped</span>` : ''}
          </div>
        </div>
        <div class="test-meta">
          <span>⏱ ${this.formatDuration(spec.duration)}</span>
          <span>📊 ${spec.tests} tests</span>
        </div>
      </div>
    `).join('');

    return `
      <div class="section">
        <h2>Test Files (${this.data.specs.length})</h2>
        ${specsHtml}
      </div>
    `;
  }

  async generateSpecsSectionStreaming() {
    if (!this.specsDataFile || !(await fs.pathExists(this.specsDataFile))) {
      return this.generateSpecsSection();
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
        specsHtml += `
      <div class="spec-item">
        <div class="spec-header">
          <div class="spec-name">📄 ${spec.spec}</div>
          <div class="spec-stats">
            <span class="badge passed">${spec.passed} passed</span>
            ${spec.failed > 0 ? `<span class="badge failed">${spec.failed} failed</span>` : ''}
            ${spec.skipped > 0 ? `<span class="badge skipped">${spec.skipped} skipped</span>` : ''}
          </div>
        </div>
        <div class="test-meta">
          <span>⏱ ${this.formatDuration(spec.duration)}</span>
          <span>📊 ${spec.tests} tests</span>
        </div>
      </div>
    `;
      } catch (error) {
        console.warn('⚠️  Failed to parse spec line:', error.message);
      }
    }

    return `
      <div class="section">
        <h2>Test Files (${this.data.specsCount || 0})</h2>
        ${specsHtml}
      </div>
    `;
  }

  generateTestsSection() {
    const testsHtml = this.data.tests.map(test => {
      const state = test.state || 'skipped';
      const errorHtml = test.error ? `<div class="test-error">${this.escapeHtml(test.error)}</div>` : '';

      // Add hook failure indicator
      const hookBadge = test.isHookFailure ? `<span class="hook-badge">⚠️ Hook Failure</span>` : '';

      return `
        <div class="test-item ${state} ${test.isHookFailure ? 'hook-failure' : ''}">
          <div class="test-title">
            ${state === 'passed' ? '✅' : state === 'failed' ? '❌' : state === 'skipped' ? '⏸' : '✅'} 
            ${this.escapeHtml(test.fullTitle)}
          </div>
          <div class="test-meta">
            <span>📄 ${test.spec}</span>
            <span>⏱ ${this.formatDuration(test.duration || 0)}</span>
            <span class="badge ${state}">${state}</span>
            ${hookBadge}
          </div>
          ${errorHtml}
        </div>
      `;
    }).join('');

    return `
      <div class="section">
        <h2>All Tests (${this.data.tests.length})</h2>
        <div class="filter-bar">
          <button class="filter-btn active" onclick="filterTests('all')">All</button>
          <button class="filter-btn" onclick="filterTests('passed')">Passed</button>
          <button class="filter-btn" onclick="filterTests('failed')">Failed</button>
          <button class="filter-btn" onclick="filterTests('skipped')">Skipped</button>
        </div>
        ${testsHtml}
      </div>
    `;
  }

  formatDuration(ms) {
    if (ms < 1000) return `${ms}ms`;
    return `${(ms / 1000).toFixed(2)}s`;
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

module.exports = DetailedReportGenerator;
